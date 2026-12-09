import type { Item, Recipe, IntermediateRecipe, Machine } from '../types';
import { PROCESS_ACTION_VERBS } from './actionVerbs';

/**
 * 物品特性與機台規格查詢（純資料驅動，單一事實來源，零 React / 外部 singleton 依賴）
 * 原則：不以 AI/名稱推測分類，一律由 src/data/*.json 既有欄位推導，新增食譜/物品時自動適配。
 */

/** 由環境池 + 泵機供應之環境流體（遊戲物理常數，非物品分類） */
export const ENV_FLUIDS = ['水', '油', '虛空'];

/** fluidType 欄位為空 / 「無」或環境流體（無需上游加工工序供應） */
export function isNoneOrEnvFluid(fluidType: string | null | undefined): boolean {
  return !fluidType || fluidType === '無' || ENV_FLUIDS.includes(fluidType);
}

/** 底料佔位名稱（非實體物品）：配方中以此表示「接受任意固體作為底料」之輸入端 */
export const BASE_PLACEHOLDERS = ['任意物品', '重構底料', '底料'];

/** 是否為底料佔位名稱（任意物品 / 重構底料 / 底料） */
export function isBasePlaceholder(name: string): boolean {
  return BASE_PLACEHOLDERS.includes(name);
}

/** 泛用底料別名（底料佔位 + 底料專供 / 底料作物），彼此互通配對 */
const GENERIC_BASE_NAMES = [...BASE_PLACEHOLDERS, '底料專供', '底料作物'];

/** 是否為泛用底料別名（任意物品 / 重構底料 / 底料 / 底料專供 / 底料作物） */
export function isGenericBaseName(name: string): boolean {
  return GENERIC_BASE_NAMES.includes(name);
}

/** 非實體原料輸入：空值、「無」、「無(空載)」與底料佔位名稱（BOM 追溯時一律略過） */
export function isNonMaterialInput(name: string | null | undefined): boolean {
  return !name || name === '無' || name === '無(空載)' || isBasePlaceholder(name);
}

/** 讀取物品屬性標籤陣列（兼容陣列與舊版字串格式） */
export function getItemAttributes(item?: Pick<Item, 'attributes'> | { attributes?: string | string[] | null } | null): string[] {
  const raw = item?.attributes;
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  return String(raw).split(/[,，、]/).map(s => s.trim()).filter(s => Boolean(s) && s !== '無' && s !== '-');
}

/** 檢查物品屬性標籤是否包含指定關鍵詞 */
export function hasItemAttribute(
  item: Pick<Item, 'attributes'> | { attributes?: string | string[] | null } | null | undefined,
  keyword: string
): boolean {
  return getItemAttributes(item).some(attr => attr.includes(keyword));
}

/** 屬性 / 備註字串或標籤陣列是否標示「熾熱」 */
export function hasScorchingAttr(text: string | readonly string[] | null | undefined): boolean {
  if (!text) return false;
  if (Array.isArray(text)) return text.some(t => t.includes('熾熱'));
  return typeof text === 'string' && text.includes('熾熱');
}

/**
 * 尋找中和熾熱屬性之專屬配餐食譜（資料驅動，取代硬編碼「胃復慘」）
 */
export function findRemedyRecipe(recipes: readonly Recipe[]): Recipe | undefined {
  return recipes.find(r => Boolean(r.notes && r.notes.includes('中和') && hasScorchingAttr(r.notes)));
}

/**
 * 連續管網流體名稱集合：環境流體 + 任何被終端食譜 / 中間配方引用為 fluidType（液體輸入）的物品。
 * 例：塔瑪茄醬被某料理的 fluidType 引用 → 即為流體。新食譜引用新流體時自動納入，無需維護名單。
 */
export function buildFluidNameSet(recipes: Recipe[], intermediate: IntermediateRecipe[]): Set<string> {
  const set = new Set<string>(ENV_FLUIDS);
  for (const r of [...recipes, ...intermediate]) {
    if (r.fluidType && r.fluidType !== '無') set.add(r.fluidType);
  }
  return set;
}

/** 是否為連續流體：先查資料推導集合，再參考 items.json 明確標記之 isFluid */
export function isFluidName(name: string, fluidNames: Set<string>, items?: Item[]): boolean {
  if (!name) return false;
  if (fluidNames.has(name)) return true;
  const item = items?.find(i => i.name === name);
  if (item && item.isFluid !== undefined) return Boolean(item.isFluid);
  return false;
}

export type RawSourceMachine = '物質操縱機' | '採掘機' | '收割機';

/** 原料產出機台：依 items.json 之 source 判定（物質操縱機 / 採掘機，其餘一律收割機） */
export function rawSourceMachine(item?: Pick<Item, 'source'> | null): RawSourceMachine {
  const src = item?.source;
  if (src === '物質操縱機') return '物質操縱機';
  if (src === '採掘機' || src === '採掘機直接開採') return '採掘機';
  return '收割機';
}

