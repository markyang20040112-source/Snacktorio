import React, { Suspense, lazy, useMemo, useState } from 'react';
import { AppTab, CommunitySection, Header } from './components/Header';
import { SandboxSimulator } from './components/Sandbox/SandboxSimulator';
import { dataService } from './services/dataService';
import { useAppData } from './services/useAppData';
import { ExternalLink, Lock, HelpCircle } from 'lucide-react';
import { DynamicBackground } from './components/Common/DynamicBackground';
import { DataConflictModal } from './components/Common/DataConflictModal';
import { ErrorBoundary } from './components/Common/ErrorBoundary';
import { useFeedback } from './components/Common/FeedbackProvider';
import {
  buildDataProposalPatch,
  evaluateProposalPolicy,
  LINT_PLACEHOLDERS_DEFAULT,
} from './core/dataProposal';
import {
  hasCompletedOnboarding,
  markOnboardingCompleted,
} from './services/onboardingStore';
import { OnboardingTour } from './components/Onboarding/OnboardingTour';
import { GITHUB_REPO_URL } from './services/communityRelay';

const ParallelPlanner = lazy(() =>
  import('./components/ParallelPlanner/ParallelPlanner').then(m => ({ default: m.ParallelPlanner }))
);
const DataManager = lazy(() =>
  import('./components/DataManager/DataManager').then(m => ({ default: m.DataManager }))
);
const SyncSettings = lazy(() =>
  import('./components/DataManager/SyncSettings').then(m => ({ default: m.SyncSettings }))
);
const CommunityHub = lazy(() =>
  import('./components/Community/CommunityHub').then(m => ({ default: m.CommunityHub }))
);

const TabLoadingFallback: React.FC = () => (
  <div className="flex items-center justify-center py-20 text-xs text-slate-400 font-mono">
    正在載入模組…
  </div>
);

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<AppTab>('sandbox');
  const [communitySection, setCommunitySection] = useState<CommunitySection>('issue');
  const [autoOpenProposalSignal, setAutoOpenProposalSignal] = useState(0);
  const [showOnboarding, setShowOnboarding] = useState<boolean>(() => !hasCompletedOnboarding());

  const { machines, items, intermediate, recipes, versionConflict } = useAppData();
  const { toast } = useFeedback();

  const bundledDataset = useMemo(() => dataService.getBundledDataset(), []);
  const localDataset = useMemo(
    () => ({
      machines,
      items,
      intermediateRecipes: intermediate,
      recipes,
    }),
    [machines, items, intermediate, recipes]
  );

  const proposalPatch = useMemo(
    () => buildDataProposalPatch(localDataset, bundledDataset),
    [localDataset, bundledDataset]
  );

  const proposalEvaluation = useMemo(
    () =>
      evaluateProposalPolicy(proposalPatch, bundledDataset, {
        placeholders: LINT_PLACEHOLDERS_DEFAULT,
      }),
    [proposalPatch, bundledDataset]
  );

  const handleSelectCommunitySection = (section: CommunitySection) => {
    setCommunitySection(section);
    setActiveTab('community');
  };

  const handleCloseOnboarding = () => {
    markOnboardingCompleted();
    setShowOnboarding(false);
  };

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
          communitySection={communitySection}
          onSelectCommunitySection={handleSelectCommunitySection}
          dishesCount={recipes.length}
          machinesCount={machines.length}
          pendingProposalCount={proposalPatch.stats.totalChanges}
          onStartTour={() => setShowOnboarding(true)}
        />

        <main
          className={`flex-1 w-full mx-auto ${
            activeTab === 'sandbox'
              ? 'max-w-[1800px] px-2 sm:px-4 py-4'
              : 'max-w-7xl px-4 sm:px-6 lg:px-8 py-8'
          }`}
        >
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
                  autoOpenProposalSignal={autoOpenProposalSignal}
                />
              </Suspense>
            </ErrorBoundary>
          )}

          {activeTab === 'community' && (
            <ErrorBoundary key="community" tabName="問題回報與資料協作">
              <Suspense fallback={<TabLoadingFallback />}>
                <CommunityHub
                  section={communitySection}
                  onChangeSection={setCommunitySection}
                  patch={proposalPatch}
                  evaluation={proposalEvaluation}
                  onGoToDataWorkbench={() => setActiveTab('data')}
                  onGoToDataAndSubmit={() => {
                    setActiveTab('data');
                    setAutoOpenProposalSignal(s => s + 1);
                  }}
                />
              </Suspense>
            </ErrorBoundary>
          )}

          {activeTab === 'sync' && (
            <ErrorBoundary key="sync" tabName="神祕後門">
              <Suspense fallback={<TabLoadingFallback />}>
                <SyncSettings
                  onNavigateToData={() => setActiveTab('data')}
                  onNavigateToCollaborator={() => handleSelectCommunitySection('collaborator')}
                />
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

              <div className="flex flex-wrap items-center justify-center md:justify-end gap-x-3.5 gap-y-2 text-slate-400">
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
                <a
                  href={GITHUB_REPO_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="hover:text-cyan-300 transition-colors flex items-center space-x-1 text-slate-300"
                >
                  <span>GitHub 倉庫</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
                <span className="text-slate-600">·</span>
                <button
                  type="button"
                  onClick={() => setShowOnboarding(true)}
                  className="hover:text-amber-300 transition-colors inline-flex items-center space-x-1 text-slate-300"
                >
                  <HelpCircle className="w-3.5 h-3.5 text-amber-400" />
                  <span>新手導覽</span>
                </button>
                <span className="text-slate-600">·</span>
                <span className="text-amber-400 font-mono font-bold bg-[#14232a] px-2 py-0.5 rounded border border-amber-500/20">
                  v1.0.0
                </span>
                <button
                  type="button"
                  onClick={() => setActiveTab('sync')}
                  className="inline-flex items-center space-x-1 px-2 py-0.5 rounded bg-[#0f191f] hover:bg-[#172630] text-slate-500 hover:text-rose-300 border border-[#1d303a] transition-colors"
                  title="僅限倉庫作者與授權協作者使用，非授權用戶請勿進入"
                >
                  <Lock className="w-3 h-3" />
                  <span>神祕後門</span>
                </button>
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

      <OnboardingTour open={showOnboarding && !versionConflict} onClose={handleCloseOnboarding} />
    </div>
  );
};

export default App;
