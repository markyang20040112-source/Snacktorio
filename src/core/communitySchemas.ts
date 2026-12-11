/**
 * 社群互動規範與表單驗證核心（零 React / DOM 依賴）
 * 供前端表單元件、單元測試及中繼驗證邏輯共用。
 */

export type IssueCategory = 'bug' | 'enhancement' | 'idea';

export const ISSUE_MODULES = [
  '自由沙盒',
  '產線計算機',
  '資料工作台',
  '介面與其他',
] as const;

export type IssueModule = (typeof ISSUE_MODULES)[number];

export type IdeaPriority = 'high' | 'medium' | 'low';

export interface IssueSubmissionInput {
  category: IssueCategory;
  title: string;
  module: string;
  reproSteps?: string;
  expectedResult?: string;
  actualResult?: string;
  painPoint?: string;
  proposedSolution?: string;
  ideaScenario?: string;
  priority?: IdeaPriority;
  mediaLinks?: string | string[];
  includeDiagnostics?: boolean;
  diagnosticsSummary?: string;
  reporterName?: string;
  honeypot?: string;
}

export interface ValidationResult {
  ok: boolean;
  errors: string[];
  fieldErrors: Record<string, string>;
}

export interface IssueValidationResult extends ValidationResult {
  parsedMediaLinks: string[];
}

export const COLLABORATOR_ROLES = [
  '資料維護與遊戲數據實測',
  '前端介面與互動優化',
  '產線與沙盒物理演算法',
  '測試與文件校對',
] as const;

export type CollaboratorRole = (typeof COLLABORATOR_ROLES)[number];

export const COLLABORATOR_AGREEMENTS = [
  '我願意遵守本倉庫品質閘門規範（npm run check、tsc、單檔行數與資料驅動原則，絕不跳過檢查）。',
  '我尊重純文字 src/data/*.json 單一事實來源與遊戲物理規則，不確定之數據會先提問核實再修改。',
  '我承諾僅將協作者權限用於良善維護與開發，不進行惡意覆寫或未經討論的破壞性更動。',
] as const;

export interface CollaboratorApplicationInput {
  applicantName: string;
  githubUsername: string;
  email: string;
  roles: string[];
  introduction: string;
  availabilityAndFocus: string;
  agreements: boolean[];
  honeypot?: string;
}

const LOW_EFFORT_TITLE_PATTERN = /^(?:(?:有)?bug|壞了|不能用|測試|test|rt|問題|建議|點子|求助|幫忙)$/i;
const GITHUB_USERNAME_PATTERN = /^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export const MAX_MEDIA_LINKS = 5;

export function parseMediaLinksInput(raw: string | string[] | undefined): string[] {
  if (!raw) return [];
  const list = Array.isArray(raw) ? raw : raw.split(/\r?\n/);
  return list.map(item => item.trim()).filter(Boolean);
}

export function validateHttpsUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' && Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

