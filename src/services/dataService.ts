import initialMachines from '../data/machines.json';
import initialItems from '../data/items.json';
import initialIntermediate from '../data/intermediateRecipes.json';
import initialRecipes from '../data/recipes.json';
import { Machine, Item, IntermediateRecipe, Recipe } from '../types';
import type { DatasetBundle } from '../core/dataProposal';
import { computeDatasetHash, computeNamedListDiff, DataVersionConflict } from '../core/dataHash';
import { runDataLint } from '../core/dataLint';
import { renameEntityCascade } from '../core/referenceGuard';
import {
  normalizeMachines,
  normalizeItems,
  normalizeIntermediateRecipes,
  normalizeRecipes,
} from '../core/dataNormalize';

export const STORAGE_KEYS = {
  MACHINES: 'snacktorio_machines_v1',
  ITEMS: 'snacktorio_items_v1',
  INTERMEDIATE: 'snacktorio_intermediate_v1',
  RECIPES: 'snacktorio_recipes_v1',
  SYNC_CONFIG: 'snacktorio_sync_config_v1',
  BASE_DATA_HASH: 'snacktorio_base_data_hash_v1',
  REMOTE_BLOB_SHAS: 'snacktorio_remote_blob_shas_v1',
};

const LEGACY_CALC_DB_KEY = 'snacktorio_calc_db_v1';

export interface SaveResult {
  ok: boolean;
  error?: string;
  warnings?: string[];
  diskSaved?: boolean;
}

export interface ImportResult {
  ok: boolean;
  error?: string;
  issues?: string[];
}

export interface DataSnapshot {
  revision: number;
  machines: Machine[];
  items: Item[];
  intermediate: IntermediateRecipe[];
  recipes: Recipe[];
  versionConflict: DataVersionConflict | null;
}

const PURGED_TERRAIN_NAMES = new Set([
  '鹽(礦石方塊)', '煤炭(礦石方塊)', '豆肉蔻(礦石方塊)', '香豆蔻(香料方塊)',
  '日桂葉植株', '塔瑪茄植株', '洋蔥蔥植株', '·椒植株', '歐琴植株',
  '小蒜植株', '水稻植株', '菠菜植株', '油豆蔻植株', '辣椒植株'
]);

const LINT_PLACEHOLDERS = ['任意物品', '無(空載)', '泛用底料'] as const;

const BUNDLED_DATA_HASH = computeDatasetHash({
  machines: initialMachines,
  items: initialItems,
  intermediateRecipes: initialIntermediate,
  recipes: initialRecipes,
});

const BASELINE_LINT_ISSUES = new Set(
  runDataLint({
    items: initialItems as Item[],
    machines: initialMachines as Machine[],
    intermediate: initialIntermediate as IntermediateRecipe[],
    recipes: initialRecipes as Recipe[],
    placeholders: LINT_PLACEHOLDERS,
  }).issues
);

const isPlainRecord = (v: unknown): v is Record<string, unknown> =>
  Boolean(v) && typeof v === 'object' && !Array.isArray(v);

const hasValidNamedArray = (arr: unknown): arr is Array<{ name: string }> =>
  Array.isArray(arr) && arr.every(el => isPlainRecord(el) && typeof el.name === 'string' && el.name.trim().length > 0);

class DataService {
  private machines: Machine[] = [];
  private items: Item[] = [];
  private intermediate: IntermediateRecipe[] = [];
  private recipes: Recipe[] = [];
  private versionConflict: DataVersionConflict | null = null;
  /** 資料版本號：任何載入 / 儲存 / 匯入都會遞增，供 React useSyncExternalStore 與衍生快取判斷 */
  private revision = 0;
  private listeners = new Set<() => void>();
  private snapshot: DataSnapshot = {
    revision: 0,
    machines: [],
    items: [],
    intermediate: [],
    recipes: [],
    versionConflict: null,
  };

  constructor() {
    this.loadAll();
  }

  private commitState() {
    this.revision++;
    this.snapshot = {
      revision: this.revision,
      machines: [...this.machines],
      items: [...this.items],
      intermediate: [...this.intermediate],
      recipes: [...this.recipes],
      versionConflict: this.versionConflict,
    };
    this.listeners.forEach(listener => listener());
  }

  public subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  public getSnapshot = (): DataSnapshot => this.snapshot;

