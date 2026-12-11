export interface Env {
  GITHUB_TOKEN?: string;
  GITHUB_OWNER?: string;
  GITHUB_REPO?: string;
  GITHUB_BRANCH?: string;
  ALLOWED_ORIGINS?: string;
  MAINTAINER_EMAIL?: string;
  RESEND_API_KEY?: string;
  WEB3FORMS_ACCESS_KEY?: string;
  EMAIL_FROM?: string;
  TURNSTILE_SECRET_KEY?: string;
}

const DEFAULT_ORIGINS = [
  'https://markyang20040112-source.github.io',
  'http://localhost:3000',
  'http://127.0.0.1:3000',
];

const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_MAX_REQUESTS = 10;
const rateBucket = new Map<string, number[]>();

const MAX_BODY_BYTES = 64 * 1024;
const MAX_PROPOSAL_BYTES = 55 * 1024;

const ISSUE_MODULES = new Set(['自由沙盒', '產線計算機', '資料工作台', '介面與其他']);
const LOW_EFFORT_TITLE = /^(?:(?:有)?bug|壞了|不能用|測試|test|rt|問題|建議|點子|求助|幫忙)$/i;
const GH_USER_RE = /^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function getAllowedOrigins(env: Env): string[] {
  const raw = env.ALLOWED_ORIGINS?.trim();
  if (!raw) return DEFAULT_ORIGINS;
  return raw
    .split(',')
    .map(s => s.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

function corsHeaders(origin: string | null, env: Env): Record<string, string> {
  const allowed = getAllowedOrigins(env);
  const matched = origin && allowed.includes(origin.replace(/\/+$/, '')) ? origin : allowed[0];
  return {
    'Access-Control-Allow-Origin': matched,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Vary': 'Origin',
  };
}

function jsonResponse(
  status: number,
  body: Record<string, unknown>,
  origin: string | null,
  env: Env
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...corsHeaders(origin, env),
    },
  });
}

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const list = (rateBucket.get(ip) || []).filter(ts => now - ts < RATE_WINDOW_MS);
  if (list.length >= RATE_MAX_REQUESTS) {
    rateBucket.set(ip, list);
    return false;
  }
  list.push(now);
  rateBucket.set(ip, list);
  return true;
}

async function verifyTurnstile(token: string, ip: string, env: Env): Promise<boolean> {
  if (!env.TURNSTILE_SECRET_KEY) return true;
  if (!token) return false;
  const form = new URLSearchParams();
  form.set('secret', env.TURNSTILE_SECRET_KEY);
  form.set('response', token);
  if (ip) form.set('remoteip', ip);

  const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    body: form,
  });
  const data = (await res.json().catch(() => ({}))) as { success?: boolean };
  return Boolean(data.success);
}