/** 會隨時間變質 / 發酵之物品：items.json 中 isPerishable 且有 spoilProduct 者 */
export function perishableItems(items: Item[]): Item[] {
  return items.filter(i => i.isPerishable && i.spoilProduct);
}

/**
 * 從 machines.json 讀取指定機台之標準耗電、哥布林與結構化效率規格（單一事實來源）
 */
export function machineSpec(
  name: string,
  machines: readonly Machine[]
): {
  name: string;
  power: number;
  goblins: number;
  outputRate?: number | null;
  overclockOutputRate?: number | null;
  powerOutput?: number | null;
  overclockPowerOutput?: number | null;
  fuelRate?: number | null;
  overclockFuelRate?: number | null;
} {
  const found = machines.find(m => m.name === name);
  return {
    name: found?.name ?? name,
    power: found?.power ?? 1.0,
    goblins: found?.goblins ?? 1,
    outputRate: found?.outputRate,
    overclockOutputRate: found?.overclockOutputRate,
    powerOutput: found?.powerOutput,
    overclockPowerOutput: found?.overclockPowerOutput,
    fuelRate: found?.fuelRate,
    overclockFuelRate: found?.overclockFuelRate,
  };
}

/**
 * 檢查某物品或工序在配方有向圖 (DAG) 中，是否向上依賴目標產品 (多階祖先追蹤)。
 * 用於副產物折抵之祖源死鎖防護 (避免「產品捐給自己上游原料」之閉環死鎖)。
 */
export function isUpstreamAncestor(
  donorItemOrProc: string,
  targetProduct: string,
  intermediateRecipes: IntermediateRecipe[],
  items?: Item[],
  visited = new Set<string>()
): boolean {
  if (!donorItemOrProc || !targetProduct) return false;
  if (visited.has(donorItemOrProc)) return false;
  visited.add(donorItemOrProc);

  const clean = donorItemOrProc.replace(PROCESS_ACTION_VERBS, '').trim();
  if (clean === targetProduct || clean.includes(targetProduct) || targetProduct.includes(clean)) {
    return true;
  }

  // 變質熟成 (Decay / Spoil) 逆向溯源：若此物品為某物之熟成變質產物 (如中等熟成奶酪來自軟質奶酪)
  if (items) {
    const parent = items.find(it => it.spoilProduct === clean);
    if (parent && isUpstreamAncestor(parent.name, targetProduct, intermediateRecipes, items, visited)) {
      return true;
    }
  }

  // 搜尋產出此物品或工序之中間配方
  const matching = intermediateRecipes.filter(r =>
    r.name === clean ||
    r.name === donorItemOrProc ||
    r.name.includes(clean) ||
    clean.includes(r.name)
  );

  for (const r of matching) {
    // 1. 固體原料遞迴檢查
    for (const inp of r.inputs || []) {
      if (!inp.name || inp.name === '無' || isBasePlaceholder(inp.name)) continue;
      if (inp.name === targetProduct || inp.name.includes(targetProduct) || targetProduct.includes(inp.name)) {
        return true;
      }
      if (isUpstreamAncestor(inp.name, targetProduct, intermediateRecipes, items, visited)) {
        return true;
      }
    }
    // 2. 流體原料 (fluidType) 遞迴檢查
    if (r.fluidType && !isNoneOrEnvFluid(r.fluidType)) {
      if (r.fluidType === targetProduct || r.fluidType.includes(targetProduct) || targetProduct.includes(r.fluidType)) {
        return true;
      }
      if (isUpstreamAncestor(r.fluidType, targetProduct, intermediateRecipes, items, visited)) {
        return true;
      }
    }
  }
  return false;
}

/** 建立節點可達性追蹤集合 (用於動態副產物連線防閉環檢查) */
export function initReachabilityMap(nodeNames: string[]): Map<string, Set<string>> {
  const map = new Map<string, Set<string>>();
  nodeNames.forEach(name => map.set(name, new Set([name])));
  return map;
}

/** 檢查將 supplier 連至 recipient 是否會造成有向圖閉環死鎖 */
export function canAddDependency(
  supplierName: string,
  recName: string,
  reachMap: Map<string, Set<string>>
): boolean {
  if (supplierName === recName) return false;
  const recReachable = reachMap.get(recName);
  return !recReachable || !recReachable.has(supplierName);
}

/** 記錄 supplier 連至 recipient 之依賴邊，並刷新遞移閉包 (Transitive Closure) */
export function recordDependency(
  supplierName: string,
  recName: string,
  reachMap: Map<string, Set<string>>
): void {
  const recReachable = reachMap.get(recName) || new Set([recName]);
  reachMap.forEach((targets, src) => {
    if (src === supplierName || targets.has(supplierName)) {
      targets.add(recName);
      recReachable.forEach(t => targets.add(t));
    }
  });
}
