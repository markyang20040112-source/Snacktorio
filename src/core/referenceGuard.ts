import type {
  CalculatorMaterial,
  CalculatorProcess,
  IntermediateRecipe,
  Item,
  Machine,
  Recipe,
} from '../types';

export type EntityKind = 'item' | 'machine' | 'intermediate' | 'recipe';

export interface EntityReference {
  table: string;
  target: string;
  field: string;
}

export interface ReferenceDataset {
  machines: Machine[];
  items: Item[];
  intermediate: IntermediateRecipe[];
  recipes: Recipe[];
}

export interface FullRenameDataset extends ReferenceDataset {
  calcProcesses: CalculatorProcess[];
  calcMaterials: CalculatorMaterial[];
}

/**
 * 查詢指定物品、機台、中間配方或食譜目前被哪些資料表引用（刪除前與改名前提示用）
 */
export function findEntityReferences(
  kind: EntityKind,
  name: string,
  dataset: ReferenceDataset
): EntityReference[] {
  const target = name.trim();
  if (!target) return [];
  const refs: EntityReference[] = [];

  if (kind === 'machine') {
    for (const r of dataset.recipes) {
      if (r.machine === target) {
        refs.push({ table: '終端料理', target: r.name, field: '使用機台' });
      }
    }
    for (const ir of dataset.intermediate) {
      if (ir.machine === target) {
        refs.push({ table: '中間配方', target: ir.name, field: '加工設備' });
      }
    }
    for (const it of dataset.items) {
      if (it.source === target) {
        refs.push({ table: '食材生化', target: it.name, field: '取得途徑' });
      }
    }
    return refs;
  }

  for (const r of dataset.recipes) {
    if (r.fluidType === target) {
      refs.push({ table: '終端料理', target: r.name, field: '持續組裝流體' });
    }
    if ((r.inputs || []).some(inp => inp.name === target)) {
      refs.push({ table: '終端料理', target: r.name, field: '固體食材輸入' });
    }
    if (r.sourceOverrides && (target in r.sourceOverrides || Object.values(r.sourceOverrides).includes(target))) {
      refs.push({ table: '終端料理', target: r.name, field: '指定來源覆寫' });
    }
  }

  for (const ir of dataset.intermediate) {
    if (ir.fluidType === target) {
      refs.push({ table: '中間配方', target: ir.name, field: '所需液體' });
    }
    if ((ir.inputs || []).some(inp => inp.name === target)) {
      refs.push({ table: '中間配方', target: ir.name, field: '原料輸入' });
    }
    if (kind === 'item' && ir.name === target) {
      refs.push({ table: '中間配方', target: ir.name, field: '配方產物名稱' });
    }
  }

  for (const it of dataset.items) {
    if (it.spoilProduct === target) {
      refs.push({ table: '食材生化', target: it.name, field: '變質轉化產物' });
    }
  }

  return refs;
}

/**
 * 一鍵安全改名（純函式）：產生改名並同步更新全庫所有引用後的新資料複本，不改寫原陣列
 */