  public getRevision(): number { return this.revision; }
  public getVersionConflict(): DataVersionConflict | null { return this.versionConflict; }
  public getBundledDataHash(): string { return BUNDLED_DATA_HASH; }

  private bundledDatasetCache: DatasetBundle | null = null;

  public getBundledDataset(): DatasetBundle {
    if (!this.bundledDatasetCache) {
      this.bundledDatasetCache = {
        machines: normalizeMachines(initialMachines),
        items: normalizeItems(initialItems),
        intermediateRecipes: normalizeIntermediateRecipes(initialIntermediate),
        recipes: normalizeRecipes(initialRecipes),
      };
    }
    return this.bundledDatasetCache;
  }

  private applyBundledDefaults() {
    this.machines = normalizeMachines(initialMachines);
    this.items = normalizeItems(initialItems);
    this.intermediate = normalizeIntermediateRecipes(initialIntermediate);
    this.recipes = normalizeRecipes(initialRecipes);
  }

  private safeWriteStorage(entries: Array<[string, string]>): SaveResult {
    if (typeof localStorage === 'undefined') {
      return { ok: true };
    }
    try {
      for (const [key, value] of entries) {
        localStorage.setItem(key, value);
      }
      return { ok: true };
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      return {
        ok: false,
        error: `瀏覽器本機儲存失敗（可能已達儲存空間上限或處於無痕限制模式）：${msg}`,
      };
    }
  }

  private safeRemoveDataKeys() {
    if (typeof localStorage === 'undefined') return;
    localStorage.removeItem(STORAGE_KEYS.MACHINES);
    localStorage.removeItem(STORAGE_KEYS.ITEMS);
    localStorage.removeItem(STORAGE_KEYS.INTERMEDIATE);
    localStorage.removeItem(STORAGE_KEYS.RECIPES);
    localStorage.removeItem(LEGACY_CALC_DB_KEY);
    localStorage.removeItem(STORAGE_KEYS.REMOTE_BLOB_SHAS);
  }

  private collectNewLintIssues(candidate: {
    machines: Machine[];
    items: Item[];
    intermediate: IntermediateRecipe[];
    recipes: Recipe[];
  }): string[] {
    const lintRes = runDataLint({
      items: candidate.items,
      machines: candidate.machines,
      intermediate: candidate.intermediate,
      recipes: candidate.recipes,
      placeholders: LINT_PLACEHOLDERS,
    });
    return lintRes.issues.filter(msg => !BASELINE_LINT_ISSUES.has(msg));
  }

  public loadAll() {
    if (typeof localStorage === 'undefined') {
      this.applyBundledDefaults();
      this.versionConflict = null;
      this.commitState();
      return;
    }

    try {
      const rawM = localStorage.getItem(STORAGE_KEYS.MACHINES);
      const rawIt = localStorage.getItem(STORAGE_KEYS.ITEMS);
      const rawIr = localStorage.getItem(STORAGE_KEYS.INTERMEDIATE);
      const rawR = localStorage.getItem(STORAGE_KEYS.RECIPES);

      const hasAnyLocalDraft = Boolean(rawM || rawIt || rawIr || rawR);
      if (!hasAnyLocalDraft) {
        localStorage.removeItem(LEGACY_CALC_DB_KEY);
        this.applyBundledDefaults();
        this.versionConflict = null;
        this.safeWriteStorage([[STORAGE_KEYS.BASE_DATA_HASH, BUNDLED_DATA_HASH]]);
        this.commitState();
        return;
      }

      const localMachines: Machine[] = rawM ? normalizeMachines(JSON.parse(rawM)) : normalizeMachines(initialMachines);

      let localItems: Item[] = rawIt ? normalizeItems(JSON.parse(rawIt)) : normalizeItems(initialItems);
      localItems = localItems.filter(i => !PURGED_TERRAIN_NAMES.has(i.name));

      let localIntermediate: IntermediateRecipe[] = rawIr ? normalizeIntermediateRecipes(JSON.parse(rawIr)) : normalizeIntermediateRecipes(initialIntermediate);
      localIntermediate = localIntermediate.filter(rec =>
        !PURGED_TERRAIN_NAMES.has(rec.name) &&
        rec.machine !== '採掘機' &&
        rec.machine !== '收割機'
      );

      const localRecipes: Recipe[] = rawR ? normalizeRecipes(JSON.parse(rawR)) : normalizeRecipes(initialRecipes);

      this.machines = localMachines;
      this.items = localItems;
      this.intermediate = localIntermediate;
      this.recipes = localRecipes;

      const savedBaseHash = localStorage.getItem(STORAGE_KEYS.BASE_DATA_HASH);
      const localHash = computeDatasetHash({
        machines: localMachines,
        items: localItems,
        intermediateRecipes: localIntermediate,
        recipes: localRecipes,
      });

      if (savedBaseHash === BUNDLED_DATA_HASH) {
        this.versionConflict = null;
      } else if (localHash === BUNDLED_DATA_HASH) {
        this.safeWriteStorage([[STORAGE_KEYS.BASE_DATA_HASH, BUNDLED_DATA_HASH]]);
        this.versionConflict = null;
      } else {
        const diffs = [
          computeNamedListDiff('機器設備', localMachines, initialMachines as Machine[]),
          computeNamedListDiff('食材生化', localItems, initialItems as Item[]),
          computeNamedListDiff('中間配方', localIntermediate, initialIntermediate as IntermediateRecipe[]),
          computeNamedListDiff('終端料理', localRecipes, initialRecipes as Recipe[]),
        ];
        this.versionConflict = {
          savedBaseHash,
          bundledHash: BUNDLED_DATA_HASH,
          diffs,
        };
      }
    } catch (e) {
      console.error('Failed to load from localStorage, falling back to defaults', e);
      this.applyBundledDefaults();
      this.versionConflict = null;
    }

    this.commitState();
  }

