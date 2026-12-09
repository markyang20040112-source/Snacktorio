import { 
  getProcessOutputItem,
  getProcessInputItems,
  isScorchingDish
} from '../solver';
import { runParallelPlan } from '../parallelPlanner';
import { dataService } from '../../services/dataService';
import { simulateSandboxPhysics } from './sandboxPhysics';
import { makeNode, calculateFitView } from './sandboxNodeUtils';
import { 
  SandboxNodeData, 
  SandboxConnection, 
  SandboxBlueprint,
  SandboxPlanConfig,
  PortDefinition 
} from './sandboxTypes';
import { Recipe, IntermediateRecipe, Machine, Item } from '../../types';
import { ENV_FLUIDS, hasScorchingAttr, hasItemAttribute, machineSpec } from '../catalog';
import { buildPowerModule, buildEnvFluidsModule } from './dishBlueprintPower';
import { applyHierarchicalLayout } from './dishBlueprintLayout';
import { routeSolidOutputs, partitionTargetsToSuppliers, SolidTargetSpec } from './dishBlueprintSplitter';

/**
 * 依據使用者自選之單道或多道料理、目標產量、發電模式與底料策略，動態生成完整沙盒產線藍圖
 */
export function buildPlantBlueprint(
  planConfig: SandboxPlanConfig,
  context?: {
    recipes?: Recipe[];
    items?: Item[];
    intermediate?: IntermediateRecipe[];
    machines?: Machine[];
    plan?: ReturnType<typeof runParallelPlan>;
  }
): SandboxBlueprint {
  const recipes = context?.recipes || dataService.getRecipes();
  const firstDishName = planConfig.plannedDishes[0]?.dishName || recipes[0]?.name || '';
  const primaryDish = recipes.find(r => r.name === firstDishName) || recipes[0];
  return buildDishBlueprint(primaryDish, 0, { ...context, planConfig });
}

/**
 * 為指定終端料理全自動推導並建置完整 100% 滿載且無虛假產能之最高效率沙盒產線藍圖
 * (純資料庫驅動、副產物折抵節省機台、可調比例分流器中轉、流體獨立專線、集中供液與統一電網平衡)
 */
