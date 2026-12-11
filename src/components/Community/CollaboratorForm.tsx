import React, { useMemo, useState } from 'react';
import {
  Users,
  ShieldCheck,
  Mail,
  Copy,
  Send,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import {
  COLLABORATOR_AGREEMENTS,
  COLLABORATOR_ROLES,
  validateCollaboratorApplication,
} from '../../core/communitySchemas';
import {
  CollaboratorRelayResult,
  formatCollaboratorCopyText,
  isRelayConfigured,
  submitCollaboratorToRelay,
} from '../../services/communityRelay';
import { useFeedback } from '../Common/FeedbackProvider';
import { TurnstileWidget } from './TurnstileWidget';

export const CollaboratorForm: React.FC = () => {
  const { toast } = useFeedback();
  const relayReady = isRelayConfigured();

  const [applicantName, setApplicantName] = useState('');
  const [githubUsername, setGithubUsername] = useState('');
  const [email, setEmail] = useState('');
  const [roles, setRoles] = useState<string[]>([COLLABORATOR_ROLES[0]]);
  const [introduction, setIntroduction] = useState('');
  const [availabilityAndFocus, setAvailabilityAndFocus] = useState('');
  const [agreements, setAgreements] = useState<boolean[]>(
    COLLABORATOR_AGREEMENTS.map(() => false)
  );
  const [honeypot, setHoneypot] = useState('');

  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileReset, setTurnstileReset] = useState(0);
  const [showErrors, setShowErrors] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitResult, setSubmitResult] = useState<CollaboratorRelayResult | null>(null);

  const payload = useMemo(
    () => ({
      applicantName,
      githubUsername,
      email,
      roles,
      introduction,
      availabilityAndFocus,
      agreements,
      honeypot,
    }),
    [applicantName, githubUsername, email, roles, introduction, availabilityAndFocus, agreements, honeypot]
  );

  const validation = useMemo(() => validateCollaboratorApplication(payload), [payload]);
  const errMsg = (field: string) => (showErrors ? validation.fieldErrors[field] : undefined);

  const toggleRole = (role: string) => {
    setRoles(prev =>
      prev.includes(role) ? prev.filter(r => r !== role) : [...prev, role]
    );
  };

  const toggleAgreement = (index: number) => {
    setAgreements(prev => prev.map((v, i) => (i === index ? !v : v)));
  };

  const handleCopyApplication = async () => {
    setShowErrors(true);
    if (!validation.ok) {
      toast('請先補齊所有必填申請規範與切結條款再複製。', 'warning');
      return;
    }
    try {
      await navigator.clipboard.writeText(formatCollaboratorCopyText(payload));
      toast('📋 已複製標準格式申請信！', 'success');
    } catch {
      toast('複製失敗，請手動選取複製。', 'error');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setShowErrors(true);
    setSubmitResult(null);

    if (!validation.ok) {
      toast(validation.errors[0] || '請確認所有必填欄位與切結條款。', 'warning');
      return;
    }

    if (!relayReady) {
      toast('尚未連線至郵件中繼站，請先使用「複製標準格式申請信」留底。', 'warning');
      return;
    }

    setSubmitting(true);
    try {
      const res = await submitCollaboratorToRelay(payload, turnstileToken);
      setSubmitResult(res);
      if (res.ok) {
        toast('✉️ 協作者申請已私密寄送至維護者信箱！', 'success');
        setApplicantName('');
        setGithubUsername('');
        setEmail('');
        setIntroduction('');
        setAvailabilityAndFocus('');
        setAgreements(COLLABORATOR_AGREEMENTS.map(() => false));
        setShowErrors(false);
        setTurnstileReset(n => n + 1);
      } else {
        toast(res.message, 'error');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-[#0b1419] border border-cyan-500/30 rounded-2xl p-4 flex items-start space-x-3">
        <div className="p-2 rounded-xl bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 shrink-0">
          <Mail className="w-4 h-4" />
        </div>
        <div className="text-xs space-y-1">
          <div className="font-bold text-slate-100">
            私密 Email 申請通道（不會公開在 GitHub Issues）
          </div>
          <p className="text-slate-400 leading-relaxed">
            如果您經常玩《異食工廠》且熟悉 GitHub／前端／數據驗證，歡迎申請成為本倉庫協作者！您的個人聯絡信箱與申請內容僅會透過加密中繼寄送給倉庫維護者，不會對外公開。
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4">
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
          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1.5">
              稱呼／暱稱 <span className="text-rose-400">*</span>
            </label>
            <input
              type="text"
              maxLength={30}
              value={applicantName}
              onChange={e => setApplicantName(e.target.value)}
              placeholder="2–30 字"
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2 text-sm text-slate-100 focus:outline-none focus:ring-1 focus:ring-cyan-500"
            />
            {errMsg('applicantName') && (
              <p className="text-[11px] text-rose-400 mt-1">{errMsg('applicantName')}</p>
            )}
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1.5">
              GitHub 帳號 <span className="text-rose-400">*</span>
            </label>
            <input
              type="text"
              maxLength={40}
              value={githubUsername}
              onChange={e => setGithubUsername(e.target.value)}
              placeholder="例：your-github-id"
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2 text-sm font-mono text-slate-100 focus:outline-none focus:ring-1 focus:ring-cyan-500"
            />
            {errMsg('githubUsername') && (
              <p className="text-[11px] text-rose-400 mt-1">{errMsg('githubUsername')}</p>
            )}
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1.5">
              回覆 Email <span className="text-rose-400">*</span>
            </label>
            <input
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="name@example.com"
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2 text-sm font-mono text-slate-100 focus:outline-none focus:ring-1 focus:ring-cyan-500"
            />
            {errMsg('email') && (
              <p className="text-[11px] text-rose-400 mt-1">{errMsg('email')}</p>
            )}
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-300 mb-2">
            希望協助的方向（可複選，至少 1 項） <span className="text-rose-400">*</span>
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {COLLABORATOR_ROLES.map(role => {
              const checked = roles.includes(role);
              return (
                <label
                  key={role}
                  className={`flex items-center space-x-2.5 p-3 rounded-xl border text-xs cursor-pointer transition-all select-none ${
                    checked
                      ? 'bg-cyan-500/15 border-cyan-500/50 text-cyan-200 font-bold'
                      : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleRole(role)}
                    className="w-4 h-4 rounded bg-slate-950 border-slate-700 text-cyan-500 focus:ring-cyan-500"
                  />
                  <span>{role}</span>
                </label>
              );
            })}
          </div>
          {errMsg('roles') && <p className="text-[11px] text-rose-400 mt-1">{errMsg('roles')}</p>}
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-xs font-bold text-slate-300">
              自我介紹與相關經驗 <span className="text-rose-400">*</span>
            </label>
            <span className="text-[11px] text-slate-500 font-mono">
              {introduction.trim().length} / 30+ 字
            </span>
          </div>
          <textarea
            rows={3}
            value={introduction}
            onChange={e => setIntroduction(e.target.value)}
            placeholder="請簡述您的遊戲遊玩時數／進度，或過去參與過哪些開源專案、程式開發、資料整理經驗"
            className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2 text-sm text-slate-100 focus:outline-none focus:ring-1 focus:ring-cyan-500"
          />
          {errMsg('introduction') && (
            <p className="text-[11px] text-rose-400 mt-1">{errMsg('introduction')}</p>
          )}
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-xs font-bold text-slate-300">
              想協助的具體項目與預計投入頻率 <span className="text-rose-400">*</span>
            </label>
            <span className="text-[11px] text-slate-500 font-mono">
              {availabilityAndFocus.trim().length} / 15+ 字
            </span>
          </div>
          <textarea
            rows={2}
            value={availabilityAndFocus}
            onChange={e => setAvailabilityAndFocus(e.target.value)}
            placeholder="例：每週可抽空協助校對新改版食譜數據與圖示，或協助審查 PR"
            className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2 text-sm text-slate-100 focus:outline-none focus:ring-1 focus:ring-cyan-500"
          />
          {errMsg('availabilityAndFocus') && (
            <p className="text-[11px] text-rose-400 mt-1">{errMsg('availabilityAndFocus')}</p>
          )}
        </div>

        {/* 三條強制協作切結 */}
        <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-4 space-y-2.5">
          <div className="flex items-center space-x-2 text-xs font-bold text-amber-300">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>協作守則切結條款（須全部勾選同意）</span>
          </div>
          {COLLABORATOR_AGREEMENTS.map((rule, idx) => (
            <label
              key={idx}
              className="flex items-start space-x-2.5 text-xs text-slate-300 cursor-pointer select-none leading-relaxed"
            >
              <input
                type="checkbox"
                checked={agreements[idx] === true}
                onChange={() => toggleAgreement(idx)}
                className="w-4 h-4 mt-0.5 rounded bg-slate-950 border-slate-700 text-amber-500 focus:ring-amber-500 shrink-0"
              />
              <span>{rule}</span>
            </label>
          ))}
          {errMsg('agreements') && (
            <p className="text-[11px] text-rose-400">{errMsg('agreements')}</p>
          )}
        </div>

        <TurnstileWidget onTokenChange={setTurnstileToken} resetSignal={turnstileReset} />

        {!relayReady && (
          <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 leading-relaxed">
            ⚠️ 站內郵件中繼尚未部署設定，您仍可填寫並透過下方「複製標準格式申請信」留底。
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800">
          <button
            type="button"
            onClick={handleCopyApplication}
            className="flex items-center space-x-1.5 px-3.5 py-2 rounded-xl bg-slate-950 hover:bg-slate-800 text-slate-300 border border-slate-700 text-xs font-semibold transition-colors"
          >
            <Copy className="w-3.5 h-3.5" />
            <span>複製標準格式申請信（留底）</span>
          </button>

          <button
            type="submit"
            disabled={submitting}
            className="flex items-center space-x-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-teal-500 hover:from-cyan-400 hover:to-teal-400 text-slate-950 font-bold text-sm shadow-lg transition-all disabled:opacity-50"
          >
            {submitting ? <Users className="w-4 h-4 animate-pulse" /> : <Send className="w-4 h-4" />}
            <span>{submitting ? '正在寄出申請信...' : '✉️ 寄出協作者申請'}</span>
          </button>
        </div>

        {submitResult && (
          <div
            className={`p-4 rounded-xl border text-xs flex items-center space-x-2 ${
              submitResult.ok
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                : 'bg-rose-500/10 border-rose-500/30 text-rose-200'
            }`}
          >
            {submitResult.ok ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            )}
            <span className="font-semibold">{submitResult.message}</span>
          </div>
        )}
      </form>
    </div>
  );
};
