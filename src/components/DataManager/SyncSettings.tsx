import React, { useState, useEffect } from 'react';
import { SyncConfig } from '../../types';
import { syncDataToGitHub, GitHubSyncResult } from '../../services/githubSync';
import {
  RefreshCw,
  Key,
  GitBranch,
  Github,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  Trash2,
  Lock,
  ShieldAlert,
  ArrowRight,
  Unlock,
} from 'lucide-react';
import { loadSyncConfig, saveSyncConfig, clearSyncConfig, DEFAULT_SYNC_CONFIG } from '../../services/syncConfigStore';
import {
  isSecretDoorUnlocked,
  setSecretDoorUnlocked,
  verifySecretDoorPassword,
} from '../../services/onboardingStore';
import { useFeedback } from '../Common/FeedbackProvider';

interface SyncSettingsProps {
  onNavigateToData?: () => void;
  onNavigateToCollaborator?: () => void;
}

export const SyncSettings: React.FC<SyncSettingsProps> = ({
  onNavigateToData,
  onNavigateToCollaborator,
}) => {
  const [unlocked, setUnlocked] = useState<boolean>(() => isSecretDoorUnlocked());
  const [passwordInput, setPasswordInput] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);

  const [config, setConfig] = useState<SyncConfig>(() => ({ ...DEFAULT_SYNC_CONFIG }));
  const [rememberDevice, setRememberDevice] = useState(false);
  const [commitMessage, setCommitMessage] = useState('feat(data): update Snacktorio game databases from web workbench');
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncResult, setSyncResult] = useState<GitHubSyncResult | null>(null);
  const { toast } = useFeedback();

  useEffect(() => {
    const loaded = loadSyncConfig();
    setConfig(loaded.config);
    setRememberDevice(loaded.rememberDevice);
  }, []);

  const handleUnlock = (e: React.FormEvent) => {
    e.preventDefault();
    if (verifySecretDoorPassword(passwordInput)) {
      setSecretDoorUnlocked(true);
      setUnlocked(true);
      setPasswordInput('');
      setPasswordError(null);
      toast('🔓 已通過神祕後門驗證！', 'success');
    } else {
      setPasswordError('密碼錯誤。此區域僅供維護者與授權協作者使用。');
    }
  };

  const handleLock = () => {
    setSecretDoorUnlocked(false);
    setUnlocked(false);
    toast('🔒 已重新鎖定神祕後門。', 'info');
  };

  const handleSaveConfig = () => {
    saveSyncConfig(config, rememberDevice);
    toast(rememberDevice
      ? '✅ GitHub 同步設定已儲存至本機（此裝置長期保留）！'
      : '✅ GitHub 同步設定已儲存（僅本分頁有效，關閉分頁自動清除）！',
      'success'
    );
  };

  const handleClearConfig = () => {
    clearSyncConfig();
    setConfig({ ...DEFAULT_SYNC_CONFIG });
    setRememberDevice(false);
    setSyncResult(null);
    toast('🗑️ 已清除本機保存的 GitHub Token 與同步設定。', 'info');
  };

  const handleTriggerSync = async (force: boolean = false) => {
    if (!config.githubToken || !config.repoOwner || !config.repoName) {
      toast('請先填寫 GitHub Token、使用者名稱與倉庫名稱！', 'warning');
      return;
    }
    setIsSyncing(true);
    setSyncResult(null);
    try {
      const res = await syncDataToGitHub(config, commitMessage, { force });
      setSyncResult(res);
    } finally {
      setIsSyncing(false);
    }
  };

  if (!unlocked) {
    return (
      <div className="max-w-xl mx-auto space-y-5">
        <div className="bg-rose-950/35 border border-rose-500/40 rounded-2xl p-6 space-y-3 shadow-xl">
          <div className="flex items-start space-x-3">
            <div className="p-2.5 rounded-xl bg-rose-500/20 text-rose-400 border border-rose-500/30 shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-base font-bold text-rose-200">
                ⚠️ 神祕後門 — 倉庫作者與授權協作者專用區
              </h2>
              <p className="text-xs text-rose-200/85 leading-relaxed">
                如果您是一般網站用戶或遊戲玩家，<strong>請離開此頁面</strong>！一般用戶不需要任何金鑰即可在「資料工作台」免登入提交食材與機器更新，或透過頂部按鈕提出申請成為協作者。
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            {onNavigateToData && (
              <button
                type="button"
                onClick={onNavigateToData}
                className="flex items-center space-x-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-emerald-300 border border-emerald-500/30 text-xs font-bold transition-colors"
              >
                <span>返回資料工作台（一般用戶免登入提交）</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
            {onNavigateToCollaborator && (
              <button
                type="button"
                onClick={onNavigateToCollaborator}
                className="flex items-center space-x-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-cyan-300 border border-cyan-500/30 text-xs font-bold transition-colors"
              >
                <span>前往申請成為協作者</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        <form
          onSubmit={handleUnlock}
          className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4 shadow-xl"
        >
          <div className="flex items-center space-x-2 text-sm font-bold text-slate-200">
            <Lock className="w-4 h-4 text-amber-400" />
            <span>輸入後門驗證密碼以進入同步控制台</span>
          </div>
          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="password"
              value={passwordInput}
              onChange={e => {
                setPasswordInput(e.target.value);
                setPasswordError(null);
              }}
              placeholder="請輸入神祕後門密碼..."
              className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-4 py-2 text-sm text-slate-100 focus:outline-none focus:ring-1 focus:ring-amber-500 font-mono"
              autoFocus
            />
            <button
              type="submit"
              className="flex items-center justify-center space-x-1.5 px-5 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-bold text-sm shadow-md transition-all"
            >
              <Unlock className="w-4 h-4" />
              <span>解鎖進入</span>
            </button>
          </div>
          {passwordError && (
            <p className="text-xs text-rose-400 font-medium">{passwordError}</p>
          )}
          <p className="text-[11px] text-slate-500">
            解鎖狀態僅保留於當前分頁工作階段（sessionStorage），關閉分頁後自動重新鎖定。
          </p>
        </form>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="bg-rose-950/30 border border-rose-500/35 rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
        <div className="text-rose-200">
          <strong>⚠️ 神祕後門已解鎖（僅限作者與已授權協作者）</strong>：非授權人員請勿操作，關閉分頁將自動上鎖。
        </div>
        <button
          type="button"
          onClick={handleLock}
          className="inline-flex items-center space-x-1 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700 font-semibold shrink-0"
        >
          <Lock className="w-3.5 h-3.5 text-amber-400" />
          <span>立即重新上鎖</span>
        </button>
      </div>

      {/* Intro card */}
      <div className="bg-gradient-to-r from-amber-500/10 via-orange-500/10 to-purple-500/10 border border-amber-500/20 rounded-2xl p-6 shadow-xl">
        <div className="flex items-center space-x-3 mb-2">
          <div className="p-2 bg-amber-500/20 text-amber-400 rounded-xl">
            <Sparkles className="w-5 h-5" />
          </div>
          <h2 className="text-lg font-bold text-slate-100">
            GitHub API 一鍵雲端同步（跨裝置同步神技）
          </h2>
        </div>
        <p className="text-xs text-slate-300 leading-relaxed">
          透過 GitHub 官方 REST API，您可以在**任何電腦、筆電、甚至是手機與 iPad 的瀏覽器中**，直接點擊下方按鈕，系統將自動向您的 GitHub 倉庫提交一個 Git Commit，將網頁端修改的最新資料存入倉庫中，徹底告別手動終端機指令！
        </p>
      </div>

      {/* Sync Configuration Form */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-5 shadow-xl">
        <h3 className="text-sm font-bold text-slate-200 flex items-center space-x-2">
          <Github className="w-4 h-4 text-amber-400" />
          <span>倉庫連線參數設定</span>
        </h3>

        <div className="space-y-4 text-sm">
          <div>
            <label className="block text-xs font-semibold text-slate-400 mb-1 flex items-center justify-between">
              <span>GitHub Personal Access Token (PAT)</span>
              <a
                href="https://github.com/settings/personal-access-tokens/new"
                target="_blank"
                rel="noreferrer"
                className="text-amber-400 hover:underline text-[11px]"
              >
                點此建立 Fine-grained Token ↗
              </a>
            </label>
            <div className="relative">
              <Key className="w-4 h-4 absolute left-3 top-3 text-slate-500" />
              <input
                type="password"
                placeholder="github_pat_... 或 ghp_..."
                value={config.githubToken || ''}
                onChange={(e) => setConfig({ ...config, githubToken: e.target.value })}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl pl-9 pr-4 py-2 font-mono text-slate-100 focus:outline-none focus:ring-1 focus:ring-amber-500"
              />
            </div>
            <p className="text-[11px] text-slate-500 mt-1">
              建議使用 <strong className="text-slate-300">Fine-grained PAT</strong>，僅授權單一倉庫 <code className="text-slate-400">{config.repoName || 'Snacktorio'}</code> 的 <code className="text-slate-400">Contents: Read and write</code> 並設定到期日。金鑰預設僅存在本次分頁記憶體（關閉分頁即清除），絕不傳送至任何第三方伺服器。
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">GitHub 帳號 (Owner)</label>
              <input
                type="text"
                placeholder="如：your-username"
                value={config.repoOwner || ''}
                onChange={(e) => setConfig({ ...config, repoOwner: e.target.value })}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-slate-100 focus:outline-none focus:ring-1 focus:ring-amber-500 font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">倉庫名稱 (Repository)</label>
              <input
                type="text"
                value={config.repoName || 'Snacktorio'}
                onChange={(e) => setConfig({ ...config, repoName: e.target.value })}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-slate-100 focus:outline-none focus:ring-1 focus:ring-amber-500 font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">目標分支 (Branch)</label>
              <div className="relative">
                <GitBranch className="w-4 h-4 absolute left-3 top-3 text-slate-500" />
                <input
                  type="text"
                  value={config.branch || 'main'}
                  onChange={(e) => setConfig({ ...config, branch: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl pl-9 pr-3 py-2 text-slate-100 focus:outline-none focus:ring-1 focus:ring-amber-500 font-mono"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-400 mb-1">本次 Commit 訊息說明</label>
            <input
              type="text"
              value={commitMessage}
              onChange={(e) => setCommitMessage(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-slate-100 focus:outline-none focus:ring-1 focus:ring-amber-500 text-xs"
            />
          </div>

          <label className="flex items-center space-x-2 text-xs text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={rememberDevice}
              onChange={(e) => setRememberDevice(e.target.checked)}
              className="w-4 h-4 rounded bg-slate-950 border-slate-700 text-amber-500 focus:ring-amber-500"
            />
            <span>記住此裝置（勾選才會寫入 localStorage 跨次保留；未勾選則關閉分頁自動清除）</span>
          </label>

          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-3 border-t border-slate-800">
            <div className="flex items-center space-x-2 w-full sm:w-auto">
              <button
                onClick={handleSaveConfig}
                className="flex-1 sm:flex-initial px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-semibold transition-colors"
              >
                儲存連線設定
              </button>
              <button
                onClick={handleClearConfig}
                className="flex items-center space-x-1 px-3 py-2 bg-slate-950 hover:bg-rose-950/50 text-slate-400 hover:text-rose-300 border border-slate-800 hover:border-rose-800/50 rounded-xl text-xs transition-colors"
                title="清除本機儲存的 Token 與設定"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>清除金鑰</span>
              </button>
            </div>

            <button
              onClick={() => handleTriggerSync(false)}
              disabled={isSyncing}
              className="w-full sm:w-auto flex items-center justify-center space-x-2 px-6 py-2.5 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-bold rounded-xl shadow-lg transition-all disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
              <span>{isSyncing ? '正在向 GitHub 提交變更...' : '🚀 一鍵同步變更至 GitHub 倉庫'}</span>
            </button>
          </div>
        </div>

        {/* Sync Result Alert */}
        {syncResult && (
          <div className={`p-4 rounded-xl border space-y-2.5 text-sm font-medium ${
            syncResult.success
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : 'bg-red-500/10 border-red-500/30 text-red-300'
          }`}>
            <div className="flex items-center space-x-2">
              {syncResult.success ? <CheckCircle2 className="w-5 h-5 flex-shrink-0" /> : <AlertCircle className="w-5 h-5 flex-shrink-0" />}
              <span>{syncResult.message}</span>
            </div>
            {syncResult.conflict && syncResult.conflictedFiles && syncResult.conflictedFiles.length > 0 && (
              <div className="pl-7 space-y-2 text-xs text-rose-200 font-normal">
                <div>偵測到異動的遠端檔案：{syncResult.conflictedFiles.join('、')}</div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={isSyncing}
                    onClick={() => handleTriggerSync(true)}
                    className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold transition-colors disabled:opacity-50"
                  >
                    強制以本機覆蓋遠端
                  </button>
                  <span className="text-rose-300/80">建議先到工作台「匯出 JSON」備份再強制覆蓋，或先在電腦端 git pull 確認遠端修改。</span>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Manual Fallback card */}
      <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-5 text-xs text-slate-400 space-y-2">
        <div className="font-bold text-slate-300">💡 若不想設定 GitHub Token：</div>
        <p>
          您依然可以正常在網頁上編輯新增所有資料，資料會即時存於您當前瀏覽器中。在需要時，只要至「資料工作台」右上角點擊「匯出 JSON」，就能直接下載最新資料檔案！
        </p>
      </div>
    </div>
  );
};