export function buildDishBlueprint(
  dish: Recipe, 
  dishIndex: number = 0,
  context?: {
    recipes?: Recipe[];
    items?: Item[];
    intermediate?: IntermediateRecipe[];
    machines?: Machine[];
    /** 已以相同參數求得之規劃結果；省略時自行求解 */
    plan?: ReturnType<typeof runParallelPlan>;
    /** 自訂產線規劃參數（多料理、自訂產量、發電模式、底料策略） */
    planConfig?: SandboxPlanConfig;
  }
): SandboxBlueprint {
  const recipes: Recipe[] = context?.recipes || dataService.getRecipes();
  const machines: Machine[] = context?.machines || dataService.getMachines();
  const intermediateRecipes: IntermediateRecipe[] = context?.intermediate || dataService.getIntermediateRecipes();
  const items: Item[] = context?.items || dataService.getItems();
  const planConfig = context?.planConfig;
  const isCustomPlan = Boolean(planConfig);

  const plannedDishes = planConfig?.plannedDishes?.length
    ? planConfig.plannedDishes.map((d, i) => ({ id: i === 0 ? 'main' : `dish_${i}`, dishName: d.dishName, rateMin: d.rateMin }))
    : [{ id: 'main', dishName: dish.name, rateMin: 12 }];
  const powerMode = planConfig?.powerMode || 'overclock';
  const feedingStrategy = planConfig?.feedingStrategy || 'recycle';

  const isScorching = plannedDishes.some(d => isScorchingDish(d.dishName, items, recipes));
  const remedyRecipe = recipes.find(r => r.notes?.includes('中和') && hasScorchingAttr(r.notes));
  const remedyDishName = remedyRecipe?.name || '';
  const sludgeName = '虛空汙泥';

  // 1. 產線計算機規劃 (支援自訂產量、發電模式、底料策略與熾熱自動配產中和料理)
  const plan = context?.plan || runParallelPlan(
    plannedDishes,
    powerMode,
    feedingStrategy,
    recipes
  );

  const procs = plan.consolidated.processes;
  const nodes: SandboxNodeData[] = [];
  const connections: SandboxConnection[] = [];
  const neededEnvFluids = new Set<string>();

  const connectedInputs = new Set<string>();
  const inputKey = (nodeId: string, portId: string) => `${nodeId}\u0000${portId}`;
  const pushConn = (...conns: SandboxConnection[]) => {
    conns.forEach(c => {
      connections.push(c);
      connectedInputs.add(inputKey(c.toNodeId, c.toPortId));
    });
  };
  const isInputConnected = (nodeId: string, portId: string) => connectedInputs.has(inputKey(nodeId, portId));

  const allItemsSet = new Set<string>();
  items.forEach(i => allItemsSet.add(i.name));
  [...recipes, ...intermediateRecipes].forEach(r => {
    allItemsSet.add(r.name);
    (r.inputs || []).forEach(inp => { if (inp.name && inp.name !== '無') allItemsSet.add(inp.name); });
    if (r.fluidType && r.fluidType !== '無') allItemsSet.add(r.fluidType);
  });

  const baseCropItem = items.find(it => hasItemAttribute(it, '底料'))
    || items.find(it => it.source === '收割機' && it.name.includes('桂'))
    || items.find(it => it.source === '收割機' && it.island.includes('波莫拉'))
    || items.find(it => it.source === '收割機');
  const baseCropItemName = baseCropItem?.name || '';
  const pumpMachineName = machines.find(m => m.name.includes('泵'))?.name || '';


  const SPOIL_MAP = new Map<string, { product: string; time: number }>();
  items.forEach(item => {
    if (item.isPerishable && item.spoilProduct) {
      SPOIL_MAP.set(item.name, { product: item.spoilProduct, time: Number(item.spoilTime) || 15 });
    }
  });

  const procNodesMap = new Map<string, SandboxNodeData[]>();
  const procOutputMap = new Map<string, { name: string; isFluid: boolean }>();
  const transPumpMap = new Map<string, SandboxNodeData>();
  const transPumpListMap = new Map<string, SandboxNodeData[]>();
  const splitterCounter = { current: 0 };

  // 2. 實例化各工序之實體機台節點 (實裝精省機台數與足額產能保證)
  procs.forEach((p, pIdx) => {
    if (p.isBaseFeeder) {
      const feederCount = p.parallelRounded ?? 0;
      if (feederCount <= 0) return;
      const harvesterSpec = machineSpec('收割機', machines);
      const feederList: SandboxNodeData[] = [];
      for (let fIdx = 0; fIdx < feederCount; fIdx++) {
        const nodeId = `base-feeder-${dishIndex}-${fIdx}`;
        const fNode = makeNode({
          id: nodeId,
          type: 'machine',
          title: `採收：${baseCropItemName} (底料專供 #${fIdx + 1})`,
          machineName: '收割機',
          recipeName: baseCropItemName,
          x: 200,
          y: 100 + fIdx * 240,
          baseCycleTime: 5,
          baseOutputCount: 1,
          basePowerConsumption: harvesterSpec.power,
          baseGoblins: harvesterSpec.goblins,
          inputs: [],
          outputs: [{ id: `out-${baseCropItemName}`, name: baseCropItemName, type: 'solid', rateProvided: 0.2 }]
        });
        nodes.push(fNode);
        feederList.push(fNode);
      }
      procNodesMap.set(p.processName, feederList);
      procOutputMap.set(p.processName, { name: baseCropItemName, isFluid: false });
      return;
    }

    if (p.machine === '自動廚師機') {
      const chefSpec = machineSpec('自動廚師機', machines);
      const instanceList: SandboxNodeData[] = [];
      let chefVisualIdx = 0;
      p.dishDemands.forEach((dem, dIdx) => {
        const isPepto = Boolean(isScorching && remedyDishName && dem.dishName === remedyDishName && !plannedDishes.some(pd => pd.dishName === remedyDishName));
        const dObj = recipes.find(r => r.name === dem.dishName) || dish;
        const chefCount = isCustomPlan ? Math.max(1, dem.countRounded || 1) : 1;

        for (let cIdx = 0; cIdx < chefCount; cIdx++) {
          const unitShare = isCustomPlan
            ? Math.min(1.0, Math.max(0.01, Number((dem.demand - cIdx).toFixed(4))))
            : (isPepto ? 1.0 : Math.min(1.0, dem.demand || 1.0));
          const baseId = isPepto
            ? `proc-pepto-chef-${dishIndex}`
            : (plannedDishes.length > 1 ? `proc-main-chef-${dishIndex}-${dIdx}` : `proc-main-chef-${dishIndex}`);
          const nodeId = chefCount > 1 ? `${baseId}-${cIdx}` : baseId;

          const craftsPerSec = isPepto
            ? (isCustomPlan ? 0.2 * unitShare : (12 / 60) / (dObj.outputCount || 1))
            : 0.2 * unitShare;
          const inputs: PortDefinition[] = [];
          (dObj.inputs || []).forEach(inp => {
            if (inp.name && inp.name !== '無' && inp.count > 0) {
              inputs.push({
                id: `in-${inp.name}`,
                name: inp.name,
                type: 'solid',
                rateRequired: Number((craftsPerSec * inp.count).toFixed(3))
              });
            }
          });
          if (dObj.fluidType && dObj.fluidType !== '無') {
            inputs.push({
              id: `in-fluid-${dObj.fluidType}`,
              name: dObj.fluidType,
              type: 'fluid',
              rateRequired: isPepto ? Number((craftsPerSec * (dObj.cycleTime || 5) * (dObj.fluidRate || 1.0)).toFixed(3)) : (dObj.fluidRate || 1.0)
            });
            if (ENV_FLUIDS.includes(dObj.fluidType)) {
              neededEnvFluids.add(dObj.fluidType);
            }
          }

          const subTitle = chefCount > 1 ? ` #${cIdx + 1}` : '';
          const perChefRateMin = isCustomPlan || unitShare < 0.999
            ? Number((unitShare * 12 * (dObj.outputCount || 1)).toFixed(2))
            : 12;

          const chefNode = makeNode({
            id: nodeId,
            type: 'machine',
            title: `自動廚師機${subTitle} (${dem.dishName})`,
            machineName: '自動廚師機',
            recipeName: dem.dishName,
            targetRatePerMin: perChefRateMin,
            ...(!isPepto && unitShare < 0.999 ? { expectedEfficiency: Number(unitShare.toFixed(3)) } : {}),
            x: 1200,
            y: 100 + (isCustomPlan ? chefVisualIdx : dIdx) * 300,
            baseCycleTime: dObj.cycleTime || 5,
            baseOutputCount: dObj.outputCount || 1,
            basePowerConsumption: chefSpec.power,
            baseGoblins: chefSpec.goblins,
            inputs,
            outputs: [{
              id: `out-${dem.dishName}`,
              name: dem.dishName,
              type: 'solid',
              rateProvided: Number(((dObj.outputCount || 1) / (dObj.cycleTime || 5)).toFixed(3))
            }],
            isAutoPepto: isPepto
          });

          chefVisualIdx++;
          nodes.push(chefNode);
          instanceList.push(chefNode);
        }
      });

      procNodesMap.set(p.processName, instanceList);
      procOutputMap.set(p.processName, { name: dish.name, isFluid: false });
      return;
    }

    const refDishName = plannedDishes.length > 1 ? (p.dishDemands[0]?.dishName || dish.name) : dish.name;
    const outputInfo = getProcessOutputItem(p as any, refDishName, intermediateRecipes, allItemsSet);
    procOutputMap.set(p.processName, outputInfo);

    const instancesCount = Math.max(1, p.parallelRounded || 1);
    const instanceList: SandboxNodeData[] = [];
    const interDef = (p.recipeVariant
      ? intermediateRecipes.find(r => r.name === outputInfo.name && r.variant === p.recipeVariant)
      : undefined)
      || intermediateRecipes.find(r => r.name === outputInfo.name && r.machine === p.machine)
      || intermediateRecipes.find(r => r.name === p.processName || r.name === outputInfo.name);
    const machCycleTime = interDef?.cycleTime || 5;

    const isExclusivelyPepto = Boolean(remedyDishName && p.dishDemands.length === 1 && p.dishDemands[0].dishName === remedyDishName && !(isCustomPlan && plannedDishes.some(pd => pd.dishName === remedyDishName)));
    const inputInfos = getProcessInputItems(p as any, refDishName, procs as any, recipes, intermediateRecipes);

    for (let instIdx = 0; instIdx < instancesCount; instIdx++) {
      const nodeId = `proc-${dishIndex}-${pIdx}-${instIdx}`;
      const inputs: PortDefinition[] = [];

      inputInfos.forEach(inp => {
        if (p.machine === '注入機' && inp.isFluid) return;
        if (!inp.name || inp.name === '無') return;
        const solidReq = Number(((inp.count || 1) / machCycleTime).toFixed(3));
        inputs.push({
          id: inp.isFluid ? `in-fluid-${inp.name}` : `in-${inp.name}`,
          name: inp.name,
          type: inp.isFluid ? 'fluid' : 'solid',
          rateRequired: inp.isFluid ? (inp.count || (p.machine === '混合機' ? 0.5 : 1.0)) : solidReq
        });
        if (inp.isFluid && ENV_FLUIDS.includes(inp.name)) {
          neededEnvFluids.add(inp.name);
        }
      });

      if (p.machine === '物質操縱機') {
        neededEnvFluids.add('虛空');
        if (!inputs.some(inp => inp.name === '虛空')) {
          inputs.push({ id: 'in-fluid-虛空', name: '虛空', type: 'fluid', rateRequired: 1.0 });
        }

        // 檢查是否有副產物目標指向此工序的槽位 2 (即雙槽湊數機台)
        const allTargets = procs.flatMap(pr => 
          (pr.downstreamTargets || []).flatMap((g: any) => g.targets ? g.targets : [g])
        );
        const slot2Target = allTargets.find((dt: any) => dt.isByproduct && dt.processName === p.processName && dt.baseSlot === 2);

        if (slot2Target) {
          const slot1Target = allTargets.find((dt: any) => dt.isByproduct && dt.processName === p.processName && (dt.baseSlot === 1 || !dt.baseSlot));
          const r1 = slot1Target?.flowRate || 0.10;
          const r2 = slot2Target.flowRate || 0.10;
          inputs.push({ id: 'in-base-1', name: '任意物品 (槽1)', type: 'solid', rateRequired: r1 });
          inputs.push({ id: 'in-base-2', name: '任意物品 (槽2)', type: 'solid', rateRequired: r2 });
        } else {
          if (!inputs.some(inp => inp.name === '任意物品' || inp.name === '重構底料' || inp.id === 'in-base')) {
            inputs.push({ id: 'in-base', name: '任意物品', type: 'solid', rateRequired: 0.2 });
          }
        }
      }

      if (interDef && interDef.fluidType && ENV_FLUIDS.includes(interDef.fluidType) && p.machine !== '注入機') {
        neededEnvFluids.add(interDef.fluidType);
        if (!inputs.some(inp => inp.name === interDef.fluidType)) {
          inputs.push({ id: `in-fluid-${interDef.fluidType}`, name: interDef.fluidType, type: 'fluid', rateRequired: interDef.fluidRate || 1.0 });
        }
      }

      const isFluidMach = outputInfo.isFluid;
      const machOutputCount = interDef?.outputCount || (outputInfo.name === '泥沼蟑螂' ? 2 : 1);
      const machRate = p.machine === '注入機' ? 999 : (isFluidMach ? 1.0 : Number((machOutputCount / machCycleTime).toFixed(3)));

      const machSpec = machineSpec(p.machine, machines);
      const machPower = machSpec.power;
      const machGoblins = machSpec.goblins;
      const subTitle = instancesCount > 1 ? ` #${instIdx + 1}` : '';

      const node = makeNode({
        id: nodeId,
        type: 'machine',
        title: `${p.processName}${subTitle} (${p.machine})`,
        machineName: p.machine,
        recipeName: outputInfo.name,
        x: 400 + pIdx * 100,
        y: 100 + instIdx * 250,
        baseCycleTime: machCycleTime,
        baseOutputCount: machOutputCount,
        basePowerConsumption: machPower,
        baseGoblins: machGoblins,
        inputs,
        outputs: [{
          id: `out-${outputInfo.name}`,
          name: outputInfo.name,
          type: isFluidMach ? 'fluid' : 'solid',
          rateProvided: machRate
        }],
        isAutoPepto: isExclusivelyPepto
      });

      nodes.push(node);
      instanceList.push(node);

      if (p.machine === '注入機') {
        const transFluidName = outputInfo.name;
        const pumpSpec = machineSpec(pumpMachineName, machines);
        const manipSpec = machineSpec('物質操縱機', machines);
        const tTier = isCustomPlan
          ? plan.consolidated.sizedTransformations?.find(t => t.fluid === transFluidName)
          : undefined;
        const pumpSpecs = tTier
          ? [
              ...Array.from({ length: tTier.overclockPumps }, () => ({ isOc: true })),
              ...Array.from({ length: tTier.regularPumps }, () => ({ isOc: false }))
            ]
          : [{ isOc: false }];
        if (pumpSpecs.length === 0) pumpSpecs.push({ isOc: false });

        const createdTransPumps: SandboxNodeData[] = [];
        pumpSpecs.forEach(({ isOc }, tpIdx) => {
          const cap = isOc ? 8.0 : 2.0;
          const suffix = tpIdx === 0 ? `${dishIndex}-${pIdx}-${instIdx}` : `${dishIndex}-${pIdx}-${instIdx}-${tpIdx}`;
          const pumpNodeId = `pump-trans-${suffix}`;
          const transPumpNode = makeNode({
            id: pumpNodeId,
            type: 'pump',
            title: isOc ? `二級超頻${transFluidName}抽取泵機 (8.0 fl/s)` : `${transFluidName}抽取泵機`,
            machineName: pumpMachineName,
            powerMode: isOc ? 'overclock' : 'regular',
            pumpCapacity: cap,
            x: node.x + 180,
            y: node.y + tpIdx * 180,
            baseCycleTime: 1,
            baseOutputCount: cap,
            basePowerConsumption: pumpSpec.power,
            baseGoblins: pumpSpec.goblins,
            inputs: [
              { id: 'in-fluid', name: transFluidName, type: 'fluid', rateRequired: cap },
              ...(isOc ? [{ id: 'in-sludge', name: sludgeName, type: 'solid' as const, rateRequired: 0.2 }] : [])
            ],
            outputs: [{ id: `out-${transFluidName}`, name: transFluidName, type: 'fluid', rateProvided: cap }],
            isAutoPepto: isExclusivelyPepto
          });
          nodes.push(transPumpNode);
          createdTransPumps.push(transPumpNode);
          pushConn({
            id: tpIdx === 0 ? `c-trans-inj-${dishIndex}-${pIdx}-${instIdx}` : `c-trans-inj-${suffix}`,
            fromNodeId: node.id,
            fromPortId: `out-${transFluidName}`,
            toNodeId: transPumpNode.id,
            toPortId: 'in-fluid',
            itemOrFluidName: transFluidName,
            type: 'fluid',
            actualFlowRate: cap
          });

          if (isOc) {
            neededEnvFluids.add('虛空');
            const sludgeManipId = `sludge-manip-trans-${suffix}`;
            const sludgeNode = makeNode({
              id: sludgeManipId,
              type: 'machine',
              title: `物質操縱機 (供汙泥給${transFluidName}泵)`,
              machineName: '物質操縱機',
              recipeName: sludgeName,
              x: node.x + 60,
              y: node.y + tpIdx * 180 + 120,
              baseCycleTime: 5,
              baseOutputCount: 1,
              basePowerConsumption: manipSpec.power,
              baseGoblins: manipSpec.goblins,
              inputs: [{ id: 'in-fluid-虛空', name: '虛空', type: 'fluid', rateRequired: 1.0 }],
              outputs: [{ id: `out-${sludgeName}`, name: sludgeName, type: 'solid', rateProvided: 0.2 }]
            });
            nodes.push(sludgeNode);
            pushConn({
              id: `c-sludge-trans-${suffix}`,
              fromNodeId: sludgeNode.id,
              fromPortId: `out-${sludgeName}`,
              toNodeId: transPumpNode.id,
              toPortId: 'in-sludge',
              itemOrFluidName: sludgeName,
              type: 'solid',
              actualFlowRate: 0.2
            });
          }
        });

        transPumpMap.set(node.id, createdTransPumps[0]);
        transPumpListMap.set(node.id, createdTransPumps);
      }
    }

    procNodesMap.set(p.processName, instanceList);
  });

  // 3. 下游物料精準路由與分流器配置 (完全由 downstreamTargets 驅動，含副產物折抵與流體均分)
  procs.forEach((p, pIdx) => {
    if (p.isBaseFeeder) return;
    const fromNodes = procNodesMap.get(p.processName)!;
    const outputInfo = procOutputMap.get(p.processName)!;
    if (!fromNodes || fromNodes.length === 0) return;

    const solidTargets: SolidTargetSpec[] = [];
    const fluidTargets: { toNode: SandboxNodeData; toPort: PortDefinition; flowRate: number }[] = [];

    // 常規下游目標匹配與副產物折抵 (直接由 downstreamTargets 驅動)
    const allocatedInputs = new Set<string>();
    (p.downstreamTargets || []).forEach(group => {
      (group.targets || []).forEach(dt => {
        if (dt.isByproduct) {
          const toNodes = procNodesMap.get(dt.processName) || [];
          for (const rn of toNodes) {
            const inBasePort = rn.inputs.find(inp => 
              (dt.baseSlot === 2 
                ? (inp.id === 'in-base-2' || inp.name.includes('槽2'))
                : (inp.id === 'in-base' || inp.id === 'in-base-1' || inp.name === '重構底料' || inp.name === '任意物品' || inp.name.includes('槽1'))) &&
              !isInputConnected(rn.id, inp.id) &&
              !allocatedInputs.has(inputKey(rn.id, inp.id))
            );
            if (inBasePort) {
              allocatedInputs.add(inputKey(rn.id, inBasePort.id));
              solidTargets.push({
                toNode: rn,
                toPort: inBasePort,
                flowRate: dt.flowRate || 0.20,
                isByproduct: true
              });
              break;
            }
          }
          return;
        }

        let targetProcessName = dt.processName;
        let toNodes: SandboxNodeData[] | undefined;

        if (targetProcessName === '終端組裝' || dt.machine === '自動廚師機') {
          const chefNodes = procNodesMap.get('終端組裝') || [];
          if (group.dishName) {
            toNodes = chefNodes.filter(cn => cn.recipeName === group.dishName);
          }
          if (!toNodes || toNodes.length === 0) toNodes = chefNodes;
        } else {
          toNodes = procNodesMap.get(targetProcessName);
          if (!toNodes || toNodes.length === 0) {
            const variantMatch = Array.from(procNodesMap.entries()).find(([k]) => k.startsWith(`${targetProcessName}（`));
            if (variantMatch) {
              toNodes = variantMatch[1];
            } else if (dt.processName === group.dishName || dt.processName === dish.name || Boolean(remedyDishName && dt.processName === remedyDishName)) {
              const chefNodes = procNodesMap.get('終端組裝') || [];
              if (group.dishName) {
                toNodes = chefNodes.filter(cn => cn.recipeName === group.dishName);
              }
              if (!toNodes || toNodes.length === 0) toNodes = chefNodes;
            }
          }
        }

        if (!toNodes || toNodes.length === 0) return;

        const availableNodes = toNodes.filter(node => 
          node.inputs.some(inp => 
            inp.name === outputInfo.name && 
            !isInputConnected(node.id, inp.id) &&
            !allocatedInputs.has(inputKey(node.id, inp.id))
          )
        );

        if (availableNodes.length === 0) return;

        // 檢查 group.targets 是否已經為每台實體下游設備拆分獨立 target 條目
        const sameProcEntries = (group.targets || []).filter(t => t.processName === dt.processName && !t.isByproduct);
        const isOnePerInstance = sameProcEntries.length > 1 || sameProcEntries.length === toNodes.length;
        const matchingNodes = isOnePerInstance ? [availableNodes[0]] : availableNodes;

        const getNodeLoadWeight = (node: SandboxNodeData) => {
          if (node.machineName === '自動廚師機') {
            return node.expectedEfficiency ?? 1.0;
          }
          const outConns = connections.filter(c => c.fromNodeId === node.id && !c.id.includes('byp'));
          return outConns.reduce((sum, c) => sum + c.actualFlowRate, 0);
        };

        const getNodeRequiredUtil = (node: SandboxNodeData): number => {
          if (node.machineName === '自動廚師機') {
            return node.expectedEfficiency ?? 1.0;
          }
          const outConns = connections.filter(c => c.fromNodeId === node.id);
          const totalOutFlow = outConns.reduce((sum, c) => sum + c.actualFlowRate, 0);
          const maxOut = node.outputs[0]?.rateProvided || 0.2;
          if (totalOutFlow > 0 && maxOut > 0 && maxOut < 900) {
            return Math.min(1.0, totalOutFlow / maxOut);
          }
          return 1.0;
        };

        const nodeOutgoingLoads = matchingNodes.map(getNodeLoadWeight);
        const totalOutgoingLoad = nodeOutgoingLoads.reduce((a, b) => a + b, 0);
        const hasDistinctLoads = totalOutgoingLoad > 0 && nodeOutgoingLoads.some(l => Math.abs(l - nodeOutgoingLoads[0]) > 0.001);

        matchingNodes.forEach((tn, mIdx) => {
          const pInp = tn.inputs.find(inp => 
            inp.name === outputInfo.name && 
            !isInputConnected(tn.id, inp.id) &&
            !allocatedInputs.has(inputKey(tn.id, inp.id))
          )!;
          allocatedInputs.add(inputKey(tn.id, pInp.id));

          let calculatedReq: number;
          if (isCustomPlan && pInp.type === 'solid') {
            calculatedReq = (pInp.rateRequired || 0.2) * getNodeRequiredUtil(tn);
          } else if (dt.flowRate && hasDistinctLoads) {
            calculatedReq = dt.flowRate * (nodeOutgoingLoads[mIdx] / totalOutgoingLoad);
          } else {
            calculatedReq = dt.flowRate ? dt.flowRate / (matchingNodes.length || 1) : (pInp.rateRequired || 0.2);
          }
          const reqRate = Number(calculatedReq.toFixed(3));

          if (pInp.type === 'fluid') {
            fluidTargets.push({ toNode: tn, toPort: pInp, flowRate: reqRate });
          } else {
            solidTargets.push({ toNode: tn, toPort: pInp, flowRate: reqRate });
          }
        });
      });
    });

    // 多階時序發酵尋徑 (支援 1 階、2 階、3 階...熟成產物完整拓撲，消除 break 截斷)
    nodes.forEach(tn => {
      let current = outputInfo.name;
      const path: string[] = [];
      while (SPOIL_MAP.has(current)) {
        const next = SPOIL_MAP.get(current)!.product;
        path.push(next);
        const decayInp = tn.inputs.find(inp => inp.name === next && !isInputConnected(tn.id, inp.id) && !allocatedInputs.has(inputKey(tn.id, inp.id)));
        if (decayInp) {
          allocatedInputs.add(inputKey(tn.id, decayInp.id));
          let util = 1.0;
          if (isCustomPlan) {
            if (tn.machineName === '自動廚師機') {
              util = tn.expectedEfficiency ?? 1.0;
            } else {
              const outConns = connections.filter(c => c.fromNodeId === tn.id);
              const totalOutFlow = outConns.reduce((sum, c) => sum + c.actualFlowRate, 0);
              const maxOut = tn.outputs[0]?.rateProvided || 0.2;
              if (totalOutFlow > 0 && maxOut > 0 && maxOut < 900) {
                util = Math.min(1.0, totalOutFlow / maxOut);
              }
            }
          }
          const reqRate = Number(((decayInp.rateRequired || 0.2) * util).toFixed(3));
          solidTargets.push({
            toNode: tn,
            toPort: decayInp,
            flowRate: reqRate,
            decayPath: [...path]
          });
        }
        current = next;
      }
    });

    // 連續流體 1:1 專線直供與等額均分 (支援 1 台攪拌機 1:1 均供 2 個 0.5 fl/s 目標)
    if (outputInfo.isFluid || p.machine === '注入機') {
      const supplierNodes = (p.machine === '注入機' && fromNodes[0] && (transPumpListMap.get(fromNodes[0].id)?.length || 0) > 1)
        ? transPumpListMap.get(fromNodes[0].id)!
        : fromNodes;
      const partitionedFluid = partitionTargetsToSuppliers(supplierNodes, fluidTargets, 1.0, false, true);
      supplierNodes.forEach((rawFn, fIdx) => {
        const fn = (rawFn.machineName === '注入機' && transPumpMap.get(rawFn.id))
          ? transPumpMap.get(rawFn.id)!
          : rawFn;
        const outPort = fn.outputs[0];
        if (!outPort) return;

        const assignedFluid = partitionedFluid[fIdx] || [];

        assignedFluid.forEach((ft, aIdx) => {
          pushConn({
            id: `c-fl-${dishIndex}-${pIdx}-${fIdx}-${aIdx}`,
            fromNodeId: fn.id,
            fromPortId: outPort.id,
            toNodeId: ft.toNode.id,
            toPortId: ft.toPort.id,
            itemOrFluidName: outputInfo.name,
            type: 'fluid',
            actualFlowRate: ft.flowRate
          });
        });
      });
      return;
    }

    // 固體路由分流 (呼叫 routeSolidOutputs：均等直連、比例分流器、副產物直供)
    const partitionedSolid = partitionTargetsToSuppliers(fromNodes, solidTargets, 0.2, isCustomPlan);
    fromNodes.forEach((fn, fIdx) => {
      const outPort = fn.outputs[0];
      if (!outPort) return;

      const assignedTargets = partitionedSolid[fIdx] || [];
      if (assignedTargets.length === 0) return;

      const res = routeSolidOutputs(
        dishIndex,
        pIdx,
        fIdx,
        fn,
        outPort,
        outputInfo.name,
        assignedTargets,
        splitterCounter,
        SPOIL_MAP,
        isCustomPlan
      );

      nodes.push(...res.extraNodes);
      pushConn(...res.connections);
    });
  });

  // 4. 重構機底料滿載直供 (1:1 對接計算機底料收割機，每台嚴格滿載 0.20/s)
  const feederNodes = procNodesMap.get('底料作物採集 (收割機 底料專供)') || [];
  const unconReconNodes = nodes.filter(n => 
    (n.machineName === '物質操縱機' || n.machineName === '烤箱') && 
    n.inputs.some(inp => (inp.id === 'in-base' || inp.id.startsWith('in-base') || inp.name === '重構底料' || inp.name === '任意物品' || inp.name.includes('任意物品')) && !isInputConnected(n.id, inp.id))
  );

  unconReconNodes.forEach((targetRecon, rIdx) => {
    const inPort = targetRecon.inputs.find(inp => (inp.id === 'in-base' || inp.id.startsWith('in-base') || inp.name === '重構底料' || inp.name === '任意物品' || inp.name.includes('任意物品')) && !isInputConnected(targetRecon.id, inp.id));
    if (!inPort) return;

    const fNode = feederNodes[rIdx];
    if (fNode) {
      pushConn({
        id: `c-base-feeder-${dishIndex}-${rIdx}`,
        fromNodeId: fNode.id,
        fromPortId: fNode.outputs[0].id,
        toNodeId: targetRecon.id,
        toPortId: inPort.id,
        itemOrFluidName: baseCropItemName,
        type: 'solid',
        actualFlowRate: 0.20
      });
    }
  });

  // 5. 下方統一集中電網平衡 (對齊 settlePlantInfrastructure 發電熔爐、採煤機與供汙泥操縱機)
  const powerMod = buildPowerModule(
    dishIndex,
    plan.consolidated.furnaces,
    plan.consolidated.coalMiners,
    plan.consolidated.genSludgeManipulators,
    '煤炭',
    sludgeName,
    '虛空',
    '虛空熔爐',
    '採掘機',
    '物質操縱機'
  );
  if (plan.consolidated.genSludgeManipulators > 0) {
    neededEnvFluids.add('虛空');
  }

  // 6. 左側集中供液系統 (水 / 油 / 虛空統籌抽取與超頻自耗閉環，含發電供汙泥操縱機之虛空供應)
  const envMod = buildEnvFluidsModule(
    dishIndex,
    neededEnvFluids,
    [...nodes, ...powerMod.nodes],
    sludgeName,
    '虛空',
    pumpMachineName,
    '物質操縱機',
    isCustomPlan
      ? {
          '水': plan.consolidated.plantWater,
          '油': plan.consolidated.plantOil,
          '虛空': plan.consolidated.plantVoid
        }
      : undefined
  );
  nodes.push(...envMod.nodes, ...powerMod.nodes);
  pushConn(...envMod.connections, ...powerMod.connections);

  // 7. 三大區塊階層與端口通道佈局排版
  applyHierarchicalLayout(nodes, connections);

  // 8. 沙盒物理結算檢驗
  const sim = simulateSandboxPhysics(nodes, connections);

  const hotNote = isScorching ? `，並附帶【${remedyDishName}】自動中和解毒配產模組` : '';
  const initialView = calculateFitView(sim.updatedNodes, 1400, 800, 60);

  const titleLabel = isCustomPlan
    ? plannedDishes.map(d => `${d.dishName} ${d.rateMin}份/分`).join(' + ')
    : `${dish.name} (最高效率 12份/分)`;
  const mainDishesList = Array.from(new Set([
    ...plannedDishes.map(d => d.dishName),
    ...(isScorching && remedyDishName ? [remedyDishName] : [])
  ]));

  const blueprint: SandboxBlueprint = {
    id: isCustomPlan
      ? `bp_plan_${Date.now()}`
      : `bp_dish_${dishIndex + 1}_${dish.name.replace(/\s+/g, '_')}`,
    name: titleLabel,
    description: isCustomPlan
      ? `【${dish.island || '未知島嶼'}】${titleLabel} 完整自動化產線：依產線計算機規劃，支援副產物折抵、比例分流器中轉與統一電網閉環${hotNote}。`
      : `【${dish.island || '未知島嶼'}】${dish.name} 完整自動化產線：依產線計算機最高效率接法，支援副產物折抵、比例分流器中轉與統一電網閉環${hotNote}。`,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    pan: initialView.pan,
    zoom: initialView.zoom,
    ...(planConfig ? { planConfig } : {}),
    stats: {
      machineCount: nodes.filter(n => n.type === 'machine' || n.type === 'generator' || n.type === 'pump').length,
      powerLoad: Number(sim.metrics.totalPowerLoad.toFixed(2)),
      mainDishes: mainDishesList
    },
    nodes: sim.updatedNodes,
    connections: sim.updatedConnections
  };

  return blueprint;
}
