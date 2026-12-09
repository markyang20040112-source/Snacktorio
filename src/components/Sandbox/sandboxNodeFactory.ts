import { SandboxNodeData, SandboxConnection, PortDefinition } from '../../core/sandbox/sandboxTypes';
import { makeNode, configureDishNodeRates } from '../../core/sandbox/sandboxNodeUtils';
import { isScorchingDish } from '../../core/solver';
import { isFluidName, rawSourceMachine, machineSpec, findRemedyRecipe } from '../../core/catalog';
import { Machine, Item, IntermediateRecipe, Recipe } from '../../types';
import { InfrastructureType } from './SandboxCatalogSidebar';

export function getDefaultSandboxNodes(): SandboxNodeData[] {
  return [
    makeNode({
      id: 'gen-1',
      type: 'generator',
      title: '虛空熔爐 (常規發電)',
      machineName: '虛空熔爐',
      powerMode: 'regular',
      x: 80,
      y: 100,
      baseCycleTime: 10,
      baseOutputCount: 1,
      basePowerConsumption: 4.0,
      baseGoblins: 1,
      inputs: [{ id: 'in-coal', name: '煤炭', type: 'solid', rateRequired: 0.1 }],
      outputs: []
    }),
    makeNode({
      id: 'miner-1',
      type: 'machine',
      title: '採煤機 (供煤)',
      machineName: '採掘機',
      x: 80,
      y: 320,
      baseCycleTime: 5,
      baseOutputCount: 1,
      basePowerConsumption: 1.0,
      baseGoblins: 1,
      inputs: [],
      outputs: [{ id: 'out-coal', name: '煤炭', type: 'solid', rateProvided: 0.2 }]
    })
  ];
}

export function getDefaultSandboxConnections(): SandboxConnection[] {
  return [{
    id: 'c-init-1',
    fromNodeId: 'miner-1',
    fromPortId: 'out-coal',
    toNodeId: 'gen-1',
    toPortId: 'in-coal',
    itemOrFluidName: '煤炭',
    type: 'solid',
    actualFlowRate: 0.1
  }];
}

/** 動態同步全廠熾熱菜餚總和產能至中和配餐終端方塊 */
export function syncAutoPeptoNodes(
  currentNodes: SandboxNodeData[],
  items: Item[],
  recipes: Recipe[],
  machines: Machine[]
): SandboxNodeData[] {
  const scorchingNodes = currentNodes.filter(n =>
    n.type === 'machine' &&
    n.recipeName &&
    isScorchingDish(n.recipeName, items, recipes)
  );
  const totalScorchingRate = scorchingNodes.reduce((sum, n) => sum + (n.targetRatePerMin || 12), 0);

  const remedyRecipe = findRemedyRecipe(recipes);
  const remedyName = remedyRecipe?.name;
  const chefMach = machines.find(m => m.name === '自動廚師機') || { name: '自動廚師機', power: 1.0, goblins: 3 };

  return currentNodes.map(node => {
    if (remedyName && node.recipeName === remedyName && (node.isAutoPepto || node.autoPeptoTrackingRate !== undefined)) {
      if (totalScorchingRate > 0 && remedyRecipe) {
        const updated = configureDishNodeRates(node, totalScorchingRate, remedyRecipe, chefMach as Machine);
        return {
          ...updated,
          autoPeptoTrackingRate: totalScorchingRate,
          statusNote: `🌶️ 隨 ${scorchingNodes.length} 道熾熱菜餚連動 (總和 ${totalScorchingRate} 份/分)`
        };
      } else {
        return {
          ...node,
          autoPeptoTrackingRate: 0,
          statusNote: '⚠️ 畫布上無熾熱菜餚連動'
        };
      }
    }
    return node;
  });
}

