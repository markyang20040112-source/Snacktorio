import React, { useMemo, useState } from 'react';
import {
  Bug,
  Sparkles,
  Lightbulb,
  ExternalLink,
  Send,
  Copy,
  CheckCircle2,
  AlertCircle,
  Camera,
  Info,
} from 'lucide-react';
import {
  formatIssueMarkdown,
  ISSUE_MODULES,
  IssueCategory,
  IssueModule,
  IdeaPriority,
  validateIssueSubmission,
} from '../../core/communitySchemas';
import {
  buildGitHubIssueFallbackUrl,
  GITHUB_ISSUES_URL,
  GITHUB_NEW_ISSUE_URL,
  isRelayConfigured,
  IssueRelayResult,
  submitIssueToRelay,
} from '../../services/communityRelay';
import { useFeedback } from '../Common/FeedbackProvider';
import { TurnstileWidget } from './TurnstileWidget';

const CATEGORY_TABS: Array<{
  id: IssueCategory;
  label: string;
  desc: string;
  icon: React.ReactNode;
}> = [
  {
    id: 'bug',
    label: '🐛 Bug 缺陷回報',
    desc: '計算錯誤、畫面跑版、按鈕無反應等異常狀況',
    icon: <Bug className="w-4 h-4 text-rose-400" />,
  },
  {
    id: 'enhancement',
    label: '✨ 優化建議',
    desc: '針對現有功能提出操作順暢度、排版或體驗改進',
    icon: <Sparkles className="w-4 h-4 text-amber-400" />,
  },
  {
    id: 'idea',
    label: '💡 想法點子',
    desc: '全新功能構想、實用小工具或遊戲輔助點子',
    icon: <Lightbulb className="w-4 h-4 text-cyan-400" />,
  },
];

function collectDiagnostics(): string {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return 'Browser diagnostics unavailable';
  }
  return [
    `UserAgent: ${navigator.userAgent}`,
    `Platform: ${navigator.platform || 'unknown'}`,
    `Language: ${navigator.language || 'unknown'}`,
    `Viewport: ${window.innerWidth}x${window.innerHeight}`,
    `Timestamp: ${new Date().toISOString()}`,
  ].join('\n');
}

