import { ProcessNode, IntermediateRecipe, Recipe, Item } from '../../types';
import { PROCESS_ACTION_VERBS, ITEM_ACTION_PREFIX } from '../actionVerbs';
import { isGenericBaseName, isNonMaterialInput } from '../catalog';
import { resolveIntermediateRecipe } from '../sourceOptions';

export function isRawItem(name: string): boolean {
  return /^(生|生的|生鮮|生鮮的)/.test(name) && !/^(生產|生成)/.test(name);
}

export function isTerrainOrPlant(name: string): boolean {
  if (!name) return true;
  return name.includes('(礦石方塊)') || name.includes('(香料方塊)') || name.endsWith('植株') || name.endsWith('塊莖');
}

function getBaseItemName(str: string): string {
  return str
    .replace(/^(煮熟的|新鮮的|烘烤的|油炸的|生鮮的|熟的|生的|生|熟)/, '')
    .trim();
}

/** 檢查 prod 是否可透過 items.json 的自然放置腐壞／熟成鏈到達 req */
function canSpoilTo(prodName: string, reqName: string, items?: readonly Item[]): boolean {
  if (!items || items.length === 0) return false;
  const itemMap = new Map(items.map(it => [it.name, it]));
  let curr = itemMap.get(prodName);
  const visited = new Set<string>([prodName]);
  while (curr && curr.isPerishable && curr.spoilProduct) {
    if (curr.spoilProduct === reqName) return true;
    if (visited.has(curr.spoilProduct)) break;
    visited.add(curr.spoilProduct);
    curr = itemMap.get(curr.spoilProduct);
  }
  return false;
}

export function matchMaterial(
  prodItem: { name: string; isFluid: boolean },
  reqItem: { name: string; isFluid: boolean },
  items?: readonly Item[]
): boolean {
  if (prodItem.isFluid !== reqItem.isFluid) return false;
  const pNorm = prodItem.name;
  const rNorm = reqItem.name;
  if (pNorm === rNorm) return true;

  // 泛用底料配對：任意物品 / 重構底料 / 底料 / 底料專供 互通
  if (isGenericBaseName(pNorm) && isGenericBaseName(rNorm)) {
    return true;
  }

  // 生熟嚴格隔離：生料絕不可直供需熟料之設備
  if (isRawItem(pNorm) !== isRawItem(rNorm)) {
    return false;
  }

  // 資料驅動之自然熟成／腐壞鏈前進匹配（軟質奶酪 ➔ 中熟／硬質／藍紋，麵包麵團 ➔ 發酵麵團 等）
  if (canSpoilTo(pNorm, rNorm, items)) {
    return true;
  }

  // 自適應去詞綴底名匹配
  const pBase = getBaseItemName(pNorm);
  const rBase = getBaseItemName(rNorm);
  if (pBase && rBase && pBase === rBase) return true;

  return false;
}

export function getProcessOutputItem(
  p: Pick<ProcessNode, 'machine' | 'processName' | 'outputItem' | 'outputIsFluid'>,
  dishName: string,
  intermediateRecipes: IntermediateRecipe[],
  allItems: Set<string>
): { name: string; isFluid: boolean } {
  if (p.outputItem) {
    return { name: p.outputItem, isFluid: Boolean(p.outputIsFluid) };
  }
  if (p.machine === '自動廚師機') return { name: dishName, isFluid: false };
  if (p.processName.includes('底料作物採集') || p.processName.includes('底料專供') || p.processName.includes('任意物品')) {
    return { name: '重構底料', isFluid: false };
  }

  if (p.machine === '攪拌機') {
    const sauceName = p.processName.replace(/^(攪拌|萃取|熬煮|調配)/, '').replace(/\(.*\)/, '').trim();
    return { name: sauceName, isFluid: true };
  }
  if (p.machine === '注入機') {
    const injName = p.processName.replace(/^(注入|環境原位轉化)/, '').trim();
    return { name: injName, isFluid: true };
  }

  const baseClean = p.processName.replace(/\(.*?\)/g, '').trim();
  const stripped = baseClean.replace(PROCESS_ACTION_VERBS, '').trim();

  const exactInter =
    intermediateRecipes.find(r => r.machine === p.machine && (r.name === stripped || r.name === baseClean)) ||
    intermediateRecipes.find(r => r.machine === p.machine && baseClean.endsWith(r.name)) ||
    intermediateRecipes.find(r => r.name === stripped || r.name === baseClean);
  if (exactInter) {
    return { name: exactInter.name, isFluid: false };
  }

  const sortedItems = Array.from(allItems).sort((a, b) => b.length - a.length);
  const matchedItem = sortedItems.find(iName => p.processName.endsWith(iName) || baseClean.endsWith(iName));
  if (matchedItem) return { name: matchedItem, isFluid: false };

  return { name: stripped, isFluid: false };
}

