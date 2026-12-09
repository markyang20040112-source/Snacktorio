import { ProcessNode, IntermediateRecipe, Recipe, Item } from '../../types';
import { PROCESS_ACTION_VERBS, ITEM_ACTION_PREFIX } from '../actionVerbs';
import { isGenericBaseName } from '../catalog';

const COOKED_GROUPS = [
  ['煮熟的千層麵皮', '千層麵皮', '千層麵'],
  ['煮熟的義大利麵', '義大利麵'],
  ['煮熟的通心粉', '通心粉'],
  ['炸薯條', '薯條'],
  ['炸多林多滋', '多林多滋', '玉米片'],
  ['軟質奶酪', '中等熟成奶酪', '硬質奶酪'],
  ['蟑螂黃油', '黃油'],
  ['蟑螂奶油', '奶油', '酸奶油'],
  ['香豆蔻', '豆肉蔻'],
  ['蛇蛋', '臭蛇蛋'],
  ['麵包麵團', '發酵麵團', '麵團']
];

const ACTION_VERBS = PROCESS_ACTION_VERBS;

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

export function matchMaterial(prodItem: { name: string; isFluid: boolean }, reqItem: { name: string; isFluid: boolean }): boolean {
  if (prodItem.isFluid !== reqItem.isFluid) return false;
  const pNorm = prodItem.name;
  const rNorm = reqItem.name;
  if (pNorm === rNorm) return true;

  if ((pNorm === '·椒' || pNorm === '辣椒') && (rNorm === '·椒' || rNorm === '辣椒')) {
    return true;
  }

  // 泛用底料配對：任意物品 / 重構底料 / 底料 / 底料專供 互通
  if (isGenericBaseName(pNorm) && isGenericBaseName(rNorm)) {
    return true;
  }

  // 生熟嚴格隔離：生料（如生通心粉、生千層麵、生史萊姆肉丸）絕不可直供需熟料之設備（自動廚師機），必須經由熱加工烹飪設備（煮鍋、油炸鍋等）
  const pRaw = isRawItem(pNorm);
  const rRaw = isRawItem(rNorm);
  if (pRaw !== rRaw) {
    return false;
  }

  for (const group of COOKED_GROUPS) {
    const inProd = group.includes(pNorm);
    const inReq = group.includes(rNorm);
    if (inProd && inReq) return true;
  }

  // Adaptive base name fallback for arbitrary future user recipes
  const pBase = getBaseItemName(pNorm);
  const rBase = getBaseItemName(rNorm);
  if (pBase && rBase && pBase === rBase) return true;

  return false;
}

