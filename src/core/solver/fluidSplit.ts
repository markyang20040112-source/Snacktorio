import { ceilEps, FLOAT_EPS } from '../math';

export interface FluidConsumerGroup {
  label: string;
  machine: string;
  count: number;
  perMachineDemand: number; // fl/s actually needed per consumer machine
}

export interface FluidLinePlan {
  label: string;
  supplierCount: number;
  consumers: FluidConsumerGroup[];
  suppliedPerConsumer: number;
}

export interface FluidSplitResult {
  mode: 'merged' | 'split';
  totalSuppliers: number;
  mergedSuppliers: number;
  lines: FluidLinePlan[];
  note?: string;
}

/**
 * Q-Data-3 連續流體平分與專線拆分演算法（完全資料驅動）：
 * 液體管網內所有連通下游均等平分供給，只要每台所得流率 >= 該台實需流率即可穩定運轉（集滿單次合成液體即啟動）。
 * 若全部合併會導致高需液設備欠液或需多加供給台數，優先分組拆專線（最少攪拌機／泵機台數），並附註合流所需台數。
 */
export function planFluidDistribution(
  consumers: readonly FluidConsumerGroup[],
  supplierRate = 1.0
): FluidSplitResult {
  const safeSupplierRate = supplierRate > FLOAT_EPS ? supplierRate : 1.0;
  const active = consumers
    .filter(c => c.count > 0 && c.perMachineDemand > FLOAT_EPS)
    .map(c => ({ ...c }))
    .sort((a, b) => b.perMachineDemand - a.perMachineDemand);

  if (active.length === 0) {
    return { mode: 'merged', totalSuppliers: 0, mergedSuppliers: 0, lines: [] };
  }

  const totalMachines = active.reduce((s, c) => s + c.count, 0);
  const maxDemand = active[0].perMachineDemand;
  const mergedSuppliers = Math.max(1, ceilEps((totalMachines * maxDemand) / safeSupplierRate));

  // 僅有一種設備群組或全數合併已足夠且台數最省時，無需拆專線
  if (active.length === 1) {
    return {
      mode: 'merged',
      totalSuppliers: mergedSuppliers,
      mergedSuppliers,
      lines: [
        {
          label: active[0].label,
          supplierCount: mergedSuppliers,
          consumers: active,
          suppliedPerConsumer: (mergedSuppliers * safeSupplierRate) / totalMachines,
        },
      ],
    };
  }

  // 對依需液高低排序的設備群組求最小連續分區成本 (O(k^2))
  const n = active.length;
  const blockCost = (i: number, j: number): number => {
    let cnt = 0;
    for (let k = i; k <= j; k++) cnt += active[k].count;
    return Math.max(1, ceilEps((cnt * active[i].perMachineDemand) / safeSupplierRate));
  };

  const dp = new Array<number>(n + 1).fill(Infinity);
  const choice = new Array<number>(n + 1).fill(n);
  dp[n] = 0;

  for (let i = n - 1; i >= 0; i--) {
    for (let j = i; j < n; j++) {
      const cost = blockCost(i, j) + dp[j + 1];
      // 若成本相同，偏好較少分割線 (先判斷或覆寫)
      if (cost <= dp[i]) {
        dp[i] = cost;
        choice[i] = j + 1;
      }
    }
  }

  const splitSuppliers = dp[0];
  if (mergedSuppliers <= splitSuppliers) {
    return {
      mode: 'merged',
      totalSuppliers: mergedSuppliers,
      mergedSuppliers,
      lines: [
        {
          label: '合併共管',
          supplierCount: mergedSuppliers,
          consumers: active,
          suppliedPerConsumer: (mergedSuppliers * safeSupplierRate) / totalMachines,
        },
      ],
    };
  }

  const lines: FluidLinePlan[] = [];
  let idx = 0;
  while (idx < n) {
    const nextIdx = choice[idx];
    const groupSlice = active.slice(idx, nextIdx);
    const sliceMachines = groupSlice.reduce((s, c) => s + c.count, 0);
    const suppliers = Math.max(1, ceilEps((sliceMachines * groupSlice[0].perMachineDemand) / safeSupplierRate));
    lines.push({
      label: groupSlice.map(g => g.label).join(' + '),
      supplierCount: suppliers,
      consumers: groupSlice,
      suppliedPerConsumer: (suppliers * safeSupplierRate) / sliceMachines,
    });
    idx = nextIdx;
  }

  const saved = mergedSuppliers - splitSuppliers;
  return {
    mode: 'split',
    totalSuppliers: splitSuppliers,
    mergedSuppliers,
    lines,
    note: `已自動分組拆專線（省 ${saved} 台）；若合流不拆線則需增加至 ${mergedSuppliers} 台`,
  };
}
