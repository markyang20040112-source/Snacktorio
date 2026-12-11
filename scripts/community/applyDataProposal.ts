/**
 * GitHub Actions 專用腳本：解碼一般用戶資料提案、套用至最新 main 資料庫、
 * 驗證自訂 PNG 圖示並輸出分流決策（auto-merge / needs-review）。
 */

import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  applyDataProposalPatch,
  CustomIconAttachment,
  DataProposalPatch,
  DatasetBundle,
  evaluateProposalPolicy,
} from '../../src/core/dataProposal';

const ROOT = join(import.meta.dirname, '..', '..');
const DATA_DIR = join(ROOT, 'src', 'data');
const PUBLIC_ICONS_DIR = join(ROOT, 'public', 'icons');
const BASELINE_PATH = join(ROOT, 'scripts', 'check', 'baseline.json');

const MAX_ICON_BYTES = 32 * 1024;
const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, 'utf8')) as T;
}

function writeOutput(key: string, value: string): void {
  const outPath = process.env.GITHUB_OUTPUT;
  const clean = value.replace(/\r?\n/g, ' ');
  if (outPath) {
    appendFileSync(outPath, `${key}=${clean}\n`, 'utf8');
  } else {
    console.log(`[output] ${key}=${clean}`);
  }
}

function loadRawPayload(): DataProposalPatch {
  const b64 = process.env.PROPOSAL_PAYLOAD_B64?.trim();
  const argPath = process.argv[2];

  let jsonStr = '';
  if (b64) {
    jsonStr = Buffer.from(b64, 'base64').toString('utf8');
  } else if (argPath && existsSync(argPath)) {
    jsonStr = readFileSync(argPath, 'utf8');
  } else {
    throw new Error('缺少 PROPOSAL_PAYLOAD_B64 環境變數或 JSON 檔案參數。');
  }

  const parsed = JSON.parse(jsonStr) as DataProposalPatch;
  if (!parsed || typeof parsed !== 'object' || parsed.version !== 1 || !parsed.tables) {
    throw new Error('無效的 DataProposalPatch 格式。');
  }
  return parsed;
}