export function getProcessOutputItem(
  p: ProcessNode,
  dishName: string,
  intermediateRecipes: IntermediateRecipe[],
  allItems: Set<string>
): { name: string; isFluid: boolean } {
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
  const stripped = baseClean.replace(ACTION_VERBS, '').trim();

  if (p.machine === '煮鍋') {
    const cookedName = '煮熟的' + stripped;
    if (allItems.has(cookedName)) return { name: cookedName, isFluid: false };
    if (allItems.has(cookedName + '皮')) return { name: cookedName + '皮', isFluid: false };
    const found = intermediateRecipes.find(r => r.machine === '煮鍋' && (r.name.includes(stripped) || stripped.includes(r.name)));
    if (found) return { name: found.name, isFluid: false };
  }

  if (p.machine === '擠出機') {
    const cleanP = stripped.replace('皮', '');
    const rawName = '生' + cleanP;
    if (allItems.has(rawName)) return { name: rawName, isFluid: false };
    if (p.processName.includes('鷹身女妖')) return { name: '生鷹身女妖肉', isFluid: false };
    const found = intermediateRecipes.find(r => r.machine === '擠出機' && (r.name.includes(cleanP) || cleanP.includes(r.name)));
    if (found) return { name: found.name, isFluid: false };
    return { name: rawName, isFluid: false };
  }

  if (p.machine === '研磨機') {
    if (p.processName.includes('史萊姆')) return { name: '史萊姆肉餡', isFluid: false };
    if (p.processName.includes('骨粉')) return { name: '骨粉', isFluid: false };
    if (p.processName.includes('麵包糠')) return { name: '麵包糠', isFluid: false };
    if (p.processName.includes('粉塵')) return { name: '粉塵', isFluid: false };
    if (p.processName.includes('芝士碎')) return { name: '芝士碎', isFluid: false };
  }

  if (p.machine === '混合機') {
    if (p.processName.includes('義大利麵團') || (p.processName.includes('麵團') && !p.processName.includes('麵包'))) {
      return { name: '義大利麵團', isFluid: false };
    }
    if (p.processName.includes('麵包麵團')) return { name: '麵包麵團', isFluid: false };
    if (p.processName.includes('塔瑪茄泥')) return { name: '塔瑪茄泥', isFluid: false };
    if (p.processName.includes('黃油')) return { name: '蟑螂黃油', isFluid: false };
    if (p.processName.includes('奶油')) return { name: '蟑螂奶油', isFluid: false };
    if (p.processName.includes('蒜泥蛋醬')) return { name: '蒜泥蛋醬', isFluid: false };
  }

  if (p.machine === '烤箱') {
    if (p.processName.includes('麵包')) return { name: '麵包', isFluid: false };
  }

  if (p.machine === '發酵罐') {
    if (p.processName.includes('奶酪')) return { name: '軟質奶酪', isFluid: false };
  }

  if (p.machine === '油炸鍋') {
    if (p.processName.includes('多林多滋')) return { name: '多林多滋', isFluid: false };
    if (p.processName.includes('薯條')) return { name: '薯條', isFluid: false };
  }

  let inter = intermediateRecipes.find(r => (r.name === stripped || r.name === p.processName || r.name === baseClean) && r.machine === p.machine);
  if (!inter) {
    inter = intermediateRecipes.find(r => r.machine === p.machine && (p.processName.endsWith(r.name) || baseClean.endsWith(r.name)));
  }
  if (!inter) {
    inter = intermediateRecipes.find(r => r.name === stripped || r.name === p.processName || r.name === baseClean);
  }
  if (!inter) {
    inter = intermediateRecipes.find(r => p.processName.endsWith(r.name) || baseClean.endsWith(r.name));
  }
  if (inter) return { name: inter.name, isFluid: false };

  // Fallback: check if processName ends with any known item name (e.g. 未知動詞+物品名)
  const sortedItems = Array.from(allItems).sort((a, b) => b.length - a.length);
  const matchedItem = sortedItems.find(iName => p.processName.endsWith(iName) || baseClean.endsWith(iName));
  if (matchedItem) return { name: matchedItem, isFluid: false };

  return { name: stripped, isFluid: false };
}

