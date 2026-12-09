import { Recipe, ProcessNode, FeederStrategy, DownstreamTarget, IntermediateRecipe, CalculationResult, Item, ConsolidatedProcessRecord, Machine } from '../types';
import { calculateSingleDish, settlePlantInfrastructure, isScorchingDish, getProcessRealSurplusRate, sortProcessesDownstreamToUpstream, computeIntegerRatio } from './solver';
import { planFluidDistribution } from './solver/fluidSplit';
import { matchParallelByproductFeeders, isBaseConsumerProcess } from './solver/byproductMatching';
import { dataService } from '../services/dataService';
import { formatFractionOrDecimal, gcdArray, ceilEps } from './math';

/**
 * 產線平衡計算機（單道速查 / 多料理並聯）純運算層。
 * 自 ParallelPlanner.tsx 抽離，元件只負責狀態與呈現；本檔無任何 React 依賴，可直接單元測試。
 */

export interface PlannedDish {
  id: string;
  dishName: string;
  rateMin: number; // dishes/min (e.g. 12 份/分 = 0.2 份/秒)
  isAutoAdded?: boolean;
  sourceOverrides?: Record<string, string>;
}

type PowerMode = 'regular' | 'overclock';
export type DishResult = PlannedDish & { calc: CalculationResult | null };