export function getProcessInputItems(
  p: Pick<ProcessNode, 'machine' | 'processName' | 'outputItem' | 'recipeVariant' | 'explicitInputs'>,
  dishName: string,
  dishProcesses: ProcessNode[],
  recipes: Recipe[],
  intermediateRecipes: IntermediateRecipe[]
): { name: string; count: number; isFluid: boolean }[] {
  if (p.explicitInputs) {
    return p.explicitInputs;
  }
  if (p.machine === '自動廚師機') {
    const dishRecipe = recipes.find(r => r.name === dishName);
    if (!dishRecipe) return [];
    const inputs = (dishRecipe.inputs || [])
      .filter(i => !isNonMaterialInput(i.name) && i.count > 0)
      .map(i => ({ name: i.name, count: i.count, isFluid: false }));
    if (dishRecipe.fluidType && dishRecipe.fluidType !== '無') {
      inputs.push({ name: dishRecipe.fluidType, count: dishRecipe.fluidRate || 1, isFluid: true });
    }
    return inputs;
  }

  if (p.machine === '收割機' || p.machine === '採掘機') return [];
  if (p.machine === '物質操縱機') return [{ name: '重構底料', count: 1, isFluid: false }];

  const baseClean = p.processName.replace(/\(.*?\)/g, '').trim();
  const stripped = baseClean.replace(PROCESS_ACTION_VERBS, '').trim();
  const targetName = p.outputItem || stripped;

  const chosen =
    (p.recipeVariant
      ? resolveIntermediateRecipe(targetName, intermediateRecipes, { [targetName]: p.recipeVariant })
      : undefined) ||
    intermediateRecipes.find(r => r.machine === p.machine && (r.name === targetName || baseClean.endsWith(r.name))) ||
    intermediateRecipes.find(r => r.name === targetName);

  if (chosen) {
    const inputs = (chosen.inputs || [])
      .filter(i => !isNonMaterialInput(i.name) && i.count > 0)
      .map(i => ({ name: i.name, count: i.count, isFluid: false }));
    if (chosen.fluidType && chosen.fluidType !== '無') {
      inputs.push({ name: chosen.fluidType, count: chosen.fluidRate || 1, isFluid: true });
    }
    return inputs;
  }

  // Fallback for dishProcesses lookup if needed
  void dishProcesses;
  return [];
}

export function normalizeProcessOrItemName(name: string): string {
  if (!name) return '';
  const cleaned = name.replace(/[\(（][^\)）]*[\)）]/g, '').trim();
  return cleaned.replace(ITEM_ACTION_PREFIX, '').trim();
}

export function resolveItem(cand: string, itemMap: Map<string, Item>): Item | null {
  if (!cand || cand === '無' || cand === '終端組裝') return null;
  if (itemMap.has(cand)) return itemMap.get(cand)!;
  const norm = normalizeProcessOrItemName(cand);
  if (itemMap.has(norm)) return itemMap.get(norm)!;
  if (itemMap.has('生' + norm)) return itemMap.get('生' + norm)!;
  if (itemMap.has('煮熟的' + norm)) return itemMap.get('煮熟的' + norm)!;
  return null;
}
