import { IntermediateRecipe } from '../../types';
import { PROCESS_ACTION_VERBS } from '../actionVerbs';
import { isNonMaterialInput } from '../catalog';

export function getProcessItemOutputRate(
  processName: string,
  machine: string,
  intermediateRecipes: IntermediateRecipe[]
): number {
  const stripped = processName.replace(PROCESS_ACTION_VERBS, '').trim();
  let inter = intermediateRecipes.find(r => (r.name === stripped || r.name === processName) && r.machine === machine);
  if (!inter) {
    inter = intermediateRecipes.find(r => r.machine === machine && (r.name.includes(stripped) || stripped.includes(r.name)));
  }
  if (!inter) {
    inter = intermediateRecipes.find(r => r.machine === machine && processName.endsWith(r.name));
  }
  if (!inter) {
    inter = intermediateRecipes.find(r => r.machine === machine && (processName.includes(r.name) || r.name.includes(stripped)));
  }
  if (inter) {
    const outCnt = inter.outputCount || 1;
    const cycle = inter.cycleTime || 5;
    return outCnt / cycle;
  }
  // 未登錄於 intermediateRecipes 的物質操縱機項目保守預設 5 秒 1 個 (0.2/s)；泥沼蟑螂=0.4/s、骸骨/史萊姆=0.2/s 皆由資料庫定義
  if (machine === '物質操縱機') {
    return 1 / 5;
  }
  if (machine === '研磨機') return 1.0; // 2 items / 2s
  return 1 / 5; // 0.2 items/s for 採掘機, 收割機, etc.
}

function getProcessMaxOutputRate(
  proc: { processName: string; machine: string; countRounded?: number; parallelRounded?: number },
  allProcesses: { processName: string; machine: string; countRounded?: number; parallelRounded?: number }[],
  intermediateRecipes: IntermediateRecipe[],
  memo: Map<object, number> = new Map(),
  inStack: Set<object> = new Set()
): number {
  if (memo.has(proc)) return memo.get(proc)!;
  if (inStack.has(proc)) return 0;
  inStack.add(proc);

  try {
    const rounded = proc.parallelRounded !== undefined ? proc.parallelRounded : (proc.countRounded || 0);
    const rOut = getProcessItemOutputRate(proc.processName, proc.machine, intermediateRecipes);
    const nominalCapacity = rounded * rOut;

    // Primary extractors mine from infinite natural resources (veins, ground, crops)
    if (proc.machine === '採掘機' || proc.machine === '收割機' || proc.machine === '虛空泵機') {
      memo.set(proc, nominalCapacity);
      return nominalCapacity;
    }

    // Intermediate machines: check upstream supplier constraints
    const stripped = proc.processName.replace(PROCESS_ACTION_VERBS, '').trim();
    let inter = intermediateRecipes.find(r => (r.name === stripped || r.name === proc.processName) && r.machine === proc.machine);
    if (!inter) {
      inter = intermediateRecipes.find(r => r.machine === proc.machine && (r.name.includes(stripped) || stripped.includes(r.name)));
    }
    if (!inter) {
      inter = intermediateRecipes.find(r => r.machine === proc.machine && (proc.processName.endsWith(r.name) || proc.processName.includes(r.name)));
    }

    if (!inter || !inter.inputs || inter.inputs.length === 0) {
      memo.set(proc, nominalCapacity);
      return nominalCapacity;
    }

    const outCnt = inter.outputCount || 1;
    let maxSupportedRate = nominalCapacity;

    for (const inp of inter.inputs) {
      if (isNonMaterialInput(inp.name) || inp.count <= 0) {
        continue;
      }

      // Find upstream process producing this input
      const upProc = allProcesses.find(p => {
        const upStripped = p.processName.replace(PROCESS_ACTION_VERBS, '').trim();
        return p !== proc && (upStripped === inp.name || p.processName === inp.name || p.processName.includes(inp.name));
      });

      if (upProc) {
        const upSupply = getProcessMaxOutputRate(upProc, allProcesses, intermediateRecipes, memo, inStack);
        // Each cycle produces outCnt and requires inp.count of this input
        const supportedRate = (upSupply / inp.count) * outCnt;
        if (supportedRate < maxSupportedRate) {
          maxSupportedRate = supportedRate;
        }
      }
    }

    const result = Math.min(nominalCapacity, maxSupportedRate);
    memo.set(proc, result);
    return result;
  } finally {
    inStack.delete(proc);
  }
}

/**
 * Quantifies the realistic physical surplus production rate (items/second) of a process,
 * taking into account both machine capacity and upstream material supply throttling.
 */
export function getProcessRealSurplusRate(
  proc: { processName: string; machine: string; countRounded?: number; parallelRounded?: number; totalDemandRate?: number; demandRate?: number },
  allProcesses: { processName: string; machine: string; countRounded?: number; parallelRounded?: number; totalDemandRate?: number; demandRate?: number }[],
  intermediateRecipes: IntermediateRecipe[]
): number {
  const rounded = proc.parallelRounded !== undefined ? proc.parallelRounded : (proc.countRounded || 0);
  const demand = proc.totalDemandRate !== undefined ? proc.totalDemandRate : (proc.demandRate || 0);

  if (rounded <= demand) return 0;

  const rOut = getProcessItemOutputRate(proc.processName, proc.machine, intermediateRecipes);
  const culinaryDemandRate = demand * rOut;
  const effectiveMaxOutput = getProcessMaxOutputRate(proc, allProcesses, intermediateRecipes);

  return Math.max(0, effectiveMaxOutput - culinaryDemandRate);
}
