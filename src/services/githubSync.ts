import { SyncConfig } from '../types';
import { dataService, STORAGE_KEYS } from './dataService';
import { stripRegenerableBlueprints } from './builtInBlueprints';

export interface SyncOptions {
  force?: boolean;
}

export interface GitHubSyncResult {
  success: boolean;
  message: string;
  conflict?: boolean;
  conflictedFiles?: string[];
}

interface TreeEntry {
  path?: string;
  type?: string;
  sha?: string;
}

/**
 * 比對遠端倉庫檔案的 blob SHA 與上次同步時記錄的基準 SHA：
 * 若兩者皆存在且不一致，表示遠端自上次同步後已被其他人或 AI 修改，繼續推送可能造成盲目覆蓋。
 */
export function detectRemoteShaConflicts(
  remoteShas: Record<string, string>,
  knownShas: Record<string, string> | null | undefined,
  localBlobShas?: Record<string, string>
): string[] {
  if (!knownShas) return [];
  const conflicts: string[] = [];
  for (const [path, remoteSha] of Object.entries(remoteShas)) {
    const knownSha = knownShas[path];
    if (!knownSha || !remoteSha) continue;
    if (remoteSha !== knownSha && (!localBlobShas?.[path] || remoteSha !== localBlobShas[path])) {
      conflicts.push(path);
    }
  }
  return conflicts.sort((a, b) => a.localeCompare(b, 'zh-Hant'));
}

function readKnownRemoteShas(scopeKey: string): Record<string, string> | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(STORAGE_KEYS.REMOTE_BLOB_SHAS);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, Record<string, string>>;
    return map?.[scopeKey] || null;
  } catch {
    return null;
  }
}

function writeKnownRemoteShas(scopeKey: string, shas: Record<string, string>) {
  try {
    if (typeof localStorage === 'undefined') return;
    const raw = localStorage.getItem(STORAGE_KEYS.REMOTE_BLOB_SHAS);
    const map: Record<string, Record<string, string>> = raw ? JSON.parse(raw) : {};
    map[scopeKey] = shas;
    localStorage.setItem(STORAGE_KEYS.REMOTE_BLOB_SHAS, JSON.stringify(map));
  } catch {
    // 忽略本機寫入失敗，不影響已成功推送的結果
  }
}

function extractTargetShas(treeEntries: TreeEntry[] | undefined, targetPaths: Set<string>): Record<string, string> {
  const result: Record<string, string> = {};
  for (const entry of treeEntries || []) {
    if (entry.type === 'blob' && entry.path && entry.sha && targetPaths.has(entry.path)) {
      result[entry.path] = entry.sha;
    }
  }
  return result;
}

/**
 * 將核心資料庫（5 份 + 沙盒藍圖庫）以「單一原子 Commit」推送至 GitHub（Git Data API：ref → tree → commit → 更新 ref）。
 * 推送前先比對遠端 `src/data/*.json` blob SHA，偵測他人／AI 先行推送之修改，防止後寫盲目覆蓋。
 */
