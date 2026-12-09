import { SyncConfig } from '../types';
import { STORAGE_KEYS } from './dataService';

export const DEFAULT_SYNC_CONFIG: SyncConfig = {
  githubToken: '',
  repoOwner: 'markyang20040112-source',
  repoName: 'Snacktorio',
  branch: 'main',
};

function normalizeConfig(raw: Partial<SyncConfig> | null | undefined): SyncConfig {
  return {
    githubToken: typeof raw?.githubToken === 'string' ? raw.githubToken : '',
    repoOwner: typeof raw?.repoOwner === 'string' && raw.repoOwner.trim() ? raw.repoOwner : DEFAULT_SYNC_CONFIG.repoOwner,
    repoName: typeof raw?.repoName === 'string' && raw.repoName.trim() ? raw.repoName : DEFAULT_SYNC_CONFIG.repoName,
    branch: typeof raw?.branch === 'string' && raw.branch.trim() ? raw.branch.trim() : DEFAULT_SYNC_CONFIG.branch,
  };
}

/**
 * 讀取 GitHub 同步設定與 Token：
 * - 預設優先讀取 sessionStorage（分頁關閉即自動清除，降低 XSS 長期竊取風險）
 * - 若使用者勾選「記住此裝置」或曾用舊版儲存，則由 localStorage 載入
 */
export function loadSyncConfig(): { config: SyncConfig; rememberDevice: boolean } {
  try {
    if (typeof sessionStorage !== 'undefined') {
      const sessionRaw = sessionStorage.getItem(STORAGE_KEYS.SYNC_CONFIG);
      if (sessionRaw) {
        return { config: normalizeConfig(JSON.parse(sessionRaw)), rememberDevice: false };
      }
    }
    if (typeof localStorage !== 'undefined') {
      const localRaw = localStorage.getItem(STORAGE_KEYS.SYNC_CONFIG);
      if (localRaw) {
        return { config: normalizeConfig(JSON.parse(localRaw)), rememberDevice: true };
      }
    }
  } catch {
    // 忽略損毀的本機設定格式，退回預設值
  }
  return { config: { ...DEFAULT_SYNC_CONFIG }, rememberDevice: false };
}

/**
 * 儲存 GitHub 同步設定：未勾選「記住此裝置」時僅存於 sessionStorage，並清除 localStorage 舊複本
 */
export function saveSyncConfig(config: SyncConfig, rememberDevice: boolean): void {
  const normalized = normalizeConfig(config);
  const serialized = JSON.stringify(normalized);
  try {
    if (rememberDevice) {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(STORAGE_KEYS.SYNC_CONFIG, serialized);
      }
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.removeItem(STORAGE_KEYS.SYNC_CONFIG);
      }
    } else {
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.setItem(STORAGE_KEYS.SYNC_CONFIG, serialized);
      }
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem(STORAGE_KEYS.SYNC_CONFIG);
      }
    }
  } catch {
    // 忽略瀏覽器隱私模式配額例外
  }
}

/**
 * 一鍵清除儲存於 sessionStorage 與 localStorage 的 GitHub 同步設定與 Token
 */
export function clearSyncConfig(): void {
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.removeItem(STORAGE_KEYS.SYNC_CONFIG);
    }
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(STORAGE_KEYS.SYNC_CONFIG);
    }
  } catch {
    // 忽略瀏覽器儲存存取例外
  }
}