export const IssueFeedbackForm: React.FC = () => {
  const { toast } = useFeedback();
  const relayReady = isRelayConfigured();

  const [category, setCategory] = useState<IssueCategory>('bug');
  const [title, setTitle] = useState('');
  const [moduleName, setModuleName] = useState<IssueModule>('自由沙盒');
  const [reporterName, setReporterName] = useState('');

  const [reproSteps, setReproSteps] = useState('');
  const [expectedResult, setExpectedResult] = useState('');
  const [actualResult, setActualResult] = useState('');

  const [painPoint, setPainPoint] = useState('');
  const [proposedSolution, setProposedSolution] = useState('');

  const [ideaScenario, setIdeaScenario] = useState('');
  const [priority, setPriority] = useState<IdeaPriority>('medium');

  const [mediaLinks, setMediaLinks] = useState('');
  const [includeDiagnostics, setIncludeDiagnostics] = useState(true);
  const [honeypot, setHoneypot] = useState('');

  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileReset, setTurnstileReset] = useState(0);
  const [showErrors, setShowErrors] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitResult, setSubmitResult] = useState<IssueRelayResult | null>(null);

  const payload = useMemo(
    () => ({
      category,
      title,
      module: moduleName,
      reproSteps,
      expectedResult,
      actualResult,
      painPoint,
      proposedSolution,
      ideaScenario,
      priority,
      mediaLinks,
      includeDiagnostics: category === 'bug' ? includeDiagnostics : false,
      diagnosticsSummary: category === 'bug' && includeDiagnostics ? collectDiagnostics() : undefined,
      reporterName,
      honeypot,
    }),
    [
      category,
      title,
      moduleName,
      reproSteps,
      expectedResult,
      actualResult,
      painPoint,
      proposedSolution,
      ideaScenario,
      priority,
      mediaLinks,
      includeDiagnostics,
      reporterName,
      honeypot,
    ]
  );

  const validation = useMemo(() => validateIssueSubmission(payload), [payload]);

  const handleCopyMarkdown = async () => {
    setShowErrors(true);
    if (!validation.ok) {
      toast('請先補齊紅框標示的必填規範欄位再複製報告。', 'warning');
      return;
    }
    const formatted = formatIssueMarkdown(payload);
    const fullText = `標題：${formatted.title}\n標籤：${formatted.labels.join(', ')}\n\n${formatted.body}`;
    try {
      await navigator.clipboard.writeText(fullText);
      toast('📋 已複製標準格式報告！', 'success');
    } catch {
      toast('複製失敗，請手動選取內容複製。', 'error');
    }
  };

  const handleOpenGitHubFallback = () => {
    setShowErrors(true);
    if (!validation.ok) {
      toast('請先通過內容規範檢查再前往 GitHub 送出。', 'warning');
      return;
    }
    const { url, truncated } = buildGitHubIssueFallbackUrl(payload);
    if (truncated) {
      toast('內容較長已自動精簡，若不完整可先點「複製報告」再貼上。', 'info');
    }
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setShowErrors(true);
    setSubmitResult(null);

    if (!validation.ok) {
      toast(validation.errors[0] || '請確認所有必填規範欄位皆已填寫完整。', 'warning');
      return;
    }

    if (!relayReady) {
      handleOpenGitHubFallback();
      return;
    }

    setSubmitting(true);
    try {
      const res = await submitIssueToRelay(payload, turnstileToken);
      setSubmitResult(res);
      if (res.ok) {
        toast('✅ 問題回報已成功建立 GitHub Issue！', 'success');
        setTitle('');
        setReproSteps('');
        setExpectedResult('');
        setActualResult('');
        setPainPoint('');
        setProposedSolution('');
        setIdeaScenario('');
        setMediaLinks('');
        setShowErrors(false);
        setTurnstileReset(n => n + 1);
      } else {
        toast(res.message, 'error');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const errMsg = (field: string) => (showErrors ? validation.fieldErrors[field] : undefined);

  return (
    <div className="space-y-5">
      {/* 公開 Issues 進度查詢連結卡 */}
      <div className="bg-[#0b1419] border border-[#223945] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start space-x-3">
          <div className="p-2 rounded-xl bg-amber-500/15 text-amber-400 border border-amber-500/30 shrink-0">
            <Info className="w-4 h-4" />
          </div>
          <div className="text-xs space-y-1">
            <div className="font-bold text-slate-100">回報前可先查看公開 Issue 進度，避免重複回報</div>
            <p className="text-slate-400">
              所有 Bug、優化建議與開發進度皆公開於 GitHub Issues；站內填寫完成後不需登入帳號即可直接送出。
            </p>
          </div>
        </div>
        <a
          href={GITHUB_ISSUES_URL}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center justify-center space-x-1.5 px-3.5 py-2 rounded-xl bg-[#13222a] hover:bg-[#1a2f3a] text-amber-300 border border-amber-500/30 text-xs font-bold shrink-0 transition-colors"
        >
          <span>查看 GitHub Issues</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>

      {/* 三類切換 */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {CATEGORY_TABS.map(tab => {
          const active = category === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setCategory(tab.id);
                setSubmitResult(null);
              }}
              className={`text-left p-3.5 rounded-2xl border transition-all ${
                active
                  ? 'bg-amber-500/15 border-amber-500/60 shadow-lg shadow-amber-500/5'
                  : 'bg-slate-950/70 border-slate-800 hover:border-slate-700'
              }`}
            >
              <div className="flex items-center space-x-2 font-bold text-sm text-slate-100">
                {tab.icon}
                <span>{tab.label}</span>
              </div>
              <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">{tab.desc}</p>
            </button>
          );
        })}
      </div>

      {/* 主表單 */}
      <form onSubmit={handleSubmit} className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4">
        {/* Honeypot anti-bot field */}
        <input
          type="text"
          tabIndex={-1}
          autoComplete="off"
          value={honeypot}
          onChange={e => setHoneypot(e.target.value)}
          className="hidden"
          aria-hidden="true"
        />

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-bold text-slate-300 mb-1.5">
              問題／建議標題 <span className="text-rose-400">*</span>
              <span className="ml-2 font-normal text-slate-500">（6–80 字，請具體描述）</span>
            </label>
            <input
              type="text"
              maxLength={80}
              value={title}
              onChange={e => setTitle(e.target.value)}
              placeholder="例：沙盒連線特定設備後重新整理無法保留位置"
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2 text-sm text-slate-100 focus:outline-none focus:ring-1 focus:ring-amber-500"
            />
            {errMsg('title') && <p className="text-[11px] text-rose-400 mt-1">{errMsg('title')}</p>}
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1.5">
              影響模組 <span className="text-rose-400">*</span>
            </label>
            <select
              value={moduleName}
              onChange={e => setModuleName(e.target.value as IssueModule)}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-slate-100 focus:outline-none focus:ring-1 focus:ring-amber-500"
            >
              {ISSUE_MODULES.map(mod => (
                <option key={mod} value={mod}>
                  {mod}
                </option>
              ))}
            </select>
          </div>
        </div>

        {category === 'bug' && (
          <div className="space-y-4">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-bold text-slate-300">
                  重現步驟 <span className="text-rose-400">*</span>
                </label>
                <span className="text-[11px] text-slate-500 font-mono">
                  {reproSteps.trim().length} / 15+ 字
                </span>
              </div>
              <textarea
                rows={3}
                value={reproSteps}
                onChange={e => setReproSteps(e.target.value)}
                placeholder="1. 開啟某個分頁&#10;2. 選擇任意項目並點擊特定按鈕&#10;3. 觀察畫面出現什麼錯誤"
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2 text-sm text-slate-100 focus:outline-none focus:ring-1 focus:ring-amber-500"
              />
              {errMsg('reproSteps') && <p className="text-[11px] text-rose-400 mt-1">{errMsg('reproSteps')}</p>}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-bold text-slate-300">
                    預期結果 <span className="text-rose-400">*</span>
                  </label>
                  <span className="text-[11px] text-slate-500 font-mono">
                    {expectedResult.trim().length} / 5+ 字
                  </span>
                </div>
                <textarea
                  rows={2}
                  value={expectedResult}
                  onChange={e => setExpectedResult(e.target.value)}
                  placeholder="正常應該顯示的計算結果或畫面狀態"
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2 text-sm text-slate-100 focus:outline-none focus:ring-1 focus:ring-amber-500"
                />
                {errMsg('expectedResult') && (
                  <p className="text-[11px] text-rose-400 mt-1">{errMsg('expectedResult')}</p>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-bold text-slate-300">
                    實際結果 <span className="text-rose-400">*</span>
                  </label>
                  <span className="text-[11px] text-slate-500 font-mono">
                    {actualResult.trim().length} / 5+ 字
                  </span>
                </div>
                <textarea
                  rows={2}
                  value={actualResult}
                  onChange={e => setActualResult(e.target.value)}
                  placeholder="實際發生了什麼（錯誤訊息、數值異常或無反應）"
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2 text-sm text-slate-100 focus:outline-none focus:ring-1 focus:ring-amber-500"
                />
                {errMsg('actualResult') && (
                  <p className="text-[11px] text-rose-400 mt-1">{errMsg('actualResult')}</p>
                )}
              </div>
            </div>
          </div>
        )}

        {category === 'enhancement' && (
          <div className="space-y-4">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-bold text-slate-300">
                  目前痛點 / 不便之處 <span className="text-rose-400">*</span>
                </label>
                <span className="text-[11px] text-slate-500 font-mono">
                  {painPoint.trim().length} / 15+ 字
                </span>
              </div>
              <textarea
                rows={3}
                value={painPoint}
                onChange={e => setPainPoint(e.target.value)}
                placeholder="請描述目前使用這個功能時遇到什麼卡頓、操作繁瑣或資訊不清楚的地方"
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2 text-sm text-slate-100 focus:outline-none focus:ring-1 focus:ring-amber-500"
              />
              {errMsg('painPoint') && <p className="text-[11px] text-rose-400 mt-1">{errMsg('painPoint')}</p>}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-bold text-slate-300">
                  具體建議改法 <span className="text-rose-400">*</span>
                </label>
                <span className="text-[11px] text-slate-500 font-mono">
                  {proposedSolution.trim().length} / 15+ 字
                </span>
              </div>
              <textarea
                rows={3}
                value={proposedSolution}
                onChange={e => setProposedSolution(e.target.value)}
                placeholder="希望改成什麼樣子？（例：新增快捷鍵、調整按鈕位置或顯示額外欄位）"
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2 text-sm text-slate-100 focus:outline-none focus:ring-1 focus:ring-amber-500"
              />
              {errMsg('proposedSolution') && (
                <p className="text-[11px] text-rose-400 mt-1">{errMsg('proposedSolution')}</p>
              )}
            </div>
          </div>
        )}

        {category === 'idea' && (
          <div className="space-y-4">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-bold text-slate-300">
                  功能構想與使用情境 <span className="text-rose-400">*</span>
                </label>
                <span className="text-[11px] text-slate-500 font-mono">
                  {ideaScenario.trim().length} / 20+ 字
                </span>
              </div>
              <textarea
                rows={4}
                value={ideaScenario}
                onChange={e => setIdeaScenario(e.target.value)}
                placeholder="請詳細說明這個新點子能解決什麼玩家需求、實際操作時會如何使用"
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2 text-sm text-slate-100 focus:outline-none focus:ring-1 focus:ring-amber-500"
              />
              {errMsg('ideaScenario') && (
                <p className="text-[11px] text-rose-400 mt-1">{errMsg('ideaScenario')}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1.5">期待程度</label>
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    ['high', '高（非常希望實裝）'],
                    ['medium', '中（有空納入排程）'],
                    ['low', '低（靈感參考）'],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setPriority(val)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                      priority === val
                        ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/50'
                        : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-slate-200'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* 三類皆提供：截圖／操作影片外部連結（Google Drive / GitHub） */}
        <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3.5 space-y-2">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <label className="text-xs font-bold text-slate-200 flex items-center space-x-1.5">
              <Camera className="w-4 h-4 text-amber-400" />
              <span>截圖 / 操作影片連結（選填，最多 5 筆，每行一個 https:// 網址）</span>
            </label>
            <a
              href={GITHUB_NEW_ISSUE_URL}
              target="_blank"
              rel="noreferrer"
              className="text-[11px] text-cyan-400 hover:text-cyan-300 hover:underline inline-flex items-center space-x-1"
            >
              <span>想直接拖曳上傳圖片／影片？前往 GitHub 網頁版 ↗</span>
            </a>
          </div>
          <textarea
            rows={2}
            value={mediaLinks}
            onChange={e => setMediaLinks(e.target.value)}
            placeholder="https://drive.google.com/file/d/...（建議使用 Google Drive 共享連結，權限請設為「知道連結的任何人皆可檢視」）"
            className="w-full bg-[#070d10] border border-slate-800 rounded-xl px-3 py-2 text-xs font-mono text-slate-200 focus:outline-none focus:ring-1 focus:ring-amber-500"
          />
          <p className="text-[11px] text-slate-400">
            💡 建議將截圖或螢幕錄影上傳至 <strong className="text-slate-300">Google Drive</strong>（設定為「知道連結的任何人皆可檢視」）或 YouTube 不公開影片後貼上連結；若有 GitHub 帳號也可直接點右上連結至 GitHub 拖曳附檔。
          </p>
          {errMsg('mediaLinks') && <p className="text-[11px] text-rose-400">{errMsg('mediaLinks')}</p>}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1.5">
              您的稱呼／遊戲暱稱（選填）
            </label>
            <input
              type="text"
              maxLength={30}
              value={reporterName}
              onChange={e => setReporterName(e.target.value)}
              placeholder="留空將顯示為「網站匿名玩家」"
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2 text-xs text-slate-100 focus:outline-none focus:ring-1 focus:ring-amber-500"
            />
          </div>

          {category === 'bug' && (
            <label className="flex items-center space-x-2 text-xs text-slate-300 cursor-pointer pt-4 sm:pt-5 select-none">
              <input
                type="checkbox"
                checked={includeDiagnostics}
                onChange={e => setIncludeDiagnostics(e.target.checked)}
                className="w-4 h-4 rounded bg-slate-950 border-slate-700 text-amber-500 focus:ring-amber-500"
              />
              <span>自動附帶瀏覽器與視窗環境診斷資訊（不含任何個資）</span>
            </label>
          )}
        </div>

        <TurnstileWidget onTokenChange={setTurnstileToken} resetSignal={turnstileReset} />

        {!relayReady && (
          <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 leading-relaxed">
            ⚠️ 站內免帳號直傳中繼（<code className="text-amber-300">VITE_COMMUNITY_RELAY_URL</code>）尚未部署設定；點擊下方「前往 GitHub 送出」會自動帶入您填好的標題與完整格式，或可先「複製標準格式報告」。
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopyMarkdown}
              className="flex items-center space-x-1.5 px-3.5 py-2 rounded-xl bg-slate-950 hover:bg-slate-800 text-slate-300 border border-slate-700 text-xs font-semibold transition-colors"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>複製標準格式報告</span>
            </button>
            <button
              type="button"
              onClick={handleOpenGitHubFallback}
              className="flex items-center space-x-1.5 px-3.5 py-2 rounded-xl bg-slate-950 hover:bg-slate-800 text-slate-300 border border-slate-700 text-xs font-semibold transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>於 GitHub 網頁版開啟</span>
            </button>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="flex items-center space-x-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-bold text-sm shadow-lg transition-all disabled:opacity-50"
          >
            <Send className="w-4 h-4" />
            <span>
              {submitting
                ? '正在送出回報...'
                : relayReady
                  ? '🚀 免登入直接送出回報'
                  : '前往 GitHub 預填送出'}
            </span>
          </button>
        </div>

        {submitResult && (
          <div
            className={`p-4 rounded-xl border text-xs space-y-1.5 ${
              submitResult.ok
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                : 'bg-rose-500/10 border-rose-500/30 text-rose-200'
            }`}
          >
            <div className="flex items-center space-x-2 font-bold text-sm">
              {submitResult.ok ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
              )}
              <span>{submitResult.message}</span>
            </div>
            {submitResult.issueUrl && (
              <div className="pl-6">
                <a
                  href={submitResult.issueUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center space-x-1 text-emerald-300 hover:underline font-bold"
                >
                  <span>
                    查看已建立之 Issue {submitResult.issueNumber ? `#${submitResult.issueNumber}` : ''}
                  </span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            )}
          </div>
        )}
      </form>
    </div>
  );
};
