import React from 'react';
import { AlertTriangle, Download, CloudDownload, HardDrive } from 'lucide-react';
import type { DataVersionConflict } from '../../core/dataHash';

interface DataConflictModalProps {
  conflict: DataVersionConflict;
  onUseBundled: () => void;
  onKeepLocal: () => void;
  onExportBackup: () => void;
}

export const DataConflictModal: React.FC<DataConflictModalProps> = ({
  conflict,
  onUseBundled,
  onKeepLocal,
  onExportBackup,
}) => {
  const nonEmptyDiffs = conflict.diffs.filter(
    d => d.addedInBundled.length > 0 || d.onlyInLocal.length > 0 || d.modifiedNames.length > 0
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="data-conflict-title"
        className="w-full max-w-2xl bg-[#0c141a] border border-amber-500/40 rounded-3xl shadow-2xl overflow-hidden text-slate-200 flex flex-col max-h-[90vh]"
      >
        <div className="px-6 py-4 bg-[#101c24] border-b border-slate-800 flex items-center space-x-3">
          <div className="p-2.5 rounded-2xl bg-amber-500/20 text-amber-400 border border-amber-500/30">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div>
            <h2 id="data-conflict-title" className="text-base font-bold text-slate-100">
              偵測到雲端（或隨包）新版資料庫與本機瀏覽器草稿分歧
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              為避免更新靜默覆蓋您之前在工作台修改的草稿，請先選擇處理方式：
            </p>
          </div>
        </div>

        <div className="p-6 overflow-y-auto space-y-4 text-xs">
          <div className="p-3.5 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-1.5 leading-relaxed text-slate-300">
            <div>• 瀏覽器目前暫存的基準版本與本次開啟的最新版不一致。</div>
            <div>• 在您做出選擇前，系統暫時保留本機草稿內容於畫面中，未對任何本機資料做刪除。</div>
          </div>

          <div className="space-y-2.5">
            <div className="text-xs font-bold text-slate-300">各資料表差異摘要：</div>
            {nonEmptyDiffs.length === 0 && !conflict.calculatorDbChanged ? (
              <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 text-slate-400">
                資料列順序或欄位格式有些微變動，名稱清單無差異。
              </div>
            ) : (
              nonEmptyDiffs.map(d => (
                <div key={d.label} className="p-3.5 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-1.5">
                  <div className="flex items-center justify-between font-bold text-slate-100">
                    <span>{d.label}</span>
                    <span className="font-mono text-[11px] text-slate-400">
                      本機 {d.localCount} 筆 · 新版 {d.bundledCount} 筆
                    </span>
                  </div>
                  {d.addedInBundled.length > 0 && (
                    <div className="text-emerald-300">
                      ＋ 雲端新版新增 ({d.addedInBundled.length})：{d.addedInBundled.slice(0, 8).join('、')}
                      {d.addedInBundled.length > 8 ? `…（共 ${d.addedInBundled.length} 項）` : ''}
                    </div>
                  )}
                  {d.modifiedNames.length > 0 && (
                    <div className="text-amber-300">
                      ✎ 雙方內容不同 ({d.modifiedNames.length})：{d.modifiedNames.slice(0, 8).join('、')}
                      {d.modifiedNames.length > 8 ? `…（共 ${d.modifiedNames.length} 項）` : ''}
                    </div>
                  )}
                  {d.onlyInLocal.length > 0 && (
                    <div className="text-cyan-300">
                      ★ 僅存於本機草稿 ({d.onlyInLocal.length})：{d.onlyInLocal.slice(0, 8).join('、')}
                      {d.onlyInLocal.length > 8 ? `…（共 ${d.onlyInLocal.length} 項）` : ''}
                    </div>
                  )}
                </div>
              ))
            )}

            {conflict.calculatorDbChanged && (
              <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800 text-cyan-300 font-medium">
                ℹ️ 計算機參數對照表（calculatorDb）內容亦有版本差異。
              </div>
            )}
          </div>
        </div>

        <div className="px-6 py-4 bg-[#080e12] border-t border-slate-800 flex flex-wrap items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={onExportBackup}
            className="flex items-center space-x-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700 text-xs font-semibold transition-colors"
          >
            <Download className="w-3.5 h-3.5 text-cyan-400" />
            <span>先匯出本機 JSON 備份</span>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onKeepLocal}
              className="flex items-center space-x-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-500/30 text-xs font-bold transition-colors"
            >
              <HardDrive className="w-3.5 h-3.5" />
              <span>保留本機草稿</span>
            </button>
            <button
              type="button"
              onClick={onUseBundled}
              className="flex items-center space-x-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold transition-colors shadow-lg"
            >
              <CloudDownload className="w-3.5 h-3.5" />
              <span>採用雲端新版（推薦）</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
