import {
  CollaboratorApplicationInput,
  formatCollaboratorEmail,
  formatIssueMarkdown,
  IssueSubmissionInput,
} from '../core/communitySchemas';
import { DataProposalPatch, ProposalDecision } from '../core/dataProposal';

export const REPO_OWNER = 'markyang20040112-source';
export const REPO_NAME = 'Snacktorio';
export const GITHUB_REPO_URL = `https://github.com/${REPO_OWNER}/${REPO_NAME}`;
export const GITHUB_ISSUES_URL = `${GITHUB_REPO_URL}/issues`;
export const GITHUB_NEW_ISSUE_URL = `${GITHUB_REPO_URL}/issues/new/choose`;
export const GITHUB_ACTIONS_URL = `${GITHUB_REPO_URL}/actions/workflows/community-data-update.yml`;
export const GITHUB_PULLS_URL = `${GITHUB_REPO_URL}/pulls`;

export function getRelayBaseUrl(): string {
  const raw = import.meta.env?.VITE_COMMUNITY_RELAY_URL;
  return typeof raw === 'string' ? raw.trim().replace(/\/+$/, '') : '';
}

export function getTurnstileSiteKey(): string {
  const raw = import.meta.env?.VITE_TURNSTILE_SITE_KEY;
  return typeof raw === 'string' ? raw.trim() : '';
}

export function isRelayConfigured(): boolean {
  return Boolean(getRelayBaseUrl());
}

export interface RelayResultBase {
  ok: boolean;
  message: string;
  notConfigured?: boolean;
}

export interface IssueRelayResult extends RelayResultBase {
  issueNumber?: number;
  issueUrl?: string;
}

export interface CollaboratorRelayResult extends RelayResultBase {}

export interface DataProposalRelayResult extends RelayResultBase {
  trackingId?: string;
  decision?: ProposalDecision;
  actionsUrl?: string;
  pullsUrl?: string;
}

async function postToRelay<TResponse>(
  path: string,
  payload: unknown
): Promise<{ status: number; data: TResponse & { ok?: boolean; message?: string; error?: string } }> {
  const baseUrl = getRelayBaseUrl();
  if (!baseUrl) {
    return {
      status: 0,
      data: { ok: false, error: '尚未設定社群中繼伺服器網址（VITE_COMMUNITY_RELAY_URL）。' } as TResponse & {
        ok?: boolean;
        message?: string;
        error?: string;
      },
    };
  }

  const res = await fetch(`${baseUrl}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  const json = await res.json().catch(() => ({}));
  return { status: res.status, data: json };
}

function formatRelayError(status: number, rawMessage?: string): string {
  if (status === 429) {
    return rawMessage || '提交過於頻繁，請稍候幾分鐘再試。';
  }
  if (status === 400 || status === 403) {
    return rawMessage || '內容規範或安全驗證未通過，請檢查後重試。';
  }
  return rawMessage || `中繼服務暫時無法處理（HTTP ${status || 'Network'}），請使用備援通道。`;
}

export async function submitIssueToRelay(
  input: IssueSubmissionInput,
  turnstileToken?: string
): Promise<IssueRelayResult> {
  if (!isRelayConfigured()) {
    return {
      ok: false,
      notConfigured: true,
      message: '站內自動回報中繼尚未部署，請點下方按鈕開啟預填 GitHub Issue 或複製報告。',
    };
  }
  try {
    const { status, data } = await postToRelay<IssueRelayResult>('/api/issue', {
      ...input,
      turnstileToken: turnstileToken || '',
    });
    if (status >= 200 && status < 300 && data.ok) {
      return {
        ok: true,
        message: data.message || '已成功建立 GitHub Issue！',
        issueNumber: data.issueNumber,
        issueUrl: data.issueUrl,
      };
    }
    return { ok: false, message: formatRelayError(status, data.error || data.message) };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return { ok: false, message: `連線中繼站失敗：${msg}` };
  }
}

export async function submitCollaboratorToRelay(
  input: CollaboratorApplicationInput,
  turnstileToken?: string
): Promise<CollaboratorRelayResult> {
  if (!isRelayConfigured()) {
    return {
      ok: false,
      notConfigured: true,
      message: '站內郵件中繼尚未部署，請使用「複製標準格式申請信」作為備援。',
    };
  }
  try {
    const { status, data } = await postToRelay<CollaboratorRelayResult>('/api/collaborator', {
      ...input,
      turnstileToken: turnstileToken || '',
    });
    if (status >= 200 && status < 300 && data.ok) {
      return {
        ok: true,
        message: data.message || '申請信已私密寄送至維護者信箱！',
      };
    }
    return { ok: false, message: formatRelayError(status, data.error || data.message) };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return { ok: false, message: `連線中繼站失敗：${msg}` };
  }
}

export async function submitDataProposalToRelay(
  patch: DataProposalPatch,
  expectedDecision: ProposalDecision,
  turnstileToken?: string
): Promise<DataProposalRelayResult> {
  if (!isRelayConfigured()) {
    return {
      ok: false,
      notConfigured: true,
      message: '站內資料更新中繼尚未部署，請先下載提案 JSON 檔案。',
    };
  }
  try {
    const { status, data } = await postToRelay<DataProposalRelayResult>('/api/data-proposal', {
      patch,
      expectedDecision,
      turnstileToken: turnstileToken || '',
    });
    if (status >= 200 && status < 300 && data.ok) {
      return {
        ok: true,
        message: data.message || '資料更新提案已送入自動化管線！',
        trackingId: data.trackingId,
        decision: data.decision || expectedDecision,
        actionsUrl: data.actionsUrl || GITHUB_ACTIONS_URL,
        pullsUrl: data.pullsUrl || GITHUB_PULLS_URL,
      };
    }
    return { ok: false, message: formatRelayError(status, data.error || data.message) };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return { ok: false, message: `連線中繼站失敗：${msg}` };
  }
}

export function buildGitHubIssueFallbackUrl(input: IssueSubmissionInput): {
  url: string;
  truncated: boolean;
} {
  const { title, body, labels } = formatIssueMarkdown(input);
  const maxBodyChars = 3500;
  const truncated = body.length > maxBodyChars;
  const safeBody = truncated
    ? `${body.slice(0, maxBodyChars)}\n\n...(內容較長已截斷，建議回到網站點「複製報告」貼上完整內容)`
    : body;

  const params = new URLSearchParams({
    title,
    body: safeBody,
    labels: labels.join(','),
  });
  return {
    url: `${GITHUB_REPO_URL}/issues/new?${params.toString()}`,
    truncated,
  };
}

export function formatCollaboratorCopyText(input: CollaboratorApplicationInput): string {
  const { subject, text } = formatCollaboratorEmail(input);
  return `信件主旨：${subject}\n\n${text}`;
}

export function downloadProposalJson(patch: DataProposalPatch): void {
  const json = JSON.stringify(patch, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `snacktorio_data_proposal_${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}
