import { dataService } from '../../services/dataService';
import {
  CalculationResult,
  ProcessNode,
  Item,
  FeederStrategy,
  Recipe,
  IntermediateRecipe,
  FluidTierInfo
} from '../../types';
import { parseFractionOrNumber, formatFractionOrDecimal, gcdArray, ceilEps } from '../math';
import { isBasePlaceholder, machineSpec } from '../catalog';
import { settlePlantInfrastructure } from './plantInfrastructure';
import { matchByproductFeeders } from './byproductMatching';
import { getProcessOutputItem, getProcessInputItems } from './processIdentity';
import { generateProcessesFromRecipe } from './recipeTree';
import { getProcessRealSurplusRate } from './capacity';
import { assignProcessTiers, sortProcessesDownstreamToUpstream, wireDownstreamTopology } from './topology';
import { computeDishFluidDemands } from './fluidBom';
import { buildBiochemicalWarnings } from './biochemicalRules';

export { settlePlantInfrastructure, sizeAutonomousPump, sizeVoidPump } from './plantInfrastructure';
export { computeIntegerRatio } from '../math';
export { matchMaterial, getProcessOutputItem, getProcessInputItems } from './processIdentity';
export { getProcessItemOutputRate, getProcessRealSurplusRate } from './capacity';
export { sortProcessesDownstreamToUpstream } from './topology';
export { isScorchingDish } from './biochemicalRules';

interface SolverAssembleParams {
  dishName: string;
  targetRate: number;
  powerMode: 'regular' | 'overclock';
  processNodes: ProcessNode[];
  baseFeeders: CalculationResult['baseFeeders'];
  sauces: { name: string; rate: number; dedicatedPipes: number }[];
  transformations: ({ name: string; fluid: string; demand: number } & FluidTierInfo)[];
  waterInfo: FluidTierInfo;
  oilInfo: FluidTierInfo;
  voidInfo: CalculationResult['fluids']['voidFluid'];
  totalRegularPumps: number;
  totalOverclockPumps: number;
  totalSludgeManipulators: number;
  totalPumpManipulatorPower: number;
  mainEquipmentPower: number;
  coalMinerPower: number;
  totalLoad: number;
  furnaces: number;
  coalMiners: number;
  genSludgeManipulators: number;
  coalRate: number;
  grossPower: number;
  netPower: number;
  surplusPower: number;
  items: Item[];
  recipes: Recipe[];
  intermediateRecipes: IntermediateRecipe[];
}

function assembleResult(params: SolverAssembleParams): CalculationResult {
  const {
    dishName, targetRate, powerMode, processNodes, baseFeeders,
    sauces, transformations, waterInfo, oilInfo, voidInfo,
    totalRegularPumps, totalOverclockPumps, totalSludgeManipulators, totalPumpManipulatorPower,
    mainEquipmentPower, coalMinerPower, totalLoad, furnaces, coalMiners,
    genSludgeManipulators, coalRate, grossPower, netPower, surplusPower,
    items, recipes, intermediateRecipes
  } = params;

  const totalMainMachines = processNodes.reduce((sum, p) => sum + p.countRounded, 0);
  const mainEquipmentGoblins = processNodes.reduce((sum, p) => sum + p.goblins, 0);

  // Total goblins matching Excel D13 = SUM(F17:F100) + D9 + D10 + D12 + B10
  const totalGoblins = mainEquipmentGoblins + baseFeeders.goblins + totalPumpManipulatorPower + furnaces * 1 + coalMiners * 1;
  const biochemicalWarnings = buildBiochemicalWarnings(dishName, processNodes, items, recipes, intermediateRecipes);

  return {
    dishName,
    targetRate,
    targetRateMin: Math.round(targetRate * 60),
    powerMode,
    feederStrategy: baseFeeders.strategy,
    processes: sortProcessesDownstreamToUpstream(processNodes),
    baseFeeders,
    fluids: {
      sauces,
      transformations,
      water: waterInfo,
      oil: oilInfo,
      voidFluid: voidInfo,
      totals: {
        regularPumps: totalRegularPumps,
        overclockPumps: totalOverclockPumps,
        sludgeManipulators: totalSludgeManipulators,
        totalPower: totalPumpManipulatorPower,
        totalGoblins: totalPumpManipulatorPower
      }
    },
    powerGrid: {
      mainEquipmentPower,
      pumpManipulatorPower: totalPumpManipulatorPower,
      baseFeederPower: baseFeeders.power,
      coalMinerPower,
      totalLoad,
      furnaces,
      coalMiners,
      generatorSludgeManipulators: genSludgeManipulators,
      coalRate,
      grossPower,
      netPower,
      surplusPower
    },
    goblinsBreakdown: {
      mainEquipment: mainEquipmentGoblins,
      baseFeeders: baseFeeders.goblins,
      pumpsAndManipulators: totalPumpManipulatorPower,
      furnaces,
      coalMiners,
      total: totalGoblins
    },
    totalMachineCount: totalMainMachines + baseFeeders.count,
    biochemicalWarnings
  };
}

