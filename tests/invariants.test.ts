import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  parseFractionOrNumber,
  gcd,
  gcdArray,
  computeIntegerRatio,
  ceilEps,
  gtEps,
  approximateFraction,
  formatFractionOrDecimal,
} from '../src/core/math';
import { getProcessRealSurplusRate } from '../src/core/solver/capacity';
import {
  sizeAutonomousPump,
  sizeVoidPump,
  settlePlantInfrastructure,
} from '../src/core/solver/plantInfrastructure';
import {
  buildFluidNameSet,
  rawSourceMachine,
  findRemedyRecipe,
  isUpstreamAncestor,
  machineSpec,
} from '../src/core/catalog';
import { runDataLint } from '../src/core/dataLint';
import { computeDatasetHash, computeNamedListDiff } from '../src/core/dataHash';
import { calculateSingleDish, sortProcessesDownstreamToUpstream } from '../src/core/solver';
import { runParallelPlan } from '../src/core/parallelPlanner';
import { dataService } from '../src/services/dataService';
import { detectRemoteShaConflicts } from '../src/services/githubSync';
import { sanitizeSandboxConnections } from '../src/services/sandboxStorage';
import { makeNode } from '../src/core/sandbox/sandboxNodeUtils';
import { estimateNodeBounds, getNodePortCoordinates, SANDBOX_NODE_WIDTH } from '../src/core/sandbox/sandboxGeometry';
import { findEntityReferences, renameEntityCascade } from '../src/core/referenceGuard';
import { runFullPlantAudit } from '../src/core/sandbox/digitalTwinAudit';
import {
  normalizeItems,
  normalizeMachines,
  normalizeIntermediateRecipes,
  normalizeRecipes,
} from '../src/core/dataNormalize';
import { getMultiSourceMap, getDishMultiSources, resolveIntermediateRecipe } from '../src/core/sourceOptions';
import { planFluidDistribution } from '../src/core/solver/fluidSplit';
import { buildUnifiedRecipeTree } from '../src/core/solver/recipeTree';
import type { Item, Machine, IntermediateRecipe, Recipe } from '../src/types';

const dataDir = join(import.meta.dirname, '..', 'src', 'data');
const loadJson = <T>(name: string): T => JSON.parse(readFileSync(join(dataDir, name), 'utf8'));

const items = loadJson<Item[]>('items.json');
const machines = loadJson<Machine[]>('machines.json');
const intermediate = loadJson<IntermediateRecipe[]>('intermediateRecipes.json');
const recipes = loadJson<Recipe[]>('recipes.json');
const itemIcons = loadJson<Record<string, string>>('itemIcons.json');
const baseline = JSON.parse(
  readFileSync(join(import.meta.dirname, '..', 'scripts', 'check', 'baseline.json'), 'utf8')
) as { placeholders?: string[]; iconAliases?: string[] };

describe('core/math', () => {
  it('parses fractions with or without leading equals sign', () => {
    assert.ok(Math.abs(parseFractionOrNumber('=2/11') - 2 / 11) < 1e-12);
    assert.ok(Math.abs(parseFractionOrNumber('1/3') - 1 / 3) < 1e-12);
    assert.equal(parseFractionOrNumber(0.25), 0.25);
    assert.equal(parseFractionOrNumber(''), 0);
  });

  it('computes gcd and integer ratios accurately for terminating decimals', () => {
    assert.equal(gcd(12, 18), 6);
    assert.equal(gcdArray([12, 18, 30]), 6);
    assert.deepEqual(computeIntegerRatio([0.2, 0.4, 0.6]), [1, 2, 3]);
    assert.deepEqual(computeIntegerRatio([0.5, 1.0]), [1, 2]);
  });

  it('uses continued-fraction approximation for repeating ratios and formats fractions accurately', () => {
    assert.deepEqual(computeIntegerRatio([1 / 3, 2 / 3]), [1, 2]);
    assert.deepEqual(computeIntegerRatio([0.2, 1 / 3]), [3, 5]);
    assert.deepEqual(computeIntegerRatio([1 / 6, 1 / 3, 1 / 2]), [1, 2, 3]);
    assert.deepEqual(approximateFraction(2 / 15, 60, 1e-6), { num: 2, den: 15 });
    assert.equal(formatFractionOrDecimal(1 / 11), '1/11');
    assert.equal(formatFractionOrDecimal(2 / 15), '2/15');
    assert.equal(formatFractionOrDecimal(1 / 3), '1/3');
    assert.equal(formatFractionOrDecimal(0.2), '0.2');
  });

  it('applies epsilon-tolerant ceilEps and gtEps to avoid floating-point inflation', () => {
    assert.equal(ceilEps(3.00000000075), 3);
    assert.equal(ceilEps(3.0001), 4);
    assert.equal(gtEps(2.00000000001, 2.0), false);
    assert.equal(gtEps(2.1, 2.0), true);
  });
});