  /** 衝突處理：採用雲端/隨包新版並清除本機舊暫存 */
  public resolveConflictUseBundled(): SaveResult {
    try {
      this.safeRemoveDataKeys();
      const stampRes = this.safeWriteStorage([[STORAGE_KEYS.BASE_DATA_HASH, BUNDLED_DATA_HASH]]);
      if (!stampRes.ok) return stampRes;
      this.applyBundledDefaults();
      this.versionConflict = null;
      this.commitState();
      return { ok: true };
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      return { ok: false, error: msg };
    }
  }

  /** 衝突處理：明確保留本機草稿，並將基準標記更新為當前打包版本以免重複跳窗 */
  public resolveConflictKeepLocal(): SaveResult {
    const writeRes = this.safeWriteStorage([
      [STORAGE_KEYS.MACHINES, JSON.stringify(this.machines)],
      [STORAGE_KEYS.ITEMS, JSON.stringify(this.items)],
      [STORAGE_KEYS.INTERMEDIATE, JSON.stringify(this.intermediate)],
      [STORAGE_KEYS.RECIPES, JSON.stringify(this.recipes)],
      [STORAGE_KEYS.BASE_DATA_HASH, BUNDLED_DATA_HASH],
    ]);
    if (!writeRes.ok) return writeRes;
    this.versionConflict = null;
    this.commitState();
    return { ok: true };
  }

  // Getters
  public getMachines(): Machine[] { return [...this.machines]; }
  public getItems(): Item[] { return [...this.items]; }
  public getIntermediateRecipes(): IntermediateRecipe[] { return [...this.intermediate]; }
  public getRecipes(): Recipe[] { return [...this.recipes]; }

  public getCustomIconMap(): Record<string, string> {
    const map: Record<string, string> = {};
    for (const item of this.items) {
      if (item.name && item.icon && item.icon !== 'none') {
        map[item.name] = item.icon;
      }
    }
    for (const ir of this.intermediate) {
      if (ir.name && ir.icon && ir.icon !== 'none') {
        map[ir.name] = ir.icon;
      }
    }
    for (const m of this.machines) {
      if (m.name && m.icon && m.icon !== 'none') {
        map[m.name] = m.icon;
      }
    }
    return map;
  }

  private async saveTableWithLint(
    storageKey: string,
    serializedValue: string,
    candidate: {
      machines: Machine[];
      items: Item[];
      intermediate: IntermediateRecipe[];
      recipes: Recipe[];
    },
    applyMemory: () => void,
    diskPayload: Record<string, unknown>
  ): Promise<SaveResult> {
    const newIssues = this.collectNewLintIssues(candidate);
    const blockingDups = newIssues.filter(msg => msg.includes('名稱重複'));
    if (blockingDups.length > 0) {
      return { ok: false, error: `資料驗證未通過，已取消儲存：${blockingDups.join('；')}` };
    }

    const writeRes = this.safeWriteStorage([
      [storageKey, serializedValue],
      [STORAGE_KEYS.BASE_DATA_HASH, BUNDLED_DATA_HASH],
    ]);
    if (!writeRes.ok) {
      return writeRes;
    }

    applyMemory();
    this.commitState();
    const diskSaved = await this.tryLocalDiskSave(diskPayload);
    return {
      ok: true,
      warnings: newIssues.length > 0 ? newIssues : undefined,
      diskSaved,
    };
  }

