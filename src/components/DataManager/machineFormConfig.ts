import { IntermediateRecipe, Machine } from '../../types';
import { formatFractionOrDecimal } from '../../core/math';
import { isNoneOrEnvFluid } from '../../core/catalog';

export interface DerivedMachineFormConfig {
  outputType: 'solid' | 'liquid';
  cycleTime: number;
  outputCount: number;
  fluidType: string;
  fluidRate: number;
  isFixedFluid: boolean;
  isFixedRate: boolean;
  ratePresets: { label: string; cycle: number; count: number }[];
  fluidPresets: { type: string; rate: number; label: string }[];
  description: string;
}

/**
 * 純資料驅動推導機台在中間配方表單中的預設值與常用組合（由 machines.json 與既有 intermediateRecipes 統計，不寫死機台清單）
 */
export function deriveMachineFormConfig(
  machineName: string,
  machines: Machine[],
  intermediate: IntermediateRecipe[],
  fluidNames: Set<string>
): DerivedMachineFormConfig {
  const mach = machines.find(m => m.name === machineName);
  const machRecipes = intermediate.filter(r => r.machine === machineName);

  // 統計常用 (cycleTime, outputCount) 組合
  const rateCounts = new Map<string, { cycle: number; count: number; freq: number }>();
  for (const r of machRecipes) {
    const cycle = r.cycleTime || 5;
    const count = r.outputCount || 1;
    const key = `${cycle}:${count}`;
    const prev = rateCounts.get(key);
    if (prev) prev.freq++;
    else rateCounts.set(key, { cycle, count, freq: 1 });
  }
  const sortedRates = Array.from(rateCounts.values()).sort((a, b) => b.freq - a.freq);

  const defaultCycle = sortedRates[0]?.cycle ?? (machineName === '混合機' ? 4 : 5);
  const defaultCount = sortedRates[0]?.count ?? 1;

  // 統計常用 (fluidType, fluidRate) 組合
  const fluidCounts = new Map<string, { type: string; rate: number; freq: number }>();
  for (const r of machRecipes) {
    const type = r.fluidType || '無';
    const rate = type === '無' ? 0 : (r.fluidRate || 0);
    const key = `${type}:${rate}`;
    const prev = fluidCounts.get(key);
    if (prev) prev.freq++;
    else fluidCounts.set(key, { type, rate, freq: 1 });
  }
  const sortedFluids = Array.from(fluidCounts.values()).sort((a, b) => b.freq - a.freq);

  const defaultFluidType = sortedFluids[0]?.type ?? (mach?.fluidType && !mach.fluidType.includes('/') ? mach.fluidType : '無');
  const defaultFluidRate = sortedFluids[0]?.rate ?? (defaultFluidType === '無' ? 0 : (mach?.fluidRate || 1.0));

  const isLiquidProducer = machRecipes.length > 0
    ? machRecipes.some(r => fluidNames.has(r.name))
    : Boolean(mach?.notes?.includes('流體') || mach?.notes?.includes('醬汁'));

  const ratePresets = sortedRates.map(({ cycle, count }) => {
    const rateStr = formatFractionOrDecimal(count / cycle);
    return {
      cycle,
      count,
      label: `${cycle}秒 ${count}個 (${rateStr}${isLiquidProducer ? ' fl/s' : '/s'})`
    };
  });

  const fluidPresets = sortedFluids.map(({ type, rate }) => ({
    type,
    rate,
    label: type === '無' ? '無液體 (0 fl/s)' : `${type} (${rate} fl/s)`
  }));

  const hasNonEnvFluid = sortedFluids.some(f => f.type !== '無' && !isNoneOrEnvFluid(f.type));

  return {
    outputType: isLiquidProducer ? 'liquid' : 'solid',
    cycleTime: defaultCycle,
    outputCount: defaultCount,
    fluidType: defaultFluidType,
    fluidRate: defaultFluidRate,
    isFixedFluid: sortedFluids.length <= 1 && !hasNonEnvFluid,
    isFixedRate: sortedRates.length <= 1,
    ratePresets: ratePresets.length > 1 ? ratePresets : [],
    fluidPresets: fluidPresets.length > 1 ? fluidPresets : [],
    description: mach?.notes || (mach?.baseRate ? `基準產能：${mach.baseRate}` : '')
  };
}
