import React, { useState } from 'react';
import { Machine, Item, IntermediateRecipe, Recipe } from '../../types';
import { MachineManager } from './MachineManager';
import { ItemManager } from './ItemManager';
import { IntermediateManager } from './IntermediateManager';
import { RecipeManager } from './RecipeManager';
import { Download, Upload, RotateCcw, CheckCircle, AlertTriangle, Info, X } from 'lucide-react';
import { dataService, SaveResult } from '../../services/dataService';
import { findEntityReferences, EntityKind } from '../../core/referenceGuard';
import { useFeedback } from '../Common/FeedbackProvider';

interface DataManagerProps {
  machines: Machine[];
  items: Item[];
  intermediate: IntermediateRecipe[];
  recipes: Recipe[];
}

export const DataManager: React.FC<DataManagerProps> = ({
  machines,
  items,
  intermediate,
  recipes,
}) => {
  const [subTab, setSubTab] = useState<'machines' | 'items' | 'intermediate' | 'recipes'>('recipes');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [lintWarnings, setLintWarnings] = useState<string[]>([]);
  const [calcDbLinkedDish, setCalcDbLinkedDish] = useState<string | null>(null);
  const { toast, confirm } = useFeedback();

  const showStatus = (msg: string) => {
    setErrorMessage(null);
    setStatusMessage(msg);
    setTimeout(() => setStatusMessage(null), 4000);
  };

  const handleSaveOutcome = (res: SaveResult, successMsg: string): boolean => {
    if (!res.ok) {
      setErrorMessage(res.error || '儲存失敗，請檢查瀏覽器本機儲存空間或輸入內容。');
      return false;
    }
    setLintWarnings(res.warnings || []);
    showStatus(successMsg);
    return true;
  };

  const handleSaveMachines = async (newMachines: Machine[]) => {
    const res = await dataService.saveMachines(newMachines);
    handleSaveOutcome(res, '✅ 機器設備資料已儲存！');
  };

  const handleSaveItems = async (newItems: Item[]) => {
    const res = await dataService.saveItems(newItems);
    handleSaveOutcome(res, '✅ 食材與物品資料已儲存！');
  };

  const handleSaveIntermediate = async (newIntermediate: IntermediateRecipe[]) => {
    const res = await dataService.saveIntermediateRecipes(newIntermediate);
    const calcCount = dataService.getCalculatorDbDishCount();
    const ok = handleSaveOutcome(
      res,
      calcCount > 0
        ? `✅ 中間配方已儲存！（目前有 ${calcCount} 道料理仍沿用舊參數庫，如需即時改依新配方樹計算可於終端料理頁切換）`
        : '✅ 中間配方資料已儲存！'
    );
    if (ok) {
      setCalcDbLinkedDish(null);
    }
  };

  const handleSaveRecipes = async (newRecipes: Recipe[]) => {
    const changedDishes = newRecipes
      .filter(nr => {
        const old = recipes.find(r => r.name === nr.name);
        return !old || JSON.stringify(old) !== JSON.stringify(nr);
      })
      .map(r => r.name);

    const res = await dataService.saveRecipes(newRecipes);
    const ok = handleSaveOutcome(res, '✅ 終端食譜資料已儲存！');
    if (ok) {
      const overridden = changedDishes.find(name => dataService.isDishOverriddenByCalculatorDb(name));
      setCalcDbLinkedDish(overridden || null);
    }
  };

  const handleSwitchDishToLiveTree = async (dishName: string) => {
    const res = await dataService.clearDishFromCalculatorDb(dishName);
    if (handleSaveOutcome(res, `🔄 已將「${dishName}」切換為即時食譜樹推導！`)) {
      setCalcDbLinkedDish(null);
    }
  };

  const handleExportJson = () => {
    const jsonStr = dataService.exportAllData();
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `snacktorio_data_backup_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showStatus('📥 已成功下載全庫 JSON 備份檔！');
  };

  const confirmDeleteWithRefs = async (kind: EntityKind, name: string, label: string): Promise<boolean> => {
    const refs = findEntityReferences(kind, name, { machines, items, intermediate, recipes });
    const details = refs.slice(0, 12).map(r => `[${r.table}] ${r.target}（${r.field}）`);
    if (refs.length > 12) details.push(`…另有 ${refs.length - 12} 處引用`);
    return confirm({
      title: `刪除${label}：${name}`,
      message: refs.length > 0
        ? `目前全庫共有 ${refs.length} 處引用到「${name}」，刪除後對應欄位將無法匹配，確定仍要刪除嗎？`
        : `確定要刪除${label}「${name}」嗎？（目前無其他配方或物品引用）`,
      details: details.length > 0 ? details : undefined,
      confirmLabel: '確定刪除',
      danger: true,
    });
  };

  const handleSafeRename = async (kind: 'item' | 'machine' | 'intermediate', oldName: string, newName: string): Promise<boolean> => {
    const trimmed = newName.trim();
    if (!trimmed || trimmed === oldName) return false;
    const refs = findEntityReferences(kind, oldName, { machines, items, intermediate, recipes });
    const details = refs.slice(0, 10).map(r => `[${r.table}] ${r.target}（${r.field}）`);
    if (refs.length > 10) details.push(`…另有 ${refs.length - 10} 處引用`);
    const ok = await confirm({
      title: `一鍵安全改名：${oldName} ➔ ${trimmed}`,
      message: refs.length > 0
        ? `將會把「${oldName}」更名為「${trimmed}」，並自動同步更新全庫 ${refs.length} 處引用，確定執行嗎？`
        : `將會把「${oldName}」更名為「${trimmed}」，確定執行嗎？`,
      details: details.length > 0 ? details : undefined,
      confirmLabel: '確認改名並同步',
    });
    if (!ok) return false;
    const res = await dataService.applyCascadeRename(kind, oldName, trimmed);
    if (!res.ok) {
      toast(res.error || '改名失敗', 'error');
      return false;
    }
    toast(`✅ 已更名為「${trimmed}」（同步更新 ${res.updatedRefsCount} 處引用）！`, 'success');
    return true;
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      const res = dataService.importAllData(content);
      if (res.ok) {
        setLintWarnings([]);
        showStatus('🎉 JSON 備份資料已成功匯入！');
      } else {
        setErrorMessage(`${res.error || '匯入失敗'}${res.issues?.length ? `（首項：${res.issues[0]}）` : ''}`);
        toast(res.error || '匯入失敗：JSON 格式不正確。', 'error');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleReset = async () => {
    if (await confirm({
      title: '重置為預設資料',
      message: '確定要清除所有自訂修改，並恢復為遊戲初始預設資料嗎？',
      confirmLabel: '確定重置',
      danger: true,
    })) {
      const res = dataService.resetToDefault();
      if (res.ok) {
        setLintWarnings([]);
        setCalcDbLinkedDish(null);
        showStatus('🔄 已重置為預設資料！');
      } else if (res.error) {
        setErrorMessage(res.error);
      }
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner with Subtabs & Backup actions */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        {/* Sub-nav */}
        <div className="flex flex-wrap gap-1 sm:gap-2">
          <button
            onClick={() => setSubTab('recipes')}
            className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all ${
              subTab === 'recipes'
                ? 'bg-amber-500 text-slate-950 shadow-md'
                : 'bg-slate-950 text-slate-400 hover:text-slate-200 border border-slate-800'
            }`}
          >
            🍲 終端料理 ({recipes.length})
          </button>

          <button
            onClick={() => setSubTab('intermediate')}
            className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all ${
              subTab === 'intermediate'
                ? 'bg-amber-500 text-slate-950 shadow-md'
                : 'bg-slate-950 text-slate-400 hover:text-slate-200 border border-slate-800'
            }`}
          >
            ⚙️ 中間配方 ({intermediate.length})
          </button>

          <button
            onClick={() => setSubTab('items')}
            className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all ${
              subTab === 'items'
                ? 'bg-amber-500 text-slate-950 shadow-md'
                : 'bg-slate-950 text-slate-400 hover:text-slate-200 border border-slate-800'
            }`}
          >
            🥗 食材生化 ({items.length})
          </button>

          <button
            onClick={() => setSubTab('machines')}
            className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all ${
              subTab === 'machines'
                ? 'bg-amber-500 text-slate-950 shadow-md'
                : 'bg-slate-950 text-slate-400 hover:text-slate-200 border border-slate-800'
            }`}
          >
            🏭 機器設備 ({machines.length})
          </button>
        </div>

        {/* Quick Tools */}
        <div className="flex items-center space-x-2 text-xs">
          <button
            onClick={handleExportJson}
            className="flex items-center space-x-1 px-3 py-2 bg-slate-950 hover:bg-slate-800/80 text-slate-300 rounded-xl border border-slate-800 transition-colors"
            title="下載全庫 JSON 備份檔"
          >
            <Download className="w-3.5 h-3.5" />
            <span>匯出 JSON</span>
          </button>

          <label className="flex items-center space-x-1 px-3 py-2 bg-slate-950 hover:bg-slate-800/80 text-slate-300 rounded-xl border border-slate-800 transition-colors cursor-pointer" title="匯入 JSON 備份檔">
            <Upload className="w-3.5 h-3.5" />
            <span>匯入 JSON</span>
            <input type="file" accept=".json" onChange={handleImportJson} className="hidden" />
          </label>

          <button
            onClick={handleReset}
            className="flex items-center space-x-1 px-3 py-2 bg-slate-950 hover:bg-red-500/10 text-slate-400 hover:text-red-400 rounded-xl border border-slate-800 transition-colors"
            title="恢復為遊戲初始預設資料"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">重置</span>
          </button>
        </div>
      </div>

      {/* 錯誤 / 驗證警訊 / 計算機聯動提示列 */}
      {errorMessage && (
        <div className="bg-rose-950/60 border border-rose-500/40 text-rose-200 px-4 py-3 rounded-2xl flex items-start justify-between gap-3 text-xs">
          <div className="flex items-start space-x-2">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <span>{errorMessage}</span>
          </div>
          <button onClick={() => setErrorMessage(null)} className="text-rose-300 hover:text-white shrink-0">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {lintWarnings.length > 0 && (
        <div className="bg-amber-950/40 border border-amber-500/40 text-amber-200 px-4 py-3 rounded-2xl flex items-start justify-between gap-3 text-xs">
          <div className="space-y-1">
            <div className="font-bold flex items-center space-x-1.5 text-amber-300">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>已儲存，但偵測到 {lintWarnings.length} 項資料參照提醒（可能尚未登錄對應食材或副產物）：</span>
            </div>
            <ul className="list-disc list-inside text-amber-200/90 space-y-0.5">
              {lintWarnings.slice(0, 5).map((w, i) => (
                <li key={i}>{w}</li>
              ))}
              {lintWarnings.length > 5 && <li>…其餘 {lintWarnings.length - 5} 項</li>}
            </ul>
          </div>
          <button onClick={() => setLintWarnings([])} className="text-amber-300 hover:text-white shrink-0">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {calcDbLinkedDish && (
        <div className="bg-cyan-950/40 border border-cyan-500/40 text-cyan-100 px-4 py-3 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-start space-x-2">
            <Info className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold text-cyan-200">
                【{calcDbLinkedDish}】目前在過渡期計算機參數庫（calculatorDb）仍有既有對照資料
              </div>
              <div className="text-cyan-300/80 mt-0.5">
                產線計算機目前優先讀取該參數庫；若希望立刻改由您剛修改的食譜樹即時推導，可一鍵切換為即時推導模式。
              </div>
            </div>
          </div>
          <div className="flex items-center space-x-2 shrink-0">
            <button
              type="button"
              onClick={() => handleSwitchDishToLiveTree(calcDbLinkedDish)}
              className="px-3 py-1.5 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-200 border border-cyan-400/50 font-bold transition-colors"
            >
              切換為即時食譜樹推導
            </button>
            <button
              type="button"
              onClick={() => setCalcDbLinkedDish(null)}
              className="px-2.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-700 transition-colors"
            >
              暫時維持原參數庫
            </button>
          </div>
        </div>
      )}

      {/* Floating Status Notification */}
      {statusMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-slate-900 border border-amber-500/40 text-amber-300 px-4 py-2.5 rounded-xl shadow-2xl flex items-center space-x-2 text-sm font-bold animate-bounce">
          <CheckCircle className="w-4 h-4 text-emerald-400" />
          <span>{statusMessage}</span>
        </div>
      )}

      {/* Sub-view Rendering */}
      {subTab === 'recipes' && (
        <RecipeManager
          recipes={recipes}
          items={items}
          intermediate={intermediate}
          onSave={handleSaveRecipes}
          onConfirmDelete={(name) => confirmDeleteWithRefs('recipe', name, '終端料理')}
        />
      )}

      {subTab === 'intermediate' && (
        <IntermediateManager
          intermediate={intermediate}
          machines={machines}
          items={items}
          onSave={handleSaveIntermediate}
          onConfirmDelete={(name) => confirmDeleteWithRefs('intermediate', name, '中間配方')}
          onSafeRename={(oldName, newName) => handleSafeRename('intermediate', oldName, newName)}
        />
      )}

      {subTab === 'items' && (
        <ItemManager
          items={items}
          onSave={handleSaveItems}
          onConfirmDelete={(name) => confirmDeleteWithRefs('item', name, '食材／物品')}
          onSafeRename={(oldName, newName) => handleSafeRename('item', oldName, newName)}
        />
      )}

      {subTab === 'machines' && (
        <MachineManager
          machines={machines}
          onSave={handleSaveMachines}
          onConfirmDelete={(name) => confirmDeleteWithRefs('machine', name, '機器設備')}
          onSafeRename={(oldName, newName) => handleSafeRename('machine', oldName, newName)}
        />
      )}
    </div>
  );
};
