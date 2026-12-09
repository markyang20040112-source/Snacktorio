import { FluidTierInfo, Machine } from '../../types';
import { FLOAT_EPS, ceilEps, gtEps } from '../math';
import { machineSpec } from '../catalog';

/**
 * Autonomous pump sizing ladder matching Excel formulas
 * Capacity: Overclock 8 fl/s (requires 1 sludge manipulator), Regular 2 fl/s (0 sludge)
 * Threshold: if plant has void, threshold > 2.0 fl/s; else > 6.0 fl/s
 */
export function sizeAutonomousPump(
  demand: number,
  hasVoid: boolean,
  regRate = 2.0,
  ocRate = 8.0,
  pumpPowerUnit = 1.0,
  manipPowerUnit = 1.0
): FluidTierInfo {
  if (demand <= FLOAT_EPS) {
    return { demand: 0, regularPumps: 0, overclockPumps: 0, sludgeManipulators: 0, pumpPower: 0 };
  }

  const threshold = hasVoid ? regRate : Math.max(regRate, ocRate - regRate);
  const fullCycles = Math.floor((demand + FLOAT_EPS) / ocRate);
  const remainder = Math.max(0, demand - fullCycles * ocRate);
  const ocPumps = fullCycles + (gtEps(remainder, threshold) ? 1 : 0);
  const regDemandRemainder = gtEps(remainder, threshold) ? 0 : remainder;
  const regPumps = ceilEps(regDemandRemainder / regRate);
  const sludgeManipulators = ocPumps; // 1 sludge manipulator per overclock pump
  const pumpPower = (ocPumps + regPumps) * pumpPowerUnit + sludgeManipulators * manipPowerUnit;

  return {
    demand: Number(demand.toFixed(2)),
    regularPumps: regPumps,
    overclockPumps: ocPumps,
    sludgeManipulators,
    pumpPower
  };
}

/**
 * Void pump sizing ladder matching Excel formulas
 * Capacity: Overclock net 7 fl/s (gross 8 fl/s minus 1 fl/s self-consumed by its own sludge manipulator), Regular 2 fl/s
 */
export function sizeVoidPump(
  totalVoidDemand: number,
  regRate = 2.0,
  ocRate = 8.0,
  pumpPowerUnit = 1.0,
  manipPowerUnit = 1.0
): FluidTierInfo {
  const ocNetRate = Math.max(0.5, ocRate - 1.0);
  const rawDemand = Math.max(0, totalVoidDemand);
  const demand = Number(rawDemand.toFixed(2));
  let voidOverclockPumps = 0;
  let voidRegularPumps = 0;
  if (gtEps(rawDemand, 0)) {
    const full7 = Math.floor((rawDemand + FLOAT_EPS) / ocNetRate);
    const rem7 = Math.max(0, rawDemand - full7 * ocNetRate);
    voidOverclockPumps = full7 + (gtEps(rem7, regRate) ? 1 : 0);
    voidRegularPumps = (gtEps(rem7, 0) && !gtEps(rem7, regRate)) ? 1 : 0;
  }
  const voidSludgeManipulators = voidOverclockPumps;
  return {
    demand,
    regularPumps: voidRegularPumps,
    overclockPumps: voidOverclockPumps,
    sludgeManipulators: voidSludgeManipulators,
    pumpPower: (voidOverclockPumps + voidRegularPumps) * pumpPowerUnit + voidSludgeManipulators * manipPowerUnit
  };
}

export interface PlantInfrastructureInput {
  powerMode: 'regular' | 'overclock';
  waterDemand: number;          // 外採水需量 (fl/s)
  oilDemand: number;            // 外採油需量 (fl/s)
  processVoid: number;          // 工序物質操縱機虛空需量 (fl/s)
  transformations: { name: string; fluid: string; demand: number }[]; // 原位轉化抽取需量（已依流體合併）
  mainPower: number;            // 主要生產設備負載 (FV/s)
  feederPower?: number;         // 底料收割機負載 (FV/s)，若已含於 mainPower 則省略
  forceVoidFacility?: boolean;  // 其他使全廠視為有虛空設施之條件（如食譜直接耗用虛空）
  machines?: readonly Machine[]; // 供即時連動 machines.json 機台產率／發電參數
}

