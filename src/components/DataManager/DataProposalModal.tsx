import React, { useMemo, useState } from 'react';
import {
  X,
  CheckCircle2,
  AlertTriangle,
  Ban,
  Rocket,
  Download,
  ExternalLink,
  Image as ImageIcon,
} from 'lucide-react';
import {
  buildDataProposalPatch,
  DatasetBundle,
  evaluateProposalPolicy,
  LINT_PLACEHOLDERS_DEFAULT,
} from '../../core/dataProposal';
import {
  DataProposalRelayResult,
  downloadProposalJson,
  isRelayConfigured,
  submitDataProposalToRelay,
} from '../../services/communityRelay';
import { useFeedback } from '../Common/FeedbackProvider';
import { TurnstileWidget } from '../Community/TurnstileWidget';

interface DataProposalModalProps {
  open: boolean;
  onClose: () => void;
  localDataset: DatasetBundle;
  bundledDataset: DatasetBundle;
}

export const DataProposalModal: React.FC<DataProposalModalProps> = ({
  open,
  onClose,
  localDataset,
  bundledDataset,
}) => {
  const { toast } = useFeedback();
  const relayReady = isRelayConfigured();

  const [submitter, setSubmitter] = useState('');
  const [summary, setSummary] = useState('');
  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileReset, setTurnstileReset] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<DataProposalRelayResult | null>(null);

  const patch = useMemo(
    () => buildDataProposalPatch(localDataset, bundledDataset, { submitter, summary }),
    [localDataset, bundledDataset, submitter, summary]
  );

  const evaluation = useMemo(
    () =>
      evaluateProposalPolicy(patch, bundledDataset, {
        placeholders: LINT_PLACEHOLDERS_DEFAULT,
      }),
    [patch, bundledDataset]
  );

  if (!open) return null;

  const tableRows = [
    { label: '機器設備', t: patch.tables.machines },
    { label: '食材與物品', t: patch.tables.items },
    { label: '中間配方', t: patch.tables.intermediateRecipes },
    { label: '終端料理', t: patch.tables.recipes },
  ];

  const handleDownloadJson = () => {
    downloadProposalJson(patch);
    toast('📥 已下載本次資料更新提案 JSON！', 'success');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setResult(null);

    if (evaluation.decision === 'blocked') {
      toast(evaluation.blockingErrors[0] || '資料尚有衝突項目無法送出。', 'error');
      return;
    }

    if (summary.trim().length < 8) {
      toast('請填寫至少 8 個字的變更說明（方便追蹤更新來源）。', 'warning');
      return;
    }

    if (evaluation.exceedsRelaySizeLimit) {
      toast('檔案體積超過 55 KB 單次雲端直傳上限，請先點「匯出提案 JSON」或分批提交。', 'warning');
      return;
    }

    if (!relayReady) {
      handleDownloadJson();
      return;
    }

    setSubmitting(true);
    try {
      const res = await submitDataProposalToRelay(patch, evaluation.decision, turnstileToken);
      setResult(res);
      if (res.ok) {
        toast('🚀 已送出資料更新提案！', 'success');
        setTurnstileReset(n => n + 1);
      } else {
        toast(res.message, 'error');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="data-proposal-modal-title"
    >
      <div className="w-full max-w-2xl bg-[#0c141a] border border-[#223945] rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] text-slate-200">
        {/* Header */}
        <div className="px-6 py-4 bg-[#101c24] border-b border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center space-x-3">
            <div className="p-2 rounded-xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
              <Rocket className="w-5 h-5" />
            </div>
            <div>
              <h2 id="data-proposal-modal-title" className="text-base font-bold text-slate-100">
                提交資料更新至官方資料庫
              </h2>
              <p className="text-xs text-slate-400">
                共偵測到 {patch.stats.totalChanges} 筆變更（+{patch.stats.addedCount} 新增 / ~{patch.stats.updatedCount} 修改 / -{patch.stats.deletedCount} 刪除）
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-200 p-1 rounded-lg hover:bg-slate-800/70"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-4 text-xs">
          {/* 階段 1：事前規範精簡標示 */}
          <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-3.5 space-y-1.5">
            <div className="font-bold text-slate-200">自動化收錄規範說明</div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px] text-slate-400">
              <div>
                <span className="text-emerald-300 font-bold">🟢 自動合併上線：</span>1–10 筆新增/修改、0 刪除、0 新圖、檢查全過
              </div>
              <div>
                <span className="text-amber-300 font-bold">🟡 自動建 PR 審核：</span>含刪除、&gt;10 筆、附新上傳圖片或有參照警示
              </div>
              <div>
                <span className="text-rose-300 font-bold">🔴 阻斷修正：</span>0 筆異動、空白名稱或名稱重複
              </div>
            </div>
          </div>

          {/* 階段 2：送出前即時燈號預告 */}
          <div
            className={`rounded-2xl p-4 border space-y-2 ${
              evaluation.decision === 'auto-merge'
                ? 'bg-emerald-950/30 border-emerald-500/40 text-emerald-200'
                : evaluation.decision === 'needs-review'
                  ? 'bg-amber-950/30 border-amber-500/40 text-amber-200'
                  : 'bg-rose-950/30 border-rose-500/40 text-rose-200'
            }`}
          >
            <div className="flex items-center space-x-2 font-bold text-sm">
              {evaluation.decision === 'auto-merge' && <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />}
              {evaluation.decision === 'needs-review' && <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />}
              {evaluation.decision === 'blocked' && <Ban className="w-4 h-4 text-rose-400 shrink-0" />}
              <span>
                {evaluation.decision === 'auto-merge' && '🟢 燈號預告：送出後將自動驗證並合併上線'}
                {evaluation.decision === 'needs-review' && '🟡 燈號預告：送出後將自動建立 PR 轉交維護者審核'}
                {evaluation.decision === 'blocked' && '🔴 燈號預告：偵測到阻斷項目，請先修正再送出'}
              </span>
            </div>
            <ul className="list-disc list-inside space-y-0.5 text-[11px] opacity-95">
              {evaluation.reasons.map((r, i) => (
                <li key={i}>{r}</li>
              ))}
            </ul>
            {evaluation.exceedsRelaySizeLimit && (
              <div className="mt-2 p-2.5 rounded-xl bg-amber-950/60 border border-amber-500/40 text-amber-200 text-[11px] space-y-1">
                <div className="font-bold">
                  ⚠️ 單次傳輸體積（{Math.ceil(patch.stats.payloadBytes / 1024)} KB）超過雲端直傳上限 55 KB
                </div>
                <div>
                  系統不會限制您的更新筆數，請點擊下方「匯出提案 JSON」將檔案附加於 GitHub PR / Issue，或先分批提交少量變更。
                </div>
              </div>
            )}
          </div>

          {/* 變更清單摘要 */}
          <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-4 space-y-2.5">
            <div className="font-bold text-slate-200">本次異動明細</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {tableRows.map(({ label, t }) => {
                const count = t.added.length + t.updated.length + t.deleted.length;
                return (
                  <div key={label} className="bg-slate-900/70 border border-slate-800 rounded-xl p-2.5 space-y-1">
                    <div className="flex items-center justify-between font-bold text-slate-300">
                      <span>{label}</span>
                      <span className="font-mono text-[11px] text-slate-400">{count} 筆</span>
                    </div>
                    {count === 0 ? (
                      <div className="text-[11px] text-slate-500">無變更</div>
                    ) : (
                      <div className="text-[11px] space-y-0.5 max-h-24 overflow-y-auto">
                        {t.added.map((a, idx) => (
                          <div key={`a-${idx}`} className="text-emerald-300 truncate">+ {a.name}</div>
                        ))}
                        {t.updated.map((u, idx) => (
                          <div key={`u-${idx}`} className="text-amber-300 truncate">~ {u.next.name}</div>
                        ))}
                        {t.deleted.map((d, idx) => (
                          <div key={`d-${idx}`} className="text-rose-300 truncate">- {d}</div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {patch.customIcons.length > 0 && (
              <div className="pt-2 border-t border-slate-800 space-y-2">
                <div className="flex items-center space-x-1.5 font-bold text-amber-300">
                  <ImageIcon className="w-3.5 h-3.5" />
                  <span>附帶自訂上傳圖片（{patch.customIcons.length} 張，將轉人工審核后存圖庫）</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {patch.customIcons.map((ic, idx) => (
                    <div
                      key={`${ic.table}-${ic.name}-${idx}`}
                      className="flex items-center space-x-2 px-2.5 py-1.5 rounded-xl bg-slate-900 border border-slate-700"
                    >
                      <img src={ic.dataUrl} alt={ic.name} className="w-6 h-6 object-contain pixelated" />
                      <span className="text-[11px] text-slate-200">{ic.name}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* 填寫資訊 */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-bold text-slate-300 mb-1">貢獻者暱稱（選填）</label>
              <input
                type="text"
                maxLength={30}
                value={submitter}
                onChange={e => setSubmitter(e.target.value)}
                placeholder="匿名玩家"
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-slate-100 focus:outline-none focus:ring-1 focus:ring-emerald-500"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-bold text-slate-300 mb-1">
                變更說明 <span className="text-rose-400">*</span>（至少 8 字，簡述來源版本或補充內容）
              </label>
              <input
                type="text"
                maxLength={120}
                value={summary}
                onChange={e => setSummary(e.target.value)}
                placeholder="例：補齊新版本食材產率與數個配方消耗調整"
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-slate-100 focus:outline-none focus:ring-1 focus:ring-emerald-500"
              />
            </div>
          </div>

          <TurnstileWidget onTokenChange={setTurnstileToken} resetSignal={turnstileReset} />

          {!relayReady && (
            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200">
              ⚠️ 站內雲端中繼尚未設定（<code className="text-amber-300">VITE_COMMUNITY_RELAY_URL</code>），目前可點擊下方「匯出提案 JSON」備份提交。
            </div>
          )}

          {/* 階段 3：送出後分流回饋 */}
          {result && (
            <div
              className={`p-4 rounded-xl border space-y-1.5 ${
                result.ok
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                  : 'bg-rose-500/10 border-rose-500/30 text-rose-200'
              }`}
            >
              <div className="font-bold text-sm">{result.message}</div>
              {result.ok && (
                <div className="text-[11px] space-y-1">
                  {result.trackingId && (
                    <div>
                      追蹤編號：<code className="font-mono text-amber-300">{result.trackingId}</code>
                    </div>
                  )}
                  <div>
                    {result.decision === 'auto-merge'
                      ? '🟢 已排入自動合併佇列，約 1–2 分鐘通過品質檢查後即自動更新至官方網站。'
                      : '🟡 已送入人工審核佇列，系統將自動建立 PR 並列出異動明細，待維護者確認後合併上線。'}
                  </div>
                  <div className="flex flex-wrap gap-3 pt-1">
                    {result.actionsUrl && (
                      <a
                        href={result.actionsUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center space-x-1 text-cyan-300 hover:underline font-bold"
                      >
                        <span>查看執行進度</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                    {result.pullsUrl && (
                      <a
                        href={result.pullsUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center space-x-1 text-amber-300 hover:underline font-bold"
                      >
                        <span>查看待審核 PR 列表</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Footer Buttons */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-800">
            <button
              type="button"
              onClick={handleDownloadJson}
              className="flex items-center space-x-1.5 px-3.5 py-2 rounded-xl bg-slate-950 hover:bg-slate-800 text-slate-300 border border-slate-700 font-semibold transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>匯出提案 JSON</span>
            </button>

            <div className="flex items-center space-x-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold transition-colors"
              >
                關閉
              </button>
              <button
                type="submit"
                disabled={submitting || evaluation.decision === 'blocked' || evaluation.exceedsRelaySizeLimit}
                className="flex items-center space-x-1.5 px-5 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-bold shadow-lg transition-all disabled:opacity-45"
              >
                <Rocket className="w-4 h-4" />
                <span>
                  {submitting
                    ? '正在送出提案...'
                    : !relayReady
                      ? '匯出提案備份'
                      : evaluation.decision === 'needs-review'
                        ? '🟡 送出並建立審核 PR'
                        : '🟢 送出並自動合併上線'}
                </span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
