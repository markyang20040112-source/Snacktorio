import React from 'react';
import { Trash2 } from 'lucide-react';
import { SearchableSelect, SelectOption, SelectOptionGroup } from '../Common/SearchableSelect';

export interface InputRowItem {
  name: string;
  count: number;
}

interface InputRowsEditorProps {
  inputs: InputRowItem[];
  onChange: (nextInputs: InputRowItem[]) => void;
  rawMaterialGroups: SelectOptionGroup[];
  flatRawOptions: SelectOption[];
  defaultNewItemName: string;
  maxInputs?: number;
}

export const InputRowsEditor: React.FC<InputRowsEditorProps> = ({
  inputs,
  onChange,
  rawMaterialGroups,
  flatRawOptions,
  defaultNewItemName,
  maxInputs = 4,
}) => {
  const addRow = () => {
    if (inputs.length >= maxInputs) return;
    onChange([...inputs, { name: defaultNewItemName, count: 1 }]);
  };

  const removeRow = (idx: number) => {
    onChange(inputs.filter((_, i) => i !== idx));
  };

  const updateRow = (idx: number, patch: Partial<InputRowItem>) => {
    onChange(inputs.map((inp, i) => (i === idx ? { ...inp, ...patch } : inp)));
  };

  return (
    <div className="bg-slate-950 p-3.5 rounded-xl border border-slate-800 space-y-3 relative z-30">
      <div className="flex items-center justify-between">
        <div>
          <label className="text-xs font-bold text-slate-300">
            固體原料清單 (最多支援 {maxInputs} 項)
          </label>
          <p className="text-[11px] text-slate-400 mt-0.5">點擊選單可直接輸入關鍵字搜尋原料</p>
        </div>
        {inputs.length < maxInputs && (
          <button
            type="button"
            onClick={addRow}
            className="text-xs text-amber-400 hover:text-amber-300 font-bold"
          >
            + 新增原料
          </button>
        )}
      </div>

      {inputs.map((inp, idx) => {
        const isInList = flatRawOptions.some(opt => opt.value === inp.name);
        const rowGroups = (!isInList && inp.name)
          ? [
              ...rawMaterialGroups,
              {
                label: '✨ 當前原料',
                options: [{ value: inp.name, label: inp.name }]
              }
            ]
          : rawMaterialGroups;

        return (
          <div key={idx} className="flex items-center space-x-2 relative" style={{ zIndex: 10 - idx }}>
            <span className="text-xs text-slate-500 font-mono w-4 shrink-0">#{idx + 1}</span>
            <SearchableSelect
              groups={rowGroups}
              value={inp.name}
              onChange={(val) => updateRow(idx, { name: val })}
              placeholder="搜尋原料名稱或來源設備..."
              size="xs"
              className="flex-1"
            />

            <div className="flex items-center space-x-1 shrink-0">
              <input
                type="number"
                step="any"
                min="0.01"
                value={inp.count}
                onChange={(e) => updateRow(idx, { count: parseFloat(e.target.value) || 1 })}
                className="w-16 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-100 font-mono text-right focus:outline-none focus:ring-1 focus:ring-amber-500"
              />
              <span className="text-xs text-slate-400 font-mono">個</span>
            </div>

            {inputs.length > 1 && (
              <button
                type="button"
                onClick={() => removeRow(idx)}
                className="text-slate-500 hover:text-red-400 p-1 shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
};