export function renameEntityCascade(
  kind: 'item' | 'machine' | 'intermediate',
  oldName: string,
  newName: string,
  dataset: FullRenameDataset
): {
  machines: Machine[];
  items: Item[];
  intermediate: IntermediateRecipe[];
  recipes: Recipe[];
  calcProcesses: CalculatorProcess[];
  calcMaterials: CalculatorMaterial[];
  updatedRefsCount: number;
} {
  const from = oldName.trim();
  const to = newName.trim();
  let updatedRefsCount = 0;

  if (!from || !to || from === to) {
    return { ...dataset, updatedRefsCount: 0 };
  }

  if (kind === 'machine') {
    const machines = dataset.machines.map(m => (m.name === from ? { ...m, name: to } : m));
    const items = dataset.items.map(it => {
      if (it.source === from) {
        updatedRefsCount++;
        return { ...it, source: to };
      }
      return it;
    });
    const intermediate = dataset.intermediate.map(ir => {
      if (ir.machine === from) {
        updatedRefsCount++;
        return { ...ir, machine: to };
      }
      return ir;
    });
    const recipes = dataset.recipes.map(r => {
      if (r.machine === from) {
        updatedRefsCount++;
        return { ...r, machine: to };
      }
      return r;
    });
    const calcProcesses = dataset.calcProcesses.map(cp => {
      if (cp.machine === from) {
        updatedRefsCount++;
        return { ...cp, machine: to };
      }
      return cp;
    });
    return {
      machines,
      items,
      intermediate,
      recipes,
      calcProcesses,
      calcMaterials: dataset.calcMaterials,
      updatedRefsCount,
    };
  }

  // item 或 intermediate（兩者產物名稱互相對應，改名時連帶更新所有配方原料、流體、腐壞產物與計算機材料表）
  const hasNewItem = dataset.items.some(it => it.name === to);
  const items = dataset.items.map(it => {
    let changed = false;
    let next = it;
    if (it.name === from && !hasNewItem) {
      if (kind === 'intermediate') updatedRefsCount++;
      next = { ...next, name: to };
      changed = true;
    }
    if (it.spoilProduct === from) {
      updatedRefsCount++;
      next = { ...next, spoilProduct: to };
      changed = true;
    }
    return changed ? next : it;
  });

  const intermediate = dataset.intermediate.map(ir => {
    let changed = false;
    let nextName = ir.name;
    let nextFluid = ir.fluidType;
    if (ir.name === from) {
      if (kind === 'item') updatedRefsCount++;
      nextName = to;
      changed = true;
    }
    if (ir.fluidType === from) {
      updatedRefsCount++;
      nextFluid = to;
      changed = true;
    }
    let inputsChanged = false;
    const nextInputs = (ir.inputs || []).map(inp => {
      if (inp.name === from) {
        updatedRefsCount++;
        inputsChanged = true;
        return { ...inp, name: to };
      }
      return inp;
    });
    if (!changed && !inputsChanged) return ir;
    return {
      ...ir,
      name: nextName,
      fluidType: nextFluid,
      inputs: inputsChanged ? nextInputs : ir.inputs,
    };
  });

  const recipes = dataset.recipes.map(r => {
    let fluidChanged = false;
    let nextFluid = r.fluidType;
    if (r.fluidType === from) {
      updatedRefsCount++;
      nextFluid = to;
      fluidChanged = true;
    }
    let inputsChanged = false;
    const nextInputs = (r.inputs || []).map(inp => {
      if (inp.name === from) {
        updatedRefsCount++;
        inputsChanged = true;
        return { ...inp, name: to };
      }
      return inp;
    });
    let overridesChanged = false;
    let nextOverrides = r.sourceOverrides;
    if (r.sourceOverrides && (from in r.sourceOverrides || Object.values(r.sourceOverrides).includes(from))) {
      nextOverrides = {};
      for (const [k, v] of Object.entries(r.sourceOverrides)) {
        const nk = k === from ? (updatedRefsCount++, overridesChanged = true, to) : k;
        const nv = v === from ? (updatedRefsCount++, overridesChanged = true, to) : v;
        nextOverrides[nk] = nv;
      }
    }
    if (!fluidChanged && !inputsChanged && !overridesChanged) return r;
    return {
      ...r,
      fluidType: nextFluid,
      inputs: inputsChanged ? nextInputs : r.inputs,
      ...(overridesChanged ? { sourceOverrides: nextOverrides } : {}),
    };
  });

  const calcMaterials = dataset.calcMaterials.map(cm => {
    if (cm.material === from) {
      updatedRefsCount++;
      return { ...cm, material: to };
    }
    return cm;
  });

  return {
    machines: dataset.machines,
    items,
    intermediate,
    recipes,
    calcProcesses: dataset.calcProcesses,
    calcMaterials,
    updatedRefsCount,
  };
}
