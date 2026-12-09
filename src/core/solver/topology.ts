import { ProcessNode, Recipe, IntermediateRecipe, DownstreamTarget } from '../../types';
import { computeIntegerRatio } from '../math';
import { ITEM_ACTION_PREFIX } from '../actionVerbs';
import { matchMaterial } from './processIdentity';

interface TierSortableProcess {
  processName: string;
  machine: string;
  isBaseFeeder?: boolean;
  downstreamTargets?: any[];
  tier?: number;
}

function computeProcessTierMap<T extends TierSortableProcess>(processes: T[]): Map<string, number> {
  const tierMap = new Map<string, number>();

  // 1. Identify Terminal / Outermost downstream nodes (Tier 0)
  processes.forEach(p => {
    if (
      p.machine === '自動廚師機' ||
      p.processName.includes('終端出餐') ||
      p.processName.includes('終端組裝')
    ) {
      tierMap.set(p.processName, 0);
    }
  });

  // Helper to extract downstream target names and machines
  const getDownstreamTargets = (p: T): { name: string; machine?: string }[] => {
    const list: { name: string; machine?: string }[] = [];
    if (!p.downstreamTargets) return list;

    p.downstreamTargets.forEach((item: any) => {
      if (item && item.targets && Array.isArray(item.targets)) {
        item.targets.forEach((t: any) => {
          if (t && t.processName) list.push({ name: t.processName, machine: t.machine });
        });
      } else if (item && item.processName) {
        list.push({ name: item.processName, machine: item.machine });
      }
    });
    return list;
  };

  // 2. Iterative relaxation to calculate topological distance to terminal (Tier 1, Tier 2, etc.)
  let changed = true;
  let iterations = 0;
  while (changed && iterations < processes.length + 5) {
    changed = false;
    iterations++;

    processes.forEach(p => {
      if (p.isBaseFeeder) return;
      const currentTier = tierMap.get(p.processName);
      const dsTargets = getDownstreamTargets(p);

      const reachableTiers: number[] = [];
      dsTargets.forEach(tgt => {
        processes.forEach(other => {
          if (other === p) return;
          const matches =
            other.processName === tgt.name ||
            (tgt.name !== '底料原料' && (other.processName.includes(tgt.name) || tgt.name.includes(other.processName))) ||
            (tgt.machine === '自動廚師機' && other.machine === '自動廚師機');

          if (matches) {
            const t = tierMap.get(other.processName);
            if (t !== undefined) {
              reachableTiers.push(t);
            }
          }
        });
      });

      if (reachableTiers.length > 0) {
        const maxT = Math.max(...reachableTiers);
        const calculatedTier = maxT + 1;
        if (currentTier === undefined || calculatedTier > currentTier) {
          tierMap.set(p.processName, calculatedTier);
          changed = true;
        }
      }
    });
  }

  // 3. Assign base feeders to highest tier (999) and fallback for unreached nodes
  processes.forEach(p => {
    if (p.isBaseFeeder) {
      tierMap.set(p.processName, 999);
    } else if (!tierMap.has(p.processName)) {
      if (p.machine === '採掘機' || p.machine === '收割機') {
        tierMap.set(p.processName, 80);
      } else if (p.machine === '物質操縱機') {
        tierMap.set(p.processName, 70);
      } else {
        tierMap.set(p.processName, 50);
      }
    }
  });

  return tierMap;
}

/** 原地標註各工序節點的拓撲 tier，供後續副產物啟動機選擇參考 */
export function assignProcessTiers<T extends TierSortableProcess>(processes: T[]): void {
  const tierMap = computeProcessTierMap(processes);
  processes.forEach(p => {
    p.tier = tierMap.get(p.processName) ?? 50;
  });
}

