import { ProcessNode, Recipe, IntermediateRecipe } from '../../types';
import { ENV_FLUIDS } from '../catalog';
import { getProcessInputItems, getProcessOutputItem } from './processIdentity';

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

/**
 * 純資料驅動之料理四象限流體需量結算（不依賴舊 calculatorDb.materials）：
 * 1. 調配醬汁 (攪拌機 1:1 專線)
 * 2. 原位轉化抽取池 (注入機轉化後專屬泵機)
 * 3. 外採環境流體 (水 / 油 / 虛空) 與雙階供液節點 K = N(1.0) + ceil(N(0.5)/2)
 */
export function computeDishFluidDemands(
  dishName: string,
  _targetRate: number,
  processNodes: ProcessNode[],
  recipes: Recipe[],
  intermediateRecipes: IntermediateRecipe[]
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
  const injProcess = processNodes.find(p => p.machine === '注入機' || p.processName.includes('注入'));
  const hasInjector = Boolean(injProcess);

  const allItemsSet = new Set<string>();
  recipes.forEach(r => {
    allItemsSet.add(r.name);
    (r.inputs || []).forEach(inp => { if (inp.name) allItemsSet.add(inp.name); });
    if (r.fluidType) allItemsSet.add(r.fluidType);
  });
  intermediateRecipes.forEach(r => {
    allItemsSet.add(r.name);
    (r.inputs || []).forEach(inp => { if (inp.name) allItemsSet.add(inp.name); });
    if (r.fluidType) allItemsSet.add(r.fluidType);
  });

  const transFluidName = injProcess
    ? (injProcess.outputItem || getProcessOutputItem(injProcess, dishName, intermediateRecipes, allItemsSet).name)
    : '衍生流體';
  const injProcessName = injProcess?.processName || '原位轉化抽取';

  // (C) 逐一結算各設備對「水 / 油 / 虛空 / 原位轉化流體」之理論流率與雙階供液節點 K
  let demandWaterBom = 0;
  let demandOilBom = 0;
  let baseVoid = 0;
  let waterFullNodes = 0;
  let waterHalfNodes = 0;
  let oilFullNodes = 0;
  let oilHalfNodes = 0;
  let transDemand = 0;

  for (const p of processNodes) {
    if (p.machine === '注入機') continue;

    const inputs = getProcessInputItems(p, dishName, processNodes, recipes, intermediateRecipes);
    for (const inp of inputs) {
      if (!inp.isFluid) continue;
      const rate = inp.count || (p.machine === '混合機' ? 0.5 : 1.0);
      const nodeExactFlow = p.countExact * rate;
      const isHalfTier = rate <= 0.55 || p.machine === '混合機';

      if (inp.name === '水') {
        demandWaterBom += nodeExactFlow;
        if (isHalfTier) waterHalfNodes += p.countRounded;
        else waterFullNodes += p.countRounded;
      } else if (inp.name === '油') {
        demandOilBom += nodeExactFlow;
        if (isHalfTier) oilHalfNodes += p.countRounded;
        else oilFullNodes += p.countRounded;
      } else if (inp.name === '虛空' && p.machine !== '物質操縱機') {
        // 物質操縱機虛空需求已由 processVoid 獨立加總，避免重複計算
        baseVoid += nodeExactFlow;
      } else if (hasInjector && inp.name === transFluidName && !ENV_FLUIDS.includes(inp.name)) {
        transDemand += p.countRounded * rate;
      }
    }
  }

  const demandWater = Math.max(demandWaterBom, waterFullNodes * 1.0 + Math.ceil(waterHalfNodes / 2.0));
  const demandOil = Math.max(demandOilBom, oilFullNodes * 1.0 + Math.ceil(oilHalfNodes / 2.0));
  if (hasInjector && transDemand <= 0) {
    transDemand = 1.0;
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
