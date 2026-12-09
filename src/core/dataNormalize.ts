import type { Machine, Item, IntermediateRecipe, Recipe, RecipeInput } from '../types';

/** 將舊版空值寫法（"" / "無" / "-"）統一正規化為 null */
export function normalizeEmptyToNull(val: unknown): string | null {
  if (val === undefined || val === null) return null;
  const s = String(val).trim();
  if (!s || s === '無' || s === '-') return null;
  return s;
}

/** 將舊版逗號／頓號字串或空值正規化為乾淨的字串陣列 */
export function normalizeAttributes(attrs: unknown): string[] {
  if (Array.isArray(attrs)) {
    return attrs
      .map(s => String(s).trim())
      .filter(s => Boolean(s) && s !== '無' && s !== '-');
  }
  if (typeof attrs === 'string') {
    const trimmed = attrs.trim();
    if (!trimmed || trimmed === '無' || trimmed === '-') return [];
    return trimmed.split(/[,，、]/).map(s => s.trim()).filter(Boolean);
  }
  return [];
}

/** 移除湊格子用的假原料哨兵列 { name: "無", count: 0 } */
export function normalizeRecipeInputs(inputs: unknown): RecipeInput[] {
  if (!Array.isArray(inputs)) return [];
  return inputs
    .filter((inp): inp is RecipeInput => {
      if (!inp || typeof inp !== 'object') return false;
      const name = String((inp as RecipeInput).name ?? '').trim();
      const count = Number((inp as RecipeInput).count ?? 0);
      if (!name) return false;
      if (name === '無' && count === 0) return false;
      return true;
    })
    .map(inp => ({
      name: String(inp.name).trim(),
      count: Number(inp.count ?? 0),
    }));
}

export function normalizeMachines(raw: readonly unknown[]): Machine[] {
  return (raw || []).map(item => {
    const m = item as Record<string, unknown>;
    return {
      ...(m as unknown as Machine),
      fluidType: normalizeEmptyToNull(m.fluidType),
      fluidRate: Number(m.fluidRate ?? 0),
      baseRate: normalizeEmptyToNull(m.baseRate),
      notes: normalizeEmptyToNull(m.notes),
    };
  });
}

export function normalizeItems(raw: readonly unknown[]): Item[] {
  return (raw || []).map(entry => {
    const it = entry as Record<string, unknown>;
    const out: Item = {
      island: String(it.island ?? ''),
      name: String(it.name ?? ''),
      source: normalizeEmptyToNull(it.source),
      isPerishable: Boolean(it.isPerishable),
      spoilTime: it.spoilTime === undefined || it.spoilTime === '' ? null : (it.spoilTime as number | string | null),
      spoilProduct: normalizeEmptyToNull(it.spoilProduct),
      attributes: normalizeAttributes(it.attributes),
      notes: normalizeEmptyToNull(it.notes),
    };
    if (it.isFluid === true) out.isFluid = true;
    if (typeof it.icon === 'string' && it.icon) out.icon = it.icon;
    return out;
  });
}

export function normalizeIntermediateRecipes(raw: readonly unknown[]): IntermediateRecipe[] {
  return (raw || []).map(entry => {
    const r = entry as Record<string, unknown>;
    const variant = normalizeEmptyToNull(r.variant);
    const out: IntermediateRecipe = {
      name: String(r.name ?? ''),
      ...(variant ? { variant } : {}),
      machine: String(r.machine ?? ''),
      fluidType: normalizeEmptyToNull(r.fluidType),
      fluidRate: Number(r.fluidRate ?? 0),
      inputs: normalizeRecipeInputs(r.inputs),
      cycleTime: Number(r.cycleTime ?? 5),
      outputCount: Number(r.outputCount ?? 1),
      notes: normalizeEmptyToNull(r.notes),
    };
    if (typeof r.icon === 'string' && r.icon) out.icon = r.icon;
    return out;
  });
}

export function normalizeRecipes(raw: readonly unknown[]): Recipe[] {
  return (raw || []).map(entry => {
    const r = entry as Record<string, unknown>;
    const rawOverrides = r.sourceOverrides && typeof r.sourceOverrides === 'object' && !Array.isArray(r.sourceOverrides)
      ? Object.fromEntries(
          Object.entries(r.sourceOverrides as Record<string, unknown>)
            .filter(([k, v]) => k.trim() && typeof v === 'string' && v.trim())
            .map(([k, v]) => [k.trim(), (v as string).trim()])
        )
      : undefined;
    const out: Recipe = {
      island: String(r.island ?? ''),
      name: String(r.name ?? ''),
      machine: String(r.machine ?? ''),
      fluidType: normalizeEmptyToNull(r.fluidType),
      fluidRate: Number(r.fluidRate ?? 0),
      inputs: normalizeRecipeInputs(r.inputs),
      cycleTime: Number(r.cycleTime ?? 5),
      outputCount: Number(r.outputCount ?? 1),
      notes: normalizeEmptyToNull(r.notes),
    };
    if (rawOverrides && Object.keys(rawOverrides).length > 0) {
      out.sourceOverrides = rawOverrides;
    }
    if (typeof r.icon === 'string' && r.icon) out.icon = r.icon;
    return out;
  });
}
