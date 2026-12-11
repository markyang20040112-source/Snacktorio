/**
 * 一般用戶資料更新提案之差異提取、高自動化政策評估與增量套用核心（零 React 依賴）
 * 供前端 DataManager、社群資料更新頁面與 GitHub Actions 自動套用腳本共用。
 */

import type { IntermediateRecipe, Item, Machine, Recipe } from '../types';
import { runDataLint } from './dataLint';
import {
  normalizeIntermediateRecipes,
  normalizeItems,
  normalizeMachines,
  normalizeRecipes,
} from './dataNormalize';

export const AUTO_MERGE_MAX_CHANGES = 10;
export const RELAY_MAX_PAYLOAD_BYTES = 55 * 1024;
export const LINT_PLACEHOLDERS_DEFAULT = ['任意物品', '無(空載)', '粉塵底料'] as const;

export interface DatasetBundle {
  machines: Machine[];
  items: Item[];
  intermediateRecipes: IntermediateRecipe[];
  recipes: Recipe[];
}

export interface TablePatch<T> {
  added: T[];
  updated: Array<{ key: string; next: T }>;
  deleted: string[];
}

export type IconCapableTable = 'machines' | 'items' | 'intermediateRecipes';

export interface CustomIconAttachment {
  table: IconCapableTable;
  name: string;
  dataUrl: string;
}

export interface DataProposalStats {
  addedCount: number;
  updatedCount: number;
  deletedCount: number;
  totalChanges: number;
  customIconCount: number;
  payloadBytes: number;
}

export interface DataProposalPatch {
  version: 1;
  submitter: string;
  summary: string;
  tables: {
    machines: TablePatch<Machine>;
    items: TablePatch<Item>;
    intermediateRecipes: TablePatch<IntermediateRecipe>;
    recipes: TablePatch<Recipe>;
  };
  customIcons: CustomIconAttachment[];
  stats: DataProposalStats;
}

export type ProposalDecision = 'auto-merge' | 'needs-review' | 'blocked';

export interface ProposalPolicyEvaluation {
  decision: ProposalDecision;
  reasons: string[];
  blockingErrors: string[];
  lintWarnings: string[];
  newSimilarPairs: string[];
  exceedsRelaySizeLimit: boolean;
}

const sortZh = (a: string, b: string) => a.localeCompare(b, 'zh-Hant');

function canonicalizeValue(v: unknown): unknown {
  if (v === null || typeof v !== 'object') return v;
  if (Array.isArray(v)) return v.map(canonicalizeValue);
  const obj = v as Record<string, unknown>;
  const sorted: Record<string, unknown> = {};
  for (const key of Object.keys(obj).sort((a, b) => a.localeCompare(b, 'en'))) {
    if (obj[key] !== undefined) {
      sorted[key] = canonicalizeValue(obj[key]);
    }
  }
  return sorted;
}

function stableJson(v: unknown): string {
  return JSON.stringify(canonicalizeValue(v));
}

function utf8ByteLength(text: string): number {
  return new TextEncoder().encode(text).length;
}

/** 中間配方支援同名多做法（以名稱 + 變體 + 機台 + 輸入組合辨識） */
export function getIntermediateKey(r: IntermediateRecipe): string {
  const inputsKey = (r.inputs || []).map(i => `${i.name}*${i.count}`).join(',');
  return `${r.name}|${r.variant || ''}|${r.machine}|${inputsKey}`;
}

function cloneWithoutDataUrlIcon<T extends { name: string; icon?: string }>(
  entity: T,
  table: IconCapableTable | 'recipes',
  customIcons: CustomIconAttachment[]
): T {
  const copy = { ...entity };
  if (table === 'recipes') {
    delete copy.icon;
    return copy;
  }
  if (typeof copy.icon === 'string' && copy.icon.startsWith('data:image/')) {
    customIcons.push({
      table,
      name: copy.name,
      dataUrl: copy.icon,
    });
    delete copy.icon;
  } else if (copy.icon === undefined || copy.icon === '') {
    delete copy.icon;
  }
  return copy;
}

function diffTableByKey<T extends { name: string; icon?: string }>(
  localList: T[],
  bundledList: T[],
  keyOf: (entry: T) => string,
  table: IconCapableTable | 'recipes',
  customIcons: CustomIconAttachment[]
): TablePatch<T> {
  const bundledMap = new Map<string, T>();
  for (const row of bundledList) {
    const k = keyOf(row);
    if (!bundledMap.has(k)) bundledMap.set(k, row);
  }

  const localMap = new Map<string, T>();
  const added: T[] = [];
  const updated: Array<{ key: string; next: T }> = [];
  const deleted: string[] = [];

  for (const row of localList) {
    const k = keyOf(row);
    if (!k.trim()) {
      added.push(cloneWithoutDataUrlIcon(row, table, customIcons));
      continue;
    }
    if (localMap.has(k)) {
      // 同鍵重複列保留於 added，交由後續 dataLint / blocked 攔截並明確回報重複名稱
      added.push(cloneWithoutDataUrlIcon(row, table, customIcons));
      continue;
    }
    localMap.set(k, row);

    const prev = bundledMap.get(k);
    if (!prev) {
      added.push(cloneWithoutDataUrlIcon(row, table, customIcons));
    } else if (stableJson(row) !== stableJson(prev)) {
      updated.push({
        key: k,
        next: cloneWithoutDataUrlIcon(row, table, customIcons),
      });
    }
  }

  for (const [k] of bundledMap.entries()) {
    if (!localMap.has(k)) {
      deleted.push(k);
    }
  }

  added.sort((a, b) => sortZh(a.name || '', b.name || ''));
  updated.sort((a, b) => sortZh(a.key, b.key));
  deleted.sort(sortZh);

  return { added, updated, deleted };
}

