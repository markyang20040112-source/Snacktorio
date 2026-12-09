import { Recipe, IntermediateRecipe, Item, Machine, CalculatorProcess } from '../../types';
import { PROCESS_ACTION_VERBS } from '../actionVerbs';
import { isNonMaterialInput, isNoneOrEnvFluid, rawSourceMachine, buildFluidNameSet, isFluidName } from '../catalog';
import { ceilEps } from '../math';
import { resolveIntermediateRecipe } from '../sourceOptions';
import { isTerrainOrPlant } from './processIdentity';
import { planFluidDistribution, FluidConsumerGroup, FluidSplitResult } from './fluidSplit';

export interface AgingStep {
  from: string;
  to: string;
  seconds: number;
}

export interface AgingChainInfo {
  rawSourceItem: string;
  targetItem: string;
  totalSeconds: number;
  steps: AgingStep[];
}

export interface FluidSplitSummary {
  fluidName: string;
  supplierMachine: string;
  splitResult: FluidSplitResult;
}

export interface UnifiedRecipeTreeResult {
  processes: CalculatorProcess[];
  agingChains: AgingChainInfo[];
  fluidSplitNotes: FluidSplitSummary[];
}

function getProcessVerbPrefix(machine: string, rName: string): string {
  if (PROCESS_ACTION_VERBS.test(rName) || rName.startsWith('煮熟的')) return '';
  switch (machine) {
    case '物質操縱機': return '重構';
    case '採掘機': return '開採';
    case '收割機': return '採收';
    case '混合機': return '混合';
    case '烤箱': return '烘烤';
    case '發酵罐': return '發酵';
    case '油炸鍋': return '炸';
    case '研磨機': return '研磨';
    case '擠出機': return '擠出';
    case '煮鍋': return '水煮';
    case '攪拌機': return '攪拌';
    case '注入機': return '';
    default: return '';
  }
}

/** 建立「目標熟成產物 -> 可產出此物之腐壞前置食材陣列」索引 */
function buildSpoilParentsMap(items: readonly Item[]): Map<string, Item[]> {
  const map = new Map<string, Item[]>();
  for (const it of items) {
    if (it.isPerishable && it.spoilProduct) {
      const list = map.get(it.spoilProduct) || [];
      list.push(it);
      map.set(it.spoilProduct, list);
    }
  }
  return map;
}

/**
 * 沿著 items.json 的腐壞/熟成鏈逆向回溯，直到找到有中間配方或原始採集的起始食材。
 */
function traceSpoilageChain(
  targetItem: string,
  spoilParents: Map<string, Item[]>,
  intermediateRecipes: readonly IntermediateRecipe[],
  mergedOverrides: Record<string, string>
): AgingChainInfo | null {
  if (resolveIntermediateRecipe(targetItem, intermediateRecipes, mergedOverrides)) return null;
  if (!spoilParents.has(targetItem)) return null;

  let curr = targetItem;
  const steps: AgingStep[] = [];
  const visited = new Set<string>([curr]);
  let totalSeconds = 0;

  while (!resolveIntermediateRecipe(curr, intermediateRecipes, mergedOverrides) && spoilParents.has(curr)) {
    const parents = spoilParents.get(curr)!;
    const overrideKey = mergedOverrides[curr];
    const chosen = (overrideKey && parents.find(p => p.name === overrideKey)) || parents[0];
    if (!chosen || visited.has(chosen.name)) break;
    visited.add(chosen.name);
    const sec = Number(chosen.spoilTime) || 0;
    steps.unshift({ from: chosen.name, to: curr, seconds: sec });
    totalSeconds += sec;
    curr = chosen.name;
  }

  if (steps.length === 0) return null;
  return { rawSourceItem: curr, targetItem, totalSeconds, steps };
}

/**
 * 統一配方樹展開引擎（Phase 6B 核心）：
 * 1. 支援 Q-Data-1 替代配方選擇（sourceOverrides）。
 * 2. 支援 Q-Data-2 自然放置腐壞／熟成鏈自動回溯（做法 A：只列實際機台，回傳 agingChains 供緩衝提示與藍圖使用）。
 * 3. 支援 Q-Data-3 連續流體平分檢驗（夠用不拆專線；不足時自動分組拆專線並附註合流台數）。
 */
