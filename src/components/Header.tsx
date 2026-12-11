import React from 'react';
import {
  Calculator,
  Database,
  ExternalLink,
  Sparkles,
  Bug,
  UploadCloud,
  Users,
  HelpCircle,
} from 'lucide-react';

export type AppTab = 'sandbox' | 'calculator' | 'data' | 'community' | 'sync';
export type CommunitySection = 'issue' | 'data' | 'collaborator';

interface HeaderProps {
  activeTab: AppTab;
  setActiveTab: (tab: AppTab) => void;
  communitySection: CommunitySection;
  onSelectCommunitySection: (section: CommunitySection) => void;
  dishesCount: number;
  machinesCount: number;
  pendingProposalCount: number;
  onStartTour: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  setActiveTab,
  communitySection,
  onSelectCommunitySection,
  dishesCount,
  machinesCount,
  pendingProposalCount,
  onStartTour,
}) => {
  return (
    <header className="sticky top-0 z-40 shadow-2xl">
      {/* Snacktorio Conveyor Caution Warning Stripe */}
      <div className="conveyor-caution-slim h-1 w-full opacity-90 shadow-sm" />

      {/* Main Navigation Bar */}
      <div className="bg-[#0e171c]/95 backdrop-blur-md border-b border-[#20343f]">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16 sm:h-20 gap-3">
            {/* Authentic Logo & Game Branding */}
            <div
              className="flex items-center space-x-3 cursor-pointer group select-none shrink-0"
              onClick={() => setActiveTab('calculator')}
              title="回到首頁：產線平衡計算機"
            >
              <div className="relative flex items-center">
                <img
                  src={`${import.meta.env.BASE_URL}assets/snacktorio_logo.png`}
                  alt="Snacktorio"
                  className="h-8 sm:h-10 w-auto object-contain pixelated drop-shadow-[0_2px_10px_rgba(71,161,153,0.35)] group-hover:scale-105 transition-transform duration-200"
                />
              </div>

              <div className="border-l border-[#243943] pl-3 hidden xl:flex flex-col justify-center">
                <div className="flex items-center space-x-2">
                  <span className="text-base font-extrabold tracking-wide bg-gradient-to-r from-amber-400 via-orange-300 to-amber-200 bg-clip-text text-transparent">
                    《異食工廠》
                  </span>
                  <span className="text-[10px] px-1.5 py-0.2 rounded font-mono font-bold bg-[#14232a] text-teal-300 border border-teal-500/30">
                    PROD PLANNER
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 font-medium">
                  全製程自動化產線平衡與物理資料管理系統
                </p>
              </div>
            </div>

            {/* Navigation Tabs */}
            <nav className="flex items-center space-x-1 sm:space-x-2 overflow-x-auto py-1">
              <button
                data-tour-id="nav-sandbox"
                onClick={() => setActiveTab('sandbox')}
                className={`flex items-center space-x-1.5 px-2.5 sm:px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all whitespace-nowrap ${
                  activeTab === 'sandbox'
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/50 shadow-md shadow-emerald-500/10'
                    : 'text-slate-400 hover:text-emerald-300 hover:bg-[#15232b]'
                }`}
                title="自由沙盒模擬器：全自主拖曳連線、流體分配、欠壓稀釋與電網負載模擬"
              >
                <Sparkles className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>★ 自由沙盒</span>
              </button>

              <button
                data-tour-id="nav-calculator"
                onClick={() => setActiveTab('calculator')}
                className={`flex items-center space-x-1.5 px-2.5 sm:px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all whitespace-nowrap ${
                  activeTab === 'calculator'
                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/50 shadow-md shadow-amber-500/10'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-[#15232b]'
                }`}
              >
                <Calculator className="w-4 h-4 text-amber-400 shrink-0" />
                <span>產線計算機</span>
              </button>

              <button
                data-tour-id="nav-data"
                onClick={() => setActiveTab('data')}
                className={`flex items-center space-x-1.5 px-2.5 sm:px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all whitespace-nowrap ${
                  activeTab === 'data'
                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/50 shadow-md shadow-amber-500/10'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-[#15232b]'
                }`}
              >
                <Database className="w-4 h-4 text-amber-400 shrink-0" />
                <span className="flex items-center space-x-1.5">
                  <span>資料工作台</span>
                  <span className="hidden md:inline-block text-[10px] px-1.5 py-0.5 rounded-md bg-[#13222a] text-amber-400 font-mono border border-amber-500/30">
                    {dishesCount}食譜·{machinesCount}機
                  </span>
                </span>
              </button>

              {/* 同一個大框，各自一個小框：問題回報 / 資料更新 / 協作者申請 */}
              <div
                data-tour-id="nav-community-group"
                className="flex items-center gap-1 p-1 rounded-2xl bg-[#091217] border border-[#243d4b] shadow-inner shrink-0"
              >
                <button
                  onClick={() => onSelectCommunitySection('issue')}
                  className={`flex items-center space-x-1 px-2.5 py-1.5 rounded-xl text-xs font-bold border transition-all whitespace-nowrap ${
                    activeTab === 'community' && communitySection === 'issue'
                      ? 'bg-amber-500/20 text-amber-300 border-amber-500/50 shadow-sm'
                      : 'bg-[#101c23] text-slate-300 border-[#1c313d] hover:text-amber-200 hover:border-amber-500/35'
                  }`}
                  title="回報網站 Bug、優化建議或想法點子"
                >
                  <Bug className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                  <span>問題回報</span>
                </button>

                <button
                  onClick={() => onSelectCommunitySection('data')}
                  className={`flex items-center space-x-1 px-2.5 py-1.5 rounded-xl text-xs font-bold border transition-all whitespace-nowrap ${
                    activeTab === 'community' && communitySection === 'data'
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50 shadow-sm'
                      : 'bg-[#101c23] text-slate-300 border-[#1c313d] hover:text-emerald-200 hover:border-emerald-500/35'
                  }`}
                  title="了解資料更新規範並提交新增／修改食材與機器"
                >
                  <UploadCloud className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>資料更新</span>
                  {pendingProposalCount > 0 && (
                    <span className="px-1.5 py-0.2 rounded-md bg-emerald-500 text-slate-950 font-mono text-[10px] font-extrabold">
                      {pendingProposalCount}
                    </span>
                  )}
                </button>

                <button
                  onClick={() => onSelectCommunitySection('collaborator')}
                  className={`flex items-center space-x-1 px-2.5 py-1.5 rounded-xl text-xs font-bold border transition-all whitespace-nowrap ${
                    activeTab === 'community' && communitySection === 'collaborator'
                      ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/50 shadow-sm'
                      : 'bg-[#101c23] text-slate-300 border-[#1c313d] hover:text-cyan-200 hover:border-cyan-500/35'
                  }`}
                  title="透過私密 Email 申請成為倉庫協作者"
                >
                  <Users className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                  <span>協作者申請</span>
                </button>
              </div>

              {/* 新手介紹重播按鈕 */}
              <button
                type="button"
                onClick={onStartTour}
                className="flex items-center space-x-1 px-2.5 py-1.5 rounded-xl text-xs font-bold text-slate-300 hover:text-amber-300 bg-[#121f26] hover:bg-[#182933] border border-[#223945] transition-all shrink-0"
                title="開啟初次使用者網站功能導覽"
              >
                <HelpCircle className="w-3.5 h-3.5 text-amber-400" />
                <span className="hidden lg:inline">導覽</span>
              </button>

              {/* Steam Game Link */}
              <a
                href="https://store.steampowered.com/app/1902940/Snacktorio/"
                target="_blank"
                rel="noreferrer"
                className="hidden 2xl:flex items-center space-x-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-slate-400 hover:text-amber-300 bg-[#121f26] hover:bg-[#182933] border border-[#223945] transition-all shrink-0"
                title="前往 Steam 商店官方遊戲頁面"
              >
                <span>Steam 原作</span>
                <ExternalLink className="w-3.5 h-3.5 opacity-70" />
              </a>
            </nav>
          </div>
        </div>
      </div>
    </header>
  );
};
