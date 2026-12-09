import React from 'react';
import type { Item, IntermediateRecipe, Recipe } from '../../types';
import { getDishMultiSources } from '../../core/sourceOptions';

interface SourceOverridesEditorProps {
  dishName: string;
  recipes: readonly Recipe[];
  intermediate: readonly IntermediateRecipe[];
  items: readonly Item[];
  editingInputs: Recipe['inputs'];
  editingFluidType: string | null;
  sourceOverrides?: Record<string, string>;
  onChange: (nextOverrides: Record<string, string> | undefined) => void;
}

/**
 * 終端食譜多來源／替代配方預設指定面板（資料驅動：僅在該料理依賴樹內存在多來源物品時顯示）
 */
export const SourceOverridesEditor: React.FC<SourceOverridesEditorProps> = ({
  dishName,
  recipes,
  intermediate,
  items,
  editingInputs,
  editingFluidType,
  sourceOverrides,
  onChange,
}) => {
  const virtualRecipe: Recipe = {
    island: '',
    name: dishName || '__draft__',
    machine: '自動廚師機',
    fluidType: editingFluidType,
    fluidRate: editingFluidType ? 1 : 0,
    inputs: editingInputs,
    cycleTime: 5,
    outputCount: 1,
    sourceOverrides,
  };
  const virtualRecipes = recipes.some(r => r.name === virtualRecipe.name)
    ? recipes.map(r => (r.name === virtualRecipe.name ? virtualRecipe : r))
    : [...recipes, virtualRecipe];

  const multiSources = getDishMultiSources(
    virtualRecipe.name,
    virtualRecipes,
    intermediate,
    items,
    sourceOverrides
  );

  if (multiSources.length === 0) return null;

  return (
    <div className="bg-slate-950 p-3.5 rounded-xl border border-amber-500/30 space-y-2.5">
      <div className="flex items-center justify-between text-xs">
        <span className="font-bold text-amber-300">🔀 指定中間配方 / 熟成來源（選填）</span>
        <span className="text-[11px] text-slate-400">未指定時套用全庫預設做法</span>
      </div>

      <div className="space-y-2">
        {multiSources.map(({ itemName, options, defaultKey }) => {
          const currentVal = sourceOverrides?.[itemName] ?? '';
          return (
            <div key={itemName} className="grid grid-cols-1 sm:grid-cols-3 items-center gap-2 text-xs">
              <div className="font-semibold text-slate-200">{itemName}</div>
              <select
                value={currentVal}
                onChange={(e) => {
                  const next = { ...(sourceOverrides || {}) };
                  if (!e.target.value) delete next[itemName];
                  else next[itemName] = e.target.value;
                  onChange(Object.keys(next).length > 0 ? next : undefined);
                }}
                className="sm:col-span-2 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:ring-1 focus:ring-amber-500"
              >
                <option value="">跟隨預設（{options.find(o => o.key === defaultKey)?.key}）</option>
                {options.map(opt => (
                  <option key={opt.key} value={opt.key}>
                    {opt.key} — {opt.detail}
                  </option>
                ))}
              </select>
            </div>
          );
        })}
      </div>
    </div>
  );
};
