import type {
  Item,
  Machine,
  IntermediateRecipe,
  Recipe,
  CalculatorProcess,
  CalculatorMaterial
} from '../types';
import { getMultiSourceMap } from './sourceOptions';

export interface DataLintInput {
  items: Item[];
  machines: Machine[];
  intermediate: IntermediateRecipe[];
  recipes: Recipe[];
  calculatorDb?: {
    processes?: CalculatorProcess[];
    materials?: CalculatorMaterial[];
  };
  itemIcons?: Record<string, string>;
  placeholders?: readonly string[];
  iconAliases?: readonly string[];
}

export interface DataLintResult {
  issues: string[];
  similarPairs: string[];
  allNames: string[];
}

const CONFUSABLE: Record<string, string> = {
  莎: '沙', 菠: '波', 蘿: '羅', 糰: '團', 荳: '豆', 污: '汙', 面: '麵', 薑: '姜', 臺: '台', 裏: '裡', 着: '著', 乾: '干',
};

const normConfusable = (s: string): string => [...s].map(c => CONFUSABLE[c] || c).join('');

export const isEmptyRef = (n: unknown): boolean => n == null || n === '' || n === '無' || n === '-';

/** 偵測未還原為分數的截斷長小數（小數位 >= 6 位且不含 '/'） */
export const isTruncatedDecimal = (val: unknown): boolean => {
  if (val === undefined || val === null) return false;
  const s = String(val).trim();
  if (!s || s.includes('/')) return false;
  return /\.\d{6,}$/.test(s);
};

/**
 * 純資料完整性檢查（零 Node fs 依賴，供 CLI check 腳本與前端資料工作台共用）
 */
export function runDataLint(input: DataLintInput): DataLintResult {
  const {
    items,
    machines,
    intermediate,
    recipes,
    calculatorDb,
    itemIcons = {},
    placeholders = [],
    iconAliases = [],
  } = input;

  const issues: string[] = [];

  const itemNames = new Set(items.map(i => i.name));
  const machineNames = new Set(machines.map(m => m.name));
  const interNames = new Set(intermediate.map(r => r.name));
  const recipeNames = new Set(recipes.map(r => r.name));
  const placeholderSet = new Set(placeholders);
  const known = new Set([...itemNames, ...interNames, ...recipeNames, ...placeholderSet]);

  // 1. 重複名稱檢查（中間配方允許同名替代做法，但機台與輸入完全相同即為重複）
  const interKey = (r: IntermediateRecipe) =>
    `${r.name}|${r.machine}|${(r.inputs || []).map(i => `${i.name}*${i.count}`).join(',')}`;

  const dupChecks: Array<[string, readonly { name: string }[], (o: never) => string]> = [
    ['items', items, (o: Item) => o.name],
    ['machines', machines, (o: Machine) => o.name],
    ['intermediateRecipes', intermediate, interKey as (o: never) => string],
    ['recipes', recipes, (o: Recipe) => o.name],
  ];

  for (const [label, list, keyOf] of dupChecks) {
    const seen = new Set<string>();
    for (const o of list) {
      const k = keyOf(o as never);
      if (seen.has(k)) issues.push(`${label}.json 名稱重複：「${o.name}」`);
      seen.add(k);
    }
  }

  // 2. 跨表名稱引用檢查
  const ref = (name: unknown, where: string, pool: Set<string> = known) => {
    if (isEmptyRef(name)) return;
    if (!pool.has(name as string)) issues.push(`${where} 引用了不存在的名稱「${name}」`);
  };

  for (const [label, list] of [['食譜', recipes], ['中間配方', intermediate]] as const) {
    for (const r of list) {
      if ((r.inputs || []).some(i => i.name === '無' && (i.count || 0) === 0)) {
        issues.push(`${label}「${r.name}」包含湊格子假原料「無 * 0」，請清除`);
      }
      (r.inputs || []).forEach(i => ref(i.name, `${label}「${r.name}」的輸入`));
      ref(r.fluidType, `${label}「${r.name}」的液體`);
      ref(r.machine, `${label}「${r.name}」的機台`, machineNames);
    }
  }

  const multiSourceMap = getMultiSourceMap(intermediate, items);
  for (const r of recipes) {
    if (!r.sourceOverrides) continue;
    for (const [targetItem, chosenKey] of Object.entries(r.sourceOverrides)) {
      const options = multiSourceMap.get(targetItem);
      if (!options || !options.some(opt => opt.key === chosenKey)) {
        issues.push(`食譜「${r.name}」的 sourceOverrides「${targetItem} ➔ ${chosenKey}」無對應有效來源`);
      }
    }
  }

  for (const r of intermediate) {
    if (!itemNames.has(r.name)) issues.push(`中間配方產物「${r.name}」未登錄於 items.json`);
  }

  for (const i of items) {
    ref(i.spoilProduct, `食材「${i.name}」的腐壞產物`);
  }

  for (const p of calculatorDb?.processes || []) {
    ref(p.dish, `計算機參數庫 processes 的料理`);
    ref(p.machine, `計算機參數庫 processes「${p.dish}/${p.processName}」的機台`, machineNames);
    if (isTruncatedDecimal(p.baseRate)) {
      issues.push(`計算機參數庫 processes「${p.dish}/${p.processName}」的 baseRate (${p.baseRate}) 為 6 位以上截斷小數，請改為分數字串`);
    }
  }

  for (const r of intermediate) {
    for (const field of ['cycleTime', 'outputCount', 'fluidRate'] as const) {
      if (isTruncatedDecimal(r[field])) {
        issues.push(`中間配方「${r.name}」的 ${field} (${r[field]}) 為 6 位以上截斷小數，請改為精確數值`);
      }
    }
  }

  for (const r of recipes) {
    for (const field of ['cycleTime', 'outputCount', 'fluidRate'] as const) {
      if (isTruncatedDecimal(r[field])) {
        issues.push(`食譜「${r.name}」的 ${field} (${r[field]}) 為 6 位以上截斷小數，請改為精確數值`);
      }
    }
  }

  for (const m of calculatorDb?.materials || []) {
    ref(m.dish, `計算機參數庫 materials 的料理`);
    ref(m.material, `計算機參數庫 materials「${m.dish}」的材料`);
  }

  const iconPool = new Set([...itemNames, ...interNames, ...machineNames, ...placeholderSet, ...iconAliases]);
  for (const k of Object.keys(itemIcons)) {
    if (recipeNames.has(k) && !itemNames.has(k)) {
      issues.push(`itemIcons.json 收錄了終端料理「${k}」（圖片簡化原則禁止）`);
    } else {
      ref(k, 'itemIcons.json 的鍵', iconPool);
    }
  }

  // 3. 疑似錯字／同音形近字檢查
  const allNames = [...new Set([...itemNames, ...interNames, ...recipeNames, ...machineNames])].sort();
  const similarPairs: string[] = [];
  for (let i = 0; i < allNames.length; i++) {
    for (let j = i + 1; j < allNames.length; j++) {
      const a = allNames[i], b = allNames[j];
      if (a.length !== b.length) continue;
      if (normConfusable(a) === normConfusable(b)) {
        similarPairs.push(`${a} ↔ ${b}`);
        continue;
      }
      if (a.length < 3) continue;
      let d = 0;
      for (let k = 0; k < a.length && d < 2; k++) if (a[k] !== b[k]) d++;
      if (d === 1) similarPairs.push(`${a} ↔ ${b}`);
    }
  }

  return { issues, similarPairs, allNames };
}
