import { ProcessNode, Recipe, IntermediateRecipe, CalculatorMaterial } from '../../types';
import { parseFractionOrNumber } from '../math';

export interface DishFluidDemands {
  sauces: { name: string; rate: number; dedicatedPipes: number }[];
  hasInjector: boolean;
  demandWater: number;
  demandOil: number;
  baseVoid: number;
  transDemand: number;
  transFluidName: string;
  injProcessName: string;
}

export function computeDishFluidDemands(
  dishName: string,
  targetRate: number,
  processNodes: ProcessNode[],
  recipes: Recipe[],
  intermediateRecipes: IntermediateRecipe[],
  calcMaterials: CalculatorMaterial[]
): DishFluidDemands {
  // (A) Quadrant 2: 調配醬汁 (Sauces 1:1 dedicated pipes)
  const sauces: { name: string; rate: number; dedicatedPipes: number }[] = [];
  processNodes.filter(p => p.machine === '攪拌機').forEach(p => {
    sauces.push({
      name: p.processName,
      rate: p.countRounded * 1.0,
      dedicatedPipes: p.countRounded
    });
  });

  // (B) Quadrant 3: 轉化流體專屬抽取泵機 (In-situ Transformation Pumps)
  const hasInjector = processNodes.some(p => p.machine === '注入機' || p.processName.includes('注入'));

  // (C) Quadrant 4: 外採流體 (水、油、虛空)
  const materialsRaw = calcMaterials.filter(m => m.dish === dishName);
  let baseWater = 0;
  let baseOil = 0;
  let baseVoid = 0;

  if (materialsRaw.length > 0) {
    for (const m of materialsRaw) {
      if (m.type === '固體') continue;
      const amt = parseFractionOrNumber(m.amount);
      const matName = m.material.toLowerCase();
      if (matName.includes('水') || matName.includes('water')) baseWater += amt;
      else if (matName.includes('油') || matName.includes('oil')) baseOil += amt;
      else if (matName.includes('虛空') || matName.includes('void')) baseVoid += amt;
    }
  } else {
    // Dynamic derivation of fluid BOM for custom dishes
    const dishRecipe = recipes.find(r => r.name === dishName);
    if (dishRecipe) {
      if (dishRecipe.fluidType === '水') baseWater += (dishRecipe.fluidRate || 1.0);
      else if (dishRecipe.fluidType === '油') baseOil += (dishRecipe.fluidRate || 1.0);
      else if (dishRecipe.fluidType === '虛空') baseVoid += (dishRecipe.fluidRate || 1.0);

      processNodes.forEach(p => {
        if (p.machine === '自動廚師機') return;
        const inter = intermediateRecipes.find(r => r.machine === p.machine && (r.name === p.processName || p.processName.includes(r.name)));
        const fType = inter?.fluidType;
        if (p.machine === '煮鍋' && (!fType || fType === '水')) baseWater += 1.0;
        else if (p.machine === '油炸鍋' && (!fType || fType === '油')) baseOil += 1.0;
        else if (p.machine === '物質操縱機') baseVoid += 1.0;
        else if (p.machine === '混合機') {
          if (fType === '水') baseWater += (inter?.fluidRate || 0.5);
          else if (fType === '油') baseOil += (inter?.fluidRate || 0.5);
          else if (fType === '虛空') baseVoid += (inter?.fluidRate || 1.0);
        }
      });
    }
  }

  const dishRecipe = recipes.find(r => r.name === dishName);
  const chefBaseRate = 0.2 * (dishRecipe?.outputCount || 1);
  const rateFactor = targetRate / (chefBaseRate > 0 ? chefBaseRate : 0.2);
  const demandWaterRaw = baseWater * rateFactor;
  const demandOilRaw = baseOil * rateFactor;

  // Dual-Tier Node Engine fallback validation matching Excel N9 and N10:
  // Water: MAX(BOM, 煮鍋 + ⌈混合機/2⌉)
  // 排除使用非環境油/水（如炙烈紅油、致命莎莎醬、醋）的設備，杜絕重疊外採
  const cookersCount = processNodes.filter(p => p.machine === '煮鍋').reduce((sum, p) => sum + p.countRounded, 0);
  const fryersCount = processNodes.filter(p => {
    if (p.machine !== '油炸鍋') return false;
    const inter = intermediateRecipes.find(r => r.machine === p.machine && (r.name === p.processName || p.processName.includes(r.name)));
    return !inter?.fluidType || inter.fluidType === '油';
  }).reduce((sum, p) => sum + p.countRounded, 0);
  const waterMixers = processNodes.filter(p => p.machine === '混合機' && (p.processName.includes('麵包') || p.processName.includes('甘酒') || p.processName.includes('黃油'))).reduce((sum, p) => sum + p.countRounded, 0);
  const oilMixers = processNodes.filter(p => p.machine === '混合機' && p.processName.includes('玉米')).reduce((sum, p) => sum + p.countRounded, 0);

  const demandWater = Math.max(demandWaterRaw, cookersCount * 1.0 + Math.ceil(waterMixers / 2.0));
  const demandOil = Math.max(demandOilRaw, fryersCount * 1.0 + Math.ceil(oilMixers / 2.0));

  // In-situ transformation demand
  let transDemand = 0;
  let transFluidName = '衍生流體';
  let injProcessName = '原位轉化抽取';
  if (hasInjector) {
    const injProcess = processNodes.find(p => p.machine === '注入機' || p.processName.includes('注入'));
    transFluidName = injProcess ? injProcess.processName.replace('注入', '').replace('採收', '').trim() : '衍生流體';
    injProcessName = injProcess?.processName || '原位轉化抽取';

    // 動態結算所有直接或中間抽取此衍生流體（炙烈紅油、醋等）之設備流率總和
    let directDemand = 0;
    if (dishRecipe?.fluidType === transFluidName) {
      const cookerCount = processNodes.filter(p => p.machine === '自動廚師機').reduce((sum, p) => sum + p.countRounded, 0);
      directDemand += cookerCount * (dishRecipe.fluidRate || 1.0);
    }
    processNodes.forEach(p => {
      if (p.machine === '自動廚師機' || p.machine === '注入機') return;
      const inter = intermediateRecipes.find(r => r.name === p.processName || p.processName.includes(r.name));
      if (inter?.fluidType === transFluidName) {
        directDemand += p.countRounded * (inter.fluidRate || 1.0);
      }
    });

    transDemand = directDemand > 0 ? directDemand : 1.0;
  }

  return {
    sauces,
    hasInjector,
    demandWater,
    demandOil,
    baseVoid,
    transDemand,
    transFluidName,
    injProcessName
  };
}