describe('core/solver/plantInfrastructure', () => {
  it('applies autonomous pump overclock thresholds (> 2 with void, > 6 without void)', () => {
    // 無虛空：3 fl/s <= 6 -> 使用常規泵 (2 台 2 fl/s)
    const noVoid3 = sizeAutonomousPump(3, false);
    assert.equal(noVoid3.overclockPumps, 0);
    assert.equal(noVoid3.regularPumps, 2);
    assert.equal(noVoid3.sludgeManipulators, 0);

    // 有虛空：3 fl/s > 2 -> 切換為超頻泵 (1 台 8 fl/s + 1 台汙泥操縱機)
    const withVoid3 = sizeAutonomousPump(3, true);
    assert.equal(withVoid3.overclockPumps, 1);
    assert.equal(withVoid3.regularPumps, 0);
    assert.equal(withVoid3.sludgeManipulators, 1);

    // 無虛空且超過 6 fl/s：7 fl/s > 6 -> 切換為超頻泵
    const noVoid7 = sizeAutonomousPump(7, false);
    assert.equal(noVoid7.overclockPumps, 1);
    assert.equal(noVoid7.regularPumps, 0);
  });

  it('calculates void pump net capacity (7 fl/s overclock, 2 fl/s regular)', () => {
    const small = sizeVoidPump(2);
    assert.equal(small.regularPumps, 1);
    assert.equal(small.overclockPumps, 0);

    const mid = sizeVoidPump(7);
    assert.equal(mid.overclockPumps, 1);
    assert.equal(mid.regularPumps, 0);
    assert.equal(mid.sludgeManipulators, 1);

    const nine = sizeVoidPump(9);
    // 9 mod 7 = 2 -> 1 overclock (7 net) + 1 regular (2)
    assert.equal(nine.overclockPumps, 1);
    assert.equal(nine.regularPumps, 1);
    assert.equal(nine.sludgeManipulators, 1);
  });

  it('maintains 2:1 regular (3.5 FV/s) and 2:1:1 overclock (14 FV/s) power grid invariants', () => {
    const reg = settlePlantInfrastructure({
      powerMode: 'regular',
      waterDemand: 0,
      oilDemand: 0,
      processVoid: 0,
      transformations: [],
      mainPower: 7,
    });
    assert.equal(reg.furnaces, 2);
    assert.equal(reg.coalMiners, 1);
    assert.equal(reg.genSludgeManipulators, 0);
    assert.equal(reg.netPower, 7);

    const oc = settlePlantInfrastructure({
      powerMode: 'overclock',
      waterDemand: 0,
      oilDemand: 0,
      processVoid: 0,
      transformations: [],
      mainPower: 20,
    });
    assert.equal(oc.furnaces, 2);
    assert.equal(oc.coalMiners, 1);
    assert.equal(oc.genSludgeManipulators, 1);
    // 2 * 16 - 1 coalMiner - 1 sludgeManip = 30
    assert.equal(oc.netPower, 30);
    // totalLoad 應已同步包含所有操縱機與採煤機負載
    assert.ok(oc.surplusPower >= 0);
  });
});