  // Save methods
  public async saveMachines(machines: Machine[]): Promise<SaveResult> {
    return this.saveTableWithLint(
      STORAGE_KEYS.MACHINES,
      JSON.stringify(machines),
      { machines, items: this.items, intermediate: this.intermediate, recipes: this.recipes },
      () => { this.machines = machines; },
      { machines }
    );
  }

  public async saveItems(items: Item[]): Promise<SaveResult> {
    return this.saveTableWithLint(
      STORAGE_KEYS.ITEMS,
      JSON.stringify(items),
      { machines: this.machines, items, intermediate: this.intermediate, recipes: this.recipes },
      () => { this.items = items; },
      { items }
    );
  }

  public async saveIntermediateRecipes(intermediate: IntermediateRecipe[]): Promise<SaveResult> {
    return this.saveTableWithLint(
      STORAGE_KEYS.INTERMEDIATE,
      JSON.stringify(intermediate),
      { machines: this.machines, items: this.items, intermediate, recipes: this.recipes },
      () => { this.intermediate = intermediate; },
      { intermediateRecipes: intermediate }
    );
  }

  public async saveRecipes(recipes: Recipe[]): Promise<SaveResult> {
    return this.saveTableWithLint(
      STORAGE_KEYS.RECIPES,
      JSON.stringify(recipes),
      { machines: this.machines, items: this.items, intermediate: this.intermediate, recipes },
      () => { this.recipes = recipes; },
      { recipes }
    );
  }