function consolidatePlan(
  individualResults: DishResult[],
  effectivePlannedList: PlannedDish[],
  powerMode: PowerMode,
  feederStrategy: FeederStrategy,
  intermediateRecipes: IntermediateRecipe[],
  items: Item[] = dataService.getItems(),
  machines: Machine[] = dataService.getMachines()
) {
  // 建立專線工序規範化映射：若同機台、同基礎工序名且流向同一下游設備，則將無專線標籤之工序映射至專線名稱
  const dedicatedNameMap = new Map<string, string>();
  individualResults.forEach(item => {
    if (!item.calc) return;
    item.calc.processes.forEach((p: ProcessNode) => {
      if (p.processName.includes('(') && p.processName.includes(')') && (p.downstreamTargets?.length ?? 0) === 1) {
        const baseName = p.processName.replace(/\(.*?\)/, '').trim();
        const targetMach = (p.downstreamTargets?.[0] as any)?.machine || (p.downstreamTargets?.[0] as any)?.targets?.[0]?.machine;
        if (targetMach) {
          dedicatedNameMap.set(`${p.machine}\u0000${baseName}\u0000${targetMach}`, p.processName);
        }
      }
    });
  });

  // 偵測同一個基礎工序是否實際出現多個不同變體，僅在衝突時附加版本後綴避免不同配方誤合併
  const variantsPerBase = new Map<string, Set<string>>();
  individualResults.forEach(item => {
    if (!item.calc) return;
    item.calc.processes.forEach((p: ProcessNode) => {
      if (!p.recipeVariant) return;
      const baseName = p.processName.replace(/\(.*?\)/, '').trim();
      const targetMach = (p.downstreamTargets?.[0] as any)?.machine || (p.downstreamTargets?.[0] as any)?.targets?.[0]?.machine;
      const mappedKey = (p.downstreamTargets?.length ?? 0) === 1 && targetMach
        ? dedicatedNameMap.get(`${p.machine}\u0000${baseName}\u0000${targetMach}`)
        : undefined;
      const baseProcName = mappedKey || p.processName;
      const set = variantsPerBase.get(baseProcName) || new Set<string>();
      set.add(p.recipeVariant);
      variantsPerBase.set(baseProcName, set);
    });
  });

  const processMap = new Map<string, ConsolidatedProcessRecord>();

  individualResults.forEach(item => {
    if (!item.calc) return;

    // 1. Regular process nodes
    item.calc.processes.forEach((p: ProcessNode) => {
      const baseName = p.processName.replace(/\(.*?\)/, '').trim();
      const targetMach = (p.downstreamTargets?.[0] as any)?.machine || (p.downstreamTargets?.[0] as any)?.targets?.[0]?.machine;
      const mappedKey = (p.downstreamTargets?.length ?? 0) === 1 && targetMach
        ? dedicatedNameMap.get(`${p.machine}\u0000${baseName}\u0000${targetMach}`)
        : undefined;
      const baseProcName = mappedKey || p.processName;
      const hasVariantConflict = Boolean(p.recipeVariant && (variantsPerBase.get(baseProcName)?.size ?? 0) > 1);
      const variantTag = hasVariantConflict ? `（${p.recipeVariant}）` : '';
      const procKey = `${baseProcName}${variantTag}`;

      if (!processMap.has(procKey)) {
        processMap.set(procKey, {
          processName: procKey,
          machine: p.machine,
          baseRate: p.baseRate || 0.2,
          baseRateDisplay: p.baseRateDisplay || (p.baseRate ? formatFractionOrDecimal(p.baseRate) : '0.20/s'),
          integerRatio: p.integerRatio || 1,
          dishDemands: [],
          totalDemandRate: 0,
          independentSum: 0,
          parallelRounded: 0,
          savedCount: 0,
          powerPerUnit: p.countRounded > 0 ? p.power / p.countRounded : 0,
          goblinsPerUnit: p.countRounded > 0 ? p.goblins / p.countRounded : 0,
          topologies: [],
          downstreamTargets: [],
          feederRoles: [],
          outputItem: p.outputItem,
          outputIsFluid: p.outputIsFluid,
          recipeVariant: p.recipeVariant,
          explicitInputs: p.explicitInputs,
        });
      }
      const record = processMap.get(procKey)!;
      record.dishDemands.push({
        dishName: item.dishName,
        demand: p.demandRate,
        countRounded: p.countRounded,
        feederRole: p.feederRole,
        feederNote: p.feederNote
      });
      record.totalDemandRate += p.demandRate;
      record.independentSum += p.countRounded;

      if (p.topology) {
        record.topologies.push({ dishName: item.dishName, text: p.topology });
      }
      if (p.downstreamTargets && p.downstreamTargets.length > 0) {
        record.downstreamTargets.push({
          dishName: item.dishName,
          targets: p.downstreamTargets.map(t => ({ ...t }))
        });
      }
      if (p.feederRole && p.feederNote) {
        record.feederRoles.push({
          dishName: item.dishName,
          role: p.feederRole,
          note: p.feederNote
        });
      }
    });
  });

  // 2. Base Feeder Harvester for matter manipulators & base consumers
  const dishesWithManipulators = individualResults.filter(
    item => item.calc && (item.calc.baseFeeders.grossRequired > 0 || item.calc.baseFeeders.count > 0)
  );

  if (dishesWithManipulators.length > 0) {
    const allConsumers = Array.from(new Set(
      dishesWithManipulators.flatMap(d => d.calc?.baseFeeders.consumerMachines || [d.calc?.baseFeeders.consumerMachine || '物質操縱機'])
    ));
    const primaryConsumer = allConsumers.length === 1 ? allConsumers[0] : (allConsumers.length > 1 ? allConsumers.join('、') : '物質操縱機');

    const feederKey = '底料作物採集 (收割機 底料專供)';

    // Identify merged base consumer processes in the factory
    const baseConsumerProcesses = Array.from(processMap.values()).filter(p => isBaseConsumerProcess(p, intermediateRecipes));

    // True merged gross requirement across the whole factory
    const mergedGrossBaseFeeders = baseConsumerProcesses.length > 0
      ? baseConsumerProcesses.reduce((sum, p) => sum + ceilEps(p.totalDemandRate), 0)
      : dishesWithManipulators.reduce((sum, d) => sum + d.calc!.baseFeeders.grossRequired, 0);

    const independentGrossSum = dishesWithManipulators.reduce((sum, d) => sum + d.calc!.baseFeeders.grossRequired, 0);

    const feederRecord: ConsolidatedProcessRecord = {
      processName: feederKey,
      machine: '收割機 (底料專供)',
      baseRate: 0.2,
      baseRateDisplay: '0.20/s',
      integerRatio: 1,
      dishDemands: [],
      totalDemandRate: mergedGrossBaseFeeders,
      independentSum: independentGrossSum,
      parallelRounded: mergedGrossBaseFeeders,
      savedCount: Math.max(0, independentGrossSum - mergedGrossBaseFeeders),
      powerPerUnit: 1.0,
      goblinsPerUnit: 1.0,
      topologies: [{ dishName: '全廠', text: `1:1 防堵專線直供${primaryConsumer}` }],
      downstreamTargets: [],
      feederRoles: [],
      isBaseFeeder: true,
      baseFeederSummary: {
        grossRequired: mergedGrossBaseFeeders,
        offsetCount: 0,
        finalCount: mergedGrossBaseFeeders,
        offsetDetails: [],
        consumerMachine: primaryConsumer
      }
    };

    dishesWithManipulators.forEach(item => {
      const bf = item.calc!.baseFeeders;
      feederRecord.dishDemands.push({
        dishName: item.dishName,
        demand: bf.count,
        countRounded: bf.count,
        isOffset: bf.offsetCount > 0,
        offsetCount: bf.offsetCount,
        offsetSource: bf.offsetSource
      });
    });

    processMap.set(feederKey, feederRecord);
  }

  // 注入機環境設施原料整併法則：全廠環境池恆為 1 台注入機，其原料消耗量全廠恆為 1 台 (0.2/s)
  Array.from(processMap.values()).forEach(record => {
    if (record.machine === '注入機') {
      const injRecipe = intermediateRecipes.find(r => r.machine === record.machine && (r.name === record.processName || record.processName.includes(r.name)));
      if (injRecipe && injRecipe.inputs) {
        for (const inp of injRecipe.inputs) {
          if (!inp.name || inp.name === '無' || inp.count <= 0) continue;
          const supplierProc = Array.from(processMap.values()).find(p =>
            p.processName.includes(inp.name) || p.processName === inp.name
          );
          if (supplierProc) {
            let injTargetTotalRate = 0;
            let keptTarget: DownstreamTarget | null = null;
            supplierProc.downstreamTargets.forEach(dt => {
              dt.targets = dt.targets.filter(t => {
                if (t.processName === record.processName) {
                  injTargetTotalRate += (t.flowRate || 0.2);
                  if (!keptTarget) {
                    keptTarget = t;
                    t.flowRate = 0.2;
                    return true;
                  }
                  return false;
                }
                return true;
              });
            });

            const excessRate = Math.max(0, injTargetTotalRate - 0.2);
            if (excessRate > 0) {
              const excessMachines = excessRate / 0.2;
              supplierProc.totalDemandRate = Math.max(0, supplierProc.totalDemandRate - excessMachines);
            }
          }
        }
      }
    }
  });

  const list = Array.from(processMap.values()).map(record => {
    // 注入機環境設施並聯整併法則：全廠共用同一片轉化池，並聯時整併為 1 台環境轉化機，節省其餘重複台數
    const parallelRounded = record.machine === '注入機' ? 1 : ceilEps(record.totalDemandRate);
    const savedCount = record.independentSum - parallelRounded;
    return {
      ...record,
      parallelRounded,
      savedCount
    };
  });

  // 跨料理共用流體產線平分擴容檢核（Q-Data-3）：確保各下游機台平分實得流率 >= 各自需求
  if (effectivePlannedList.length > 1) {
    const dishChefCountMap = new Map<string, number>();
    individualResults.forEach(item => {
      const chefProc = item.calc?.processes.find(p => p.machine === '自動廚師機');
      dishChefCountMap.set(item.dishName, Math.max(1, chefProc?.countRounded || 1));
    });
    const listByName = new Map(list.map(r => [r.processName, r]));

    list.forEach(record => {
      if (!record.outputIsFluid || record.machine === '注入機' || record.isBaseFeeder) return;
      const supplierRate = record.baseRate || 1.0;
      const consumerAgg = new Map<string, { processName: string; machine: string; count: number; totalFlow: number }>();

      record.downstreamTargets.forEach(dt => {
        dt.targets.forEach(t => {
          if (t.isByproduct) return;
          const isChef = t.processName === '終端組裝' || t.machine === '自動廚師機';
          const key = isChef ? `終端組裝::${dt.dishName}` : t.processName;
          const existing = consumerAgg.get(key);
          const flow = t.flowRate ?? supplierRate;
          if (existing) {
            existing.totalFlow += flow;
          } else {
            const targetRec = listByName.get(t.processName) || list.find(r => r.processName.startsWith(`${t.processName}（`));
            const count = isChef
              ? (dishChefCountMap.get(dt.dishName) || 1)
              : Math.max(1, targetRec?.parallelRounded || ceilEps(flow / supplierRate));
            consumerAgg.set(key, {
              processName: t.processName,
              machine: t.machine,
              count,
              totalFlow: flow
            });
          }
        });
      });

      const groups = Array.from(consumerAgg.values())
        .filter(g => g.count > 0 && g.totalFlow > 0)
        .map(g => ({
          label: g.processName,
          machine: g.machine,
          count: g.count,
          perMachineDemand: Math.min(supplierRate, g.totalFlow / g.count)
        }));

      if (groups.reduce((s, g) => s + g.count, 0) > 1) {
        const splitResult = planFluidDistribution(groups, supplierRate);
        if (splitResult.totalSuppliers > record.parallelRounded) {
          record.parallelRounded = splitResult.totalSuppliers;
          record.savedCount = record.independentSum - record.parallelRounded;
          record.splitNote = splitResult.note;
        }
      }
    });
  }

  // Re-normalize cross-dish downstream distribution ratios for multi-dish shared processes
  if (effectivePlannedList.length > 1) {
    list.forEach(record => {
      if (record.isBaseFeeder || record.machine === '自動廚師機' || !record.downstreamTargets || record.downstreamTargets.length <= 1) return;

      // Flatten all regular (non-byproduct) targets across all dishes
      const regularTargets: DownstreamTarget[] = [];
      record.downstreamTargets.forEach(dt => {
        dt.targets.forEach(t => {
          if (!t.isByproduct) regularTargets.push(t);
        });
      });

      if (regularTargets.length > 1) {
        const flowRates = regularTargets.map(t => t.flowRate !== undefined ? t.flowRate : t.ratio);
        if (regularTargets.some(t => t.flowRate !== undefined)) {
          const intRatios = computeIntegerRatio(flowRates);
          regularTargets.forEach((t, idx) => {
            t.ratio = intRatios[idx];
          });
        }
      }
    });
  }

  // 3. Physical Surplus Flow Offsetting in Parallel (when feederStrategy === 'recycle')
  if (feederStrategy === 'recycle') {
    const feederRow = list.find(r => r.isBaseFeeder);
    if (feederRow && feederRow.baseFeederSummary && feederRow.parallelRounded > 0) {
      const bfSummary = feederRow.baseFeederSummary;

      // If single dish mode, inherit the detailed offset from single dish solver directly
      if (effectivePlannedList.length === 1 && individualResults[0]?.calc?.baseFeeders) {
        const singleBf = individualResults[0].calc.baseFeeders;
        bfSummary.offsetCount = singleBf.offsetCount;
        feederRow.parallelRounded = singleBf.count;
        feederRow.totalDemandRate = singleBf.count;
        bfSummary.finalCount = singleBf.count;
        if (singleBf.offsetSource) {
          bfSummary.offsetDetails = [singleBf.offsetSource];
        }
      } else {
        matchParallelByproductFeeders(
          list,
          feederRow,
          intermediateRecipes,
          items,
          getProcessRealSurplusRate
        );
      }
    }
  }

  const totalIndependent = list.reduce((acc, r) => acc + r.independentSum, 0);
  const totalParallel = list.reduce((acc, r) => acc + r.parallelRounded, 0);
  const totalSavedMachines = totalIndependent - totalParallel;
  const totalMainPower = list.reduce((acc, r) => acc + r.parallelRounded * r.powerPerUnit, 0);
  const totalMainGoblins = list.reduce((acc, r) => acc + r.parallelRounded * r.goblinsPerUnit, 0);

  const isSingleDish = effectivePlannedList.length === 1;
  if (isSingleDish) {
    const counts = list.map(r => r.parallelRounded);
    const g = gcdArray(counts);
    list.forEach(r => {
      r.integerRatio = g > 0 ? r.parallelRounded / g : r.parallelRounded;
    });
  }

  // Consolidated Plant-Wide Fluids System
  let totalWaterDemand = 0;
  let totalOilDemand = 0;
  let totalProcessVoid = 0;
  const allTransformations: { name: string; fluid: string; demand: number }[] = [];
  const allSauces: { name: string; rate: number; dedicatedPipes: number; dishName: string }[] = [];

  individualResults.forEach(item => {
    if (!item.calc) return;
    totalWaterDemand += item.calc.fluids.water.demand;
    totalOilDemand += item.calc.fluids.oil.demand;
    item.calc.fluids.transformations.forEach(t => {
      const existing = allTransformations.find(x => x.fluid === t.fluid);
      if (existing) {
        existing.demand = existing.demand + t.demand;
      } else {
        allTransformations.push({
          name: t.name,
          fluid: t.fluid,
          demand: t.demand
        });
      }
    });
    item.calc.fluids.sauces.forEach(s => {
      allSauces.push({
        name: s.name,
        rate: s.rate,
        dedicatedPipes: s.dedicatedPipes,
        dishName: item.dishName
      });
    });
  });

  // 全廠製程虛空需量：由整併後實際物質操縱機台數動態結算 (每台 1.0 fl/s)；保留完整精確值傳給基建結算
  totalProcessVoid = list
    .filter(p => p.machine === '物質操縱機' && !p.isBaseFeeder)
    .reduce((sum, p) => sum + p.parallelRounded, 0) * 1.0;

  // 全廠基建結算（與單料理求解共用 settlePlantInfrastructure；totalMainPower 已含底料收割機）
  const infra = settlePlantInfrastructure({
    powerMode,
    waterDemand: totalWaterDemand,
    oilDemand: totalOilDemand,
    processVoid: totalProcessVoid,
    transformations: allTransformations,
    mainPower: totalMainPower,
    machines
  });

  const baseFeederRow = list.find(r => r.isBaseFeeder);
  const totalBaseFeederPower = baseFeederRow ? baseFeederRow.parallelRounded * 1.0 : 0;
  const totalPureMainPower = list.filter(r => !r.isBaseFeeder).reduce((acc, r) => acc + r.parallelRounded * r.powerPerUnit, 0);

  return {
    processes: sortProcessesDownstreamToUpstream(list),
    isSingleDish,
    totalIndependent,
    totalParallel,
    totalSavedMachines,
    totalMainPower,
    totalPureMainPower,
    totalBaseFeederPower,
    baseFeederSummary: baseFeederRow?.baseFeederSummary,
    totalMainGoblins,
    plantWater: infra.water,
    plantOil: infra.oil,
    plantVoid: infra.voidInfo,
    sizedTransformations: infra.transformations,
    allSauces,
    hasVoidFacility: infra.hasVoidFacility,
    totalPlantRegularPumps: infra.totalRegularPumps,
    totalPlantOverclockPumps: infra.totalOverclockPumps,
    totalPlantSludgeManipulators: infra.totalSludgeManipulators,
    totalPlantPumpPower: infra.totalPumpManipulatorPower,
    furnaces: infra.furnaces,
    coalMiners: infra.coalMiners,
    genSludgeManipulators: infra.genSludgeManipulators,
    coalRate: infra.coalRate,
    grossPower: infra.grossPower,
    netPower: infra.netPower,
    surplusPower: infra.surplusPower,
    totalPlantPowerLoad: infra.totalLoad,
    totalPlantGoblins: totalMainGoblins + infra.furnaces * 1 + infra.coalMiners * 1 + infra.totalPumpManipulatorPower
  };
}