describe('core/catalog', () => {
  it('derives fluid names from recipes and intermediateRecipes', () => {
    const fluids = buildFluidNameSet(recipes, intermediate);
    assert.ok(fluids.has('水'));
    assert.ok(fluids.has('油'));
    assert.ok(fluids.has('虛空'));
    assert.ok(fluids.has('白醬'));
    assert.ok(!fluids.has('土豆'));
  });

  it('routes raw source machines strictly from item.source', () => {
    assert.equal(rawSourceMachine({ source: '物質操縱機' }), '物質操縱機');
    assert.equal(rawSourceMachine({ source: '採掘機' }), '採掘機');
    assert.equal(rawSourceMachine({ source: '採掘機直接開採' }), '採掘機');
    assert.equal(rawSourceMachine({ source: '收割機' }), '收割機');
    assert.equal(rawSourceMachine(null), '收割機');
  });

  it('finds remedy recipe from data attributes/notes', () => {
    const remedy = findRemedyRecipe(recipes);
    assert.ok(remedy);
    assert.equal(remedy.name, '胃復慘');
  });

  it('detects upstream ancestors to prevent byproduct cycles', () => {
    // 白醬 depends on 蟑螂黃油 -> 蟑螂奶油 -> 蟑螂奶 -> 泥沼蟑螂
    assert.equal(isUpstreamAncestor('白醬', '泥沼蟑螂', intermediate, items), true);
    assert.equal(isUpstreamAncestor('土豆', '泥沼蟑螂', intermediate, items), false);
  });

  it('reads machine power and goblins from machines.json', () => {
    const chef = machineSpec('自動廚師機', machines);
    assert.equal(chef.name, '自動廚師機');
    assert.ok(chef.power > 0);
    assert.ok(chef.goblins > 0);
  });
});

describe('core/dataLint', () => {
  it('catches missing references, duplicate names, and terminal dish icons', () => {
    const res = runDataLint({
      items: [
        { island: 'test', name: '甲', source: '收割機', isPerishable: false, spoilTime: null, spoilProduct: '不存在物', attributes: [], notes: null },
        { island: 'test', name: '甲', source: '收割機', isPerishable: false, spoilTime: null, spoilProduct: null, attributes: [], notes: null },
      ],
      machines: [
        { category: '加工', name: '機台A', goblins: 1, power: 1, fluidType: null, fluidRate: 0, baseRate: '0.2', notes: null },
      ],
      intermediate: [],
      recipes: [
        { island: 'test', name: '終端菜', machine: '機台A', fluidType: null, fluidRate: 0, inputs: [{ name: '甲', count: 1 }], cycleTime: 5, outputCount: 1, notes: null },
      ],
      itemIcons: { '終端菜': 'fake.png' },
    });

    assert.ok(res.issues.some(m => m.includes('重複')));
    assert.ok(res.issues.some(m => m.includes('不存在物')));
    assert.ok(res.issues.some(m => m.includes('終端料理')));
  });

  it('validates actual src/data JSON files cleanly with zero issues', () => {
    const res = runDataLint({
      items,
      machines,
      intermediate,
      recipes,
      itemIcons,
      placeholders: baseline.placeholders || [],
      iconAliases: baseline.iconAliases || [],
    });
    assert.ok(res.allNames.length >= 180);
    assert.deepEqual(res.issues, []);
  });
});

describe('core/solver & parallelPlanner purity', () => {
  it('sortProcessesDownstreamToUpstream does not mutate input array or node tier', () => {
    const input: Array<{
      processName: string;
      machine: string;
      downstreamTargets: { processName: string; ratio: number }[];
      tier?: number;
    }> = [
      { processName: '收割土豆', machine: '收割機', downstreamTargets: [{ processName: '終端組裝', ratio: 1 }] },
      { processName: '終端組裝', machine: '自動廚師機', downstreamTargets: [] },
    ];
    const sorted = sortProcessesDownstreamToUpstream(input);
    assert.equal(input[0].processName, '收割土豆');
    assert.equal(input[0].tier, undefined);
    assert.equal(sorted[0].processName, '終端組裝');
    assert.equal(sorted[0].tier, 0);
    assert.equal(sorted[1].processName, '收割土豆');
    assert.equal(sorted[1].tier, 1);
  });

  it('runParallelPlan does not mutate individualResults downstreamTargets during consolidation', () => {
    const plan = runParallelPlan(
      [
        { id: '1', dishName: '惡魔鷹身女妖', rateMin: 12 },
        { id: '2', dishName: '反胃辣芝士', rateMin: 12 },
      ],
      'overclock',
      'recycle',
      recipes
    );
    for (const item of plan.individualResults) {
      const single = calculateSingleDish(item.dishName, item.rateMin / 60, 'overclock', 'recycle');
      assert.deepEqual(item.calc?.processes, single?.processes);
    }
  });
});

