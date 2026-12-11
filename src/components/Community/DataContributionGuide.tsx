import React from 'react';
import { Database, Rocket, ArrowRight, CheckCircle2, AlertTriangle, Ban, ExternalLink } from 'lucide-react';
import { DataProposalPatch, ProposalPolicyEvaluation } from '../../core/dataProposal';
import { GITHUB_ACTIONS_URL, GITHUB_PULLS_URL } from '../../services/communityRelay';

interface DataContributionGuideProps {
  patch: DataProposalPatch;
  evaluation: ProposalPolicyEvaluation;
  onGoToDataWorkbench: () => void;
  onGoToDataAndSubmit: () => void;
}

export const DataContributionGuide: React.FC<DataContributionGuideProps> = ({
  patch,
  evaluation,
  onGoToDataWorkbench,
  onGoToDataAndSubmit,
}) => {
  const { addedCount, updatedCount, deletedCount, totalChanges } = patch.stats;

  return (
    <div className="space-y-5">
      {/* 當前本機草稿差異狀態卡 */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h3 className="text-base font-bold text-slate-100 flex items-center space-x-2">
              <Database className="w-5 h-5 text-emerald-400" />
              <span>一般用戶免帳號更新／新增食材與機器流程</span>
            </h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              在「資料工作台」新增或修改食材、機器與食譜後，可即時在自由沙盒與產線計算機實測驗算，確認無誤再一鍵提交回官方資料庫！
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onGoToDataWorkbench}
              className="flex items-center space-x-1.5 px-4 py-2 rounded-xl bg-slate-950 hover:bg-slate-800 text-slate-200 border border-slate-700 text-xs font-bold transition-colors"
            >
              <span>前往資料工作台編輯</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            {totalChanges > 0 && (
              <button
                type="button"
                onClick={onGoToDataAndSubmit}
                className="flex items-center space-x-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 text-xs font-bold shadow-lg transition-all"
              >
                <Rocket className="w-3.5 h-3.5" />
                <span>立即開啟提交視窗 ({totalChanges} 筆)</span>
              </button>
            )}
          </div>
        </div>

        <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          {totalChanges === 0 ? (
            <div className="text-xs text-slate-400">
              目前偵測到本機草稿與官方最新資料庫完全一致（0 筆待提交異動）。請先到「資料工作台」進行新增或更新。
            </div>
          ) : (
            <div className="space-y-1">
              <div className="text-xs font-bold text-slate-200">
                已偵測到本機未提交變更：
                <span className="text-emerald-400 ml-2">+{addedCount} 新增</span>
                <span className="text-amber-400 ml-2">~{updatedCount} 修改</span>
                <span className="text-rose-400 ml-2">-{deletedCount} 刪除</span>
              </div>
              <div className="text-[11px] text-slate-400">
                即時分流預估：
                {evaluation.decision === 'auto-merge' && (
                  <span className="text-emerald-300 font-bold ml-1">🟢 符合自動合併並上線條件</span>
                )}
                {evaluation.decision === 'needs-review' && (
                  <span className="text-amber-300 font-bold ml-1">🟡 將自動建立審核 PR</span>
                )}
                {evaluation.decision === 'blocked' && (
                  <span className="text-rose-300 font-bold ml-1">🔴 含衝突錯誤須先修正</span>
                )}
                {evaluation.reasons[0] ? `（${evaluation.reasons[0]}）` : ''}
              </div>
            </div>
          )}
          <div className="flex items-center gap-3 text-[11px] shrink-0">
            <a
              href={GITHUB_ACTIONS_URL}
              target="_blank"
              rel="noreferrer"
              className="text-cyan-400 hover:underline inline-flex items-center space-x-1"
            >
              <span>自動更新紀錄</span>
              <ExternalLink className="w-3 h-3" />
            </a>
            <a
              href={GITHUB_PULLS_URL}
              target="_blank"
              rel="noreferrer"
              className="text-amber-400 hover:underline inline-flex items-center space-x-1"
            >
              <span>待審核 PR</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>
      </div>

      {/* 事前規範標示：高自動化分流三燈號說明 */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-emerald-950/25 border border-emerald-500/30 rounded-2xl p-4 space-y-2">
          <div className="flex items-center space-x-2 text-emerald-300 font-bold text-sm">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>🟢 自動合併上線</span>
          </div>
          <ul className="text-xs text-slate-300 space-y-1.5 list-disc list-inside leading-relaxed">
            <li>單次異動 <strong>1–10 筆</strong>（純新增或修改）</li>
            <li><strong>0 筆刪除</strong>既有資料</li>
            <li><strong>0 張自訂新上傳圖片</strong>（挑選現有系統圖庫不限）</li>
            <li>通過全庫資料完整性與無疑似錯字檢查</li>
          </ul>
          <p className="text-[11px] text-emerald-300/80 pt-1">
            送出後約 1–2 分鐘經自動化驗證通過即直接上線。
          </p>
        </div>

        <div className="bg-amber-950/25 border border-amber-500/30 rounded-2xl p-4 space-y-2">
          <div className="flex items-center space-x-2 text-amber-300 font-bold text-sm">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>🟡 自動建立 PR 審核</span>
          </div>
          <ul className="text-xs text-slate-300 space-y-1.5 list-disc list-inside leading-relaxed">
            <li>包含任何<strong>刪除</strong>現有項目操作</li>
            <li>單次異動 <strong>超過 10 筆</strong>（無筆數上限，大改版也可送出）</li>
            <li>附帶<strong>自訂上傳圖片</strong>（自動轉存圖庫待審）</li>
            <li>出現新參照警示或只差一字的疑似錯字</li>
          </ul>
          <p className="text-[11px] text-amber-300/80 pt-1">
            系統會自動建立 PR，由維護者確認 diff 後一鍵合併。
          </p>
        </div>

        <div className="bg-rose-950/25 border border-rose-500/30 rounded-2xl p-4 space-y-2">
          <div className="flex items-center space-x-2 text-rose-300 font-bold text-sm">
            <Ban className="w-4 h-4 shrink-0" />
            <span>🔴 阻斷須先修正</span>
          </div>
          <ul className="text-xs text-slate-300 space-y-1.5 list-disc list-inside leading-relaxed">
            <li>尚未做任何變更（0 筆異動）</li>
            <li>存在名稱為空白的新增或修改項目</li>
            <li>同一張表出現重複名稱</li>
          </ul>
          <p className="text-[11px] text-rose-300/80 pt-1">
            ※ 若資料含過多圖檔超過單次傳輸上限 55 KB，系統會提供一鍵下載 JSON 備援附加至 PR。
          </p>
        </div>
      </div>
    </div>
  );
};