export async function syncDataToGitHub(
  config: SyncConfig,
  commitMessage: string = 'feat(data): update Snacktorio game databases from web workbench',
  options?: SyncOptions
): Promise<GitHubSyncResult> {
  const { githubToken, repoOwner, repoName, branch = 'main' } = config;
  if (!githubToken || !repoOwner || !repoName) {
    return { success: false, message: '請先在設定中填寫 GitHub Token、使用者名稱與倉庫名稱。' };
  }

  // 本機無藍圖紀錄（從未開啟沙盒/新裝置）時不推送 sandboxBlueprints.json，避免以 [] 覆蓋倉庫內的藍圖
  // 官方料理藍圖於執行期由資料庫生成，僅推送「自訂或使用者修改過」的專案
  let blueprintsContent: string | null = null;
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem('snacktorio_sandbox_blueprints_v1') : null;
    if (raw) {
      blueprintsContent = JSON.stringify(stripRegenerableBlueprints(JSON.parse(raw)), null, 2);
    }
  } catch {}

  const filesToCommit = [
    { path: 'src/data/machines.json', content: JSON.stringify(dataService.getMachines(), null, 2) },
    { path: 'src/data/items.json', content: JSON.stringify(dataService.getItems(), null, 2) },
    { path: 'src/data/intermediateRecipes.json', content: JSON.stringify(dataService.getIntermediateRecipes(), null, 2) },
    { path: 'src/data/recipes.json', content: JSON.stringify(dataService.getRecipes(), null, 2) },
    { path: 'src/data/calculatorDb.json', content: JSON.stringify(dataService.getCalculatorDb(), null, 2) },
    ...(blueprintsContent !== null ? [{ path: 'src/data/sandboxBlueprints.json', content: blueprintsContent }] : []),
  ];
  const trackedPaths = new Set(filesToCommit.map(f => f.path));
  const scopeKey = `${repoOwner}/${repoName}#${branch}`;

  const api = `https://api.github.com/repos/${repoOwner}/${repoName}/git`;
  const request = async (path: string, method: string = 'GET', body?: unknown) => {
    const res = await fetch(`${api}${path}`, {
      method,
      headers: {
        'Authorization': `Bearer ${githubToken}`,
        'Accept': 'application/vnd.github.v3+json',
        ...(body ? { 'Content-Type': 'application/json' } : {})
      },
      body: body ? JSON.stringify(body) : undefined
    });
    if (!res.ok) {
      const errorData = await res.json().catch(() => ({}));
      throw new Error(`${method} ${path} 失敗: ${errorData.message || res.statusText}`);
    }
    return res.json();
  };

  try {
    // 1. 目前分支最新 commit 與其 tree
    const ref = await request(`/ref/heads/${branch}`);
    const parentSha: string = ref.object.sha;
    const parentCommit = await request(`/commits/${parentSha}`);

    // 1.5 比對遠端 blob SHA，防止多人／多裝置／AI 先行更新後被盲目覆蓋
    const parentTreeRes = await request(`/trees/${parentCommit.tree.sha}?recursive=1`);
    const remoteShas = extractTargetShas(parentTreeRes?.tree, trackedPaths);
    if (!options?.force) {
      const knownShas = readKnownRemoteShas(scopeKey);
      const conflictedFiles = detectRemoteShaConflicts(remoteShas, knownShas);
      if (conflictedFiles.length > 0) {
        return {
          success: false,
          conflict: true,
          conflictedFiles,
          message: `⚠️ 偵測到 GitHub 遠端 ${conflictedFiles.length} 個檔案已有更新版本（可能由其他裝置或開發流程推送），為避免盲目覆蓋已中止同步。`,
        };
      }
    }

    // 2. 以 base_tree 疊加待推送檔案建立新 tree（content 直接帶 UTF-8 字串）
    const tree = await request('/trees', 'POST', {
      base_tree: parentCommit.tree.sha,
      tree: filesToCommit.map(f => ({ path: f.path, mode: '100644', type: 'blob', content: f.content }))
    });
    if (tree.sha === parentCommit.tree.sha) {
      writeKnownRemoteShas(scopeKey, remoteShas);
      return { success: true, message: '✅ 資料庫與 GitHub 上的版本完全相同，無需同步。' };
    }

    // 3. 建立單一 commit 並快轉分支
    const commit = await request('/commits', 'POST', {
      message: `${commitMessage}\n\n${filesToCommit.map(f => `- ${f.path}`).join('\n')}`,
      tree: tree.sha,
      parents: [parentSha]
    });
    await request(`/refs/heads/${branch}`, 'PATCH', { sha: commit.sha });

    const newTreeRes = await request(`/trees/${tree.sha}?recursive=1`);
    writeKnownRemoteShas(scopeKey, extractTargetShas(newTreeRes?.tree, trackedPaths));

    return { success: true, message: '🎉 所有資料已成功一鍵同步並 Commit 至 GitHub！' };
  } catch (err: any) {
    return { success: false, message: `同步失敗: ${err.message}` };
  }
}