describe('core/dataHash', () => {
  it('computes deterministic dataset hashes and detects changes', () => {
    const base = { machines: [{ name: 'A' }], items: [], intermediateRecipes: [], recipes: [] };
    const h1 = computeDatasetHash(base);
    const h2 = computeDatasetHash({ ...base, machines: [{ name: 'A' }] });
    const h3 = computeDatasetHash({ ...base, machines: [{ name: 'B' }] });
    assert.equal(h1.length, 16);
    assert.equal(h1, h2);
    assert.notEqual(h1, h3);
  });

  it('computes added, local-only, and modified names across named lists', () => {
    const localList = [
      { name: '甲', v: 1 },
      { name: '乙', v: 1 },
      { name: '僅本機', v: 1 },
    ];
    const bundledList = [
      { name: '甲', v: 1 },
      { name: '乙', v: 2 },
      { name: '新版新增', v: 1 },
    ];
    const diff = computeNamedListDiff('測試表', localList, bundledList);
    assert.deepEqual(diff.addedInBundled, ['新版新增']);
    assert.deepEqual(diff.onlyInLocal, ['僅本機']);
    assert.deepEqual(diff.modifiedNames, ['乙']);
  });
});

describe('services/dataService & githubSync & sandboxStorage', () => {
  it('provides stable useSyncExternalStore snapshots and blocks invalid imports', () => {
    const snapBefore = dataService.getSnapshot();
    assert.equal(dataService.getSnapshot(), snapBefore);

    let notified = 0;
    const unsub = dataService.subscribe(() => { notified++; });

    const badJson = dataService.importAllData('{not-json');
    assert.equal(badJson.ok, false);

    const badSchema = dataService.importAllData(JSON.stringify({ items: [{ bad: true }] }));
    assert.equal(badSchema.ok, false);

    const dupItems = dataService.importAllData(JSON.stringify({
      items: [
        { island: 't', name: '重複物', source: '收割機', isPerishable: false, spoilTime: null, spoilProduct: '無', attributes: '無', notes: '' },
        { island: 't', name: '重複物', source: '收割機', isPerishable: false, spoilTime: null, spoilProduct: '無', attributes: '無', notes: '' },
      ],
    }));
    assert.equal(dupItems.ok, false);
    assert.ok(dupItems.issues?.some(i => i.includes('重複')));

    assert.equal(notified, 0);
    assert.equal(dataService.getSnapshot(), snapBefore);
    unsub();
  });

  it('detects remote GitHub blob SHA drift while ignoring unchanged files', () => {
    const conflicts = detectRemoteShaConflicts(
      { 'src/data/recipes.json': 'sha-new', 'src/data/items.json': 'sha-same' },
      { 'src/data/recipes.json': 'sha-old', 'src/data/items.json': 'sha-same' }
    );
    assert.deepEqual(conflicts, ['src/data/recipes.json']);
  });

  it('sanitizes broken or self-looping sandbox connections', () => {
    const n1 = makeNode({
      id: 'n1',
      type: 'machine',
      title: '收割機 (土豆)',
      machineName: '收割機',
      recipeName: '土豆',
      x: 0,
      y: 0,
      baseOutputCount: 1,
      baseCycleTime: 5,
      basePowerConsumption: 1,
      baseGoblins: 1,
      inputs: [],
      outputs: [{ id: 'out-1', name: '土豆', type: 'solid', rateProvided: 0.2 }],
    });
    const n2 = makeNode({
      id: 'n2',
      type: 'machine',
      title: '烤箱 (烤土豆)',
      machineName: '烤箱',
      recipeName: '烤土豆',
      x: 300,
      y: 0,
      baseOutputCount: 1,
      baseCycleTime: 5,
      basePowerConsumption: 1,
      baseGoblins: 1,
      inputs: [{ id: 'in-1', name: '土豆', type: 'solid', rateRequired: 0.2 }],
      outputs: [],
    });

    const res = sanitizeSandboxConnections(
      [n1, n2],
      [
        { id: 'ok', fromNodeId: 'n1', fromPortId: 'out-1', toNodeId: 'n2', toPortId: 'in-1', itemOrFluidName: '土豆', type: 'solid', actualFlowRate: 0.2 },
        { id: 'self', fromNodeId: 'n1', fromPortId: 'out-1', toNodeId: 'n1', toPortId: 'out-1', itemOrFluidName: '土豆', type: 'solid', actualFlowRate: 0.2 },
        { id: 'missingNode', fromNodeId: 'n1', fromPortId: 'out-1', toNodeId: 'n99', toPortId: 'in-1', itemOrFluidName: '土豆', type: 'solid', actualFlowRate: 0.2 },
        { id: 'missingPort', fromNodeId: 'n1', fromPortId: 'bad-out', toNodeId: 'n2', toPortId: 'in-1', itemOrFluidName: '土豆', type: 'solid', actualFlowRate: 0.2 },
      ]
    );
    assert.equal(res.validConnections.length, 1);
    assert.equal(res.validConnections[0].id, 'ok');
    assert.equal(res.droppedCount, 3);
  });
});