function encodeBase64Utf8(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function parseMediaLinks(raw: unknown): { ok: boolean; links: string[]; error?: string } {
  if (!raw) return { ok: true, links: [] };
  const list = Array.isArray(raw)
    ? raw.map(v => String(v).trim()).filter(Boolean)
    : String(raw)
        .split(/\r?\n/)
        .map(v => v.trim())
        .filter(Boolean);

  if (list.length > 5) {
    return { ok: false, links: [], error: '截圖／操作影片連結最多 5 筆。' };
  }
  for (const item of list) {
    try {
      const u = new URL(item);
      if (u.protocol !== 'https:' || !u.hostname) {
        return { ok: false, links: [], error: `連結必須為有效 https:// 網址：${item}` };
      }
    } catch {
      return { ok: false, links: [], error: `連結格式無效：${item}` };
    }
  }
  return { ok: true, links: list };
}

async function handleIssue(
  payload: Record<string, unknown>,
  env: Env,
  origin: string | null
): Promise<Response> {
  if (!env.GITHUB_TOKEN) {
    return jsonResponse(503, { ok: false, error: '伺服器尚未設定 GITHUB_TOKEN。' }, origin, env);
  }
  if (typeof payload.honeypot === 'string' && payload.honeypot.trim()) {
    return jsonResponse(400, { ok: false, error: '無效的請求格式。' }, origin, env);
  }

  const category = String(payload.category || '');
  const title = String(payload.title || '').trim();
  const moduleName = String(payload.module || '');

  if (!['bug', 'enhancement', 'idea'].includes(category)) {
    return jsonResponse(400, { ok: false, error: '不支援的問題類別。' }, origin, env);
  }
  if (title.length < 6 || title.length > 80 || LOW_EFFORT_TITLE.test(title)) {
    return jsonResponse(400, { ok: false, error: '標題不符合規範（6–80 字且不可為籠統敷衍詞）。' }, origin, env);
  }
  if (!ISSUE_MODULES.has(moduleName)) {
    return jsonResponse(400, { ok: false, error: '請選擇有效的模組分類。' }, origin, env);
  }

  const mediaRes = parseMediaLinks(payload.mediaLinks);
  if (!mediaRes.ok) {
    return jsonResponse(400, { ok: false, error: mediaRes.error }, origin, env);
  }

  const reporter = String(payload.reporterName || '').trim() || '網站匿名玩家';
  const sections: string[] = [
    '### 回報分類',
    `- **類型**：${category === 'bug' ? 'Bug 缺陷回報' : category === 'enhancement' ? '優化建議' : '想法點子'}`,
    `- **影響模組**：${moduleName}`,
    `- **提交來源**：Snacktorio 網站免登入表單（回報者：${reporter}）`,
  ];

  let prefix = '[Bug]';
  let label = 'bug';

  if (category === 'bug') {
    const repro = String(payload.reproSteps || '').trim();
    const expected = String(payload.expectedResult || '').trim();
    const actual = String(payload.actualResult || '').trim();
    if (repro.length < 15 || expected.length < 5 || actual.length < 5) {
      return jsonResponse(400, { ok: false, error: 'Bug 回報需完整填寫重現步驟（≥15字）與預期／實際結果。' }, origin, env);
    }
    sections.push('', '### 重現步驟', repro, '', '### 預期結果', expected, '', '### 實際結果', actual);
  } else if (category === 'enhancement') {
    prefix = '[優化]';
    label = 'enhancement';
    const pain = String(payload.painPoint || '').trim();
    const solution = String(payload.proposedSolution || '').trim();
    if (pain.length < 15 || solution.length < 15) {
      return jsonResponse(400, { ok: false, error: '優化建議之痛點與改法皆須填寫至少 15 字。' }, origin, env);
    }
    sections.push('', '### 目前痛點 / 不便之處', pain, '', '### 建議改法', solution);
  } else {
    prefix = '[點子]';
    label = 'idea';
    const scenario = String(payload.ideaScenario || '').trim();
    if (scenario.length < 20) {
      return jsonResponse(400, { ok: false, error: '想法點子使用情境須填寫至少 20 字。' }, origin, env);
    }
    sections.push('', '### 功能構想與使用情境', scenario, '', '### 期待程度', String(payload.priority || 'medium'));
  }

  if (mediaRes.links.length > 0) {
    sections.push('', '### 截圖 / 操作影片連結', ...mediaRes.links.map((u, i) => `${i + 1}. ${u}`));
  }
  if (payload.includeDiagnostics && typeof payload.diagnosticsSummary === 'string' && payload.diagnosticsSummary.trim()) {
    sections.push('', '<details>', '<summary>附帶環境診斷資訊</summary>', '', '```text', payload.diagnosticsSummary.trim().slice(0, 1500), '```', '', '</details>');
  }

  const owner = env.GITHUB_OWNER || 'markyang20040112-source';
  const repo = env.GITHUB_REPO || 'Snacktorio';
  const formattedTitle = title.startsWith(prefix) ? title : `${prefix} ${title}`;

  const ghRes = await fetch(`https://api.github.com/repos/${owner}/${repo}/issues`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${env.GITHUB_TOKEN}`,
      'Accept': 'application/vnd.github+json',
      'User-Agent': 'Snacktorio-Community-Relay',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      title: formattedTitle,
      body: sections.join('\n'),
      labels: [label, 'user-report'],
    }),
  });

  if (!ghRes.ok) {
    const errText = await ghRes.text();
    return jsonResponse(502, { ok: false, error: `建立 GitHub Issue 失敗（${ghRes.status}）：${errText.slice(0, 200)}` }, origin, env);
  }

  const created = (await ghRes.json()) as { number?: number; html_url?: string };
  return jsonResponse(
    201,
    {
      ok: true,
      message: `已成功建立 Issue #${created.number ?? ''}！`,
      issueNumber: created.number,
      issueUrl: created.html_url,
    },
    origin,
    env
  );
}