  // Attempt to write directly to disk if running locally via Vite dev server
  public async tryLocalDiskSave(payload: Record<string, unknown>): Promise<boolean> {
    if (!import.meta.env?.DEV) {
      return false;
    }
    try {
      const res = await fetch('/api/save-data', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  // Export all as JSON string or download
  public exportAllData(): string {
    return JSON.stringify({
      version: '2.0',
      exportedAt: new Date().toISOString(),
      machines: this.machines,
      items: this.items,
      intermediateRecipes: this.intermediate,
      recipes: this.recipes,
    }, null, 2);
  }

  public importAllData(jsonStr: string): ImportResult {
    let data: unknown;
    try {
      data = JSON.parse(jsonStr);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      return { ok: false, error: `JSON 語法解析失敗：${msg}` };
    }

    if (!isPlainRecord(data)) {
      return { ok: false, error: '匯入失敗：根節點必須為 JSON 物件。' };
    }

    const hasRecognizedKey = ['machines', 'items', 'intermediateRecipes', 'recipes']
      .some(k => data[k] !== undefined);
    if (!hasRecognizedKey) {
      return { ok: false, error: '匯入失敗：找不到任何有效的資料庫欄位（machines / items / intermediateRecipes / recipes）。' };
    }

    if (data.machines !== undefined && !hasValidNamedArray(data.machines)) {
      return { ok: false, error: '匯入失敗：machines 格式錯誤（須為包含有效 name 欄位的陣列）。' };
    }
    if (data.items !== undefined && !hasValidNamedArray(data.items)) {
      return { ok: false, error: '匯入失敗：items 格式錯誤（須為包含有效 name 欄位的陣列）。' };
    }
    if (data.intermediateRecipes !== undefined && !hasValidNamedArray(data.intermediateRecipes)) {
      return { ok: false, error: '匯入失敗：intermediateRecipes 格式錯誤（須為包含有效 name 欄位的陣列）。' };
    }
    if (data.recipes !== undefined && !hasValidNamedArray(data.recipes)) {
      return { ok: false, error: '匯入失敗：recipes 格式錯誤（須為包含有效 name 欄位的陣列）。' };
    }

    const nextMachines = data.machines ? normalizeMachines(data.machines as unknown[]) : this.machines;
    const nextItems = data.items ? normalizeItems(data.items as unknown[]) : this.items;
    const nextIntermediate = data.intermediateRecipes ? normalizeIntermediateRecipes(data.intermediateRecipes as unknown[]) : this.intermediate;
    const nextRecipes = data.recipes ? normalizeRecipes(data.recipes as unknown[]) : this.recipes;

    const newIssues = this.collectNewLintIssues({
      machines: nextMachines,
      items: nextItems,
      intermediate: nextIntermediate,
      recipes: nextRecipes,
    });
    if (newIssues.length > 0) {
      return {
        ok: false,
        error: `匯入資料未通過完整性檢查（共 ${newIssues.length} 項問題），已取消匯入：`,
        issues: newIssues,
      };
    }

    const writeRes = this.safeWriteStorage([
      [STORAGE_KEYS.MACHINES, JSON.stringify(nextMachines)],
      [STORAGE_KEYS.ITEMS, JSON.stringify(nextItems)],
      [STORAGE_KEYS.INTERMEDIATE, JSON.stringify(nextIntermediate)],
      [STORAGE_KEYS.RECIPES, JSON.stringify(nextRecipes)],
      [STORAGE_KEYS.BASE_DATA_HASH, BUNDLED_DATA_HASH],
    ]);
    if (!writeRes.ok) {
      return { ok: false, error: writeRes.error };
    }

    this.machines = nextMachines;
    this.items = nextItems;
    this.intermediate = nextIntermediate;
    this.recipes = nextRecipes;
    this.versionConflict = null;
    this.commitState();

    this.tryLocalDiskSave({
      machines: this.machines,
      items: this.items,
      intermediateRecipes: this.intermediate,
      recipes: this.recipes,
    });
    return { ok: true };
  }

  public resetToDefault(): SaveResult {
    this.safeRemoveDataKeys();
    const stampRes = this.safeWriteStorage([[STORAGE_KEYS.BASE_DATA_HASH, BUNDLED_DATA_HASH]]);
    if (!stampRes.ok) return stampRes;
    this.applyBundledDefaults();
    this.versionConflict = null;
    this.commitState();
    return { ok: true };
  }

  /**
   * UI-OPT-1：一鍵安全改名並級聯更新全庫所有配方與物品引用
   */
  public async applyCascadeRename(
    kind: 'item' | 'machine' | 'intermediate',
    oldName: string,
    newName: string
  ): Promise<SaveResult & { updatedRefsCount: number }> {
    const from = oldName.trim();
    const to = newName.trim();
    if (!from || !to) {
      return { ok: false, error: '名稱不可為空。', updatedRefsCount: 0 };
    }
    if (from === to) {
      return { ok: false, error: '新名稱與原名稱相同。', updatedRefsCount: 0 };
    }

    const existsInTarget =
      kind === 'machine' ? this.machines.some(m => m.name === to)
        : kind === 'item' ? this.items.some(it => it.name === to)
          : this.intermediate.some(ir => ir.name === to);
    if (existsInTarget) {
      return { ok: false, error: `已存在相同名稱「${to}」，無法改名。`, updatedRefsCount: 0 };
    }

    const next = renameEntityCascade(kind, from, to, {
      machines: this.machines,
      items: this.items,
      intermediate: this.intermediate,
      recipes: this.recipes,
    });

    const writeRes = this.safeWriteStorage([
      [STORAGE_KEYS.MACHINES, JSON.stringify(next.machines)],
      [STORAGE_KEYS.ITEMS, JSON.stringify(next.items)],
      [STORAGE_KEYS.INTERMEDIATE, JSON.stringify(next.intermediate)],
      [STORAGE_KEYS.RECIPES, JSON.stringify(next.recipes)],
      [STORAGE_KEYS.BASE_DATA_HASH, BUNDLED_DATA_HASH],
    ]);
    if (!writeRes.ok) {
      return { ...writeRes, updatedRefsCount: 0 };
    }

    this.machines = next.machines;
    this.items = next.items;
    this.intermediate = next.intermediate;
    this.recipes = next.recipes;
    this.commitState();

    const diskSaved = await this.tryLocalDiskSave({
      machines: this.machines,
      items: this.items,
      intermediateRecipes: this.intermediate,
      recipes: this.recipes,
    });

    return { ok: true, diskSaved, updatedRefsCount: next.updatedRefsCount };
  }
}

export const dataService = new DataService();