describe('Phase 4 accuracy, diamond DAG surplus & dataLint', () => {
  it('catches >=6-digit truncated decimals in dataLint', () => {
    const res = runDataLint({
      items: [
        { island: 't', name: '甲', source: '收割機', isPerishable: false, spoilTime: null, spoilProduct: null, attributes: [], notes: null },
      ],
      machines: [
        { category: '加工', name: '機A', goblins: 1, power: 1, fluidType: null, fluidRate: 0, baseRate: '0.2', notes: null },
      ],
      intermediate: [
        { name: '甲', machine: '機A', fluidType: null, fluidRate: 0, inputs: [{ name: '甲', count: 1 }], cycleTime: 3.123456, outputCount: 1 },
      ],
      recipes: [
        { island: 't', name: '菜A', machine: '機A', fluidType: null, fluidRate: 0, inputs: [{ name: '甲', count: 1 }], cycleTime: 5, outputCount: 1, notes: null },
      ],
    });
    assert.ok(res.issues.some(msg => msg.includes('截斷小數')));
  });

  it('memoizes diamond DAG upstream supplies without clamping sibling branches to 0', () => {
    const mockInter: IntermediateRecipe[] = [
      { name: '中間X', machine: '混', fluidType: '無', fluidRate: 0, inputs: [{ name: '底料R', count: 1 }], cycleTime: 5, outputCount: 1 },
      { name: '中間Y', machine: '烤', fluidType: '無', fluidRate: 0, inputs: [{ name: '中間X', count: 1 }], cycleTime: 5, outputCount: 1 },
      { name: '匯流Z', machine: '組', fluidType: '無', fluidRate: 0, inputs: [{ name: '中間X', count: 1 }, { name: '中間Y', count: 1 }], cycleTime: 5, outputCount: 1 },
    ];
    const pR = { processName: '底料R', machine: '收割機', countRounded: 2, demandRate: 2 };
    const pX = { processName: '中間X', machine: '混', countRounded: 2, demandRate: 2 };
    const pY = { processName: '中間Y', machine: '烤', countRounded: 2, demandRate: 2 };
    const pZ = { processName: '匯流Z', machine: '組', countRounded: 2, demandRate: 1 };
    const surplus = getProcessRealSurplusRate(pZ, [pR, pX, pY, pZ], mockInter);
    assert.ok(Math.abs(surplus - 0.2) < 1e-9, `expected 0.2 surplus, got ${surplus}`);
  });

  it('computes exact integer machine counts for Kill Cheesy Pasta and Spell Dumpling under Q-Data-3 unified solver', () => {
    const pasta24 = calculateSingleDish('殺戮芝士麵', 24 / 60, 'overclock', 'recycle');
    const pasta48 = calculateSingleDish('殺戮芝士麵', 48 / 60, 'overclock', 'recycle');
    const dumpling60 = calculateSingleDish('咒語餃子', 60 / 60, 'overclock', 'recycle');
    // 殺戮芝士麵 @24/分 合流需 2 台；@48/分 拆專線省至 2+1=3 台；咒語餃子 @60/分 需 3 台
    assert.equal(pasta24?.processes.filter(p => p.processName.includes('攪拌蟑螂奶')).reduce((s, p) => s + p.countRounded, 0), 2);
    assert.equal(pasta48?.processes.filter(p => p.processName.includes('攪拌蟑螂奶')).reduce((s, p) => s + p.countRounded, 0), 3);
    assert.equal(dumpling60?.processes.find(p => p.processName === '攪拌蟑螂奶')?.countRounded, 3);
  });
});