export type ConsolidatedPlan = ReturnType<typeof consolidatePlan>;

/** 完整並聯規劃管線：熾熱配餐 → 單料理求解 → 生化警示彙整 → 跨料理去重合併與全廠基建結算。 */
export function runParallelPlan(
  plannedList: PlannedDish[],
  powerMode: PowerMode,
  feederStrategy: FeederStrategy,
  recipes: Recipe[]
) {
  const items = dataService.getItems();
  const intermediateRecipes = dataService.getIntermediateRecipes();
  const machines = dataService.getMachines();

  // 1. Identify all scorching dishes from user's planned list
  const scorchingDishes = plannedList.filter(p => isScorchingDish(p.dishName, items, recipes));

  // 2. Sum target rates of all scorching dishes
  const totalScorchingRateMin = scorchingDishes.reduce((sum, p) => sum + (p.rateMin || 0), 0);

  // 3. Construct effective planned list (auto-pair 胃復慘)
  let effectivePlannedList: PlannedDish[] = plannedList;
  if (totalScorchingRateMin > 0) {
    const hasPepto = plannedList.some(p => p.dishName === '胃復慘');
    effectivePlannedList = hasPepto
      ? plannedList.map(p => (p.dishName === '胃復慘' ? { ...p, rateMin: Math.max(p.rateMin, totalScorchingRateMin) } : p))
      : [...plannedList, { id: '__auto_pepto__', dishName: '胃復慘', rateMin: totalScorchingRateMin, isAutoAdded: true }];
  }

  // 4. Individual calculation results (rate converted to dishes/s for solver)
  const individualResults: DishResult[] = effectivePlannedList.map(p => ({
    ...p,
    calc: calculateSingleDish(p.dishName, p.rateMin / 60, powerMode, feederStrategy, p.sourceOverrides)
  }));

  // 5. Combined biochemical warnings across all parallel dishes (deduplicated)
  const seen = new Set<string>();
  const combinedBiochemicalWarnings: { item: string; type: string; detail: string }[] = [];
  individualResults.forEach(r => {
    r.calc?.biochemicalWarnings?.forEach(w => {
      const key = `${w.item}-${w.type}`;
      if (!seen.has(key)) {
        seen.add(key);
        combinedBiochemicalWarnings.push(w);
      }
    });
  });

  const consolidated = consolidatePlan(individualResults, effectivePlannedList, powerMode, feederStrategy, intermediateRecipes, items, machines);

  return { scorchingDishes, totalScorchingRateMin, effectivePlannedList, individualResults, combinedBiochemicalWarnings, consolidated };
}
