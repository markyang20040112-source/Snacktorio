import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  COLLABORATOR_AGREEMENTS,
  COLLABORATOR_ROLES,
  formatCollaboratorEmail,
  formatIssueMarkdown,
  validateCollaboratorApplication,
  validateIssueSubmission,
} from '../src/core/communitySchemas';
import {
  applyDataProposalPatch,
  buildDataProposalPatch,
  DatasetBundle,
  evaluateProposalPolicy,
} from '../src/core/dataProposal';
import { verifySecretDoorPassword } from '../src/services/onboardingStore';
import type { IntermediateRecipe, Item, Machine, Recipe } from '../src/types';

const dataDir = join(import.meta.dirname, '..', 'src', 'data');
const loadJson = <T>(name: string): T => JSON.parse(readFileSync(join(dataDir, name), 'utf8'));

const baseDataset: DatasetBundle = {
  machines: loadJson<Machine[]>('machines.json'),
  items: loadJson<Item[]>('items.json'),
  intermediateRecipes: loadJson<IntermediateRecipe[]>('intermediateRecipes.json'),
  recipes: loadJson<Recipe[]>('recipes.json'),
};

const baseline = JSON.parse(
  readFileSync(join(import.meta.dirname, '..', 'scripts', 'check', 'baseline.json'), 'utf8')
) as { placeholders: string[]; reviewedSimilarNames: string[] };

describe('Issue 回報規範驗證與格式化', () => {
  it('正常 Bug 回報（含 Google Drive 連結與診斷）可通過並正確格式化', () => {
    const input = {
      category: 'bug' as const,
      title: '沙盒連線在特定視窗縮放比例下無法點擊端口',
      module: '自由沙盒',
      reproSteps: '1. 開啟自由沙盒並放入兩台設備\n2. 縮小畫布至 60%\n3. 嘗試從輸出端口拉線',
      expectedResult: '應該可以順利拉出連線預覽',
      actualResult: '點擊端口無任何反應',
      mediaLinks: 'https://drive.google.com/file/d/example123/view?usp=sharing',
      includeDiagnostics: true,
      diagnosticsSummary: 'Viewport: 1280x720',
      reporterName: '測試玩家A',
    };
    const res = validateIssueSubmission(input);
    assert.equal(res.ok, true);
    assert.equal(res.parsedMediaLinks.length, 1);

    const md = formatIssueMarkdown(input);
    assert.ok(md.title.startsWith('[Bug] '));
    assert.deepEqual(md.labels, ['bug', 'user-report']);
    assert.ok(md.body.includes('https://drive.google.com/file/d/example123/view?usp=sharing'));
    assert.ok(md.body.includes('附帶環境診斷資訊'));
  });

  it('優化建議與想法點子符合字數規範時可通過', () => {
    const enh = validateIssueSubmission({
      category: 'enhancement',
      title: '希望資料工作台搜尋框可支援 Enter 快速跳轉',
      module: '資料工作台',
      painPoint: '目前搜尋食材時滑鼠移動距離較長，連續編輯多筆資料會稍微花時間。',
      proposedSolution: '在搜尋欄按下 Enter 後自動聚焦第一筆符合項目的編輯按鈕。',
    });
    assert.equal(enh.ok, true);

    const idea = validateIssueSubmission({
      category: 'idea',
      title: '新增全廠藍圖能耗與空間佔比總覽卡片',
      module: '產線計算機',
      ideaScenario: '當我同時並聯四道料理時，希望能一鍵匯出各模組佔地面積與所需電力比較表。',
      priority: 'high',
    });
    assert.equal(idea.ok, true);
  });

  it('攔截敷衍標題、字數不足與非 https 連結', () => {
    const res = validateIssueSubmission({
      category: 'bug',
      title: '測試',
      module: '自由沙盒',
      reproSteps: '壞掉了',
      expectedResult: '正常',
      actualResult: '錯',
      mediaLinks: 'http://insecure.example.com/pic.png',
    });
    assert.equal(res.ok, false);
    assert.ok(res.fieldErrors.title);
    assert.ok(res.fieldErrors.reproSteps);
    assert.ok(res.fieldErrors.expectedResult);
    assert.ok(res.fieldErrors.actualResult);
    assert.ok(res.fieldErrors.mediaLinks);
  });
});

