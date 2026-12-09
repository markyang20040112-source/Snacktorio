import { ProcessNode, Item, Recipe, IntermediateRecipe } from '../../types';
import { dataService } from '../../services/dataService';
import { isNoneOrEnvFluid, hasScorchingAttr, findRemedyRecipe, getItemAttributes, hasItemAttribute } from '../catalog';
import { isTerrainOrPlant, resolveItem } from './processIdentity';
import type { AgingChainInfo } from './recipeTree';

export interface BiochemicalWarning {
  item: string;
  type: string;
  detail: string;
}

interface WarningRule {
  type: string;
  test: (it: Item, hasHotItem: boolean) => boolean;
  detail: (it: Item) => string;
}

const BIOCHEMICAL_RULES: WarningRule[] = [
  {
    type: '氣味刺鼻',
    test: (it) => hasItemAttribute(it, '氣味刺鼻'),
    detail: () => '散發強烈氣味，輸送需維持獨立封閉路徑，避免污染鄰近工序。',
  },
  {
    type: '食物中毒',
    test: (it) => hasItemAttribute(it, '中毒'),
    detail: () => '生食具有中毒屬性，出餐前必須經由剝皮/加熱等熟化製程處理。',
  },
  {
    type: '過敏原防護',
    test: (it) => hasItemAttribute(it, '過敏原') || hasItemAttribute(it, '堅果'),
    detail: () => '含有高致敏物質（如堅果類），必須設置專屬獨立專線，禁止與一般原料共用分流通道。',
  },
  {
    type: '遇熱凝固',
    test: (it, hasHotItem) => hasItemAttribute(it, '遇熱凝固') && hasHotItem,
    detail: () => '遇熱或辛辣物質會凝固堵管，因本料理產線包含熾熱原料，傳送與儲存管線必須與熱源徹底實體隔離！',
  },
  {
    type: '時效腐壞',
    test: (it) => Boolean(it.isPerishable && it.spoilTime),
    detail: (it) => `在傳送帶上停留超過 ${it.spoilTime} 秒將變質為【${it.spoilProduct || '廢物'}】！注意機內暫存不跳計時。`,
  },
];