export function buildAddedMachineNodes(params: {
  mach: Machine;
  recipeOrInter?: IntermediateRecipe | Recipe;
  pan: { x: number; y: number };
  fluidNames: Set<string>;
  items: Item[];
  recipes: Recipe[];
  machines: Machine[];
  existingNodes: SandboxNodeData[];
}): { addedNodes: SandboxNodeData[]; selectedId: string } {
  const { mach, recipeOrInter, pan, fluidNames, items, recipes, machines, existingNodes } = params;
  const id = `node-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;

  const inputs: SandboxNodeData['inputs'] = [];
  if (recipeOrInter) {
    (recipeOrInter.inputs || []).forEach((inp, idx) => {
      if (inp.name && !inp.name.startsWith('無') && inp.count > 0) {
        inputs.push({
          id: `in-${idx}-${inp.name}`,
          name: inp.name,
          type: 'solid',
          rateRequired: Number((inp.count / (recipeOrInter.cycleTime || 5)).toFixed(3))
        });
      }
    });
    // 注入機為環境原位轉化設備，直接置於池中，不需要外採管道供水/供油！
    if (recipeOrInter.fluidType && recipeOrInter.fluidType !== '無' && mach.name !== '注入機') {
      inputs.push({
        id: `in-fluid-${recipeOrInter.fluidType}`,
        name: recipeOrInter.fluidType,
        type: 'fluid',
        rateRequired: recipeOrInter.fluidRate || 1.0
      });
    }
  }

  const outputs: SandboxNodeData['outputs'] = [];
  if (recipeOrInter) {
    const isOutFluid = isFluidName(recipeOrInter.name, fluidNames, items) || mach.name === '注入機';
    const rate = mach.name === '注入機'
      ? 999
      : isOutFluid
        ? (recipeOrInter.outputCount && recipeOrInter.cycleTime ? recipeOrInter.outputCount / recipeOrInter.cycleTime : 1.0)
        : ((recipeOrInter.outputCount || 1) / (recipeOrInter.cycleTime || 5));

    outputs.push({
      id: `out-${recipeOrInter.name}`,
      name: recipeOrInter.name,
      type: isOutFluid ? 'fluid' : 'solid',
      rateProvided: Number(rate.toFixed(3))
    });
  }

  const rawNode: SandboxNodeData = makeNode({
    id,
    type: 'machine',
    title: recipeOrInter ? recipeOrInter.name : mach.name,
    machineName: mach.name,
    recipeName: recipeOrInter?.name,
    x: -pan.x + 350 + Math.random() * 60,
    y: -pan.y + 200 + Math.random() * 60,
    baseCycleTime: recipeOrInter?.cycleTime || 5,
    baseOutputCount: recipeOrInter?.outputCount || 1,
    basePowerConsumption: mach.power,
    baseGoblins: mach.goblins,
    inputs,
    outputs
  });

  const isDish = recipeOrInter && recipes.some(r => r.name === recipeOrInter.name);
  let finalNewNode = rawNode;
  if (isDish && recipeOrInter) {
    finalNewNode = configureDishNodeRates(rawNode, 12, recipeOrInter as Recipe, mach);
  }

  // 若為熾熱料理，自動加入中和配餐終端方塊並動態連動產能
  if (isDish && recipeOrInter && isScorchingDish(recipeOrInter.name, items, recipes)) {
    const remedyRecipe = findRemedyRecipe(recipes);
    if (remedyRecipe && !existingNodes.some(n => n.recipeName === remedyRecipe.name)) {
      const chefMach = machineSpec('自動廚師機', machines);
      const peptoId = `node-pepto-${Date.now()}`;
      const peptoRawNode: SandboxNodeData = makeNode({
        id: peptoId,
        type: 'machine',
        title: remedyRecipe.name,
        machineName: '自動廚師機',
        recipeName: remedyRecipe.name,
        island: remedyRecipe.island,
        x: finalNewNode.x + 30,
        y: finalNewNode.y + 240,
        baseCycleTime: remedyRecipe.cycleTime || 5,
        baseOutputCount: remedyRecipe.outputCount || 10,
        basePowerConsumption: chefMach.power,
        baseGoblins: chefMach.goblins,
        isAutoPepto: true,
        inputs: [],
        outputs: []
      });
      const peptoNode = configureDishNodeRates(peptoRawNode, 12, remedyRecipe, chefMach as Machine);
      return { addedNodes: [finalNewNode, peptoNode], selectedId: finalNewNode.id };
    }
  }

  return { addedNodes: [finalNewNode], selectedId: finalNewNode.id };
}

export function buildHarvesterNode(params: {
  item: Item;
  pan: { x: number; y: number };
  machines: Machine[];
}): SandboxNodeData {
  const { item, pan, machines } = params;
  const id = `item-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;

  let machName = '收割機';
  let titlePrefix = '採收';
  let baseInputs: SandboxNodeData['inputs'] = [];
  let outCount = 1;
  const cycleTime = 5;

  const rawMach = rawSourceMachine(item);
  if (rawMach === '物質操縱機') {
    machName = '物質操縱機';
    outCount = item.name === '泥沼蟑螂' ? 2 : 1;
    if (item.name === '虛空汙泥') {
      titlePrefix = '空載凝結';
      baseInputs = [{ id: 'in-void', name: '虛空', type: 'fluid', rateRequired: 1.0 }];
    } else {
      titlePrefix = '重構';
      baseInputs = [
        { id: 'in-base', name: '任意物品', type: 'solid', rateRequired: 0.2 },
        { id: 'in-void', name: '虛空', type: 'fluid', rateRequired: 1.0 }
      ];
    }
  } else if (rawMach === '採掘機') {
    machName = '採掘機';
    titlePrefix = '開採';
  }

  const mach = machineSpec(machName, machines);
  const outRate = rawMach === '物質操縱機'
    ? Number(((mach.outputRate && mach.outputRate > 0 ? mach.outputRate : 0.2) * (outCount === 2 ? 2 : 1)).toFixed(3))
    : Number((mach.outputRate && mach.outputRate > 0 ? mach.outputRate : outCount / cycleTime).toFixed(3));

  return makeNode({
    id,
    type: 'machine',
    title: `${titlePrefix}：${item.name}`,
    machineName: machName,
    island: item.island,
    x: -pan.x + 350 + Math.random() * 60,
    y: -pan.y + 200 + Math.random() * 60,
    baseCycleTime: cycleTime,
    baseOutputCount: outCount,
    basePowerConsumption: mach.power,
    baseGoblins: mach.goblins,
    inputs: baseInputs,
    outputs: [{ id: `out-${item.name}`, name: item.name, type: 'solid', rateProvided: outRate }]
  });
}