async function handleCollaborator(
  payload: Record<string, unknown>,
  env: Env,
  origin: string | null
): Promise<Response> {
  if (!env.MAINTAINER_EMAIL || (!env.RESEND_API_KEY && !env.WEB3FORMS_ACCESS_KEY)) {
    return jsonResponse(503, { ok: false, error: '伺服器尚未設定維護者收件信箱或郵件服務金鑰。' }, origin, env);
  }
  if (typeof payload.honeypot === 'string' && payload.honeypot.trim()) {
    return jsonResponse(400, { ok: false, error: '無效的請求格式。' }, origin, env);
  }

  const applicantName = String(payload.applicantName || '').trim();
  const ghUser = String(payload.githubUsername || '').trim().replace(/^@+/, '');
  const email = String(payload.email || '').trim();
  const roles = Array.isArray(payload.roles) ? payload.roles.map(r => String(r).trim()).filter(Boolean) : [];
  const intro = String(payload.introduction || '').trim();
  const focus = String(payload.availabilityAndFocus || '').trim();
  const agreements = Array.isArray(payload.agreements) ? payload.agreements : [];

  if (applicantName.length < 2 || applicantName.length > 30) {
    return jsonResponse(400, { ok: false, error: '稱呼長度需為 2–30 字。' }, origin, env);
  }
  if (!GH_USER_RE.test(ghUser)) {
    return jsonResponse(400, { ok: false, error: 'GitHub 帳號格式無效。' }, origin, env);
  }
  if (!EMAIL_RE.test(email)) {
    return jsonResponse(400, { ok: false, error: 'Email 格式無效。' }, origin, env);
  }
  if (roles.length === 0 || intro.length < 30 || focus.length < 15) {
    return jsonResponse(400, { ok: false, error: '協助方向、自我介紹（≥30字）或投入說明（≥15字）未達規範。' }, origin, env);
  }
  if (agreements.length < 3 || !agreements[0] || !agreements[1] || !agreements[2]) {
    return jsonResponse(400, { ok: false, error: '必須全數同意協作守則切結條款。' }, origin, env);
  }

  const subject = `[Snacktorio 協作者申請] ${applicantName} (@${ghUser})`;
  const textBody = [
    `申請者稱呼：${applicantName}`,
    `GitHub 帳號：@${ghUser} (https://github.com/${ghUser})`,
    `回覆 Email：${email}`,
    `協助方向：${roles.join('、')}`,
    '',
    '【自我介紹與相關經驗】',
    intro,
    '',
    '【想協助的具體項目與預計投入頻率】',
    focus,
    '',
    '【已全數勾選同意倉庫品質閘門與協作守則切結】',
  ].join('\n');

  if (env.RESEND_API_KEY) {
    const htmlBody = `<div style="font-family:sans-serif;line-height:1.6;">
      <h2>《異食工廠 Snacktorio》倉庫協作者申請</h2>
      <p><strong>申請者：</strong>${escapeHtml(applicantName)}<br>
      <strong>GitHub：</strong><a href="https://github.com/${encodeURIComponent(ghUser)}">@${escapeHtml(ghUser)}</a><br>
      <strong>回覆 Email：</strong>${escapeHtml(email)}<br>
      <strong>協助方向：</strong>${escapeHtml(roles.join('、'))}</p>
      <h3>自我介紹</h3><p style="white-space:pre-wrap;">${escapeHtml(intro)}</p>
      <h3>協助項目與頻率</h3><p style="white-space:pre-wrap;">${escapeHtml(focus)}</p>
      <p>✅ 申請者已勾選全數協作守則切結條款。</p>
    </div>`;

    const mailRes = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: env.EMAIL_FROM || 'Snacktorio Community <onboarding@resend.dev>',
        to: [env.MAINTAINER_EMAIL],
        reply_to: email,
        subject,
        text: textBody,
        html: htmlBody,
      }),
    });

    if (!mailRes.ok) {
      const errText = await mailRes.text();
      return jsonResponse(502, { ok: false, error: `寄送郵件失敗（${mailRes.status}）：${errText.slice(0, 200)}` }, origin, env);
    }
    return jsonResponse(200, { ok: true, message: '協作者申請信已成功私密寄送至維護者信箱！' }, origin, env);
  }

  const web3Res = await fetch('https://api.web3forms.com/submit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
    body: JSON.stringify({
      access_key: env.WEB3FORMS_ACCESS_KEY,
      subject,
      from_name: `${applicantName} (@${ghUser})`,
      replyto: email,
      message: textBody,
    }),
  });
  if (!web3Res.ok) {
    return jsonResponse(502, { ok: false, error: `Web3Forms 寄送失敗（${web3Res.status}）。` }, origin, env);
  }
  return jsonResponse(200, { ok: true, message: '協作者申請信已成功寄送至維護者信箱！' }, origin, env);
}

