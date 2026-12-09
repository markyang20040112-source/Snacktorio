import React, { useState, useMemo } from 'react';
import { IntermediateRecipe, Machine, Item } from '../../types';
import { SearchableSelect, SelectOptionGroup } from '../Common/SearchableSelect';
import { Plus, Edit2, Trash2, Search, Lock, Sparkles } from 'lucide-react';
import { formatFractionOrDecimal } from '../../core/math';
import { ENV_FLUIDS, isNoneOrEnvFluid } from '../../core/catalog';
import { ItemIcon } from '../Common/ItemIcon';
import { IconUploader } from '../Common/IconUploader';
import { deriveMachineFormConfig } from './machineFormConfig';
import { EntityModal } from './EntityModal';
import { InputRowsEditor } from './InputRowsEditor';
import { useFeedback } from '../Common/FeedbackProvider';
import { normalizeEmptyToNull, normalizeRecipeInputs } from '../../core/dataNormalize';

interface IntermediateManagerProps {
  intermediate: IntermediateRecipe[];
  machines: Machine[];
  items: Item[];
  onSave: (recipes: IntermediateRecipe[]) => void;
  onConfirmDelete?: (name: string) => Promise<boolean>;
  onSafeRename?: (oldName: string, newName: string) => Promise<boolean>;
}