export function buildInfrastructureNode(params: {
  type: InfrastructureType;
  subtype?: string;
  pan: { x: number; y: number };
  machines: Machine[];
  items: Item[];
}): SandboxNodeData {
  const { type, subtype, pan, machines, items } = params;
  const id = `infra-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;

  if (type === 'generator') {
    const furnaceSpec = machineSpec('虛空熔爐', machines);
    const regPower = furnaceSpec.powerOutput ?? 4.0;
    const ocPower = furnaceSpec.overclockPowerOutput ?? 16.0;
    const regFuel = furnaceSpec.fuelRate ?? 0.1;
    const ocFuel = furnaceSpec.overclockFuelRate ?? regFuel;
    return makeNode({
      id,
      type: 'generator',
      title: subtype === 'overclock' ? `虛空熔爐 (超頻發電 ${ocPower} FV/s)` : `虛空熔爐 (常規發電 ${regPower} FV/s)`,
      machineName: '虛空熔爐',
      powerMode: subtype === 'overclock' ? 'overclock' : 'regular',
      x: -pan.x + 350,
      y: -pan.y + 200,
      baseCycleTime: 10,
      baseOutputCount: 1,
      basePowerConsumption: subtype === 'overclock' ? ocPower : regPower,
      baseGoblins: furnaceSpec.goblins,
      inputs: subtype === 'overclock'
        ? [
            { id: 'in-coal', name: '煤炭', type: 'solid', rateRequired: ocFuel },
            { id: 'in-sludge', name: '虛空汙泥', type: 'solid', rateRequired: ocFuel }
          ]
        : [{ id: 'in-coal', name: '煤炭', type: 'solid', rateRequired: regFuel }],
      outputs: []
    });
  }

  if (type === 'pump') {
    const pumpSpec = machineSpec('虛空泵機', machines);
    const regPumpRate = pumpSpec.outputRate ?? 2.0;
    const ocPumpSludge = pumpSpec.overclockFuelRate ?? 0.2;
    const isGeneric = subtype === 'generic' || !subtype;
    const fluidName = isGeneric ? '通用流體' : subtype;
    const inputs: PortDefinition[] = [];
    if (isGeneric) {
      inputs.push({ id: 'in-fluid', name: '原位轉化液/環境池', type: 'fluid', rateRequired: regPumpRate });
    }
    inputs.push({ id: 'in-sludge', name: '虛空汙泥 (超頻)', type: 'solid', rateRequired: ocPumpSludge });

    return makeNode({
      id,
      type: 'pump',
      title: isGeneric ? '通用抽取泵機 (待接液源)' : `${fluidName}抽取泵機 (常規 ${regPumpRate} fl/s)`,
      machineName: '虛空泵機',
      powerMode: 'regular',
      x: -pan.x + 350,
      y: -pan.y + 200,
      baseCycleTime: 1,
      baseOutputCount: regPumpRate,
      basePowerConsumption: pumpSpec.power,
      baseGoblins: pumpSpec.goblins,
      efficiency: isGeneric ? 0 : 1.0,
      statusNote: isGeneric ? '⚠️ 待連接原位轉化液或環境池' : `正常運轉中 (常規 ${regPumpRate.toFixed(1)} fl/s)`,
      inputs,
      outputs: [{ id: 'out-fluid', name: isGeneric ? '流體' : fluidName, type: 'fluid', rateProvided: isGeneric ? 0 : 2.0 }]
    });
  }

  if (type === 'splitter') {
    return makeNode({
      id,
      type: 'splitter',
      title: '物品分流器 (待進料)',
      machineName: '分流器',
      x: -pan.x + 350,
      y: -pan.y + 200,
      baseCycleTime: 0,
      baseOutputCount: 1,
      basePowerConsumption: 0,
      baseGoblins: 0,
      efficiency: 0,
      statusNote: '⚠️ 待連接輸入物料',
      splitterMode: 'equal',
      splitterRatios: [1, 1],
      inputs: [{ id: 'in-item', name: '待分流物料', type: 'solid' }],
      outputs: [
        { id: 'out-item-1', name: '分流A (50%)', type: 'solid', rateProvided: 0 },
        { id: 'out-item-2', name: '分流B (50%)', type: 'solid', rateProvided: 0 }
      ]
    });
  }

  if (type === 'buffer_decay') {
    const perishItem = subtype ? items.find(i => i.name === subtype) : null;
    const rawName = perishItem?.name || '發酵原料';
    const prodName = perishItem?.spoilProduct || '熟成產物';
    const spoilSeconds = Number(perishItem?.spoilTime) || 15;

    return makeNode({
      id,
      type: 'buffer_decay',
      title: perishItem ? `發酵：${rawName} ➔ ${prodName}` : '發酵變質緩衝方塊',
      machineName: '發酵緩衝',
      recipeName: prodName,
      x: -pan.x + 350,
      y: -pan.y + 200,
      baseCycleTime: spoilSeconds,
      baseOutputCount: 1,
      basePowerConsumption: 0,
      baseGoblins: 0,
      efficiency: 0,
      statusNote: `⏳ 發酵需時 ${spoilSeconds}s (傳送帶長度 ≥ ${spoilSeconds} 格)`,
      inputs: [{ id: 'in-raw', name: rawName, type: 'solid', rateRequired: 0.2 }],
      outputs: [{ id: 'out-spoiled', name: prodName, type: 'solid', rateProvided: 0 }]
    });
  }

  const fluid = subtype || '油池';
  return makeNode({
    id,
    type: 'environment_pool',
    title: `環境資源：${fluid}`,
    x: -pan.x + 300,
    y: -pan.y + 150,
    baseCycleTime: 1,
    baseOutputCount: 999,
    basePowerConsumption: 0,
    baseGoblins: 0,
    inputs: [],
    outputs: [{ id: `out-env-${fluid}`, name: fluid.replace('池', ''), type: 'fluid', rateProvided: 999 }]
  });
}
