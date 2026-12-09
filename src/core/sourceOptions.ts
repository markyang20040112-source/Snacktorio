import type { Item, IntermediateRecipe, Recipe } from '../types';
import { isNonMaterialInput, isNoneOrEnvFluid } from './catalog';

export interface SourceOption {
  key: string;
  label: string;
  kind: 'intermediate' | 'spoilage';
  detail: string;
  recipe?: IntermediateRecipe;
  parentItem?: Item;
}

/** 產生單一中間配方的唯一識別鍵與顯示明細 */
export function intermediateVariantKey(r: IntermediateRecipe): string {
  if (r.variant && r.variant.trim()) return r.variant.trim();
  const parts = (r.inputs || [])
    .filter(i => !isNonMaterialInput(i.name) && i.count > 0)
    .map(i => `${i.name}×${i.count}`);
  if (r.fluidType && !isNoneOrEnvFluid(r.fluidType)) {
    parts.push(`${r.fluidType}`);
  }
  return parts.length > 0 ? parts.join(' + ') : r.machine;
}

/**
 * 掃描全庫找出所有「擁有多種做法或多種腐壞來源」的物品（完全資料驅動，零硬編碼）。
 * 順序保留 JSON 原順序，第 0 項即為系統預設來源。
 */
export function getMultiSourceMap(
  intermediateRecipes: readonly IntermediateRecipe[],
  items: readonly Item[]
): Map<string, SourceOption[]> {
  const result = new Map<string, SourceOption[]>();

  // 1. 同名多做法中間配方（Q-Data-1）
  const interByName = new Map<string, IntermediateRecipe[]>();
  for (const r of intermediateRecipes) {
    const list = interByName.get(r.name) || [];
    list.push(r);
    interByName.set(r.name, list);
  }
  interByName.forEach((list, name) => {
    if (list.length > 1) {
      result.set(
        name,
        list.map((r, idx) => {
          const key = intermediateVariantKey(r);
          const inputsText = (r.inputs || [])
            .filter(i => !isNonMaterialInput(i.name) && i.count > 0)
            .map(i => `${i.name}×${i.count}`)
            .join(' + ');
          return {
            key,
            label: `${key}${idx === 0 ? '（預設）' : ''}`,
            kind: 'intermediate',
            detail: `${r.machine}${inputsText ? `：${inputsText}` : ''}`,
            recipe: r,
          };
        })
      );
    }
  });

  // 2. 多來源自然放置腐壞／熟成鏈（Q-Data-2a）
  const spoilParentsByTarget = new Map<string, Item[]>();
  for (const it of items) {
    if (it.isPerishable && it.spoilProduct) {
      const list = spoilParentsByTarget.get(it.spoilProduct) || [];
      list.push(it);
      spoilParentsByTarget.set(it.spoilProduct, list);
    }
  }
  spoilParentsByTarget.forEach((parents, targetName) => {
    if (parents.length > 1) {
      const existing = result.get(targetName) || [];
      const spoilOptions: SourceOption[] = parents.map((p, idx) => ({
        key: p.name,
        label: `由「${p.name}」熟成${existing.length === 0 && idx === 0 ? '（預設）' : ''}`,
        kind: 'spoilage',
        detail: `${p.source || '自然放置'} → ${p.spoilTime ?? '?'} 秒轉化`,
        parentItem: p,
      }));
      result.set(targetName, [...existing, ...spoilOptions]);
    }
  });

  return result;
}

/** 依 sourceOverrides 解析中間配方，無覆寫時回傳第一個（預設） */
export function resolveIntermediateRecipe(
  itemName: string,
  intermediateRecipes: readonly IntermediateRecipe[],
  sourceOverrides?: Record<string, string>
): IntermediateRecipe | undefined {
  const candidates = intermediateRecipes.filter(r => r.name === itemName);
  if (candidates.length === 0) return undefined;
  if (candidates.length === 1) return candidates[0];
  const desired = sourceOverrides?.[itemName];
  if (desired) {
    const matched = candidates.find(r => intermediateVariantKey(r) === desired);
    if (matched) return matched;
  }
  return candidates[0];
}

/**
 * 針對單一道終端料理，展開整條依賴樹（含中間配方與反向腐壞鏈），
 * 回傳該料理實際會用到的多來源項目清單。
 */
export function getDishMultiSources(
  dishName: string,
  recipes: readonly Recipe[],
  intermediateRecipes: readonly IntermediateRecipe[],
  items: readonly Item[],
  activeOverrides?: Record<string, string>
): Array<{ itemName: string; options: SourceOption[]; defaultKey: string }> {
  const dish = recipes.find(r => r.name === dishName);
  if (!dish) return [];

  const multiMap = getMultiSourceMap(intermediateRecipes, items);
  if (multiMap.size === 0) return [];

  const mergedOverrides = { ...(dish.sourceOverrides || {}), ...(activeOverrides || {}) };
  const found: Array<{ itemName: string; options: SourceOption[]; defaultKey: string }> = [];
  const seenFound = new Set<string>();
  const visited = new Set<string>();
  const queue: string[] = [];

  (dish.inputs || []).forEach(inp => {
    if (!isNonMaterialInput(inp.name) && inp.count > 0) queue.push(inp.name);
  });
  if (dish.fluidType && !isNoneOrEnvFluid(dish.fluidType)) {
    queue.push(dish.fluidType);
  }

  while (queue.length > 0) {
    const name = queue.shift()!;
    if (visited.has(name)) continue;
    visited.add(name);

    const options = multiMap.get(name);
    if (options && options.length > 1 && !seenFound.has(name)) {
      seenFound.add(name);
      found.push({
        itemName: name,
        options,
        defaultKey: options[0].key,
      });
    }

    // 1. 檢查中間配方（依當前選定版本往下追，或若為多來源則兩者原料都納入可展開探索）
    const chosenInter = resolveIntermediateRecipe(name, intermediateRecipes, mergedOverrides);
    if (chosenInter) {
      (chosenInter.inputs || []).forEach(inp => {
        if (!isNonMaterialInput(inp.name) && inp.count > 0) queue.push(inp.name);
      });
      if (chosenInter.fluidType && !isNoneOrEnvFluid(chosenInter.fluidType)) {
        queue.push(chosenInter.fluidType);
      }
      continue;
    }

    // 2. 反向腐壞／熟成鏈追溯
    const spoilParents = items.filter(it => it.isPerishable && it.spoilProduct === name);
    if (spoilParents.length > 0) {
      const overrideKey = mergedOverrides[name];
      const chosenParent = (overrideKey && spoilParents.find(p => p.name === overrideKey)) || spoilParents[0];
      if (chosenParent) {
        queue.push(chosenParent.name);
      }
    }
  }

  return found;
}