describe('協作者 Email 申請規範與安全性', () => {
  const validApp = {
    applicantName: '熱心玩家小麥',
    githubUsername: '@snack-tester-01',
    email: 'tester@example.com',
    roles: [COLLABORATOR_ROLES[0], COLLABORATOR_ROLES[3]],
    introduction: '我已遊玩本遊戲超過 120 小時，熟悉各島嶼配方與產線計算邏輯，也有基礎 TypeScript 經驗。',
    availabilityAndFocus: '每週約可投入 3 小時協助校對更新後的配方數據與測試。',
    agreements: COLLABORATOR_AGREEMENTS.map(() => true),
  };

  it('符合規範之申請通過驗證並正確跳脫 HTML', () => {
    const res = validateCollaboratorApplication(validApp);
    assert.equal(res.ok, true);

    const formatted = formatCollaboratorEmail({
      ...validApp,
      introduction: `${validApp.introduction} <script>alert(1)</script>`,
    });
    assert.equal(formatted.subject, '[Snacktorio 協作者申請] 熱心玩家小麥 (@snack-tester-01)');
    assert.ok(!formatted.html.includes('<script>'));
    assert.ok(formatted.html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
  });

  it('攔截不合法 GitHub 帳號、Email 與未全勾切結條款', () => {
    const bad = validateCollaboratorApplication({
      ...validApp,
      githubUsername: 'invalid user!',
      email: 'not-an-email',
      agreements: [true, false, true],
    });
    assert.equal(bad.ok, false);
    assert.ok(bad.fieldErrors.githubUsername);
    assert.ok(bad.fieldErrors.email);
    assert.ok(bad.fieldErrors.agreements);
  });
});

describe('資料提案差異提取、高自動化政策與安全門禁', () => {
  it('1–10 筆純新增／修改且通過 dataLint 時判定為 auto-merge', () => {
    const newItem: Item = {
      island: '測試群島',
      name: '測試用全新原生食材甲',
      source: baseDataset.machines[0].name,
      isPerishable: false,
      spoilTime: null,
      spoilProduct: null,
      attributes: [],
      notes: '自動化測試用',
    };
    const local: DatasetBundle = {
      ...baseDataset,
      items: [...baseDataset.items, newItem],
    };

    const patch = buildDataProposalPatch(local, baseDataset, {
      submitter: '測試貢獻者',
      summary: '新增一筆測試用原生食材',
    });
    assert.equal(patch.stats.totalChanges, 1);
    assert.equal(patch.stats.addedCount, 1);

    const evalRes = evaluateProposalPolicy(patch, baseDataset, {
      placeholders: baseline.placeholders,
      reviewedSimilarNames: baseline.reviewedSimilarNames,
    });
    assert.equal(evalRes.decision, 'auto-merge');

    const merged = applyDataProposalPatch(baseDataset, patch);
    assert.equal(merged.items.length, baseDataset.items.length + 1);
    assert.ok(merged.items.some(i => i.name === '測試用全新原生食材甲'));
  });

  it('包含刪除操作時自動轉為 needs-review', () => {
    const local: DatasetBundle = {
      ...baseDataset,
      items: baseDataset.items.slice(0, -1),
    };
    const patch = buildDataProposalPatch(local, baseDataset, { summary: '移除末筆測試' });
    const evalRes = evaluateProposalPolicy(patch, baseDataset, {
      placeholders: baseline.placeholders,
      reviewedSimilarNames: baseline.reviewedSimilarNames,
    });
    assert.equal(evalRes.decision, 'needs-review');
    assert.equal(patch.stats.deletedCount, 1);
  });

  it('超過 10 筆（包含超過 100 筆大更新）皆歸為 needs-review，絕不 blocked', () => {
    const bulkItems: Item[] = Array.from({ length: 105 }, (_, idx) => ({
      island: '測試群島',
      name: `大改版擴充食材_${String(idx + 1).padStart(3, '0')}`,
      source: null,
      isPerishable: false,
      spoilTime: null,
      spoilProduct: null,
      attributes: [],
      notes: null,
    }));
    const local: DatasetBundle = {
      ...baseDataset,
      items: [...baseDataset.items, ...bulkItems],
    };
    const patch = buildDataProposalPatch(local, baseDataset, { summary: '新增整批 105 筆測試食材' });
    const evalRes = evaluateProposalPolicy(patch, baseDataset, {
      placeholders: baseline.placeholders,
      reviewedSimilarNames: baseline.reviewedSimilarNames,
    });
    assert.equal(evalRes.decision, 'needs-review');
    assert.equal(patch.stats.totalChanges, 105);
  });

  it('自訂 base64 圖片抽離為 customIcons 並轉 needs-review；終端料理嚴禁附圖', () => {
    const newItem: Item = {
      island: '測試群島',
      name: '帶圖示測試食材',
      source: null,
      isPerishable: false,
      spoilTime: null,
      spoilProduct: null,
      attributes: [],
      notes: null,
      icon: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    };
    const newRecipe: Recipe = {
      island: '測試群島',
      name: '帶圖示會被忽略的測試料理',
      machine: baseDataset.machines[0].name,
      fluidType: null,
      fluidRate: 0,
      inputs: [{ name: baseDataset.items[0].name, count: 1 }],
      cycleTime: 5,
      outputCount: 1,
      notes: null,
      icon: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    };
    const local: DatasetBundle = {
      ...baseDataset,
      items: [...baseDataset.items, newItem],
      recipes: [...baseDataset.recipes, newRecipe],
    };

    const patch = buildDataProposalPatch(local, baseDataset, { summary: '附圖測試' });
    assert.equal(patch.customIcons.length, 1);
    assert.equal(patch.customIcons[0].name, '帶圖示測試食材');
    assert.equal(patch.tables.items.added[0].icon, undefined);
    assert.equal(patch.tables.recipes.added[0].icon, undefined);

    const evalRes = evaluateProposalPolicy(patch, baseDataset, {
      placeholders: baseline.placeholders,
      reviewedSimilarNames: baseline.reviewedSimilarNames,
    });
    assert.equal(evalRes.decision, 'needs-review');
  });

  it('無任何異動或出現名稱重複時判定為 blocked', () => {
    const emptyPatch = buildDataProposalPatch(baseDataset, baseDataset);
    const emptyEval = evaluateProposalPolicy(emptyPatch, baseDataset);
    assert.equal(emptyEval.decision, 'blocked');

    const dupItem = { ...baseDataset.items[0] };
    const dupLocal: DatasetBundle = {
      ...baseDataset,
      items: [...baseDataset.items, dupItem],
    };
    const dupPatch = buildDataProposalPatch(dupLocal, baseDataset, { summary: '重複測試' });
    const dupEval = evaluateProposalPolicy(dupPatch, baseDataset, {
      placeholders: baseline.placeholders,
      reviewedSimilarNames: baseline.reviewedSimilarNames,
    });
    assert.equal(dupEval.decision, 'blocked');
  });

  it('引用不存在食材時轉為 needs-review', () => {
    const badRecipe: Recipe = {
      island: '測試群島',
      name: '引用不存在原料的測試料理',
      machine: baseDataset.machines[0].name,
      fluidType: null,
      fluidRate: 0,
      inputs: [{ name: '完全不存在的神秘材料XYZ', count: 1 }],
      cycleTime: 5,
      outputCount: 1,
      notes: null,
    };
    const local: DatasetBundle = {
      ...baseDataset,
      recipes: [...baseDataset.recipes, badRecipe],
    };
    const patch = buildDataProposalPatch(local, baseDataset, { summary: '引用缺漏測試' });
    const evalRes = evaluateProposalPolicy(patch, baseDataset, {
      placeholders: baseline.placeholders,
      reviewedSimilarNames: baseline.reviewedSimilarNames,
    });
    assert.equal(evalRes.decision, 'needs-review');
    assert.ok(evalRes.lintWarnings.length > 0);
  });

  it('同名多做法中間配方可依複合鍵獨立修改且不誤覆蓋其他做法', () => {
    // 找出既有含 variant 的同名多做法群組進行實測
    const multiVariant = baseDataset.intermediateRecipes.find(r => Boolean(r.variant));
    assert.ok(multiVariant, '資料庫中應存在具 variant 的同名多做法中間配方');
    const siblings = baseDataset.intermediateRecipes.filter(r => r.name === multiVariant.name);
    assert.ok(siblings.length >= 2);

    const modifiedList = baseDataset.intermediateRecipes.map(r =>
      r === multiVariant ? { ...r, notes: '測試修改單一變體備註' } : r
    );
    const patch = buildDataProposalPatch(
      { ...baseDataset, intermediateRecipes: modifiedList },
      baseDataset,
      { summary: '僅微調單一變體備註' }
    );
    assert.equal(patch.stats.updatedCount, 1);
    const merged = applyDataProposalPatch(baseDataset, patch);
    const mergedSiblings = merged.intermediateRecipes.filter(r => r.name === multiVariant.name);
    assert.equal(mergedSiblings.length, siblings.length);
  });

  it('神祕後門密碼驗證僅接受正確密碼 Snacktorio', () => {
    assert.equal(verifySecretDoorPassword('Snacktorio'), true);
    assert.equal(verifySecretDoorPassword('snacktorio'), false);
    assert.equal(verifySecretDoorPassword('wrong-pass'), false);
    assert.equal(verifySecretDoorPassword(''), false);
  });
});