describe('Phase 5 sandboxGeometry & referenceGuard (UI-OPT-1)', () => {
  it('computes node bounds and aligned input/output port coordinates', () => {
    const node = makeNode({
      id: 'n-geom',
      type: 'machine',
      title: '測試烤箱',
      machineName: '烤箱',
      x: 100,
      y: 200,
      baseOutputCount: 1,
      baseCycleTime: 5,
      basePowerConsumption: 1,
      baseGoblins: 1,
      inputs: [
        { id: 'in-0', name: 'A', type: 'solid', rateRequired: 0.2 },
        { id: 'in-1', name: 'B', type: 'solid', rateRequired: 0.2 },
      ],
      outputs: [{ id: 'out-0', name: 'C', type: 'solid', rateProvided: 0.2 }],
    });

    const bounds = estimateNodeBounds(node);
    assert.equal(bounds.left, 88);
    assert.equal(bounds.right, 100 + SANDBOX_NODE_WIDTH + 12);
    assert.equal(bounds.top, 188);
    assert.ok(bounds.bottom > 200 + 220);

    const in0 = getNodePortCoordinates(node, 'in-0', false);
    const in1 = getNodePortCoordinates(node, 'in-1', false);
    const out0 = getNodePortCoordinates(node, 'out-0', true);
    assert.equal(in0.x, 112);
    assert.equal(out0.x, 100 + SANDBOX_NODE_WIDTH - 12);
    assert.equal(in1.y - in0.y, 22);
    assert.equal(out0.y, in0.y);
  });

  it('finds all references and safely cascades renames without mutating originals', () => {
    const mockDataset = {
      machines: [
        { category: '轉化烹調', name: '舊烤爐', goblins: 1, power: 1, fluidType: null, fluidRate: 0, baseRate: '0.2', notes: null },
      ],
      items: [
        { island: 't', name: '舊食材', source: '舊烤爐', isPerishable: false, spoilTime: null, spoilProduct: '舊產物', attributes: [], notes: null },
        { island: 't', name: '舊產物', source: '收割機', isPerishable: false, spoilTime: null, spoilProduct: null, attributes: [], notes: null },
      ],
      intermediate: [
        { name: '舊中間物', machine: '舊烤爐', fluidType: '舊食材', fluidRate: 0.5, inputs: [{ name: '舊食材', count: 1 }], cycleTime: 5, outputCount: 1 },
      ],
      recipes: [
        { island: 't', name: '終端菜', machine: '自動廚師機', fluidType: '舊中間物', fluidRate: 1, inputs: [{ name: '舊食材', count: 1 }], cycleTime: 5, outputCount: 1 },
      ],
    };

    const itemRefs = findEntityReferences('item', '舊食材', mockDataset);
    assert.equal(itemRefs.length, 3);

    const machRefs = findEntityReferences('machine', '舊烤爐', mockDataset);
    assert.equal(machRefs.length, 2);

    const itemRenamed = renameEntityCascade('item', '舊食材', '新食材', mockDataset);
    assert.equal(mockDataset.items[0].name, '舊食材');
    assert.equal(itemRenamed.items[0].name, '新食材');
    assert.equal(itemRenamed.intermediate[0].fluidType, '新食材');
    assert.equal(itemRenamed.intermediate[0].inputs[0].name, '新食材');
    assert.equal(itemRenamed.recipes[0].inputs[0].name, '新食材');
    assert.equal(itemRenamed.updatedRefsCount, 3);

    const machRenamed = renameEntityCascade('machine', '舊烤爐', '新烤爐', mockDataset);
    assert.equal(machRenamed.machines[0].name, '新烤爐');
    assert.equal(machRenamed.items[0].source, '新烤爐');
    assert.equal(machRenamed.intermediate[0].machine, '新烤爐');
    assert.equal(machRenamed.updatedRefsCount, 2);
  });
});