export function validateIssueSubmission(input: IssueSubmissionInput): IssueValidationResult {
  const fieldErrors: Record<string, string> = {};
  const errors: string[] = [];

  const addError = (field: string, message: string) => {
    if (!fieldErrors[field]) fieldErrors[field] = message;
    errors.push(message);
  };

  if (input.honeypot && input.honeypot.trim().length > 0) {
    addError('honeypot', '偵測到異常自動填表欄位。');
  }

  const title = (input.title || '').trim();
  if (title.length < 6 || title.length > 80) {
    addError('title', '標題長度需介於 6 至 80 字之間，請簡明描述核心問題或想法。');
  } else if (LOW_EFFORT_TITLE_PATTERN.test(title)) {
    addError('title', '標題過於籠統，請具體說明發生的狀況或建議主題。');
  }

  if (!ISSUE_MODULES.includes(input.module as IssueModule)) {
    addError('module', '請選擇有效的發生模組分類。');
  }

  if (input.category === 'bug') {
    const repro = (input.reproSteps || '').trim();
    const expected = (input.expectedResult || '').trim();
    const actual = (input.actualResult || '').trim();
    if (repro.length < 15) {
      addError('reproSteps', '重現步驟至少需填寫 15 個字，以利精準定位問題。');
    }
    if (expected.length < 5) {
      addError('expectedResult', '預期結果至少需填寫 5 個字。');
    }
    if (actual.length < 5) {
      addError('actualResult', '實際結果至少需填寫 5 個字。');
    }
  } else if (input.category === 'enhancement') {
    const painPoint = (input.painPoint || '').trim();
    const proposedSolution = (input.proposedSolution || '').trim();
    if (painPoint.length < 15) {
      addError('painPoint', '目前痛點至少需填寫 15 個字。');
    }
    if (proposedSolution.length < 15) {
      addError('proposedSolution', '具體建議改法至少需填寫 15 個字。');
    }
  } else if (input.category === 'idea') {
    const ideaScenario = (input.ideaScenario || '').trim();
    if (ideaScenario.length < 20) {
      addError('ideaScenario', '功能構想與使用情境至少需填寫 20 個字。');
    }
  } else {
    addError('category', '不支援的問題回報類別。');
  }

  const parsedMediaLinks = parseMediaLinksInput(input.mediaLinks);
  if (parsedMediaLinks.length > MAX_MEDIA_LINKS) {
    addError('mediaLinks', `截圖／操作影片連結最多僅可附帶 ${MAX_MEDIA_LINKS} 筆。`);
  } else {
    const invalidLink = parsedMediaLinks.find(link => !validateHttpsUrl(link));
    if (invalidLink) {
      addError('mediaLinks', `連結格式無效（僅接受 https:// 網址）：${invalidLink}`);
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    fieldErrors,
    parsedMediaLinks,
  };
}

const CATEGORY_META: Record<IssueCategory, { prefix: string; label: string; display: string }> = {
  bug: { prefix: '[Bug]', label: 'bug', display: 'Bug 缺陷回報' },
  enhancement: { prefix: '[優化]', label: 'enhancement', display: '優化建議' },
  idea: { prefix: '[點子]', label: 'idea', display: '想法點子' },
};

const PRIORITY_TEXT: Record<IdeaPriority, string> = {
  high: '高（非常希望實裝）',
  medium: '中（有空可納入排程）',
  low: '低（延伸靈感）',
};

export function formatIssueMarkdown(input: IssueSubmissionInput): {
  title: string;
  body: string;
  labels: string[];
} {
  const meta = CATEGORY_META[input.category];
  const cleanTitle = input.title.trim();
  const formattedTitle = cleanTitle.startsWith(meta.prefix) ? cleanTitle : `${meta.prefix} ${cleanTitle}`;
  const mediaLinks = parseMediaLinksInput(input.mediaLinks);
  const reporter = (input.reporterName || '').trim() || '網站匿名玩家';

  const sections: string[] = [
    `### 回報分類`,
    `- **類型**：${meta.display}`,
    `- **影響模組**：${input.module}`,
    `- **提交來源**：Snacktorio 網站內建表單（回報者：${reporter}）`,
  ];

  if (input.category === 'bug') {
    sections.push(
      '',
      '### 重現步驟',
      (input.reproSteps || '').trim(),
      '',
      '### 預期結果',
      (input.expectedResult || '').trim(),
      '',
      '### 實際結果',
      (input.actualResult || '').trim()
    );
  } else if (input.category === 'enhancement') {
    sections.push(
      '',
      '### 目前痛點 / 不便之處',
      (input.painPoint || '').trim(),
      '',
      '### 建議改法',
      (input.proposedSolution || '').trim()
    );
  } else {
    const priorityLabel = PRIORITY_TEXT[input.priority || 'medium'] || PRIORITY_TEXT.medium;
    sections.push(
      '',
      '### 功能構想與使用情境',
      (input.ideaScenario || '').trim(),
      '',
      '### 期待程度',
      priorityLabel
    );
  }

  if (mediaLinks.length > 0) {
    sections.push(
      '',
      '### 截圖 / 操作影片連結',
      ...mediaLinks.map((url, idx) => `${idx + 1}. ${url}`)
    );
  }

  if (input.includeDiagnostics && input.diagnosticsSummary?.trim()) {
    sections.push(
      '',
      '<details>',
      '<summary>附帶環境診斷資訊</summary>',
      '',
      '```text',
      input.diagnosticsSummary.trim(),
      '```',
      '',
      '</details>'
    );
  }

  return {
    title: formattedTitle,
    body: sections.join('\n'),
    labels: [meta.label, 'user-report'],
  };
}

export function normalizeGitHubUsername(raw: string): string {
  return raw.trim().replace(/^@+/, '');
}

export function validateCollaboratorApplication(input: CollaboratorApplicationInput): ValidationResult {
  const fieldErrors: Record<string, string> = {};
  const errors: string[] = [];

  const addError = (field: string, message: string) => {
    if (!fieldErrors[field]) fieldErrors[field] = message;
    errors.push(message);
  };

  if (input.honeypot && input.honeypot.trim().length > 0) {
    addError('honeypot', '偵測到異常自動填表欄位。');
  }

  const applicantName = (input.applicantName || '').trim();
  if (applicantName.length < 2 || applicantName.length > 30) {
    addError('applicantName', '稱呼／暱稱長度需介於 2 至 30 字之間。');
  }

  const ghUser = normalizeGitHubUsername(input.githubUsername || '');
  if (!ghUser || !GITHUB_USERNAME_PATTERN.test(ghUser)) {
    addError('githubUsername', '請輸入有效的 GitHub 帳號（僅限英數字與單一連字號，最長 39 字元）。');
  }

  const email = (input.email || '').trim();
  if (!EMAIL_PATTERN.test(email)) {
    addError('email', '請輸入有效的回覆 Email 位址。');
  }

  const validRoleSet = new Set<string>(COLLABORATOR_ROLES);
  const selectedRoles = (input.roles || []).filter(r => validRoleSet.has(r));
  if (selectedRoles.length === 0) {
    addError('roles', '請至少勾選一項希望協助的方向。');
  }

  const intro = (input.introduction || '').trim();
  if (intro.length < 30) {
    addError('introduction', '自我介紹與相關經驗至少需填寫 30 個字。');
  }

  const focus = (input.availabilityAndFocus || '').trim();
  if (focus.length < 15) {
    addError('availabilityAndFocus', '想協助的具體項目與預計投入頻率至少需填寫 15 個字。');
  }

  const agreedAll =
    Array.isArray(input.agreements) &&
    input.agreements.length >= COLLABORATOR_AGREEMENTS.length &&
    COLLABORATOR_AGREEMENTS.every((_, idx) => input.agreements[idx] === true);
  if (!agreedAll) {
    addError('agreements', '必須閱讀並全數勾選協作守則切結條款才可送出申請。');
  }

  return {
    ok: errors.length === 0,
    errors,
    fieldErrors,
  };
}

export function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatCollaboratorEmail(input: CollaboratorApplicationInput): {
  subject: string;
  text: string;
  html: string;
} {
  const applicantName = input.applicantName.trim();
  const ghUser = normalizeGitHubUsername(input.githubUsername);
  const email = input.email.trim();
  const roles = input.roles.filter(Boolean);
  const intro = input.introduction.trim();
  const focus = input.availabilityAndFocus.trim();

  const subject = `[Snacktorio 協作者申請] ${applicantName} (@${ghUser})`;

  const text = [
    '《異食工廠 Snacktorio》倉庫協作者申請表',
    '========================================',
    `申請者稱呼：${applicantName}`,
    `GitHub 帳號：@${ghUser} (https://github.com/${ghUser})`,
    `回覆 Email：${email}`,
    `申請協助方向：${roles.join('、')}`,
    '',
    '【自我介紹與相關經驗】',
    intro,
    '',
    '【想協助的具體項目與預計投入頻率】',
    focus,
    '',
    '【已切結同意之協作守則】',
    ...COLLABORATOR_AGREEMENTS.map((rule, idx) => `${idx + 1}. [已同意] ${rule}`),
  ].join('\n');

  const html = `
<div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; line-height: 1.6; color: #0f172a; max-width: 680px;">
  <h2 style="margin-bottom: 12px; color: #b45309;">《異食工廠 Snacktorio》倉庫協作者申請</h2>
  <table style="border-collapse: collapse; width: 100%; margin-bottom: 16px;">
    <tr><td style="padding: 6px 8px; border: 1px solid #cbd5e1; font-weight: bold;">申請者稱呼</td><td style="padding: 6px 8px; border: 1px solid #cbd5e1;">${escapeHtml(applicantName)}</td></tr>
    <tr><td style="padding: 6px 8px; border: 1px solid #cbd5e1; font-weight: bold;">GitHub 帳號</td><td style="padding: 6px 8px; border: 1px solid #cbd5e1;"><a href="https://github.com/${encodeURIComponent(ghUser)}">@${escapeHtml(ghUser)}</a></td></tr>
    <tr><td style="padding: 6px 8px; border: 1px solid #cbd5e1; font-weight: bold;">回覆 Email</td><td style="padding: 6px 8px; border: 1px solid #cbd5e1;">${escapeHtml(email)}</td></tr>
    <tr><td style="padding: 6px 8px; border: 1px solid #cbd5e1; font-weight: bold;">協助方向</td><td style="padding: 6px 8px; border: 1px solid #cbd5e1;">${escapeHtml(roles.join('、'))}</td></tr>
  </table>
  <h3 style="margin-bottom: 6px;">自我介紹與相關經驗</h3>
  <p style="white-space: pre-wrap; background: #f8fafc; padding: 12px; border-radius: 8px; border: 1px solid #e2e8f0;">${escapeHtml(intro)}</p>
  <h3 style="margin-bottom: 6px;">想協助的具體項目與投入頻率</h3>
  <p style="white-space: pre-wrap; background: #f8fafc; padding: 12px; border-radius: 8px; border: 1px solid #e2e8f0;">${escapeHtml(focus)}</p>
  <h3 style="margin-bottom: 6px;">已同意之協作守則切結</h3>
  <ul>
    ${COLLABORATOR_AGREEMENTS.map(rule => `<li>✅ ${escapeHtml(rule)}</li>`).join('')}
  </ul>
</div>`.trim();

  return { subject, text, html };
}