async function handleDataProposal(
  payload: Record<string, unknown>,
  env: Env,
  origin: string | null
): Promise<Response> {
  if (!env.GITHUB_TOKEN) {
    return jsonResponse(503, { ok: false, error: '伺服器尚未設定 GITHUB_TOKEN。' }, origin, env);
  }

  const patch = payload.patch as Record<string, unknown> | undefined;
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
    return jsonResponse(400, { ok: false, error: '無效的資料提案格式。' }, origin, env);
  }

  const summary = String(patch.summary || '').trim();
  if (summary.length < 8) {
    return jsonResponse(400, { ok: false, error: '變更說明至少需填寫 8 個字。' }, origin, env);
  }

  const tables = patch.tables as Record<string, unknown> | undefined;
  const requiredTables = ['machines', 'items', 'intermediateRecipes', 'recipes'];
  if (!tables || requiredTables.some(k => !tables[k] || typeof tables[k] !== 'object')) {
    return jsonResponse(400, { ok: false, error: '資料表欄位不完整。' }, origin, env);
  }

  const serialized = JSON.stringify(patch);
  if (new TextEncoder().encode(serialized).length > MAX_PROPOSAL_BYTES) {
    return jsonResponse(413, { ok: false, error: '提案體積超過 55 KB 傳輸上限，請匯出提案 JSON 附加於 PR 或分批提交。' }, origin, env);
  }

  const trackingId = `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  const owner = env.GITHUB_OWNER || 'markyang20040112-source';
  const repo = env.GITHUB_REPO || 'Snacktorio';
  const branch = env.GITHUB_BRANCH || 'main';

  const dispatchRes = await fetch(
    `https://api.github.com/repos/${owner}/${repo}/actions/workflows/community-data-update.yml/dispatches`,
    {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${env.GITHUB_TOKEN}`,
        'Accept': 'application/vnd.github+json',
        'User-Agent': 'Snacktorio-Community-Relay',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        ref: branch,
        inputs: {
          tracking_id: trackingId,
          payload_b64: encodeBase64Utf8(serialized),
        },
      }),
    }
  );

  if (!dispatchRes.ok) {
    const errText = await dispatchRes.text();
    return jsonResponse(502, { ok: false, error: `觸發自動化資料更新失敗（${dispatchRes.status}）：${errText.slice(0, 200)}` }, origin, env);
  }

  return jsonResponse(
    202,
    {
      ok: true,
      message: '已成功提交資料更新提案，自動化檢查流程已啟動！',
      trackingId,
      decision: payload.expectedDecision === 'needs-review' ? 'needs-review' : 'auto-merge',
      actionsUrl: `https://github.com/${owner}/${repo}/actions/workflows/community-data-update.yml`,
      pullsUrl: `https://github.com/${owner}/${repo}/pulls`,
    },
    origin,
    env
  );
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const origin = request.headers.get('Origin');
    const url = new URL(request.url);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(origin, env) });
    }

    if (url.pathname === '/api/health' && request.method === 'GET') {
      return jsonResponse(
        200,
        {
          ok: true,
          githubConfigured: Boolean(env.GITHUB_TOKEN),
          emailConfigured: Boolean(env.MAINTAINER_EMAIL && (env.RESEND_API_KEY || env.WEB3FORMS_ACCESS_KEY)),
          turnstileEnabled: Boolean(env.TURNSTILE_SECRET_KEY),
        },
        origin,
        env
      );
    }

    if (request.method !== 'POST') {
      return jsonResponse(405, { ok: false, error: 'Method Not Allowed' }, origin, env);
    }

    const allowed = getAllowedOrigins(env);
    if (origin && !allowed.includes(origin.replace(/\/+$/, ''))) {
      return jsonResponse(403, { ok: false, error: 'Origin not allowed' }, origin, env);
    }

    const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
    if (!checkRateLimit(ip)) {
      return jsonResponse(429, { ok: false, error: '請求過於頻繁，請稍候再試。' }, origin, env);
    }

    const rawBody = await request.text();
    if (new TextEncoder().encode(rawBody).length > MAX_BODY_BYTES) {
      return jsonResponse(413, { ok: false, error: '請求內容過大。' }, origin, env);
    }

    let body: Record<string, unknown>;
    try {
      body = JSON.parse(rawBody);
    } catch {
      return jsonResponse(400, { ok: false, error: 'JSON 格式錯誤。' }, origin, env);
    }

    const turnstileOk = await verifyTurnstile(String(body.turnstileToken || ''), ip, env);
    if (!turnstileOk) {
      return jsonResponse(403, { ok: false, error: '人機驗證失敗，請重新勾選驗證後再送出。' }, origin, env);
    }

    if (url.pathname === '/api/issue') {
      return handleIssue(body, env, origin);
    }
    if (url.pathname === '/api/collaborator') {
      return handleCollaborator(body, env, origin);
    }
    if (url.pathname === '/api/data-proposal') {
      return handleDataProposal(body, env, origin);
    }

    return jsonResponse(404, { ok: false, error: 'Not Found' }, origin, env);
  },
};