export function buildDataProposalPatch(
  localRaw: DatasetBundle,
  bundledRaw: DatasetBundle,
  meta: { submitter?: string; summary?: string } = {}
): DataProposalPatch {
  const local: DatasetBundle = {
    machines: normalizeMachines(localRaw.machines),
    items: normalizeItems(localRaw.items),
    intermediateRecipes: normalizeIntermediateRecipes(localRaw.intermediateRecipes),
    recipes: normalizeRecipes(localRaw.recipes),
  };
  const bundled: DatasetBundle = {
    machines: normalizeMachines(bundledRaw.machines),
    items: normalizeItems(bundledRaw.items),
    intermediateRecipes: normalizeIntermediateRecipes(bundledRaw.intermediateRecipes),
    recipes: normalizeRecipes(bundledRaw.recipes),
  };

  const customIcons: CustomIconAttachment[] = [];

  const machines = diffTableByKey(local.machines, bundled.machines, m => m.name, 'machines', customIcons);
  const items = diffTableByKey(local.items, bundled.items, i => i.name, 'items', customIcons);
  const intermediateRecipes = diffTableByKey(
    local.intermediateRecipes,
    bundled.intermediateRecipes,
    getIntermediateKey,
    'intermediateRecipes',
    customIcons
  );
  const recipes = diffTableByKey(local.recipes, bundled.recipes, r => r.name, 'recipes', customIcons);

  const tables = { machines, items, intermediateRecipes, recipes };
  const tableList = [machines, items, intermediateRecipes, recipes];

  const addedCount = tableList.reduce((sum, t) => sum + t.added.length, 0);
  const updatedCount = tableList.reduce((sum, t) => sum + t.updated.length, 0);
  const deletedCount = tableList.reduce((sum, t) => sum + t.deleted.length, 0);
  const totalChanges = addedCount + updatedCount + deletedCount;

  const basePatch = {
    version: 1 as const,
    submitter: (meta.submitter || '').trim() || '匿名玩家',
    summary: (meta.summary || '').trim(),
    tables,
    customIcons,
  };

  const tempJson = JSON.stringify({
    ...basePatch,
    stats: {
      addedCount,
      updatedCount,
      deletedCount,
      totalChanges,
      customIconCount: customIcons.length,
      payloadBytes: 0,
    },
  });
  const payloadBytes = utf8ByteLength(tempJson);

  return {
    ...basePatch,
    stats: {
      addedCount,
      updatedCount,
      deletedCount,
      totalChanges,
      customIconCount: customIcons.length,
      payloadBytes,
    },
  };
}

function applyTablePatch<T extends { name: string }>(
  baseList: readonly T[],
  patch: TablePatch<T>,
  keyOf: (entry: T) => string
): T[] {
  const deletedSet = new Set(patch.deleted);
  const updatedMap = new Map(patch.updated.map(u => [u.key, u.next]));

  const nextList: T[] = [];
  for (const row of baseList) {
    const k = keyOf(row);
    if (deletedSet.has(k)) continue;
    const replacement = updatedMap.get(k);
    nextList.push(replacement ? { ...replacement } : { ...row });
  }

  for (const addedRow of patch.added) {
    nextList.push({ ...addedRow });
  }
  return nextList;
}

/** 將增量提案安全套用至最新官方基底資料集（不原地修改傳入物件） */
export function applyDataProposalPatch(base: DatasetBundle, patch: DataProposalPatch): DatasetBundle {
  return {
    machines: normalizeMachines(applyTablePatch(base.machines, patch.tables.machines, m => m.name)),
    items: normalizeItems(applyTablePatch(base.items, patch.tables.items, i => i.name)),
    intermediateRecipes: normalizeIntermediateRecipes(
      applyTablePatch(base.intermediateRecipes, patch.tables.intermediateRecipes, getIntermediateKey)
    ),
    recipes: normalizeRecipes(applyTablePatch(base.recipes, patch.tables.recipes, r => r.name)),
  };
}

export interface EvaluateProposalOptions {
  placeholders?: readonly string[];
  reviewedSimilarNames?: readonly string[];
}