export function calculateSingleDish(
  dishName: string,
  targetRate: number, // dishes/s (e.g. 0.2)
  powerMode: 'regular' | 'overclock' = 'regular',
  feederStrategy: FeederStrategy = 'dedicated',
  sourceOverrides?: Record<string, string>
): CalculationResult | null {
  const calcDb = dataService.getCalculatorDb();
  const machines = dataService.getMachines();
  const items = dataService.getItems();
  const recipes = dataService.getRecipes();
  const intermediateRecipes = dataService.getIntermediateRecipes();

  // 1. Get processes for this dish
  let processesRaw = calcDb.processes.filter(p => p.dish === dishName);
  if (processesRaw.length === 0) {
    const r = recipes.find(rec => rec.name === dishName);
    if (!r) return null;
    processesRaw = generateProcessesFromRecipe(dishName, recipes, intermediateRecipes, items, machines, sourceOverrides);
  }

  const machineMap = new Map(machines.map(m => [m.name, m]));
  const processNodes: ProcessNode[] = [];

  for (const p of processesRaw) {
    const mach = machineMap.get(p.machine);
    const powerPerUnit = mach ? mach.power : p.power;
    const goblinsPerUnit = mach ? mach.goblins : p.goblins;
    let baseRateNum = parseFractionOrNumber(p.baseRate);
    let customRateScaled = false;
    if ((p.machine === '採掘機' || p.machine === '收割機') && mach?.outputRate && mach.outputRate > 0 && Math.abs(mach.outputRate - 0.2) > 1e-9) {
      baseRateNum = baseRateNum * (mach.outputRate / 0.2);
      customRateScaled = true;
    }

    const demandRate = baseRateNum > 0 ? targetRate / baseRateNum : 0;
    const countExact = demandRate;
    const countRounded = ceilEps(demandRate);

    const warnings: string[] = [];
    if (p.machine === '混合機') {
      warnings.push('流體消耗特殊值：固定 0.5 fl/s (4秒2fl)');
    }
    if (p.machine === '攪拌機') {
      warnings.push('1:1 獨立專線直供（多台嚴禁合流為單管）');
    }
    if (p.machine === '注入機') {
      warnings.push('環境原位轉化：於水池/油池原位轉化，需專屬泵機抽取');
    }
    if (p.machine === '物質操縱機') {
      warnings.push('異界重構：每台需 1.0 fl/s 虛空 ＋ 1 台底料收割機');
    }
    const matchingInter = intermediateRecipes.find(r => r.name === p.processName);
    if (p.machine !== '物質操縱機' && matchingInter && matchingInter.inputs?.some(inp => isBasePlaceholder(inp.name))) {
      warnings.push('泛用底料供給：每台需 1 台底料收割機直供任意原料');
    }

    processNodes.push({
      processName: p.processName,
      machine: p.machine,
      baseRate: baseRateNum,
      baseRateDisplay: customRateScaled ? formatFractionOrDecimal(baseRateNum) : formatFractionOrDecimal(baseRateNum, p.baseRate),
      demandRate,
      countExact,
      countRounded,
      power: countRounded * powerPerUnit,
      goblins: countRounded * goblinsPerUnit,
      integerRatio: 1,
      fluidRate: mach?.fluidRate || 0,
      fluidType: mach?.fluidType || '無',
      topology: '',
      warnings
    });
  }

  // 2. Integer Ratios (GCD) and Dynamic Downstream Routing Topology
  const counts = processNodes.map(p => p.countRounded);
  const commonGcd = gcdArray(counts);
  processNodes.forEach(p => {
    p.integerRatio = commonGcd > 0 ? p.countRounded / commonGcd : p.countRounded;
  });

  const allItemsSet = new Set<string>();
  items.forEach(i => allItemsSet.add(i.name));
  recipes.forEach(r => {
    allItemsSet.add(r.name);
    (r.inputs || []).forEach(inp => { if (inp.name && inp.name !== '無') allItemsSet.add(inp.name); });
    if (r.fluidType && r.fluidType !== '無') allItemsSet.add(r.fluidType);
  });
  intermediateRecipes.forEach(r => {
    allItemsSet.add(r.name);
    (r.inputs || []).forEach(inp => { if (inp.name && inp.name !== '無') allItemsSet.add(inp.name); });
    if (r.fluidType && r.fluidType !== '無') allItemsSet.add(r.fluidType);
  });

  // Map each process node to its output product and input requirements
  const nodeContexts = processNodes.map(p => ({
    node: p,
    output: getProcessOutputItem(p, dishName, intermediateRecipes, allItemsSet),
    inputs: getProcessInputItems(p, dishName, processNodes, recipes, intermediateRecipes)
  }));

  // Identify base consumer nodes (machines consuming 任意物品 / 重構底料, e.g. 物質操縱機, 烤箱等)
  const baseConsumerNodes = processNodes.filter(p => {
    if (p.machine === '物質操縱機') return true;
    const ctx = nodeContexts.find(nc => nc.node === p);
    if (ctx && ctx.inputs.some(inp => isBasePlaceholder(inp.name))) {
      return true;
    }
    const inter = intermediateRecipes.find(r => r.name === p.processName);
    if (inter && inter.inputs?.some(inp => isBasePlaceholder(inp.name))) {
      return true;
    }
    return false;
  });

  const baseConsumerCount = baseConsumerNodes.reduce((sum, p) => sum + p.countRounded, 0);
  const consumerMachines = Array.from(new Set(baseConsumerNodes.map(p => p.machine)));
  const primaryConsumerMachine = consumerMachines.length === 1 ? consumerMachines[0] : (consumerMachines.length > 1 ? consumerMachines.join('、') : '物質操縱機');

  wireDownstreamTopology(nodeContexts, primaryConsumerMachine, recipes, intermediateRecipes);

  // 先行計算拓撲層級 (tier)，以利底料起始啟動機依層級深度進行最優評選
  assignProcessTiers(processNodes);

  // 3. 泛用底料收割機 (Base Feeder Harvesters - 物質操縱機或任何需「任意物品/底料」之設備)
  const { offsetCount, offsetSource } = matchByproductFeeders(
    processNodes,
    baseConsumerNodes,
    baseConsumerCount,
    consumerMachines,
    feederStrategy,
    intermediateRecipes,
    items,
    getProcessRealSurplusRate
  );

  const harvesterSpec = machineSpec('收割機', machines);
  const finalFeederCount = Math.max(0, baseConsumerCount - offsetCount);
  const baseFeeders = {
    strategy: feederStrategy,
    grossRequired: baseConsumerCount,
    offsetCount,
    count: finalFeederCount,
    offsetSource: offsetSource || undefined,
    power: finalFeederCount * harvesterSpec.power,
    goblins: finalFeederCount * harvesterSpec.goblins,
    consumerMachine: primaryConsumerMachine,
    consumerMachines: consumerMachines.length > 0 ? consumerMachines : ['物質操縱機']
  };

  // 4. Fluids System (Four-Quadrant Dashboard Structure)
  const fluids = computeDishFluidDemands(
    dishName,
    targetRate,
    processNodes,
    recipes,
    intermediateRecipes,
    calcDb.materials
  );

  // 全廠基建結算（泵機階梯、虛空閉環、電網 2:1 / 2:1:1）— 與多料理並聯共用 settlePlantInfrastructure
  const matterManipulatorsCount = processNodes
    .filter(p => p.machine === '物質操縱機')
    .reduce((sum, p) => sum + p.countRounded, 0);
  const mainEquipmentPower = processNodes.reduce((sum, p) => sum + p.power, 0);

  const infra = settlePlantInfrastructure({
    powerMode,
    waterDemand: fluids.demandWater,
    oilDemand: fluids.demandOil,
    processVoid: matterManipulatorsCount * 1.0, // 每台物質操縱機 1.0 fl/s
    transformations: fluids.hasInjector && fluids.transDemand > 0
      ? [{ name: fluids.injProcessName, fluid: fluids.transFluidName, demand: fluids.transDemand }]
      : [],
    mainPower: mainEquipmentPower,
    feederPower: baseFeeders.power,
    forceVoidFacility: fluids.baseVoid > 0,
    machines
  });

  return assembleResult({
    dishName, targetRate, powerMode, processNodes, baseFeeders,
    sauces: fluids.sauces,
    transformations: infra.transformations,
    waterInfo: infra.water,
    oilInfo: infra.oil,
    voidInfo: infra.voidInfo,
    totalRegularPumps: infra.totalRegularPumps,
    totalOverclockPumps: infra.totalOverclockPumps,
    totalSludgeManipulators: infra.totalSludgeManipulators,
    totalPumpManipulatorPower: infra.totalPumpManipulatorPower,
    mainEquipmentPower,
    coalMinerPower: infra.coalMinerPower,
    totalLoad: infra.totalLoad,
    furnaces: infra.furnaces,
    coalMiners: infra.coalMiners,
    genSludgeManipulators: infra.genSludgeManipulators,
    coalRate: infra.coalRate,
    grossPower: infra.grossPower,
    netPower: infra.netPower,
    surplusPower: infra.surplusPower,
    items,
    recipes,
    intermediateRecipes
  });
}