/** 依拓撲距離由下游至上游排序（純函式：不改寫傳入陣列與元素物件） */
export function sortProcessesDownstreamToUpstream<T extends TierSortableProcess>(processes: T[]): T[] {
  const tierMap = computeProcessTierMap(processes);

  // Sort:
  // 1) Tier ASC (0, 1, 2...)
  // 2) Machine type (grouping same machine in same tier together)
  // 3) Process name
  return processes
    .map(p => ({ ...p, tier: tierMap.get(p.processName) ?? 50 }))
    .sort((a, b) => {
      const tierA = a.tier ?? 50;
      const tierB = b.tier ?? 50;
      if (tierA !== tierB) return tierA - tierB;

      const machCmp = a.machine.localeCompare(b.machine, 'zh-Hant');
      if (machCmp !== 0) return machCmp;

      return a.processName.localeCompare(b.processName, 'zh-Hant');
    });
}

export interface NodeTopologyContext {
  node: ProcessNode;
  output: { name: string; isFluid: boolean };
  inputs: { name: string; count: number; isFluid: boolean }[];
}

export function wireDownstreamTopology(
  nodeContexts: NodeTopologyContext[],
  primaryConsumerMachine: string,
  recipes: Recipe[],
  intermediateRecipes: IntermediateRecipe[]
): void {
  const getTargetCycle = (name: string, mach: string): number => {
    if (!name) return mach === '混合機' ? 4 : 5;
    const stripped = name.replace(ITEM_ACTION_PREFIX, '').trim();
    const found = recipes.find(r => r.name === name || r.name === stripped)
      || intermediateRecipes.find(r => r.name === name || r.name === stripped)
      || intermediateRecipes.filter(r => name.includes(r.name) || r.name.includes(stripped)).sort((a, b) => b.name.length - a.name.length)[0];
    return found?.cycleTime || (mach === '混合機' ? 4 : 5);
  };

  nodeContexts.forEach(curr => {
    if (curr.node.machine === '自動廚師機') {
      curr.node.topology = '終端出餐 (大炮發射)';
      curr.node.downstreamTargets = [];
      return;
    }

    // Find downstream consumer processes
    const consumers: { target: ProcessNode; reqCount: number; isFluid: boolean }[] = [];
    nodeContexts.forEach(other => {
      if (other === curr) return;
      const matchingInput = other.inputs.find(inp => matchMaterial(curr.output, inp));
      if (matchingInput) {
        // Dedicated pipeline isolation: if current process specifies a dedicated target in parentheses
        // like (廚師機專線), (奶油專線), (奶酪專線), (黃油專線), only link to that matching machine/process
        if (curr.node.processName.includes('(') && curr.node.processName.includes('專線)')) {
          const match = curr.node.processName.match(/\((.*?)專線\)/);
          if (match) {
            const hint = match[1];
            const isMatch = other.node.machine.includes(hint) ||
                            other.node.processName.includes(hint) ||
                            (hint === '黃油' && other.node.processName.includes('奶油'));
            if (!isMatch) return;
          }
        }
        consumers.push({
          target: other.node,
          reqCount: matchingInput.count || 1,
          isFluid: matchingInput.isFluid
        });
      }
    });

    if (consumers.length === 0) {
      if (curr.output.isFluid) {
        curr.node.topology = `專線直供【終端組裝】(自動廚師機) (1.0 fl/s)`;
        curr.node.downstreamTargets = [{
          processName: '終端組裝',
          machine: '自動廚師機',
          ratio: 1,
          isFluid: true,
          note: '1.0 fl/s'
        }];
      } else if (curr.node.processName.includes('底料作物採集') || curr.node.processName.includes('底料專供') || curr.node.processName.includes('任意物品')) {
        const targetMach = primaryConsumerMachine || '物質操縱機';
        curr.node.topology = `直供【${targetMach}】(底料原料)`;
        curr.node.downstreamTargets = [{
          processName: '底料原料',
          machine: targetMach,
          ratio: 1
        }];
      } else {
        curr.node.topology = '連至【終端組裝】(自動廚師機)';
        curr.node.downstreamTargets = [{
          processName: '終端組裝',
          machine: '自動廚師機',
          ratio: 1
        }];
      }
    } else if (consumers.length === 1) {
      const c = consumers[0];
      const targetCycle = getTargetCycle(c.target.processName, c.target.machine);
      const perMachineRate = c.isFluid ? (c.reqCount || (c.target.machine === '混合機' ? 0.5 : 1.0)) : (c.reqCount || 1) / targetCycle;
      const flowRate = (c.target.demandRate || c.target.countRounded) * perMachineRate;
      const mCount = c.target.countRounded || 1;

      if (c.isFluid) {
        const rateVal = c.reqCount || (c.target.machine === '混合機' ? 0.5 : 1.0);
        const rateStr = `${rateVal} fl/s`;
        curr.node.topology = `專線直供【${c.target.processName}】(${c.target.machine}) (${rateStr})`;
        if (mCount > 1) {
          curr.node.downstreamTargets = Array.from({ length: mCount }, () => ({
            processName: c.target.processName,
            machine: c.target.machine,
            ratio: 1,
            flowRate: flowRate / mCount,
            isFluid: true,
            note: rateStr
          }));
        } else {
          curr.node.downstreamTargets = [{
            processName: c.target.processName,
            machine: c.target.machine,
            ratio: 1,
            flowRate,
            isFluid: true,
            note: rateStr
          }];
        }
      } else {
        curr.node.topology = `連至【${c.target.processName}】(${c.target.machine})`;
        if (mCount > 1) {
          curr.node.downstreamTargets = Array.from({ length: mCount }, () => ({
            processName: c.target.processName,
            machine: c.target.machine,
            ratio: 1,
            flowRate: flowRate / mCount
          }));
        } else {
          curr.node.downstreamTargets = [{
            processName: c.target.processName,
            machine: c.target.machine,
            ratio: 1,
            flowRate
          }];
        }
      }
    } else {
      const flowRates = consumers.map(c => {
        const targetCycle = getTargetCycle(c.target.processName, c.target.machine);
        const perMachineRate = c.isFluid ? (c.reqCount || (c.target.machine === '混合機' ? 0.5 : 1.0)) : (c.reqCount || 1) / targetCycle;
        return (c.target.demandRate || c.target.countRounded) * perMachineRate;
      });
      const intRatios = computeIntegerRatio(flowRates);
      const ratioStr = intRatios.join(' : ');
      const desc = consumers.length === 2
        ? `【${consumers[0].target.processName}】(${consumers[0].target.machine}) 與【${consumers[1].target.processName}】(${consumers[1].target.machine})`
        : consumers.slice(0, -1).map(c => `【${c.target.processName}】(${c.target.machine})`).join('、') + ` 與【${consumers[consumers.length - 1].target.processName}】(${consumers[consumers.length - 1].target.machine})`;
      curr.node.topology = `分流至${desc} 配比 ${ratioStr}`;

      const expandedTargets: DownstreamTarget[] = [];
      consumers.forEach((c, idx) => {
        const r = intRatios[idx];
        const mCount = c.target.countRounded || 1;
        // 若下游工序包含多台實體設備，且配比可被台數整除 (如 2 台攪拌機各拿 1 份流量，配比為 2；或各拿 2 份，配比為 4)：
        // 拆分為獨立實體設備徽章，使玩家能直觀看清獨立台數與各自的入料份數
        if (mCount > 1 && r >= mCount && r % mCount === 0) {
          const perMachineRatio = r / mCount;
          for (let m = 0; m < mCount; m++) {
            expandedTargets.push({
              processName: c.target.processName,
              machine: c.target.machine,
              ratio: perMachineRatio,
              flowRate: flowRates[idx] / mCount,
              isFluid: c.isFluid
            });
          }
        } else {
          expandedTargets.push({
            processName: c.target.processName,
            machine: c.target.machine,
            ratio: r,
            flowRate: flowRates[idx],
            isFluid: c.isFluid
          });
        }
      });
      curr.node.downstreamTargets = expandedTargets;
    }
  });
}