export const IntermediateManager: React.FC<IntermediateManagerProps> = ({
  intermediate,
  machines,
  items,
  onSave,
  onConfirmDelete,
  onSafeRename,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [editingRecipe, setEditingRecipe] = useState<IntermediateRecipe | null>(null);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [isRenaming, setIsRenaming] = useState(false);
  const [renameDraft, setRenameDraft] = useState('');
  const { toast, confirm } = useFeedback();

  // 由資料推導所有流體名稱集合（環境流體 + 配方 fluidType + 液體產出機台 + items.isFluid）
  const fluidNames = useMemo(() => {
    const set = new Set<string>(ENV_FLUIDS);
    intermediate.forEach(r => {
      if (r.machine === '攪拌機' || r.machine === '注入機') set.add(r.name);
      if (r.fluidType && r.fluidType !== '無') set.add(r.fluidType);
    });
    items.forEach(it => {
      if (it.isFluid) set.add(it.name);
    });
    return set;
  }, [intermediate, items]);

  const machineGroups = useMemo<SelectOptionGroup[]>(() => {
    const map = new Map<string, Machine[]>();
    machines.forEach(m => {
      const cat = m.category || '其他設備';
      if (!map.has(cat)) map.set(cat, []);
      map.get(cat)!.push(m);
    });

    return Array.from(map.entries()).map(([cat, list]) => ({
      label: `⚙️ ${cat}`,
      options: list.map(m => ({
        value: m.name,
        label: `${m.name} (${m.category})`,
        sublabel: m.baseRate || m.category
      }))
    }));
  }, [machines]);

  const rawMaterialGroups = useMemo<SelectOptionGroup[]>(() => {
    const groups: SelectOptionGroup[] = [];

    groups.push({
      label: '✨ 特殊與泛用原料',
      options: [
        {
          value: '任意物品',
          label: '任意物品 (泛用底料 / 任意固體原料)',
          sublabel: '泛用底料作物專供'
        },
        {
          value: '無(空載)',
          label: '無(空載) (物質操縱機空載凝結)',
          sublabel: '物質操縱機'
        }
      ]
    });

    const seenInter = new Set<string>();
    const interOptions = intermediate
      .filter(r => {
        if (editingRecipe && r.name === editingRecipe.name) return false;
        if (seenInter.has(r.name)) return false;
        seenInter.add(r.name);
        return true;
      })
      .map(r => ({
        value: r.name,
        label: `${r.name} (${r.machine})`,
        sublabel: r.machine
      }));

    if (interOptions.length > 0) {
      groups.push({
        label: '⚙️ 中間配方半成品',
        options: interOptions
      });
    }

    const envSet = new Set<string>(ENV_FLUIDS);
    const itemOptions = items
      .filter(it => !it.isFluid && !envSet.has(it.name))
      .map(it => ({
        value: it.name,
        label: `${it.name} (${it.source})`,
        sublabel: it.source || undefined
      }));

    if (itemOptions.length > 0) {
      groups.push({
        label: '🥗 基礎食材與採集品',
        options: itemOptions
      });
    }

    return groups;
  }, [intermediate, items, editingRecipe?.name]);

  const flatRawOptions = useMemo(() => rawMaterialGroups.flatMap(g => g.options), [rawMaterialGroups]);

  const fluidSelectGroups = useMemo<SelectOptionGroup[]>(() => {
    const groups: SelectOptionGroup[] = [
      { options: [{ value: '無', label: '無 (無需持續通液)' }] },
      {
        label: '💧 基礎環境流體',
        options: ENV_FLUIDS.map(f => ({ value: f, label: f, sublabel: '環境流體' }))
      }
    ];

    const envSet = new Set<string>(ENV_FLUIDS);
    const derivedFluids = Array.from(fluidNames)
      .filter(f => f !== '無' && !envSet.has(f))
      .sort((a, b) => a.localeCompare(b, 'zh-Hant'));

    if (derivedFluids.length > 0) {
      groups.push({
        label: '🥣 醬汁、轉化液與加工流體',
        options: derivedFluids.map(s => ({
          value: s,
          label: s,
          sublabel: intermediate.find(r => r.name === s)?.machine || '加工流體'
        }))
      });
    }

    return groups;
  }, [fluidNames, intermediate]);

  const dynamicFluidGroups = useMemo<SelectOptionGroup[]>(() => {
    if (!editingRecipe?.fluidType || editingRecipe.fluidType === '無') return fluidSelectGroups;
    const allVals = fluidSelectGroups.flatMap(g => g.options.map(o => o.value));
    if (!allVals.includes(editingRecipe.fluidType)) {
      return [
        {
          label: '✨ 當前設定流體',
          options: [{ value: editingRecipe.fluidType, label: editingRecipe.fluidType }]
        },
        ...fluidSelectGroups
      ];
    }
    return fluidSelectGroups;
  }, [fluidSelectGroups, editingRecipe?.fluidType]);

  const filtered = intermediate.filter(r =>
    r.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    r.machine.toLowerCase().includes(searchTerm.toLowerCase()) ||
    r.inputs.some(inp => inp.name.toLowerCase().includes(searchTerm.toLowerCase()))
  );

  const isFluidProduct = (name: string, machine: string): boolean => {
    const clean = name.trim();
    return machine === '攪拌機' || machine === '注入機' || (!!clean && fluidNames.has(clean) && !isNoneOrEnvFluid(clean));
  };

  const handleEdit = (r: IntermediateRecipe) => {
    const idx = intermediate.indexOf(r);
    setEditingRecipe(JSON.parse(JSON.stringify(r)));
    setEditingIndex(idx >= 0 ? idx : null);
    setIsNew(false);
    setIsRenaming(false);
    setRenameDraft(r.name);
  };

  const handleCreate = () => {
    const defaultMach = '混合機';
    const config = deriveMachineFormConfig(defaultMach, machines, intermediate, fluidNames);
    const defaultInput = items[0]?.name || intermediate[0]?.name || '';

    setEditingRecipe({
      name: '',
      variant: null,
      machine: defaultMach,
      fluidType: config.fluidType === '無' ? null : config.fluidType,
      fluidRate: config.fluidRate,
      inputs: [{ name: defaultInput, count: 1 }],
      cycleTime: config.cycleTime,
      outputCount: config.outputCount,
      notes: null
    });
    setEditingIndex(null);
    setIsNew(true);
  };

  const handleMachineChange = (machName: string) => {
    if (!editingRecipe) return;
    const config = deriveMachineFormConfig(machName, machines, intermediate, fluidNames);
    setEditingRecipe({
      ...editingRecipe,
      machine: machName,
      fluidType: config.fluidType === '無' ? null : config.fluidType,
      fluidRate: config.fluidRate,
      cycleTime: config.cycleTime,
      outputCount: config.outputCount,
    });
  };

  const handleDelete = async (r: IntermediateRecipe) => {
    const ok = onConfirmDelete
      ? await onConfirmDelete(r.name)
      : await confirm({ title: '刪除中間配方', message: `確定要刪除中間配方「${r.name}${r.variant ? `（${r.variant}）` : ''}」嗎？`, danger: true });
    if (ok) {
      const idx = intermediate.indexOf(r);
      onSave(idx >= 0 ? intermediate.filter((_, i) => i !== idx) : intermediate.filter(x => x.name !== r.name));
    }
  };

  const handleSaveModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRecipe || !editingRecipe.name.trim()) return;

    const cleanVariant = normalizeEmptyToNull(editingRecipe.variant);
    const cleanFluid = normalizeEmptyToNull(editingRecipe.fluidType);
    const toSave: IntermediateRecipe = {
      name: editingRecipe.name.trim(),
      ...(cleanVariant ? { variant: cleanVariant } : {}),
      machine: editingRecipe.machine,
      fluidType: cleanFluid,
      fluidRate: cleanFluid ? editingRecipe.fluidRate : 0,
      inputs: normalizeRecipeInputs(editingRecipe.inputs),
      cycleTime: editingRecipe.cycleTime,
      outputCount: editingRecipe.outputCount,
      notes: normalizeEmptyToNull(editingRecipe.notes),
      ...(editingRecipe.icon ? { icon: editingRecipe.icon } : {}),
    };

    if (isNew) {
      const existsExact = intermediate.some(
        r => r.name === toSave.name && (r.variant || null) === (cleanVariant || null)
      );
      if (existsExact) {
        toast('已有相同名稱與版本之中間配方！', 'warning');
        return;
      }
      onSave([...intermediate, toSave]);
    } else if (editingIndex !== null && editingIndex >= 0 && editingIndex < intermediate.length) {
      onSave(intermediate.map((r, i) => (i === editingIndex ? toSave : r)));
    } else {
      onSave(intermediate.map(r => r.name === toSave.name ? toSave : r));
    }
    setEditingRecipe(null);
    setEditingIndex(null);
  };

  const calculatedRate = editingRecipe && editingRecipe.cycleTime > 0
    ? editingRecipe.outputCount / editingRecipe.cycleTime
    : 0;

  const currentMachConfig = editingRecipe
    ? deriveMachineFormConfig(editingRecipe.machine, machines, intermediate, fluidNames)
    : null;
  const editingIsFluid = editingRecipe
    ? isFluidProduct(editingRecipe.name, editingRecipe.machine)
    : false;

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row justify-between items-center gap-3">
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
          <input
            type="text"
            placeholder="搜尋產物名稱、設備或原料..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full bg-slate-900 border border-slate-700 rounded-xl pl-9 pr-4 py-2 text-sm text-slate-100 focus:outline-none focus:ring-1 focus:ring-amber-500"
          />
        </div>

        <button
          onClick={handleCreate}
          className="w-full sm:w-auto flex items-center justify-center space-x-1.5 px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl text-sm font-bold transition-all shadow-md"
        >
          <Plus className="w-4 h-4" />
          <span>新增中間加工配方</span>
        </button>
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
        <div className="overflow-x-auto max-h-[600px] overflow-y-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead className="sticky top-0 z-10">
              <tr className="bg-slate-950 text-slate-400 border-b border-slate-800 text-xs shadow-sm">
                <th className="py-3 px-4 whitespace-nowrap">產物名稱</th>
                <th className="py-3 px-4 whitespace-nowrap">加工設備</th>
                <th className="py-3 px-4 whitespace-nowrap">固體原料輸入 (1~4項)</th>
                <th className="py-3 px-4 whitespace-nowrap min-w-[130px]">所需液體</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">週期時間</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">產量</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">基準速率</th>
                <th className="py-3 px-4 text-center whitespace-nowrap">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {filtered.map((r, rIdx) => {
                const rateNum = r.cycleTime > 0 ? r.outputCount / r.cycleTime : 0;
                const isFluidProd = isFluidProduct(r.name, r.machine);
                return (
                  <tr key={`${r.name}__${r.variant || ''}__${rIdx}`} className="hover:bg-slate-800/40 transition-colors">
                    <td className="py-3 px-4 font-bold text-slate-100 whitespace-nowrap">
                      <div className="flex items-center space-x-2">
                        <ItemIcon name={r.name} icon={r.icon} size="sm" />
                        <span>{r.name}</span>
                        {r.variant && (
                          <span className="text-[10px] text-amber-300 font-mono bg-amber-500/10 px-1.5 py-0.2 rounded border border-amber-500/30">
                            {r.variant}
                          </span>
                        )}
                        {isFluidProd && (
                          <span className="text-[10px] text-cyan-400 font-mono bg-cyan-500/10 px-1.5 py-0.2 rounded border border-cyan-500/20">
                            💧 液態
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className="inline-flex items-center space-x-1.5 px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-xs text-slate-300 font-mono whitespace-nowrap">
                        <ItemIcon name={r.machine} size="xs" showBorder={false} />
                        <span>{r.machine}</span>
                      </span>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-300">
                      <div className="flex flex-wrap gap-1">
                        {r.inputs.map((inp, iIdx) => (
                          <span key={iIdx} className="bg-slate-950 px-2 py-0.5 rounded border border-slate-800 whitespace-nowrap inline-flex items-center space-x-1">
                            <ItemIcon name={inp.name} size="xs" showBorder={false} />
                            <span>{inp.name} ×{inp.count}</span>
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs font-mono text-cyan-300 whitespace-nowrap">
                      {r.fluidType && r.fluidType !== '無' ? (
                        <span className="inline-flex items-center space-x-1 whitespace-nowrap">
                          <ItemIcon name={r.fluidType} size="xs" showBorder={false} />
                          <span>{r.fluidType}</span>
                          <span className="text-cyan-400 font-normal">({r.fluidRate} fl/s)</span>
                        </span>
                      ) : '-'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-slate-400">{r.cycleTime} 秒</td>
                    <td className="py-3 px-4 text-right font-mono text-slate-300">
                      {r.outputCount} {isFluidProd ? 'fl' : '個'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-amber-300 font-bold">
                      {formatFractionOrDecimal(rateNum)} <span className="text-[10px] text-slate-400">{isFluidProd ? 'fl/s' : '/s'}</span>
                    </td>
                    <td className="py-3 px-4 text-center">
                      <div className="flex items-center justify-center space-x-2">
                        <button
                          onClick={() => handleEdit(r)}
                          className="text-slate-400 hover:text-amber-400 p-1 transition-colors"
                          title="編輯"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDelete(r)}
                          className="text-slate-500 hover:text-red-400 p-1 transition-colors"
                          title="刪除"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {editingRecipe && (
        <EntityModal
          title={isNew ? '⚙️ 新增中間加工配方' : `✏️ 編輯配方：${editingRecipe.name}`}
          submitLabel="儲存配方"
          onClose={() => setEditingRecipe(null)}
          onSubmit={handleSaveModal}
        >
          <IconUploader
            value={editingRecipe.icon}
            onChange={(icon) => setEditingRecipe({ ...editingRecipe, icon })}
            itemName={editingRecipe.name}
          />

          <div className="grid grid-cols-2 gap-4 relative z-40">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-slate-400">產物製品名稱</label>
                <div className="flex items-center space-x-2 whitespace-nowrap">
                  {!isNew && onSafeRename && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsRenaming(!isRenaming);
                        setRenameDraft(editingRecipe.name);
                      }}
                      className="text-[11px] text-cyan-400 hover:underline"
                    >
                      {isRenaming ? '取消改名' : '安全改名'}
                    </button>
                  )}
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold border ${
                      editingIsFluid
                        ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/40'
                        : 'bg-amber-500/15 text-amber-300 border-amber-500/40'
                    }`}
                    title="型態由「食材生化」的液體設定與配方流體引用自動判定，如需調整請至「食材生化」分頁編輯。"
                  >
                    {editingIsFluid ? '💧 液態' : '📦 固態'}
                  </span>
                </div>
              </div>
              <input
                type="text"
                required
                value={editingRecipe.name}
                onChange={(e) => setEditingRecipe({ ...editingRecipe, name: e.target.value })}
                disabled={!isNew}
                placeholder="如：生史萊姆肉丸、甘酒、芝士碎..."
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-slate-100 focus:outline-none focus:ring-1 focus:ring-amber-500 disabled:opacity-50"
              />
              {!isNew && isRenaming && onSafeRename && (
                <div className="mt-2 flex items-center space-x-1.5">
                  <input
                    type="text"
                    value={renameDraft}
                    onChange={(e) => setRenameDraft(e.target.value)}
                    placeholder="輸入新產物名稱（同步全庫引用）..."
                    className="flex-1 bg-slate-950 border border-cyan-500/50 rounded-lg px-2.5 py-1 text-xs text-cyan-100 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      if (await onSafeRename(editingRecipe.name, renameDraft)) {
                        setEditingRecipe({ ...editingRecipe, name: renameDraft.trim() });
                        setIsRenaming(false);
                      }
                    }}
                    className="px-2.5 py-1 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold shrink-0"
                  >
                    套用改名
                  </button>
                </div>
              )}
            </div>

            <div className="relative">
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-slate-400">使用加工設備</label>
                {currentMachConfig && (
                  <span className="text-[11px] text-amber-400/90 font-mono truncate max-w-[130px] text-right">
                    {currentMachConfig.outputType === 'liquid' ? '💧 產出流體' : '📦 產出固體'}
                  </span>
                )}
              </div>
              <SearchableSelect
                groups={machineGroups}
                value={editingRecipe.machine}
                onChange={handleMachineChange}
                size="sm"
                className="w-full"
              />
              {currentMachConfig?.description && (
                <p className="text-[11px] text-amber-400/90 mt-1.5 flex items-center space-x-1">
                  <Sparkles className="w-3.5 h-3.5 shrink-0 text-amber-400" />
                  <span className="truncate">{currentMachConfig.description}</span>
                </p>
              )}
            </div>
          </div>

          <InputRowsEditor
            inputs={editingRecipe.inputs}
            onChange={(nextInputs) => setEditingRecipe({ ...editingRecipe, inputs: nextInputs })}
            rawMaterialGroups={rawMaterialGroups}
            flatRawOptions={flatRawOptions}
            defaultNewItemName={items[0]?.name || intermediate[0]?.name || ''}
          />

          <div className="bg-slate-950 p-3.5 rounded-xl border border-slate-800 space-y-2 relative z-20">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-300">所需液體配置</label>
              {currentMachConfig?.isFixedFluid ? (
                <span className="text-[11px] text-amber-400 font-mono flex items-center space-x-1">
                  <Lock className="w-3 h-3" />
                  <span>設備固定通液</span>
                </span>
              ) : (
                <span className="text-[11px] text-cyan-400 font-mono">可自訂液體與流速</span>
              )}
            </div>

            {currentMachConfig?.fluidPresets && currentMachConfig.fluidPresets.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5 pb-1">
                <span className="text-[11px] text-slate-400 mr-1">常用液體預設：</span>
                {currentMachConfig.fluidPresets.map(fp => {
                  const isActive = editingRecipe.fluidType === fp.type && editingRecipe.fluidRate === fp.rate;
                  return (
                    <button
                      key={fp.label}
                      type="button"
                      onClick={() => setEditingRecipe({
                        ...editingRecipe,
                        fluidType: fp.type,
                        fluidRate: fp.rate
                      })}
                      className={`px-2 py-0.5 rounded text-xs transition-colors ${
                        isActive
                          ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/50 font-bold'
                          : 'bg-slate-900 border border-slate-700 text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      {fp.label}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 pt-1">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">所需液體種類</label>
                <SearchableSelect
                  groups={dynamicFluidGroups}
                  value={editingRecipe.fluidType || '無'}
                  onChange={(val) => {
                    const nextType = val === '無' ? null : val;
                    const newRate = !nextType ? 0.0 : (editingRecipe.fluidRate > 0 ? editingRecipe.fluidRate : (currentMachConfig?.fluidRate || 1.0));
                    setEditingRecipe({
                      ...editingRecipe,
                      fluidType: nextType,
                      fluidRate: newRate
                    });
                  }}
                  placeholder="選擇或搜尋液體..."
                  size="sm"
                  allowCustom={true}
                  className="w-full"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">持續液體流量 (fl/s)</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={editingRecipe.fluidRate}
                  onChange={(e) => setEditingRecipe({ ...editingRecipe, fluidRate: parseFloat(e.target.value) || 0 })}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-100 font-mono focus:outline-none focus:ring-1 focus:ring-amber-500"
                />
              </div>
            </div>
          </div>

          <div className="bg-slate-950 p-3.5 rounded-xl border border-slate-800 space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-300">產能與加工週期</label>
              {currentMachConfig?.isFixedRate ? (
                <span className="text-[11px] text-amber-400 font-mono flex items-center space-x-1">
                  <Lock className="w-3 h-3" />
                  <span>設備固定基準速率</span>
                </span>
              ) : (
                <span className="text-[11px] text-cyan-400 font-mono">可選速率規格</span>
              )}
            </div>

            {currentMachConfig?.ratePresets && currentMachConfig.ratePresets.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5 pb-1">
                <span className="text-[11px] text-slate-400 mr-1">規格預設：</span>
                {currentMachConfig.ratePresets.map(preset => {
                  const isActive = editingRecipe.cycleTime === preset.cycle && editingRecipe.outputCount === preset.count;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => setEditingRecipe({
                        ...editingRecipe,
                        cycleTime: preset.cycle,
                        outputCount: preset.count
                      })}
                      className={`px-2 py-0.5 rounded text-xs transition-colors ${
                        isActive
                          ? 'bg-amber-500/20 text-amber-300 border border-amber-500/50 font-bold'
                          : 'bg-slate-900 border border-slate-700 text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="grid grid-cols-3 gap-3 pt-1">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">單次加工週期 (秒)</label>
                <input
                  type="number"
                  step="any"
                  min="0.01"
                  value={editingRecipe.cycleTime}
                  onChange={(e) => setEditingRecipe({ ...editingRecipe, cycleTime: parseFloat(e.target.value) || 1 })}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-100 font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">單次產量 ({editingIsFluid ? 'fl' : '個'})</label>
                <input
                  type="number"
                  step="any"
                  min="1"
                  value={editingRecipe.outputCount}
                  onChange={(e) => setEditingRecipe({ ...editingRecipe, outputCount: parseFloat(e.target.value) || 1 })}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-100 font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] text-amber-400 font-bold mb-1">折算速率 (=N/M)</label>
                <div className="text-sm font-bold text-amber-300 font-mono py-1.5">
                  {formatFractionOrDecimal(calculatedRate)} <span className="text-xs text-slate-400">{editingIsFluid ? 'fl/s' : '/s'}</span>
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">做法標籤 (同名替代配方用，選填)</label>
              <input
                type="text"
                placeholder="如：蜘蛛蛋版 / 歐琴版（無重複則留空）"
                value={editingRecipe.variant || ''}
                onChange={(e) => setEditingRecipe({ ...editingRecipe, variant: e.target.value })}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-100 focus:outline-none focus:ring-1 focus:ring-amber-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">特殊製程備註</label>
              <input
                type="text"
                placeholder="如：需發酵緩衝管道、氣味刺鼻等..."
                value={editingRecipe.notes || ''}
                onChange={(e) => setEditingRecipe({ ...editingRecipe, notes: e.target.value })}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-100 focus:outline-none focus:ring-1 focus:ring-amber-500"
              />
            </div>
          </div>
        </EntityModal>
      )}
    </div>
  );
};