describe('Phase 6A dataNormalize, sourceOptions & machine rates', () => {
  it('normalizes legacy empty sentinels, null fields, and attributes arrays cleanly', () => {
    const normItems = normalizeItems([
      { island: '島', name: 'A', source: '', isPerishable: false, spoilTime: null, spoilProduct: '-', attributes: '熾熱、氣味刺鼻', notes: '' },
      { island: '島', name: 'B', source: '收割機', isPerishable: false, spoilTime: null, spoilProduct: '無', attributes: '無', notes: '-' },
    ]);
    assert.equal(normItems[0].source, null);
    assert.equal(normItems[0].spoilProduct, null);
    assert.equal(normItems[0].notes, null);
    assert.deepEqual(normItems[0].attributes, ['熾熱', '氣味刺鼻']);
    assert.deepEqual(normItems[1].attributes, []);

    const normMach = normalizeMachines([
      { category: '加工', name: 'M', goblins: 1, power: 1, fluidType: '無', fluidRate: 0, baseRate: '-', notes: '' },
    ]);
    assert.equal(normMach[0].fluidType, null);
    assert.equal(normMach[0].baseRate, null);
    assert.equal(normMach[0].notes, null);

    const normInter = normalizeIntermediateRecipes([
      { name: 'I', machine: 'M', fluidType: '無', fluidRate: 0, inputs: [{ name: 'A', count: 1 }, { name: '無', count: 0 }], cycleTime: 5, outputCount: 1, notes: '' },
    ]);
    assert.equal(normInter[0].fluidType, null);
    assert.equal(normInter[0].inputs.length, 1);

    const normRec = normalizeRecipes([
      { island: '島', name: 'R', machine: '自動廚師機', fluidType: '無', fluidRate: 0, inputs: [{ name: 'I', count: 1 }, { name: '無', count: 0 }], cycleTime: 5, outputCount: 1, notes: '' },
    ]);
    assert.equal(normRec[0].fluidType, null);
    assert.equal(normRec[0].inputs.length, 1);
  });

  it('detects multi-source intermediate recipes and multi-parent spoilage chains dynamically', () => {
    const multiMap = getMultiSourceMap(intermediate, items);
    assert.ok(multiMap.has('義大利麵團'));
    assert.ok(multiMap.has('青醬'));
    assert.ok(multiMap.has('塔瑪茄泥'));
    assert.ok(multiMap.has('酸奶油'));
    // 酸奶油預設為 蟑螂奶油
    assert.equal(multiMap.get('酸奶油')?.[0].key, '蟑螂奶油');

    const pizzaSources = getDishMultiSources('惡臭農場蛋', recipes, intermediate, items);
    assert.ok(pizzaSources.some(s => s.itemName === '塔瑪茄泥'));

    const soupSources = getDishMultiSources('殺手薄餅', recipes, intermediate, items);
    assert.ok(soupSources.some(s => s.itemName === '酸奶油'));

    const customVariant = resolveIntermediateRecipe('義大利麵團', intermediate, { '義大利麵團': '蛇蛋版' });
    assert.ok(customVariant?.inputs.some(i => i.name === '蛇蛋'));
  });

  it('reads pump and furnace rates from machines.json in settlePlantInfrastructure', () => {
    const customMachines = machines.map(m =>
      m.name === '虛空熔爐' ? { ...m, powerOutput: 8, overclockPowerOutput: 32 } : m
    );
    const baseRes = settlePlantInfrastructure({
      powerMode: 'regular',
      waterDemand: 0,
      oilDemand: 0,
      processVoid: 0,
      transformations: [],
      mainPower: 14,
      machines,
    });
    const customRes = settlePlantInfrastructure({
      powerMode: 'regular',
      waterDemand: 0,
      oilDemand: 0,
      processVoid: 0,
      transformations: [],
      mainPower: 14,
      machines: customMachines,
    });
    assert.ok(customRes.furnaces < baseRes.furnaces);
  });
});