export function getProcessInputItems(
  p: ProcessNode,
  dishName: string,
  dishProcesses: ProcessNode[],
  recipes: Recipe[],
  intermediateRecipes: IntermediateRecipe[]
): { name: string; count: number; isFluid: boolean }[] {
  if (p.machine === '自動廚師機') {
    const dishRecipe = recipes.find(r => r.name === dishName);
    if (!dishRecipe) return [];
    const inputs = (dishRecipe.inputs || []).filter(i => i.name && i.name !== '無').map(i => ({ name: i.name, count: i.count, isFluid: false }));
    if (dishRecipe.fluidType && dishRecipe.fluidType !== '無') {
      inputs.push({ name: dishRecipe.fluidType, count: dishRecipe.fluidRate || 1, isFluid: true });
    }
    return inputs;
  }

  if (p.machine === '收割機' || p.machine === '採掘機') return [];
  if (p.machine === '物質操縱機') return [{ name: '重構底料', count: 1, isFluid: false }];

  const stripped = p.processName.replace(ACTION_VERBS, '').trim();
  const cleanP = stripped.replace('皮', '');

  if (p.processName.includes('麵糊')) {
    const dishList = (p as any).dishDemands?.length ? (p as any).dishDemands.map((d: any) => d.dishName) : [dishName];
    const hasSnake = dishProcesses.some(dp => dp.processName.includes('蛇蛋') && (!(dp as any).dishDemands?.length || (dp as any).dishDemands.some((dem: any) => dishList.includes(dem.dishName))));
    return [{ name: '骨粉', count: 1, isFluid: false }, { name: hasSnake ? '蛇蛋' : '蜘蛛蛋', count: 1, isFluid: false }];
  }

  let candidates = intermediateRecipes.filter(r =>
    r.name === p.processName || r.name === stripped || r.name === cleanP ||
    r.name.includes(cleanP) || cleanP.includes(r.name)
  );

  if (candidates.some(c => c.machine === p.machine)) {
    candidates = candidates.filter(c => c.machine === p.machine);
  } else if (p.machine === '攪拌機') {
    // Keep sauce candidates even if categorized under 混合機
  } else {
    candidates = [];
  }

  let best: IntermediateRecipe | null = null;
  if (candidates.length === 1) {
    best = candidates[0];
  } else if (candidates.length > 1) {
    let bestScore = -1;
    for (const c of candidates) {
      let score = c.machine === p.machine ? 10 : 0;
      const inps = (c.inputs || []).filter(i => i.name && i.name !== '無');
      inps.forEach(inp => {
        if (dishProcesses.some(dp => dp.processName.includes(inp.name) || inp.name.includes(dp.processName))) score += 5;
      });
      if (score > bestScore) {
        bestScore = score;
        best = c;
      }
    }
  }

  if (best) {
    const inputs = (best.inputs || []).filter(i => i.name && i.name !== '無').map(i => ({ name: i.name, count: i.count, isFluid: false }));
    if (best.fluidType && best.fluidType !== '無') {
      inputs.push({ name: best.fluidType, count: best.fluidRate || 1, isFluid: true });
    }
    return inputs;
  }

  // Fallbacks
  if (p.machine === '煮鍋') {
    return [{ name: '生' + cleanP, count: 1, isFluid: false }, { name: '水', count: 1, isFluid: true }];
  }
  if (p.machine === '油炸鍋') {
    if (p.processName.includes('薯條')) return [{ name: '生薯條', count: 1, isFluid: false }, { name: '油', count: 1, isFluid: true }];
    if (p.processName.includes('多林多滋')) return [{ name: '生多林多滋', count: 1, isFluid: false }, { name: '油', count: 1, isFluid: true }];
  }
  if (p.machine === '擠出機') {
    if (p.processName.includes('鷹身女妖')) return [{ name: '鷹身女妖翅膀', count: 1, isFluid: false }];
    if (p.processName.includes('薯條')) return [{ name: '土豆', count: 1, isFluid: false }, { name: '鹽', count: 1, isFluid: false }];
    return [{ name: '義大利麵團', count: 1, isFluid: false }];
  }
  if (p.machine === '研磨機') {
    if (p.processName.includes('史萊姆')) return [{ name: '綠色史萊姆', count: 1, isFluid: false }];
    if (p.processName.includes('粉塵')) return [{ name: '粉塵底料', count: 1, isFluid: false }];
    if (p.processName.includes('芝士碎')) return [{ name: '軟質奶酪', count: 1, isFluid: false }];
  }
  if (p.machine === '烤箱') {
    return [{ name: '麵包麵團', count: 1, isFluid: false }];
  }

  return [];
}

export function normalizeProcessOrItemName(name: string): string {
  if (!name) return '';
  let cleaned = name.replace(/[\(（][^\)）]*[\)）]/g, '').trim();
  cleaned = cleaned.replace(ITEM_ACTION_PREFIX, '').trim();
  if (cleaned === '史萊姆') return '綠色史萊姆';
  if (cleaned === '鷹身女妖肉') return '生鷹身女妖肉';
  if (cleaned === '麵團') return '麵包麵團';
  if (cleaned === '千層麵皮') return '生千層麵';
  return cleaned;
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