export type PlantInfrastructureResult = ReturnType<typeof settlePlantInfrastructure>;

/**
 * 全廠基建結算（單一事實來源）：流體泵機自主超頻階梯、虛空閉環（工序 + 泵自耗 + 發電自耗）、
 * 發電熔爐 2:1（常規 4 FV/s）/ 2:1:1（超頻 16 FV/s）配置與電網盈餘。
 * 單料理求解（calculateSingleDish）與多料理並聯（parallelPlanner）共用此函式。
 */
export function settlePlantInfrastructure(input: PlantInfrastructureInput) {
  const { powerMode, waterDemand, oilDemand, processVoid, mainPower, feederPower = 0, machines } = input;

  const pumpSpec = machines ? machineSpec('虛空泵機', machines) : null;
  const manipSpec = machines ? machineSpec('物質操縱機', machines) : null;
  const furnaceSpec = machines ? machineSpec('虛空熔爐', machines) : null;
  const minerSpec = machines ? machineSpec('採掘機', machines) : null;

  const regPumpRate = pumpSpec?.outputRate ?? 2.0;
  const ocPumpRate = pumpSpec?.overclockOutputRate ?? 8.0;
  const pumpPowerUnit = pumpSpec?.power ?? 1.0;
  const manipPowerUnit = manipSpec?.power ?? 1.0;
  const manipOutputRate = manipSpec?.outputRate ?? 0.2;
  const minerOutputRate = minerSpec?.outputRate ?? 0.2;
  const minerPowerUnit = minerSpec?.power ?? 1.0;
  const regFurnacePower = furnaceSpec?.powerOutput ?? 4.0;
  const ocFurnacePower = furnaceSpec?.overclockPowerOutput ?? 16.0;
  const regFuelRate = furnaceSpec?.fuelRate ?? 0.1;
  const ocFuelRate = furnaceSpec?.overclockFuelRate ?? regFuelRate;

  const isOverclock = powerMode === 'overclock';
  const activeFuelRate = isOverclock ? ocFuelRate : regFuelRate;
  const furnacesPerMiner = minerOutputRate > 0 ? minerOutputRate / activeFuelRate : 2.0;
  const furnacesPerSludge = manipOutputRate > 0 ? manipOutputRate / ocFuelRate : 2.0;
  const coalPerFurnaceOverhead = minerPowerUnit / furnacesPerMiner;
  const sludgePerFurnaceOverhead = manipPowerUnit / furnacesPerSludge;
  const regNetStep = Math.max(0.5, regFurnacePower - coalPerFurnaceOverhead);
  const ocNetStep = Math.max(1.0, ocFurnacePower - coalPerFurnaceOverhead - sludgePerFurnaceOverhead - 1.0);

  // 超頻門檻：全廠有任何虛空設施時 > regPumpRate (2 fl/s)，否則 > ocPumpRate - regPumpRate (6 fl/s)
  const regularMaxThreshold = Math.max(regPumpRate, ocPumpRate - regPumpRate);
  const hasVoidFacility = !!input.forceVoidFacility ||
                          gtEps(processVoid, 0) ||
                          isOverclock ||
                          gtEps(waterDemand, regularMaxThreshold) ||
                          gtEps(oilDemand, regularMaxThreshold) ||
                          input.transformations.some(t => gtEps(t.demand, regularMaxThreshold));

  const water = sizeAutonomousPump(waterDemand, hasVoidFacility, regPumpRate, ocPumpRate, pumpPowerUnit, manipPowerUnit);
  const oil = sizeAutonomousPump(oilDemand, hasVoidFacility, regPumpRate, ocPumpRate, pumpPowerUnit, manipPowerUnit);
  const transformations = input.transformations.map(t => ({
    ...t,
    ...sizeAutonomousPump(t.demand, hasVoidFacility, regPumpRate, ocPumpRate, pumpPowerUnit, manipPowerUnit)
  }));

  // 虛空需量 2) 超頻泵機汙泥操縱機自耗：每台超頻泵 1.0 fl/s
  const transSludge = transformations.reduce((sum, t) => sum + t.sludgeManipulators, 0);
  const pumpSludgeVoid = (water.sludgeManipulators + oil.sludgeManipulators + transSludge) * 1.0;

  // 虛空需量 3) 超頻發電 2:1:1 汙泥操縱機：以初估負載推算熔爐數
  const prelimPumpPower = water.pumpPower + oil.pumpPower + transformations.reduce((sum, t) => sum + t.pumpPower, 0);
  const prelimBaseLoad = mainPower + prelimPumpPower + feederPower;
  let genSludgeManipulators = 0;
  let generatorSludgeVoid = 0;
  if (isOverclock) {
    const prelimFurnaces = Math.max(1, ceilEps(prelimBaseLoad / ocNetStep));
    genSludgeManipulators = ceilEps(prelimFurnaces / furnacesPerSludge);
    generatorSludgeVoid = genSludgeManipulators * 1.0;
  }

  // 虛空泵階梯（超頻淨 7 fl/s = 毛 8 扣自耗 1；常規 2 fl/s）：保留完整精確值參與階梯計算，僅顯示欄位四捨五入
  const totalVoidDemandRaw = processVoid + pumpSludgeVoid + generatorSludgeVoid;
  const totalVoidDemand = Number(totalVoidDemandRaw.toFixed(2));
  const voidTier = sizeVoidPump(totalVoidDemandRaw, regPumpRate, ocPumpRate, pumpPowerUnit, manipPowerUnit);
  const voidInfo: FluidTierInfo & { breakdown: { processVoid: number; generatorSludgeVoid: number; pumpSludgeVoid: number } } = {
    ...voidTier,
    demand: totalVoidDemand,
    breakdown: { processVoid, generatorSludgeVoid, pumpSludgeVoid }
  };

  // 全廠泵機與操縱機總計
  const totalRegularPumps = water.regularPumps + oil.regularPumps + voidInfo.regularPumps +
                            transformations.reduce((sum, t) => sum + t.regularPumps, 0);
  const totalOverclockPumps = water.overclockPumps + oil.overclockPumps + voidInfo.overclockPumps +
                              transformations.reduce((sum, t) => sum + t.overclockPumps, 0);
  let totalSludgeManipulators = water.sludgeManipulators + oil.sludgeManipulators + voidInfo.sludgeManipulators +
                                transformations.reduce((sum, t) => sum + t.sludgeManipulators, 0) +
                                genSludgeManipulators;
  let totalPumpManipulatorPower = (totalRegularPumps + totalOverclockPumps) * pumpPowerUnit + totalSludgeManipulators * manipPowerUnit;

  // 電網平衡：常規淨 3.5 FV/s/爐（2 爐 : 1 採煤）；超頻淨 14 FV/s/爐（2 爐 : 1 採煤 : 1 汙泥操縱機）
  let baseForFurnace = mainPower + totalPumpManipulatorPower + feederPower;
  const furnaces = Math.max(1, ceilEps(baseForFurnace / (isOverclock ? ocNetStep : regNetStep)));
  const coalMiners = ceilEps(furnaces / furnacesPerMiner);
  if (isOverclock) {
    const finalGenSludge = ceilEps(furnaces / furnacesPerSludge);
    const diff = finalGenSludge - genSludgeManipulators;
    genSludgeManipulators = finalGenSludge;
    totalSludgeManipulators += diff;
    totalPumpManipulatorPower += diff * manipPowerUnit;
    baseForFurnace += diff * manipPowerUnit;
  }
  const grossPower = furnaces * (isOverclock ? ocFurnacePower : regFurnacePower);
  const coalRate = Number((furnaces * activeFuelRate).toFixed(2));
  const coalMinerPower = coalMiners * minerPowerUnit;
  const totalLoad = baseForFurnace + coalMinerPower;
  const netPower = isOverclock
    ? grossPower - (coalMinerPower + genSludgeManipulators * manipPowerUnit)
    : grossPower - coalMinerPower;
  const surplusPower = Number((netPower - totalLoad).toFixed(2));

  return {
    hasVoidFacility, water, oil, transformations, voidInfo,
    totalRegularPumps, totalOverclockPumps, totalSludgeManipulators, totalPumpManipulatorPower,
    baseForFurnace, furnaces, coalMiners, genSludgeManipulators, coalRate,
    grossPower, netPower, surplusPower, coalMinerPower, totalLoad
  };
}