/**
 * 評估資料更新提案之高自動化分流結果：
 * - blocked：僅針對 0 筆異動、空白名稱或重複名稱（不限制異動筆數上限）
 * - needs-review：含刪除、異動 > 10 筆、附自訂圖片、或產生新 dataLint 錯誤／疑似錯字
 * - auto-merge：1–10 筆純新增／修改、0 刪除、0 新圖片、0 新增 lint 問題
 */
export function evaluateProposalPolicy(
  patch: DataProposalPatch,
  baseDataset: DatasetBundle,
  options: EvaluateProposalOptions = {}
): ProposalPolicyEvaluation {
  const placeholders = options.placeholders || LINT_PLACEHOLDERS_DEFAULT;
  const reviewedSet = new Set(options.reviewedSimilarNames || []);

  const blockingErrors: string[] = [];
  const reasons: string[] = [];

  if (patch.stats.totalChanges === 0) {
    blockingErrors.push('目前沒有偵測到任何與官方資料庫不同的變更。');
  }

  const allTouched = [
    ...patch.tables.machines.added,
    ...patch.tables.machines.updated.map(u => u.next),
    ...patch.tables.items.added,
    ...patch.tables.items.updated.map(u => u.next),
    ...patch.tables.intermediateRecipes.added,
    ...patch.tables.intermediateRecipes.updated.map(u => u.next),
    ...patch.tables.recipes.added,
    ...patch.tables.recipes.updated.map(u => u.next),
  ];

  if (allTouched.some(entry => !entry.name || !entry.name.trim())) {
    blockingErrors.push('存在名稱為空白的新增或修改項目，請先補齊名稱。');
  }

  const baseLint = runDataLint({
    items: baseDataset.items,
    machines: baseDataset.machines,
    intermediate: baseDataset.intermediateRecipes,
    recipes: baseDataset.recipes,
    placeholders,
  });
  const baseIssueSet = new Set(baseLint.issues);
  const baseSimilarSet = new Set([...baseLint.similarPairs, ...reviewedSet]);

  const merged = applyDataProposalPatch(baseDataset, patch);
  const nextLint = runDataLint({
    items: merged.items,
    machines: merged.machines,
    intermediate: merged.intermediateRecipes,
    recipes: merged.recipes,
    placeholders,
  });

  const newIssues = nextLint.issues.filter(msg => !baseIssueSet.has(msg));
  const duplicateErrors = newIssues.filter(msg => msg.includes('名稱重複'));
  const nonDuplicateLintIssues = newIssues.filter(msg => !msg.includes('名稱重複'));
  const newSimilarPairs = nextLint.similarPairs.filter(pair => !baseSimilarSet.has(pair));

  for (const dup of duplicateErrors) {
    blockingErrors.push(dup);
  }

  const exceedsRelaySizeLimit = patch.stats.payloadBytes > RELAY_MAX_PAYLOAD_BYTES;

  if (blockingErrors.length > 0) {
    return {
      decision: 'blocked',
      reasons: blockingErrors,
      blockingErrors,
      lintWarnings: nonDuplicateLintIssues,
      newSimilarPairs,
      exceedsRelaySizeLimit,
    };
  }

  if (patch.stats.deletedCount > 0) {
    reasons.push(`包含 ${patch.stats.deletedCount} 筆刪除操作（刪除現有資料須由維護者審核）。`);
  }
  if (patch.stats.totalChanges > AUTO_MERGE_MAX_CHANGES) {
    reasons.push(
      `單次異動共 ${patch.stats.totalChanges} 筆，超過自動合併門檻（${AUTO_MERGE_MAX_CHANGES} 筆），將自動轉為審核 PR（無筆數上限）。`
    );
  }
  if (patch.customIcons.length > 0) {
    reasons.push(`附帶 ${patch.customIcons.length} 張自訂上傳圖片，須經人工確認後轉存圖庫。`);
  }
  if (nonDuplicateLintIssues.length > 0) {
    reasons.push(`偵測到 ${nonDuplicateLintIssues.length} 項資料參照或精確度警示（例：${nonDuplicateLintIssues[0]}）。`);
  }
  if (newSimilarPairs.length > 0) {
    reasons.push(`偵測到 ${newSimilarPairs.length} 組只差一字的疑似錯字（${newSimilarPairs[0]}），需人工確認是否為不同物品。`);
  }

  if (reasons.length > 0) {
    return {
      decision: 'needs-review',
      reasons,
      blockingErrors: [],
      lintWarnings: nonDuplicateLintIssues,
      newSimilarPairs,
      exceedsRelaySizeLimit,
    };
  }

  return {
    decision: 'auto-merge',
    reasons: [
      `共 ${patch.stats.totalChanges} 筆純新增／修改（無刪除、無新上傳圖片、資料完整性檢查 0 錯誤），符合全自動合併並重新部署條件。`,
    ],
    blockingErrors: [],
    lintWarnings: [],
    newSimilarPairs: [],
    exceedsRelaySizeLimit,
  };
}
