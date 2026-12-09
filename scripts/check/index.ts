// 品質閘門：npm run check（tsc 之後執行）
//   1. 資料 lint：被引用的名稱必須存在、跨表一致、無重複、無新的「只差一字」可疑名稱
//   2. 程式守門：src 內禁止新增硬編碼物品名稱字串；單檔行數上限
//   3. 回歸指紋：solver 1008 + 沙盒 378 案例的計算結果雜湊，必須與 fingerprints.json 一致
// 刻意改變計算結果 / 接受新名稱時：npm run baseline，並在 commit 訊息寫「BASELINE: 原因」。
import { readFileSync, writeFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import { createHash } from 'node:crypto';
import { runDataLint } from '../../src/core/dataLint';

const ROOT = join(import.meta.dirname, '..', '..');
const BASELINE_FILE = join(import.meta.dirname, 'baseline.json');
const FP_FILE = join(import.meta.dirname, 'fingerprints.json');
const UPDATE = process.argv.includes('--update-baseline');
const ALLOW_GROW = process.argv.includes('--allow-grow');
const LINE_LIMIT = 800;
const ENV_FLUIDS = ['水', '油', '虛空'];

interface Baseline {
  placeholders: string[];          // 刻意存在的佔位名稱（不需登錄於 items.json）
  iconAliases?: string[];          // itemIcons 中供工序名稱找圖示的別名（不是物品，經使用者確認保留）
  knownDataIssues: string[];       // 既有、待使用者確認的資料問題：只警告；此清單只能縮減，不能用 baseline 新增
  reviewedSimilarNames: string[];  // 已確認確實是不同物品的「只差一字」名稱
  lineCounts: Record<string, number>;
  hardcodedNames: Record<string, string[]>;
}

const errors: string[] = [];
const warnings: string[] = [];
const fail = (msg: string) => errors.push(msg);
const load = (f: string) => JSON.parse(readFileSync(join(ROOT, 'src', 'data', `${f}.json`), 'utf8'));
const readJson = <T>(p: string, fallback: T): T => (existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : fallback);
const baseline = readJson<Baseline>(BASELINE_FILE,
  { placeholders: [], knownDataIssues: [], reviewedSimilarNames: [], lineCounts: {}, hardcodedNames: {} });
const knownIssues = new Set(baseline.knownDataIssues || []);
const seenKnownIssues = new Set<string>();
/** 資料錯誤：既有已知問題降為警告，新問題一律失敗（npm run baseline 也無法接受） */
const failData = (msg: string) => {
  if (knownIssues.has(msg)) { warnings.push(msg); seenKnownIssues.add(msg); } else fail(`[資料] ${msg}`);
};

// ───────────────────────── 1. 資料 lint ─────────────────────────
const items: any[] = load('items');
const machines: any[] = load('machines');
const inter: any[] = load('intermediateRecipes');
const recipes: any[] = load('recipes');
const calc: any = load('calculatorDb');
const icons: Record<string, string> = load('itemIcons');

const itemNames = new Set(items.map(i => i.name));
const machineNames = new Set(machines.map(m => m.name));
const interNames = new Set(inter.map(r => r.name));
const recipeNames = new Set(recipes.map(r => r.name));
const placeholders = new Set(baseline.placeholders);

const { issues, similarPairs, allNames } = runDataLint({
  items,
  machines,
  intermediate: inter,
  recipes,
  calculatorDb: calc,
  itemIcons: icons,
  placeholders: baseline.placeholders,
  iconAliases: baseline.iconAliases || [],
});
for (const msg of issues) failData(msg);
const reviewed = new Set(baseline.reviewedSimilarNames);
// 本機（AI 提交前）視為錯誤；CI（可能是使用者從網頁工作台同步的資料）只警告，不阻擋部署
const IN_CI = process.env.CI === 'true';
for (const p of similarPairs) if (!reviewed.has(p)) {
  const msg = `[名稱] 新出現只差一個字的名稱：${p}（若是錯字請統一；若確實是不同物品，經使用者確認後 npm run baseline 並於 commit 註明）`;
  if (IN_CI) warnings.push(msg); else fail(msg);
}

// ───────────────────────── 2. 程式守門 ─────────────────────────
const walk = (dir: string): string[] => readdirSync(dir).flatMap(n => {
  const p = join(dir, n);
  return statSync(p).isDirectory() ? (n === 'data' ? [] : walk(p)) : /\.(ts|tsx)$/.test(n) ? [p] : [];
});
const srcFiles = walk(join(ROOT, 'src')).map(p => relative(ROOT, p).replace(/\\/g, '/')).sort();

const guardedNames = new Set([...itemNames, ...interNames, ...recipeNames].filter(n => !machineNames.has(n) && !ENV_FLUIDS.includes(n) && !placeholders.has(n)));
const stripComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, '')).replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');
const lineCounts: Record<string, number> = {};
const hardcoded: Record<string, string[]> = {};

