import { Recipe, IntermediateRecipe, Item, Machine, CalculatorProcess } from '../../types';
import { PROCESS_ACTION_VERBS } from '../actionVerbs';
import { isNonMaterialInput, isNoneOrEnvFluid } from '../catalog';
import { resolveIntermediateRecipe } from '../sourceOptions';
import { isTerrainOrPlant } from './processIdentity';

export function generateProcessesFromRecipe(
  dishName: string,
  recipes: Recipe[],
  intermediateRecipes: IntermediateRecipe[],
  items: Item[],
  machines: Machine[],
  sourceOverrides?: Record<string, string>
): CalculatorProcess[] {
  const dishRec = recipes.find(r => r.name === dishName);
  if (!dishRec) return [];
  const mergedOverrides = { ...(dishRec.sourceOverrides || {}), ...(sourceOverrides || {}) };

  const processes: CalculatorProcess[] = [];
  const machMap = new Map(machines.map(m => [m.name, m]));

  const outCnt = dishRec.outputCount || 1;
  const cycle = dishRec.cycleTime || 5;
  const chefBaseRate = outCnt / cycle;
  const chefMach = machMap.get('自動廚師機');

  let order = 1;

  // 1. 終端組裝工序
  processes.push({
    dish: dishName,
    processName: '終端組裝',
    machine: '自動廚師機',
    baseRate: chefBaseRate,
    power: chefMach?.power || 0,
    goblins: chefMach?.goblins || 1,
    order: order++
  });

  // 2. 廣度優先遍歷向上追溯原料與中間配方
  const queue: { name: string; reqPerDish: number; path: string[] }[] = [];
  (dishRec.inputs || []).forEach(inp => {
    if (!isNonMaterialInput(inp.name) && inp.count > 0) {
      queue.push({ name: inp.name, reqPerDish: inp.count / outCnt, path: [dishName] });
    }
  });

  if (dishRec.fluidType && !isNoneOrEnvFluid(dishRec.fluidType)) {
    const fRate = dishRec.fluidRate || 1;
    const dishCycle = dishRec.cycleTime || 5;
    // 終端組裝單次耗時 dishCycle 秒，持續通入 fRate fl/s，單次耗水量 = fRate * dishCycle，產出 outCnt 份料理
    queue.push({ name: dishRec.fluidType, reqPerDish: (fRate * dishCycle) / outCnt, path: [dishName] });
  }

  interface InterNodeData {
    recipe: IntermediateRecipe;
    countPerDish: number;
  }
  const interMap = new Map<string, InterNodeData>();
  const rawMap = new Map<string, { machine: string; countPerDish: number }>();

  while (queue.length > 0) {
    const { name, reqPerDish, path } = queue.shift()!;
    if (isNonMaterialInput(name)) {
      continue;
    }

    const inter = resolveIntermediateRecipe(name, intermediateRecipes, mergedOverrides);
    if (inter) {
      const ikey = inter.name;

      // 原位轉化機制 (Injector In-situ Transformation Rule):
      // 注入機直接置於環境池中，單道料理只需 1 台注入機原位轉化，單次固定消耗 1 個辛香料 (0.2/s)，不隨下游流體抽取量倍增。
      if (inter.machine === '注入機') {
        if (!interMap.has(ikey)) {
          interMap.set(ikey, { recipe: inter, countPerDish: 1 });
          const newPath = [...path, ikey];
          (inter.inputs || []).forEach(inp => {
            if (!isNonMaterialInput(inp.name) && inp.count > 0) {
              queue.push({ name: inp.name, reqPerDish: inp.count * 1, path: newPath });
            }
          });
        }
        continue;
      }

      if (!interMap.has(ikey)) {
        interMap.set(ikey, { recipe: inter, countPerDish: 0 });
      }
      interMap.get(ikey)!.countPerDish += reqPerDish;

      // DAG 死循環防護：若在同一溯源路徑中重複出現則中斷；但允許多個不同下游工序匯流消費同一中間物料
      if (path.includes(ikey)) {
        continue;
      }

      const iOut = inter.outputCount || 1;
      const iCycle = inter.cycleTime || 5;
      const cycles = reqPerDish / iOut;
      const newPath = [...path, ikey];

      (inter.inputs || []).forEach(inp => {
        if (!isNonMaterialInput(inp.name) && inp.count > 0) {
          queue.push({ name: inp.name, reqPerDish: inp.count * cycles, path: newPath });
        }
      });
      if (inter.fluidType && !isNoneOrEnvFluid(inter.fluidType)) {
        const fRate = inter.fluidRate || 1;
        // 中間工序單週期耗時 iCycle 秒，持續通入 fRate fl/s，每週期耗液量 = fRate * iCycle
        queue.push({ name: inter.fluidType, reqPerDish: fRate * iCycle * cycles, path: newPath });
      }
    } else {
      if (isTerrainOrPlant(name)) {
        continue;
      }
      const it = items.find(i => i.name === name);
      let harvestMach = '收割機';
      const src = it?.source || '';
      if (src.includes('採掘') || src.includes('礦') || ['鹽', '石', '粉'].some(k => name.includes(k))) {
        harvestMach = '採掘機';
      } else if (src.includes('物質操縱') || src.includes('異界') || src.includes('重構') || ['史萊姆', '蟑螂', '蜘蛛', '蛇蛋', '骸骨', '仙子'].some(k => name.includes(k))) {
        harvestMach = '物質操縱機';
      }

      if (!rawMap.has(name)) {
        rawMap.set(name, { machine: harvestMach, countPerDish: 0 });
      }
      rawMap.get(name)!.countPerDish += reqPerDish;
    }
  }

  // 3. 轉換中間配方為工序節點
  const getVerb = (machine: string, rName: string): string => {
    if (PROCESS_ACTION_VERBS.test(rName)) return '';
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
  };

  interMap.forEach(data => {
    const r = data.recipe;
    const totalReq = data.countPerDish;
    const rOut = r.outputCount || 1;
    const rCycle = r.cycleTime || 5;
    const baseRate = totalReq > 0 ? (rOut / rCycle) / totalReq : (rOut / rCycle);
    const mInfo = machMap.get(r.machine);
    const pname = getVerb(r.machine, r.name) + r.name;

    processes.push({
      dish: dishName,
      processName: pname,
      machine: r.machine,
      baseRate,
      power: mInfo?.power || 0,
      goblins: mInfo?.goblins || 1,
      order: order++
    });
  });

  // 4. 轉換基礎原物料採集為工序節點（直接讀取 machines.json 產率設定）
  rawMap.forEach((data, rkey) => {
    const totalReq = data.countPerDish;
    const mach = data.machine;
    const mInfo = machMap.get(mach);
    let stdRate = mInfo?.outputRate && mInfo.outputRate > 0 ? mInfo.outputRate : 0.2;
    let pname = '採收' + rkey;

    if (mach === '採掘機') {
      pname = '開採' + rkey;
    } else if (mach === '物質操縱機') {
      pname = '重構' + rkey;
      const baseManip = mInfo?.outputRate && mInfo.outputRate > 0 ? mInfo.outputRate : 0.2;
      stdRate = (rkey.includes('蟑螂') || rkey.includes('史萊姆') || rkey.includes('骸骨')) ? baseManip * 2 : baseManip;
    }

    const baseRate = totalReq > 0 ? stdRate / totalReq : stdRate;

    processes.push({
      dish: dishName,
      processName: pname,
      machine: mach,
      baseRate,
      power: mInfo?.power || 0,
      goblins: mInfo?.goblins || 1,
      order: order++
    });
  });

  return processes;
}
