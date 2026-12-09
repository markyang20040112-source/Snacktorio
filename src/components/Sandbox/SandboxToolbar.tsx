import React from 'react';
import { FolderKanban, Save, Copy, Clipboard, BoxSelect, Activity, Undo2, Redo2 } from 'lucide-react';

interface SandboxToolbarProps {
  currentBlueprintName: string;
  currentBlueprintId: string | null;
  isMarqueeMode: boolean;
  quickSaveFeedback: string | null;
  isDigitalTwinHealthy?: boolean;
  canUndo?: boolean;
  canRedo?: boolean;
  onUndo?: () => void;
  onRedo?: () => void;
  onQuickSave: () => void;
  onOpenBlueprints: () => void;
  onOpenDigitalTwinModal?: () => void;
  onCopy: () => void;
  onPaste: () => void;
  onToggleMarquee: () => void;
}

/** 畫布左上角浮動專案控制列 (產線專案/藍圖管理、復原重做、剪貼簿、框選工具與操作提示) */
const SandboxToolbarImpl: React.FC<SandboxToolbarProps> = ({
  currentBlueprintName,
  currentBlueprintId,
  isMarqueeMode,
  quickSaveFeedback,
  isDigitalTwinHealthy = true,
  canUndo = false,
  canRedo = false,
  onUndo,
  onRedo,
  onQuickSave,
  onOpenBlueprints,
  onOpenDigitalTwinModal,
  onCopy,
  onPaste,
  onToggleMarquee
}) => {
  return (
    <div className="absolute top-3.5 left-3.5 z-20 flex items-center space-x-2 bg-[#091217]/90 backdrop-blur-md px-3 py-1.5 rounded-2xl border border-[#1e3340] text-xs text-slate-300 shadow-2xl">
      <div className="flex items-center space-x-2 pr-2 border-r border-[#1e3340]">
        <FolderKanban className="w-4 h-4 text-amber-400 shrink-0" />
        <div className="flex flex-col">
          <span className="text-[10px] text-slate-400 font-medium">當前產線專案</span>
          <span className="font-bold text-slate-100 max-w-[140px] truncate" title={currentBlueprintName}>
            {currentBlueprintName}
          </span>
        </div>
        {currentBlueprintId && (
          <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" title="已關聯專案" />
        )}
      </div>

      <button
        onClick={onQuickSave}
        className="px-2.5 py-1.5 hover:bg-slate-800 hover:text-amber-300 rounded-xl transition-colors flex items-center space-x-1 text-slate-300"
        title="儲存變更 (Ctrl+S / 點擊快速覆寫)"
      >
        <Save className="w-3.5 h-3.5" />
        <span>儲存</span>
      </button>

      <button
        onClick={onOpenBlueprints}
        className="px-2.5 py-1.5 bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 rounded-xl transition-colors flex items-center space-x-1 font-bold shadow-sm"
        title="開啟產線專案庫 (無限儲存、複製副本、重新命名、匯入匯出、GitHub 同步)"
      >
        <FolderKanban className="w-3.5 h-3.5" />
        <span>專案庫 / 藍圖</span>
      </button>

      {onOpenDigitalTwinModal && (
        <button
          onClick={onOpenDigitalTwinModal}
          className={`px-2.5 py-1.5 rounded-xl border transition-all flex items-center space-x-1.5 font-bold shadow-sm ${
            isDigitalTwinHealthy
              ? 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border-emerald-500/40'
              : 'bg-rose-500/25 hover:bg-rose-500/35 text-rose-300 border-rose-500/60 animate-pulse'
          }`}
          title="點擊展開數位雙生閉環檢查與診斷卡 (靜態鏡像審計 + 動態物理 60 週期快進)"
        >
          <Activity className="w-3.5 h-3.5 text-teal-400" />
          <span>{isDigitalTwinHealthy ? '🟢 100% 滿載' : '🔴 產線故障'}</span>
        </button>
      )}

      {/* 剪貼簿 複製 / 貼上 / 復原重做 按鈕 */}
      <div className="flex items-center pl-1 border-l border-[#1e3340] space-x-1">
        {onUndo && (
          <button
            onClick={onUndo}
            disabled={!canUndo}
            className="p-1.5 hover:bg-slate-800 hover:text-amber-300 rounded-xl transition-colors text-slate-300 disabled:opacity-30 disabled:pointer-events-none"
            title="復原上一步 (Ctrl+Z)"
            aria-label="復原上一步"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
        )}
        {onRedo && (
          <button
            onClick={onRedo}
            disabled={!canRedo}
            className="p-1.5 hover:bg-slate-800 hover:text-amber-300 rounded-xl transition-colors text-slate-300 disabled:opacity-30 disabled:pointer-events-none"
            title="重做下一步 (Ctrl+Shift+Z)"
            aria-label="重做下一步"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
        )}
        <button
          onClick={onCopy}
          className="px-2 py-1.5 hover:bg-slate-800 hover:text-cyan-300 rounded-xl transition-colors flex items-center space-x-1 text-slate-300"
          title="複製選取機台或全廠產線至剪貼簿 (Ctrl+C)"
        >
          <Copy className="w-3.5 h-3.5 text-cyan-400" />
          <span>複製</span>
        </button>
        <button
          onClick={onPaste}
          className="px-2 py-1.5 hover:bg-slate-800 hover:text-emerald-300 rounded-xl transition-colors flex items-center space-x-1 text-slate-300"
          title="貼上剪貼簿產線 (Ctrl+V，可重複貼上至任何頁面)"
        >
          <Clipboard className="w-3.5 h-3.5 text-emerald-400" />
          <span>貼上</span>
        </button>
        <button
          onClick={onToggleMarquee}
          className={`px-2 py-1.5 rounded-xl transition-colors flex items-center space-x-1 ${
            isMarqueeMode 
              ? 'bg-cyan-500/30 text-cyan-200 border border-cyan-400 font-bold' 
              : 'hover:bg-slate-800 text-slate-300'
          }`}
          title={isMarqueeMode ? "點擊退出框選模式" : "點擊切換框選工具（亦可直接在畫布按住 Shift 鍵拖曳框選）"}
        >
          <BoxSelect className="w-3.5 h-3.5 text-cyan-400" />
          <span>{isMarqueeMode ? '框選中' : '框選 (Shift)'}</span>
        </button>
      </div>

      {quickSaveFeedback && (
        <div className="px-2 py-1 bg-emerald-950/80 border border-emerald-500/60 text-emerald-300 text-[11px] rounded-lg animate-fadeIn font-bold">
          {quickSaveFeedback}
        </div>
      )}
    </div>
  );
};

export const SandboxToolbar = React.memo(SandboxToolbarImpl);