function sanitizeIconBaseName(name: string): string {
  const cleaned = name.trim().replace(/[/\\:*?"<>|\0]/g, '_');
  if (!cleaned || cleaned.includes('..') || cleaned === '.') {
    throw new Error(`圖示名稱不合法：${name}`);
  }
  return cleaned;
}

function decodeAndValidatePng(dataUrl: string): Buffer {
  const match = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl.trim());
  if (!match) {
    throw new Error('自訂圖示必須為 base64 PNG data URL。');
  }
  const buf = Buffer.from(match[1], 'base64');
  if (buf.byteLength === 0 || buf.byteLength > MAX_ICON_BYTES) {
    throw new Error(`圖示檔案大小超出限制（須 <= ${MAX_ICON_BYTES} bytes，目前 ${buf.byteLength} bytes）。`);
  }
  for (let i = 0; i < PNG_MAGIC.length; i++) {
    if (buf[i] !== PNG_MAGIC[i]) {
      throw new Error('圖示二進位檔頭非合法 PNG 格式。');
    }
  }
  return buf;
}

function formatTableSection(
  label: string,
  table: { added: Array<{ name: string }>; updated: Array<{ key: string; next: { name: string } }>; deleted: string[] }
): string {
  const count = table.added.length + table.updated.length + table.deleted.length;
  if (count === 0) return `- **${label}**：無變更`;
  const lines = [`- **${label}**（${count} 筆）：`];
  for (const a of table.added) lines.push(`  - \`+\` 新增：${a.name}`);
  for (const u of table.updated) lines.push(`  - \`~\` 修改：${u.next.name}`);
  for (const d of table.deleted) lines.push(`  - \`-\` 刪除：${d}`);
  return lines.join('\n');
}

function main() {
  const patch = loadRawPayload();
  const trackingId = (process.env.TRACKING_ID || `p-${Date.now().toString(36)}`).trim();

  const baseDataset: DatasetBundle = {
    machines: readJson(join(DATA_DIR, 'machines.json')),
    items: readJson(join(DATA_DIR, 'items.json')),
    intermediateRecipes: readJson(join(DATA_DIR, 'intermediateRecipes.json')),
    recipes: readJson(join(DATA_DIR, 'recipes.json')),
  };
  const itemIcons = readJson<Record<string, string>>(join(DATA_DIR, 'itemIcons.json'));
  const baseline = existsSync(BASELINE_PATH)
    ? readJson<{ placeholders?: string[]; reviewedSimilarNames?: string[] }>(BASELINE_PATH)
    : {};

  const evaluation = evaluateProposalPolicy(patch, baseDataset, {
    placeholders: baseline.placeholders,
    reviewedSimilarNames: baseline.reviewedSimilarNames,
  });

  if (evaluation.decision === 'blocked') {
    console.error('提案驗證遭阻斷：', evaluation.blockingErrors.join('；'));
    process.exit(1);
  }

  const nextDataset = applyDataProposalPatch(baseDataset, patch);

  writeFileSync(join(DATA_DIR, 'machines.json'), `${JSON.stringify(nextDataset.machines, null, 2)}\n`, 'utf8');
  writeFileSync(join(DATA_DIR, 'items.json'), `${JSON.stringify(nextDataset.items, null, 2)}\n`, 'utf8');
  writeFileSync(
    join(DATA_DIR, 'intermediateRecipes.json'),
    `${JSON.stringify(nextDataset.intermediateRecipes, null, 2)}\n`,
    'utf8'
  );
  writeFileSync(join(DATA_DIR, 'recipes.json'), `${JSON.stringify(nextDataset.recipes, null, 2)}\n`, 'utf8');

  // 處理自訂圖片（嚴格排除終端料理、僅接受 PNG、轉存 public/icons 與 itemIcons.json）
  const terminalRecipeNames = new Set(nextDataset.recipes.map(r => r.name));
  const savedIconNames: string[] = [];
  const iconErrors: string[] = [];

  if (patch.customIcons.length > 0) {
    mkdirSync(PUBLIC_ICONS_DIR, { recursive: true });
    for (const ic of patch.customIcons as CustomIconAttachment[]) {
      if (terminalRecipeNames.has(ic.name)) {
        iconErrors.push(`終端料理「${ic.name}」依圖片簡化原則禁止建立圖示，已略過。`);
        continue;
      }
      try {
        const safeBase = sanitizeIconBaseName(ic.name);
        const buf = decodeAndValidatePng(ic.dataUrl);
        const filename = `${safeBase}.png`;
        writeFileSync(join(PUBLIC_ICONS_DIR, filename), buf);
        itemIcons[ic.name] = filename;
        savedIconNames.push(filename);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        iconErrors.push(`圖片「${ic.name}」處理失敗：${msg}`);
      }
    }
    writeFileSync(join(DATA_DIR, 'itemIcons.json'), `${JSON.stringify(itemIcons, null, 2)}\n`, 'utf8');
  }

  const finalDecision =
    evaluation.decision === 'needs-review' || savedIconNames.length > 0 || iconErrors.length > 0
      ? 'needs-review'
      : 'auto-merge';

  const submitter = (patch.submitter || '匿名玩家').trim();
  const summary = (patch.summary || '網站資料工作台更新').trim();

  const prBodyLines = [
    `## 玩家社群資料更新提案（\`${trackingId}\`）`,
    '',
    `- **貢獻者**：${submitter}`,
    `- **變更說明**：${summary}`,
    `- **系統分流**：\`${finalDecision}\``,
    `- **變更統計**：+${patch.stats.addedCount} 新增 / ~${patch.stats.updatedCount} 修改 / -${patch.stats.deletedCount} 刪除`,
    '',
    '### 分流原因',
    ...evaluation.reasons.map(r => `- ${r}`),
    ...iconErrors.map(e => `- ⚠️ ${e}`),
    '',
    '### 各資料表異動明細',
    formatTableSection('機器設備 (`machines.json`)', patch.tables.machines),
    formatTableSection('食材與物品 (`items.json`)', patch.tables.items),
    formatTableSection('中間配方 (`intermediateRecipes.json`)', patch.tables.intermediateRecipes),
    formatTableSection('終端料理 (`recipes.json`)', patch.tables.recipes),
  ];

  if (savedIconNames.length > 0) {
    prBodyLines.push('', '### 隨附新上傳圖示', ...savedIconNames.map(n => `- \`public/icons/${n}\``));
  }

  const prBodyPath = join(ROOT, '.community-pr-body.md');
  writeFileSync(prBodyPath, `${prBodyLines.join('\n')}\n`, 'utf8');

  writeOutput('decision', finalDecision);
  writeOutput('submitter', submitter);
  writeOutput('summary', summary);
  writeOutput('changed_count', String(patch.stats.totalChanges));
  writeOutput('pr_body_path', prBodyPath);

  console.log(`✔ 已套用資料更新提案 ${trackingId}（decision=${finalDecision}，共 ${patch.stats.totalChanges} 筆）`);
}

main();