export function buildBiochemicalWarnings(
  dishName: string,
  processNodes: ProcessNode[],
  items: Item[],
  recipes: Recipe[],
  intermediateRecipes: IntermediateRecipe[],
  agingChains: readonly AgingChainInfo[] = []
): BiochemicalWarning[] {
  const biochemicalWarnings: BiochemicalWarning[] = [];
  const itemMap = new Map<string, Item>(items.map(it => [it.name, it]));
  const interMap = new Map<string, IntermediateRecipe>(intermediateRecipes.map(r => [r.name, r]));
  const seenWarnings = new Set<string>();
  const candidateNames = new Set<string>();

  // 1. Candidate names from direct recipe inputs and fluid
  const recipe = recipes.find(r => r.name === dishName);
  if (recipe) {
    if (recipe.inputs) {
      recipe.inputs.forEach(inp => {
        if (inp.name && inp.name !== '無') candidateNames.add(inp.name);
      });
    }
    if (recipe.fluidType && !isNoneOrEnvFluid(recipe.fluidType)) {
      candidateNames.add(recipe.fluidType);
    }
  }

  // 2. Candidate names from process nodes & explicit/intermediate inputs
  processNodes.forEach(p => {
    if (p.processName && p.processName !== '終端組裝') {
      if (p.outputItem) candidateNames.add(p.outputItem);
      else candidateNames.add(p.processName);
      if (p.explicitInputs) {
        p.explicitInputs.forEach(inp => {
          if (inp.name && inp.name !== '無') candidateNames.add(inp.name);
        });
      } else {
        const inter = interMap.get(p.processName);
        if (inter && inter.inputs) {
          inter.inputs.forEach(inp => {
            if (inp.name && inp.name !== '無') candidateNames.add(inp.name);
          });
        }
      }
    }
  });
  agingChains.forEach(chain => {
    candidateNames.add(chain.rawSourceItem);
    candidateNames.add(chain.targetItem);
    chain.steps.forEach(s => {
      candidateNames.add(s.from);
      candidateNames.add(s.to);
    });
  });

  // Resolve items
  const candidateItems: Item[] = [];
  candidateNames.forEach(cand => {
    const it = resolveItem(cand, itemMap);
    if (!it || isTerrainOrPlant(it.name)) return;
    candidateItems.push(it);
  });

  // 檢測產線是否包含熾熱屬性物品（排除中和與中和配餐本身）
  const isHotAttrs = (it: Item) => {
    const joined = getItemAttributes(it).join(' ');
    return hasScorchingAttr(joined) && !joined.includes('中和');
  };
  const remedyName = findRemedyRecipe(recipes)?.name;

  const dishItem = itemMap.get(dishName);
  const hasHotItem = candidateItems.some(it => isHotAttrs(it) && !(remedyName && it.name.includes(remedyName))) ||
    Boolean(dishItem && isHotAttrs(dishItem)) ||
    Boolean(recipe?.notes && hasScorchingAttr(recipe.notes) && !recipe.notes.includes('中和'));

  candidateItems.forEach(it => {
    for (const rule of BIOCHEMICAL_RULES) {
      if (rule.test(it, hasHotItem)) {
        const key = `${it.name}-${rule.type}`;
        if (!seenWarnings.has(key)) {
          seenWarnings.add(key);
          biochemicalWarnings.push({
            item: it.name,
            type: rule.type,
            detail: rule.detail(it),
          });
        }
      }
    }
  });

  // Sort warnings in BIOCHEMICAL_RULES declaration order, then zh-Hant item name
  const orderMap = new Map<string, number>(BIOCHEMICAL_RULES.map((r, idx) => [r.type, idx]));
  biochemicalWarnings.sort((a, b) =>
    (orderMap.get(a.type) ?? 99) - (orderMap.get(b.type) ?? 99) ||
    a.item.localeCompare(b.item, 'zh-Hant')
  );

  // Q-Data-2c 做法 A：於生化／發酵警示區呈現自然放置熟成所需的傳送帶格數緩衝提示
  for (const chain of agingChains) {
    if (chain.totalSeconds <= 0) continue;
    const key = `aging-${chain.rawSourceItem}-${chain.targetItem}`;
    if (seenWarnings.has(key)) continue;
    seenWarnings.add(key);
    biochemicalWarnings.push({
      item: chain.targetItem,
      type: '發酵熟成緩衝',
      detail: `由【${chain.rawSourceItem}】在傳送帶上自然放置熟成 ${chain.totalSeconds} 秒（需預留至少 ${chain.totalSeconds} 格傳送帶緩衝；機內暫存不跳計時）。`,
    });
  }

  return biochemicalWarnings;
}

export function isScorchingDish(
  dishName: string,
  items?: Item[],
  recipes?: Recipe[]
): boolean {
  const currentItems = items && items.length > 0 ? items : dataService.getItems();
  const currentRecipes = recipes && recipes.length > 0 ? recipes : dataService.getRecipes();

  const remedyName = findRemedyRecipe(currentRecipes)?.name;
  if (!dishName || (remedyName && dishName === remedyName)) return false;

  // 1. Strictly check the finished dish item itself (DO NOT check intermediate ingredients)
  const item = currentItems.find(i => i.name === dishName);
  if (item && item.attributes && hasScorchingAttr(item.attributes)) {
    return true;
  }

  // 2. Check recipe notes if explicitly noted as scorching dish
  const recipe = currentRecipes.find(r => r.name === dishName);
  if (recipe && recipe.notes && hasScorchingAttr(recipe.notes)) {
    return true;
  }

  return false;
}