describe('Phase 6B fluidSplit & buildUnifiedRecipeTree', () => {
  it('merges equal-split fluid consumers when sufficient and splits when higher demand would starve', () => {
    // 1 fermenter @ 0.4 + 1 mixer @ 0.2 -> merged 1 blender gives 0.5 each (>= 0.4 & >= 0.2)
    const mergedRes = planFluidDistribution([
      { label: '發酵軟質奶酪', machine: '發酵罐', count: 1, perMachineDemand: 0.4 },
      { label: '混合蟑螂奶油', machine: '混合機', count: 1, perMachineDemand: 0.2 },
    ]);
    assert.equal(mergedRes.mode, 'merged');
    assert.equal(mergedRes.totalSuppliers, 1);

    // 1 fermenter @ 0.8 + 2 mixers @ 0.3 -> merged needs 3 blenders, split needs 2
    const splitRes = planFluidDistribution([
      { label: '發酵軟質奶酪', machine: '發酵罐', count: 1, perMachineDemand: 0.8 },
      { label: '混合蟑螂奶油', machine: '混合機', count: 2, perMachineDemand: 0.3 },
    ]);
    assert.equal(splitRes.mode, 'split');
    assert.equal(splitRes.totalSuppliers, 2);
    assert.equal(splitRes.mergedSuppliers, 3);
    assert.ok(splitRes.note?.includes('3 台'));

    // 1 fermenter @ 0.4 + 2 mixers @ 0.3 -> 2 blenders total
    const cookRes = planFluidDistribution([
      { label: '發酵軟質奶酪', machine: '發酵罐', count: 1, perMachineDemand: 0.4 },
      { label: '混合蟑螂奶油', machine: '混合機', count: 2, perMachineDemand: 0.3 },
    ]);
    assert.equal(cookRes.totalSuppliers, 2);
  });

  it('traces multi-hop spoilage aging chains and respects sourceOverrides', () => {
    const cheesePlatter = buildUnifiedRecipeTree('奶酪飛濺盤', recipes, intermediate, items, machines);
    assert.ok(cheesePlatter.agingChains.some(c => c.targetItem === '中等熟成奶酪' && c.totalSeconds === 20));
    assert.ok(cheesePlatter.agingChains.some(c => c.targetItem === '藍紋奶酪' && c.totalSeconds === 110));
    // 做法 A：僅保留發酵軟質奶酪，不生出假機器列
    assert.equal(cheesePlatter.processes.filter(p => p.processName.includes('藍紋奶酪')).length, 0);

    const defaultCrepe = buildUnifiedRecipeTree('殺手薄餅', recipes, intermediate, items, machines);
    assert.ok(defaultCrepe.processes.some(p => p.processName === '混合蟑螂奶油' && p.machine === '混合機'));
    assert.ok(defaultCrepe.agingChains.some(c => c.rawSourceItem === '蟑螂奶油' && c.targetItem === '酸奶油'));

    const yogurtCrepe = buildUnifiedRecipeTree('殺手薄餅', recipes, intermediate, items, machines, { '酸奶油': '蟑螂酸奶' });
    assert.ok(yogurtCrepe.agingChains.some(c => c.rawSourceItem === '蟑螂酸奶' && c.targetItem === '酸奶油'));
    assert.ok(!yogurtCrepe.processes.some(p => p.processName === '混合蟑螂奶油'));

    const spiderDumpling = buildUnifiedRecipeTree('咒語餃子', recipes, intermediate, items, machines, { '義大利麵團': '蜘蛛蛋版' });
    assert.ok(spiderDumpling.processes.some(p => p.processName === '重構蜘蛛蛋'));

    const snakeDumpling = buildUnifiedRecipeTree('咒語餃子', recipes, intermediate, items, machines);
    assert.ok(snakeDumpling.processes.some(p => p.processName === '重構蛇蛋'));

    // 怪物庫克先生 @ 12/分：平分需 2 台攪拌蟑螂奶 (+1 白醬 = 3 台攪拌機)
    const croque = buildUnifiedRecipeTree('怪物庫克先生', recipes, intermediate, items, machines, undefined, 0.2);
    const milkProc = croque.processes.find(p => p.processName === '攪拌蟑螂奶');
    assert.ok(milkProc && Math.ceil(0.2 / Number(milkProc.baseRate) - 1e-9) === 2);
  });

  it('passes 100% Stage 1 & Stage 2 Digital Twin audit across all 42 dishes without calculatorDb', () => {
    const audit = runFullPlantAudit();
    assert.equal(audit.totalDishes, 42);
    assert.equal(
      audit.healthyCount,
      42,
      `Faulty dishes: ${audit.results.filter(r => !r.isHealthy).map(r => `${r.dishName}(${r.faults.map(f => f.code).join(',')})`).join('; ')}`
    );
  });
});