export function buildUnifiedRecipeTree(
  dishName: string,
  recipes: readonly Recipe[],
  intermediateRecipes: readonly IntermediateRecipe[],
  items: readonly Item[],
  machines: readonly Machine[],
  sourceOverrides?: Record<string, string>,
  targetRate = 0.2
): UnifiedRecipeTreeResult {
  const dishRec = recipes.find(r => r.name === dishName);
  if (!dishRec) return { processes: [], agingChains: [], fluidSplitNotes: [] };

  const mergedOverrides = { ...(dishRec.sourceOverrides || {}), ...(sourceOverrides || {}) };
  const machMap = new Map(machines.map(m => [m.name, m]));
  const itemMap = new Map(items.map(i => [i.name, i]));
  const fluidNames = buildFluidNameSet([...recipes], [...intermediateRecipes]);
  const spoilParents = buildSpoilParentsMap(items);

  const outCnt = dishRec.outputCount || 1;
  const cycle = dishRec.cycleTime || 5;
  const chefBaseRate = outCnt / cycle;
  const chefMach = machMap.get('自動廚師機');
  const chefInputs = (dishRec.inputs || [])
    .filter(i => !isNonMaterialInput(i.name) && i.count > 0)
    .map(i => ({ name: i.name, count: i.count, isFluid: false }));
  if (dishRec.fluidType && dishRec.fluidType !== '無') {
    chefInputs.push({ name: dishRec.fluidType, count: dishRec.fluidRate || 1, isFluid: true });
  }

  const processes: CalculatorProcess[] = [];
  let order = 1;

  processes.push({
    dish: dishName,
    processName: '終端組裝',
    machine: '自動廚師機',
    baseRate: chefBaseRate,
    power: chefMach?.power || 0,
    goblins: chefMach?.goblins || 1,
    order: order++,
    outputItem: dishName,
    outputIsFluid: false,
    explicitInputs: chefInputs,
  });

  // 追蹤下游對各非環境流體的消費需求，供 Q-Data-3 流體平分檢驗
  interface RawFluidDemand {
    consumerLabel: string;
    consumerMachine: string;
    consumerBaseRate: number; // dishes/s per consumer machine
    fluidPerDish: number;     // fluid units per dish drawn by this consumer
  }
  const fluidConsumersMap = new Map<string, RawFluidDemand[]>();
  const addFluidConsumer = (fluidName: string, entry: RawFluidDemand) => {
    const list = fluidConsumersMap.get(fluidName) || [];
    const existing = list.find(
      x => x.consumerLabel === entry.consumerLabel && x.consumerMachine === entry.consumerMachine
    );
    if (existing) existing.fluidPerDish += entry.fluidPerDish;
    else list.push(entry);
    fluidConsumersMap.set(fluidName, list);
  };

  const queue: { name: string; reqPerDish: number; path: string[] }[] = [];
  (dishRec.inputs || []).forEach(inp => {
    if (!isNonMaterialInput(inp.name) && inp.count > 0) {
      queue.push({ name: inp.name, reqPerDish: inp.count / outCnt, path: [dishName] });
    }
  });

  if (dishRec.fluidType && !isNoneOrEnvFluid(dishRec.fluidType)) {
    const fRate = dishRec.fluidRate || 1;
    const reqFluid = (fRate * cycle) / outCnt;
    addFluidConsumer(dishRec.fluidType, {
      consumerLabel: '終端組裝',
      consumerMachine: dishRec.machine || '自動廚師機',
      consumerBaseRate: chefBaseRate,
      fluidPerDish: reqFluid,
    });
    queue.push({ name: dishRec.fluidType, reqPerDish: reqFluid, path: [dishName] });
  }

  interface InterNodeData {
    recipe: IntermediateRecipe;
    countPerDish: number;
  }
  const interMap = new Map<string, InterNodeData>();
  const rawMap = new Map<string, { machine: string; countPerDish: number }>();
  const agingMap = new Map<string, AgingChainInfo>();

  while (queue.length > 0) {
    const { name, reqPerDish, path } = queue.shift()!;
    if (isNonMaterialInput(name)) continue;

    const inter = resolveIntermediateRecipe(name, intermediateRecipes, mergedOverrides);
    if (inter) {
      const ikey = `${inter.name}::${inter.variant || inter.machine}`;

      // 原位轉化機制（注入機固定 1 台置於環境池，不隨抽液量倍增）
      if (inter.machine === '注入機') {
        if (!interMap.has(ikey)) {
          interMap.set(ikey, { recipe: inter, countPerDish: 1 });
          const newPath = [...path, inter.name];
          (inter.inputs || []).forEach(inp => {
            if (!isNonMaterialInput(inp.name) && inp.count > 0) {
              queue.push({ name: inp.name, reqPerDish: inp.count, path: newPath });
            }
          });
        }
        continue;
      }

      if (!interMap.has(ikey)) {
        interMap.set(ikey, { recipe: inter, countPerDish: 0 });
      }
      interMap.get(ikey)!.countPerDish += reqPerDish;

      if (path.includes(inter.name)) continue;

      const iOut = inter.outputCount || 1;
      const iCycle = inter.cycleTime || 5;
      const cycles = reqPerDish / iOut;
      const newPath = [...path, inter.name];

      (inter.inputs || []).forEach(inp => {
        if (!isNonMaterialInput(inp.name) && inp.count > 0) {
          queue.push({ name: inp.name, reqPerDish: inp.count * cycles, path: newPath });
        }
      });
      if (inter.fluidType && !isNoneOrEnvFluid(inter.fluidType)) {
        const fRate = inter.fluidRate || 1;
        const fluidReq = fRate * iCycle * cycles;
        addFluidConsumer(inter.fluidType, {
          consumerLabel: getProcessVerbPrefix(inter.machine, inter.name) + inter.name,
          consumerMachine: inter.machine,
          consumerBaseRate: (iOut / iCycle) / (interMap.get(ikey)!.countPerDish || reqPerDish),
          fluidPerDish: fluidReq,
        });
        queue.push({ name: inter.fluidType, reqPerDish: fluidReq, path: newPath });
      }
      continue;
    }

    // 2. 放置熟成／腐壞鏈回溯（如 酸奶油 ← 蟑螂奶油、硬質奶酪 ← 軟質奶酪）
    const aging = traceSpoilageChain(name, spoilParents, intermediateRecipes, mergedOverrides);
    if (aging) {
      agingMap.set(`${aging.rawSourceItem}->${aging.targetItem}`, aging);
      queue.push({ name: aging.rawSourceItem, reqPerDish, path: [...path, name] });
      continue;
    }

    // 3. 基礎原料與地圖採集
    if (isTerrainOrPlant(name)) continue;

    const it = itemMap.get(name);
    const harvestMach = rawSourceMachine(it);
    if (!rawMap.has(name)) {
      rawMap.set(name, { machine: harvestMach, countPerDish: 0 });
    }
    rawMap.get(name)!.countPerDish += reqPerDish;
  }

  // 重新正規化每個消費者的單台 baseRate（因為菱形依賴可能先累加了一部分 countPerDish）
  interMap.forEach(data => {
    const r = data.recipe;
    const totalReq = data.countPerDish;
    const rOut = r.outputCount || 1;
    const rCycle = r.cycleTime || 5;
    const trueBaseRate = totalReq > 0 ? (rOut / rCycle) / totalReq : (rOut / rCycle);
    const pname = getProcessVerbPrefix(r.machine, r.name) + r.name;
    if (r.fluidType && !isNoneOrEnvFluid(r.fluidType)) {
      const list = fluidConsumersMap.get(r.fluidType);
      const entry = list?.find(x => x.consumerLabel === pname && x.consumerMachine === r.machine);
      if (entry) entry.consumerBaseRate = trueBaseRate;
    }
  });

  // 計算 Q-Data-3 非環境流體之平分／專線拆分建議
  const fluidSplitNotes: FluidSplitSummary[] = [];
  fluidConsumersMap.forEach((rawConsumers, fluidName) => {
    if (rawConsumers.length < 2) return;
    const supplierInter = Array.from(interMap.values()).find(d => d.recipe.name === fluidName)?.recipe;
    if (!supplierInter || supplierInter.machine === '注入機') return;
    const supplierRate = (supplierInter.outputCount || 5) / (supplierInter.cycleTime || 5);

    const groups: FluidConsumerGroup[] = rawConsumers.map(c => {
      const machCount = Math.max(1, ceilEps(targetRate / (c.consumerBaseRate || 0.2)));
      const totalFlowAtTarget = c.fluidPerDish * targetRate;
      return {
        label: c.consumerLabel,
        machine: c.consumerMachine,
        count: machCount,
        perMachineDemand: totalFlowAtTarget / machCount,
      };
    });

    const splitResult = planFluidDistribution(groups, supplierRate);
    fluidSplitNotes.push({
      fluidName,
      supplierMachine: supplierInter.machine,
      splitResult,
    });
  });

  interMap.forEach(data => {
    const r = data.recipe;
    const totalReq = data.countPerDish;
    const rOut = r.outputCount || 1;
    const rCycle = r.cycleTime || 5;
    const baseRate = r.machine === '注入機'
      ? (rOut / rCycle)
      : (totalReq > 0 ? (rOut / rCycle) / totalReq : (rOut / rCycle));
    const mInfo = machMap.get(r.machine);
    const pname = getProcessVerbPrefix(r.machine, r.name) + r.name;
    const outputIsFluid = r.machine === '注入機' || isFluidName(r.name, fluidNames, [...items]);
    const explicitInputs = (r.inputs || [])
      .filter(i => Boolean(i.name) && i.name !== '無' && i.name !== '無(空載)' && i.count > 0)
      .map(i => ({ name: i.name, count: i.count, isFluid: false }));
    if (r.machine !== '注入機' && r.fluidType && r.fluidType !== '無') {
      explicitInputs.push({ name: r.fluidType, count: r.fluidRate || 1, isFluid: true });
    }

    // 依 Q-Data-3 平分檢驗調整供給台數：合流夠用則不拆行；需要額外供給或拆專線時精確反映實需供給率
    const splitSummary = fluidSplitNotes.find(n => n.fluidName === r.name);
    if (splitSummary && targetRate > 0) {
      const supplierRate = (rOut / rCycle) || 1.0;
      if (splitSummary.splitResult.mode === 'split') {
        for (const line of splitSummary.splitResult.lines) {
          const sliceMachines = line.consumers.reduce((s, c) => s + c.count, 0);
          const maxDemand = Math.max(...line.consumers.map(c => c.perMachineDemand));
          const eqFlowPerDish = (sliceMachines * maxDemand) / targetRate;
          const lineBaseRate = eqFlowPerDish > 0 ? supplierRate / eqFlowPerDish : baseRate;
          processes.push({
            dish: dishName,
            processName: `${pname}(${line.label})`,
            machine: r.machine,
            baseRate: lineBaseRate,
            power: mInfo?.power || 0,
            goblins: mInfo?.goblins || 1,
            order: order++,
            outputItem: r.name,
            outputIsFluid,
            recipeVariant: r.variant ?? null,
            explicitInputs,
            splitTargetLabels: line.consumers.map(c => c.label),
            splitNote: splitSummary.splitResult.note,
          });
        }
        return;
      }
      const singleLine = splitSummary.splitResult.lines[0];
      if (singleLine) {
        const sliceMachines = singleLine.consumers.reduce((s, c) => s + c.count, 0);
        const maxDemand = Math.max(...singleLine.consumers.map(c => c.perMachineDemand));
        const eqFlowPerDish = (sliceMachines * maxDemand) / targetRate;
        const eqBaseRate = eqFlowPerDish > 0 ? supplierRate / eqFlowPerDish : baseRate;
        processes.push({
          dish: dishName,
          processName: pname,
          machine: r.machine,
          baseRate: Math.min(baseRate, eqBaseRate),
          power: mInfo?.power || 0,
          goblins: mInfo?.goblins || 1,
          order: order++,
          outputItem: r.name,
          outputIsFluid,
          recipeVariant: r.variant ?? null,
          explicitInputs,
        });
        return;
      }
    }

    processes.push({
      dish: dishName,
      processName: pname,
      machine: r.machine,
      baseRate,
      power: mInfo?.power || 0,
      goblins: mInfo?.goblins || 1,
      order: order++,
      outputItem: r.name,
      outputIsFluid,
      recipeVariant: r.variant ?? null,
      explicitInputs,
    });
  });

  rawMap.forEach((data, rkey) => {
    const totalReq = data.countPerDish;
    const mach = data.machine;
    const mInfo = machMap.get(mach);
    const stdRate = mInfo?.outputRate && mInfo.outputRate > 0 ? mInfo.outputRate : 0.2;
    const prefix = getProcessVerbPrefix(mach, rkey);
    const baseRate = totalReq > 0 ? stdRate / totalReq : stdRate;
    const explicitInputs = mach === '物質操縱機'
      ? [
          { name: '重構底料', count: 1, isFluid: false },
          ...(mInfo?.fluidType ? [{ name: mInfo.fluidType, count: mInfo.fluidRate || 1, isFluid: true }] : []),
        ]
      : [];

    processes.push({
      dish: dishName,
      processName: prefix + rkey,
      machine: mach,
      baseRate,
      power: mInfo?.power || 0,
      goblins: mInfo?.goblins || 1,
      order: order++,
      outputItem: rkey,
      outputIsFluid: false,
      explicitInputs,
    });
  });

  return {
    processes,
    agingChains: Array.from(agingMap.values()),
    fluidSplitNotes,
  };
}

/** 相容既有單料理回傳介面 */
export function generateProcessesFromRecipe(
  dishName: string,
  recipes: Recipe[],
  intermediateRecipes: IntermediateRecipe[],
  items: Item[],
  machines: Machine[],
  sourceOverrides?: Record<string, string>
): CalculatorProcess[] {
  return buildUnifiedRecipeTree(dishName, recipes, intermediateRecipes, items, machines, sourceOverrides).processes;
}