for (const f of srcFiles) {
  const text = readFileSync(join(ROOT, f), 'utf8');
  const lines = text.split('\n').length;
  const limit = Math.max(LINE_LIMIT, baseline.lineCounts[f] ?? 0);
  if (lines > LINE_LIMIT) lineCounts[f] = lines;
  if (lines > limit) fail(`[程式] ${f} 有 ${lines} 行，超過上限 ${limit}，請拆分成較小的模組`);

  const found: string[] = [];
  for (const m of stripComments(text).matchAll(/(['"`])((?:\\.|(?!\1)[^\\\n])*)\1/g)) {
    if (m[1] === '`' && m[2].includes('${')) continue;
    if (guardedNames.has(m[2])) found.push(m[2]);
  }
  if (found.length) hardcoded[f] = found.sort();

  const allowed = new Map<string, number>();
  for (const n of baseline.hardcodedNames[f] || []) allowed.set(n, (allowed.get(n) || 0) + 1);
  const added = new Map<string, number>();
  for (const n of found) {
    const left = allowed.get(n) || 0;
    if (left > 0) allowed.set(n, left - 1); else added.set(n, (added.get(n) || 0) + 1);
  }
  if (added.size) fail(`[程式] ${f} 新增了硬編碼物品名稱：${[...added.keys()].map(n => `「${n}」`).join('、')}。` +
    `物品分類請由 src/data/*.json 推導（見 src/utils/itemTraits.ts），勿在程式寫死名稱`);

  // 未指定語系的 localeCompare / toLocaleString 會依作業系統語言產生不同排序或格式（不同電腦、CI 結果不一致）
  stripComments(text).split('\n').forEach((line, i) => {
    if (/\.localeCompare\(\s*[^,()]*(\([^()]*\))?[^,()]*\)/.test(line) || /\.toLocale(String|DateString|TimeString)\(\s*\)/.test(line)) {
      fail(`[程式] ${f}:${i + 1} 使用未指定語系的 localeCompare / toLocaleString，請明確指定（例：a.localeCompare(b, 'zh-Hant')）`);
    }
  });
}

// 閘門自我保護：CI / pre-commit / npm script 不得被削弱（曾有 AI 讓 CI 自動重建基準，使回歸比對永遠通過）
{
  const read = (p: string) => (existsSync(join(ROOT, p)) ? readFileSync(join(ROOT, p), 'utf8') : '');
  const ci = read('.github/workflows/deploy.yml');
  const hook = read('.githooks/pre-commit');
  const pkg = JSON.parse(read('package.json') || '{}');
  if (!/run:\s*npm run check\s*$/m.test(ci)) fail('[閘門] deploy.yml 的品質閘門步驟必須是單純的 `run: npm run check`');
  if (/npm run baseline|--update-baseline/.test(ci.replace(/#.*$/gm, ''))) fail('[閘門] deploy.yml 不得執行 npm run baseline（基準只能在本機更新並隨 commit 提交，否則回歸保護失效）');
  if (!/npm run check/.test(hook)) fail('[閘門] .githooks/pre-commit 必須執行 npm run check');
  if (!/tsc --noEmit/.test(pkg.scripts?.check || '') || !/scripts\/check\/index\.ts/.test(pkg.scripts?.check || '')) fail('[閘門] package.json 的 check 腳本必須包含 tsc --noEmit 與 scripts/check/index.ts');
}

// ───────────────────────── 3. 回歸指紋 ─────────────────────────
const canonical = (v: unknown): string => {
  if (v === null || typeof v !== 'object') return JSON.stringify(v) ?? 'null';
  if (Array.isArray(v)) return `[${v.map(x => (x === undefined ? 'null' : canonical(x))).join(',')}]`;
  const o = v as Record<string, unknown>;
  return `{${Object.keys(o).filter(k => o[k] !== undefined && typeof o[k] !== 'function').sort()
    .map(k => `${JSON.stringify(k)}:${canonical(o[k])}`).join(',')}}`;
};
const sha = (s: string) => createHash('sha1').update(s).digest('hex').slice(0, 16);
const hashAll = (cases: Record<string, unknown>) => Object.fromEntries(Object.keys(cases).sort().map(k => [k, sha(canonical(cases[k]))]));
// 資料指紋：以解析後的 JSON 計算，不受換行符（CRLF/LF）與排版影響
const dataDir = join(ROOT, 'src', 'data');
const dataHash = sha(readdirSync(dataDir).filter(n => n.endsWith('.json')).sort()
  .map(n => `${n}:${canonical(JSON.parse(readFileSync(join(dataDir, n), 'utf8')))}`).join('\n'));

// dataService 在 Node 環境找不到 localStorage 會印出提示，屬正常現象，這裡暫時靜音
const origError = console.error, origWarn = console.warn;
console.error = console.warn = () => {};
const { buildSolverCases, buildSandboxCases } = await import('../regression/cases');
const fingerprints = { dataHash, solver: hashAll(buildSolverCases()), sandbox: hashAll(buildSandboxCases()) };
console.error = origError; console.warn = origWarn;

const oldFp = readJson<{ dataHash?: string; solver?: Record<string, string>; sandbox?: Record<string, string> }>(FP_FILE, {});
if (oldFp.dataHash && oldFp.dataHash !== dataHash) {
  if (!IN_CI && !UPDATE) {
    fail('[回歸] src/data 已在基準建立後被修改，本機禁止略過回歸指紋比對！' +
      '請先在「不修改程式」狀態下執行 npm run baseline 並單獨提交「BASELINE: 同步資料更新」，再進行程式修改。');
  } else {
    // CI 端容許使用者從網頁工作台純同步資料
    warnings.push('src/data 已在基準建立後被修改（例如網頁工作台同步），本次略過回歸指紋比對。' +
      '請在「不修改程式」的狀態下執行 npm run baseline，commit 訊息寫「BASELINE: 同步資料更新」，再進行程式修改');
  }
} else for (const group of ['solver', 'sandbox'] as const) {
  const a = oldFp[group] || {}, b = fingerprints[group];
  const changed = Object.keys(b).filter(k => k in a && a[k] !== b[k]);
  const added = Object.keys(b).filter(k => !(k in a));
  const removed = Object.keys(a).filter(k => !(k in b));
  if (changed.length + added.length + removed.length === 0) continue;
  const show = (l: string[]) => l.slice(0, 8).join('\n      ') + (l.length > 8 ? `\n      …(+${l.length - 8})` : '');
  fail(`[回歸] ${group} 計算結果與基準不同：變更 ${changed.length}、新增 ${added.length}、移除 ${removed.length}` +
    (changed.length ? `\n    變更：\n      ${show(changed)}` : '') +
    (added.length ? `\n    新增：\n      ${show(added)}` : '') +
    (removed.length ? `\n    移除：\n      ${show(removed)}` : '') +
    `\n    若是重構，代表行為被改變了，請修正程式；若是刻意修改（公式調整 / 使用者要求的行為變更），請 npm run baseline 並在 commit 訊息寫「BASELINE: 原因」` +
    `\n    需要逐欄比對時：npx tsx scripts/regression/snapshot.ts 前後各跑一次，再用 compare.mjs`);
}

// ───────────────────────── 結果 ─────────────────────────
const summary = `solver ${Object.keys(fingerprints.solver).length} / sandbox ${Object.keys(fingerprints.sandbox).length} 案例，` +
  `${srcFiles.length} 個程式檔，${allNames.length} 個名稱`;

const warnText = warnings.length
  ? `\n⚠ 警告 ${warnings.length} 項（不阻擋，但應盡快處理；既有資料問題需使用者確認，見 baseline.json 的 knownDataIssues）：\n- ${warnings.join('\n- ')}\n`
  : '';

if (UPDATE) {
  if (!ALLOW_GROW) {
    // 棘輪防擴張：lineCounts 只降不升；hardcodedNames 全專案總出現次數只減不增
    const oldTotals = new Map<string, number>();
    for (const list of Object.values(baseline.hardcodedNames || {})) {
      for (const n of list) oldTotals.set(n, (oldTotals.get(n) || 0) + 1);
    }
    const newTotals = new Map<string, number>();
    for (const list of Object.values(hardcoded)) {
      for (const n of list) newTotals.set(n, (newTotals.get(n) || 0) + 1);
    }
    for (const [name, cnt] of newTotals) {
      const prev = oldTotals.get(name) || 0;
      if (cnt > prev) {
        fail(`[基準棘輪] 硬編碼物品名稱「${name}」總次數從 ${prev} 增至 ${cnt}；如需刻意擴張請另加 --allow-grow`);
      }
    }
  }
  const blocking = errors.filter(e => {
    if (e.startsWith('[閘門]') || e.includes('localeCompare')) return true;
    if (!ALLOW_GROW && (e.startsWith('[基準棘輪]') || e.includes('超過上限'))) return true;
    return false;
  });
  if (blocking.length) {
    console.log(`✘ 基準更新遭阻擋（${blocking.length} 項）：\n\n- ${blocking.join('\n- ')}\n`);
    process.exit(1);
  }
  const next: Baseline = {
    placeholders: baseline.placeholders,
    iconAliases: baseline.iconAliases || [],
    knownDataIssues: (baseline.knownDataIssues || []).filter(m => seenKnownIssues.has(m)), // 已修正者自動移除
    reviewedSimilarNames: similarPairs,
    lineCounts,
    hardcodedNames: hardcoded,
  };
  writeFileSync(BASELINE_FILE, JSON.stringify(next, null, 2) + '\n');
  writeFileSync(FP_FILE, JSON.stringify(fingerprints, null, 1) + '\n');
  const remaining = errors.filter(e => e.startsWith('[資料] '));
  console.log(`✔ 已更新基準（${summary}）。請在 commit 訊息寫「BASELINE: 原因」。`);
  if (remaining.length) {
    console.log(`\n✘ 以下資料錯誤無法用基準接受，仍須修正：\n- ${remaining.join('\n- ')}`);
    process.exit(1);
  }
} else if (errors.length) {
  console.log(`✘ 品質檢查未通過（${errors.length} 項）：\n\n- ${errors.join('\n- ')}\n${warnText}`);
  process.exit(1);
} else {
  console.log(`${warnText}✔ 品質檢查通過（${summary}）`);
}
