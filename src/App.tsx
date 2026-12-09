import React, { Suspense, lazy, useState } from 'react';
import { Header } from './components/Header';
import { SandboxSimulator } from './components/Sandbox/SandboxSimulator';
import { dataService } from './services/dataService';
import { useAppData } from './services/useAppData';
import { ExternalLink } from 'lucide-react';
import { DynamicBackground } from './components/Common/DynamicBackground';
import { DataConflictModal } from './components/Common/DataConflictModal';
import { ErrorBoundary } from './components/Common/ErrorBoundary';
import { useFeedback } from './components/Common/FeedbackProvider';

const ParallelPlanner = lazy(() =>
  import('./components/ParallelPlanner/ParallelPlanner').then(m => ({ default: m.ParallelPlanner }))
);
const DataManager = lazy(() =>
  import('./components/DataManager/DataManager').then(m => ({ default: m.DataManager }))
);
const SyncSettings = lazy(() =>
  import('./components/DataManager/SyncSettings').then(m => ({ default: m.SyncSettings }))
);

const TabLoadingFallback: React.FC = () => (
  <div className="flex items-center justify-center py-20 text-xs text-slate-400 font-mono">
    正在載入模組…
  </div>
);

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'sandbox' | 'calculator' | 'data' | 'sync'>('sandbox');
  const { machines, items, intermediate, recipes, versionConflict } = useAppData();
  const { toast } = useFeedback();

  const handleExportConflictBackup = () => {
    const jsonStr = dataService.exportAllData();
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `snacktorio_local_draft_backup_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-screen text-slate-100 flex flex-col font-sans relative selection:bg-amber-500 selection:text-slate-950 bg-[#070d10]">
      {/* Dynamic Cycling & Random Ken-Burns Zoom Factory Background */}
      <DynamicBackground />

      {/* Main Content Area */}
      <div className="relative z-10 flex flex-col min-h-screen">
        <Header
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          dishesCount={recipes.length}
          machinesCount={machines.length}
        />

        <main className={`flex-1 w-full mx-auto ${activeTab === 'sandbox' ? 'max-w-[1800px] px-2 sm:px-4 py-4' : 'max-w-7xl px-4 sm:px-6 lg:px-8 py-8'}`}>
          {activeTab === 'sandbox' && (
            <ErrorBoundary key="sandbox" tabName="沙盒模擬器">
              <SandboxSimulator
                machines={machines}
                items={items}
                intermediate={intermediate}
                recipes={recipes}
              />
            </ErrorBoundary>
          )}

          {activeTab === 'calculator' && (
            <ErrorBoundary key="calculator" tabName="產線計算機">
              <Suspense fallback={<TabLoadingFallback />}>
                <ParallelPlanner
                  recipes={recipes}
                  machines={machines}
                  items={items}
                  intermediate={intermediate}
                />
              </Suspense>
            </ErrorBoundary>
          )}

          {activeTab === 'data' && (
            <ErrorBoundary key="data" tabName="資料工作台">
              <Suspense fallback={<TabLoadingFallback />}>
                <DataManager
                  machines={machines}
                  items={items}
                  intermediate={intermediate}
                  recipes={recipes}
                />
              </Suspense>
            </ErrorBoundary>
          )}

          {activeTab === 'sync' && (
            <ErrorBoundary key="sync" tabName="雲端同步">
              <Suspense fallback={<TabLoadingFallback />}>
                <SyncSettings />
              </Suspense>
            </ErrorBoundary>
          )}
        </main>

        {/* Industrial Themed Footer */}
        <footer className="mt-auto border-t border-[#1c2e38] bg-[#0b1318]/95 backdrop-blur-md relative z-10">
          <div className="conveyor-caution-slim h-1 w-full opacity-80" />
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
            <div className="flex flex-col md:flex-row items-center justify-between gap-4 text-xs text-slate-400">
              <div className="flex items-center space-x-3">
                <img
                  src={`${import.meta.env.BASE_URL}assets/snacktorio_logo.png`}
                  alt="Snacktorio"
                  className="h-6 w-auto object-contain pixelated opacity-80"
                />
                <span className="text-slate-500">|</span>
                <span>《異食工廠》(Snacktorio) 自動化產線平衡計算與資料管理系統</span>
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-slate-400">
                <a
                  href="https://store.steampowered.com/app/1902940/Snacktorio/"
                  target="_blank"
                  rel="noreferrer"
                  className="hover:text-amber-400 transition-colors flex items-center space-x-1 text-slate-300 font-bold"
                >
                  <span>Steam 官方商店頁面</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
                <span className="text-slate-600">·</span>
                <span>純文字資料驅動</span>
                <span className="text-slate-600">·</span>
                <span>無界展開物理引擎</span>
                <span className="text-slate-600">·</span>
                <span className="text-amber-400 font-mono font-bold bg-[#14232a] px-2 py-0.5 rounded border border-amber-500/20">
                  v1.0.0
                </span>
              </div>
            </div>
          </div>
        </footer>
      </div>

      {versionConflict && (
        <DataConflictModal
          conflict={versionConflict}
          onUseBundled={() => {
            const res = dataService.resolveConflictUseBundled();
            if (!res.ok && res.error) toast(res.error, 'error');
          }}
          onKeepLocal={() => {
            const res = dataService.resolveConflictKeepLocal();
            if (!res.ok && res.error) toast(res.error, 'error');
          }}
          onExportBackup={handleExportConflictBackup}
        />
      )}
    </div>
  );
};

export default App;
