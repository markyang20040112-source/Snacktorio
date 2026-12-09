/**
 * 純 TS 資料集雜湊與表單差異比對工具（零 Node crypto、零 React/DOM 依賴）
 * 供前端偵測「本機 localStorage 草稿」與「GitHub 打包新版」之間的版本分歧。
 */

export interface DatasetTableDiff {
  label: string;
  localCount: number;
  bundledCount: number;
  addedInBundled: string[];
  onlyInLocal: string[];
  modifiedNames: string[];
}

export interface DataVersionConflict {
  savedBaseHash: string | null;
  bundledHash: string;
  diffs: DatasetTableDiff[];
  calculatorDbChanged: boolean;
}

/** 確定性 64-bit 字串雜湊（雙 32-bit FNV-1a/mix 累加器，回傳 16 位十六進位字串） */
export function hashString64(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0xdeadbeef;
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= (c + (i & 0xff));
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const hi = (h1 >>> 0).toString(16).padStart(8, '0');
  const lo = (h2 >>> 0).toString(16).padStart(8, '0');
  return `${hi}${lo}`;
}

export function computeDatasetHash(dataset: {
  machines: unknown;
  items: unknown;
  intermediateRecipes: unknown;
  recipes: unknown;
  calculatorDb: unknown;
}): string {
  return hashString64(JSON.stringify({
    machines: dataset.machines,
    items: dataset.items,
    intermediateRecipes: dataset.intermediateRecipes,
    recipes: dataset.recipes,
    calculatorDb: dataset.calculatorDb,
  }));
}

function groupSerializedByName<T extends { name: string }>(list: T[]): Map<string, string[]> {
  const map = new Map<string, string[]>();
  for (const entry of list) {
    const name = entry?.name;
    if (typeof name !== 'string' || !name) continue;
    const bucket = map.get(name) || [];
    bucket.push(JSON.stringify(entry));
    map.set(name, bucket);
  }
  for (const bucket of map.values()) {
    bucket.sort();
  }
  return map;
}

export function computeNamedListDiff<T extends { name: string }>(
  label: string,
  localList: T[],
  bundledList: T[]
): DatasetTableDiff {
  const localGroups = groupSerializedByName(localList);
  const bundledGroups = groupSerializedByName(bundledList);

  const addedInBundled: string[] = [];
  const onlyInLocal: string[] = [];
  const modifiedNames: string[] = [];

  for (const [name, bundledRows] of bundledGroups.entries()) {
    const localRows = localGroups.get(name);
    if (!localRows) {
      addedInBundled.push(name);
    } else if (
      localRows.length !== bundledRows.length ||
      localRows.some((row, idx) => row !== bundledRows[idx])
    ) {
      modifiedNames.push(name);
    }
  }

  for (const name of localGroups.keys()) {
    if (!bundledGroups.has(name)) {
      onlyInLocal.push(name);
    }
  }

  const sortZh = (a: string, b: string) => a.localeCompare(b, 'zh-Hant');
  addedInBundled.sort(sortZh);
  onlyInLocal.sort(sortZh);
  modifiedNames.sort(sortZh);

  return {
    label,
    localCount: localList.length,
    bundledCount: bundledList.length,
    addedInBundled,
    onlyInLocal,
    modifiedNames,
  };
}
