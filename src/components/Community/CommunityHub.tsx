import React from 'react';
import { Bug, Database, Users } from 'lucide-react';
import { DataProposalPatch, ProposalPolicyEvaluation } from '../../core/dataProposal';
import { CommunitySection } from '../Header';
import { IssueFeedbackForm } from './IssueFeedbackForm';
import { DataContributionGuide } from './DataContributionGuide';
import { CollaboratorForm } from './CollaboratorForm';

interface CommunityHubProps {
  section: CommunitySection;
  onChangeSection: (section: CommunitySection) => void;
  patch: DataProposalPatch;
  evaluation: ProposalPolicyEvaluation;
  onGoToDataWorkbench: () => void;
  onGoToDataAndSubmit: () => void;
}

export const CommunityHub: React.FC<CommunityHubProps> = ({
  section,
  onChangeSection,
  patch,
  evaluation,
  onGoToDataWorkbench,
  onGoToDataAndSubmit,
}) => {
  const pendingCount = patch.stats.totalChanges;

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* 呼應頂部導覽的「同一個大框，各自一個小框」三段式分頁框 */}
      <div className="bg-slate-900/95 border border-slate-800 rounded-2xl p-2 shadow-xl">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => onChangeSection('issue')}
            className={`flex items-center justify-center space-x-2 px-4 py-3 rounded-xl text-sm font-bold border transition-all ${
              section === 'issue'
                ? 'bg-amber-500/20 text-amber-300 border-amber-500/50 shadow-md'
                : 'bg-slate-950/70 text-slate-400 border-slate-800 hover:text-slate-200 hover:border-slate-700'
            }`}
          >
            <Bug className="w-4 h-4 text-rose-400" />
            <span>問題回報</span>
          </button>

          <button
            type="button"
            onClick={() => onChangeSection('data')}
            className={`flex items-center justify-center space-x-2 px-4 py-3 rounded-xl text-sm font-bold border transition-all ${
              section === 'data'
                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50 shadow-md'
                : 'bg-slate-950/70 text-slate-400 border-slate-800 hover:text-slate-200 hover:border-slate-700'
            }`}
          >
            <Database className="w-4 h-4 text-emerald-400" />
            <span>資料更新</span>
            {pendingCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-md bg-emerald-500 text-slate-950 font-mono text-[11px] font-extrabold">
                {pendingCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => onChangeSection('collaborator')}
            className={`flex items-center justify-center space-x-2 px-4 py-3 rounded-xl text-sm font-bold border transition-all ${
              section === 'collaborator'
                ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/50 shadow-md'
                : 'bg-slate-950/70 text-slate-400 border-slate-800 hover:text-slate-200 hover:border-slate-700'
            }`}
          >
            <Users className="w-4 h-4 text-cyan-400" />
            <span>協作者申請</span>
          </button>
        </div>
      </div>

      {section === 'issue' && <IssueFeedbackForm />}

      {section === 'data' && (
        <DataContributionGuide
          patch={patch}
          evaluation={evaluation}
          onGoToDataWorkbench={onGoToDataWorkbench}
          onGoToDataAndSubmit={onGoToDataAndSubmit}
        />
      )}

      {section === 'collaborator' && <CollaboratorForm />}
    </div>
  );
};
