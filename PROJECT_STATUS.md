# 專案開發進度與架構記憶 (Project Status & Architecture Memory)

> **提示**：本檔案由 AI Agent 與開發者共同維護，作為跨電腦切換與對話重啟時的即時記憶核心。
> 本檔僅保留「現況摘要 + 有效規則 + 近期決策」；**完整歷史決策逐字紀錄已移至 [`docs/CHANGELOG.md`](docs/CHANGELOG.md)**。

---

## 1. 專案基本資訊 (Overview)
* **專案名稱**：《異食工廠》(Snacktorio) 產線平衡計算與資料管理系統
* **核心理念**：基於遊戲《異食工廠》建立全製程產線平衡推導、連續流體與即時電網配置、以及純文字資料驅動的 Web 應用與工作台。
* **建立日期**：2026-09-29
* **GitHub**：`markyang20040112-source/Snacktorio`（分支 `main`；Push 後由 `.github/workflows/deploy.yml` 自動部署至 GitHub Pages）

---

## 2. 技術棧與資料庫 (Tech Stack & Data)
* **Web 應用**：React 19 + Vite 6 + TypeScript + Tailwind CSS + Lucide Icons
  - ★ 自由沙盒模擬器：無限畫布節點連線、欠壓週期稀釋、無中生有測試、即時電網/流體儀表板。
  - 產線計算機：單料理動態推導、整數比、泵機階梯、發電熔爐閉環、生化隔離警示。
  - 多料理並聯規劃：任意道菜單並聯，跨料理共通設備去重合併。
  - 全能資料工作台：機器、食材生化、中間配方、終端食譜視覺化 CRUD；一般用戶變更差異偵測與一鍵提案（高自動化合併/PR 審核）；頁尾「神祕後門」（密碼 `Snacktorio`）保留維護者 GitHub PAT 一鍵同步。
  - 社群回饋與新手導覽：頂部三小框（問題回報／資料更新／協作者申請）、首次造訪 5 步聚光燈導覽 (`OnboardingTour`) 與免登入 Cloudflare Worker 中繼管線。
* **純文字資料庫（單一事實來源，`src/data/`）**：

  | 檔案 | 內容 | 筆數 |
  |---|---|---|
  | `machines.json` | 機器設備 | 20 |
  | `items.json` | 食材與生化屬性（含 `糊糊`） | 165 |
  | `intermediateRecipes.json` | 中間配方 | 68 |
  | `recipes.json` | 終端料理食譜 | 42 |
  | `itemIcons.json` | 圖標對照（不含終端菜餚） | 151 |
  | `sandboxBlueprints.json` | 沙盒自訂 / 修改專案（官方料理藍圖改為執行期自動生成，不存檔） | 0 |

* **執行環境**：純 Node.js 22+ 與 TypeScript（已完全移除舊 Python 腳本與 `.venv`）。

---

## 3. 程式架構地圖 (Architecture Map)
> 完整四層架構、單向依賴規則與各檔案職責見 [`docs/00_ARCHITECTURE_MAP.md`](docs/00_ARCHITECTURE_MAP.md)。

| 路徑 | 職責 |
|---|---|
| `src/core/solver/` | 核心解算引擎：統一配方樹 (`recipeTree.ts`)、流體平分拆線 (`fluidSplit.ts`)、工序識別 (`processIdentity.ts`)、產率與過剩 (`capacity.ts`)、拓撲 (`topology.ts`)、流體 (`fluidBom.ts`)、生化規則表 (`biochemicalRules.ts`)、副產物折抵 (`byproductMatching.ts`)、基建閉環 (`plantInfrastructure.ts`) |
| `src/core/sandbox/` | 沙盒純領域引擎：物理模擬 (`sandboxPhysics.ts`、`sandboxDevicePhysics.ts`)、走線 (`sandboxRouting.ts`)、節點工廠 (`sandboxNodeUtils.ts`)、動態藍圖 (`dishBlueprintGenerator.ts` 等) 與數位雙生閉環審計 (`digitalTwinAudit.ts`) |
| `src/core/catalog.ts` | 物品分類、流體判定、原料來源機台、中和配餐 (`findRemedyRecipe`)、機台規格 (`machineSpec`) 與祖源防死鎖 |
| `src/core/dataLint.ts` & `src/core/math.ts` & `src/core/dataHash.ts` | 純資料完整性與錯字檢查、分數與 GCD 數學工具、資料集雜湊與版本衝突比對 |
| `src/core/dataNormalize.ts` & `src/core/sourceOptions.ts` | 舊版空值／陣列正規化 (`null` / `string[]`)、多做法替代配方與雙來源熟成自動偵測 |
| `src/core/parallelPlanner.ts` | 多料理並聯純運算層 (`runParallelPlan`、`consolidatePlan`) |
| `src/services/` | `subscribe` 訂閱制單一資料源＋版本衝突與 Lint 把關 (`dataService.ts`、`useAppData.ts`)、Token 安全設定 (`syncConfigStore.ts`)、GitHub API 原子同步與遠端 SHA 防覆蓋 (`githubSync.ts`)、社群免登入中繼與新手導覽狀態 (`communityRelay.ts`、`onboardingStore.ts`)、官方藍圖生成 (`builtInBlueprints.ts`)、沙盒 `v2` 原子存檔 (`sandboxStorage.ts`、`sandboxBlueprintService.ts`) |
| `src/components/ParallelPlanner/` | 產線平衡計算機 UI（`ParallelPlanner` + `FluidStation` / `PowerStation` / `ProcessTable` / `KpiSummary`） |
| `src/components/Sandbox/` | `SandboxSimulator`（拆出 `sandboxNodeFactory`、`sandboxConnectionRules`、`useSandboxClipboard`、`useSandboxViewport`）、`DigitalTwinModal`、`SandboxPlannerTab`、`SandboxNode` 等純介面元件 |
| `src/components/DataManager/` | 資料工作台各管理分頁（拆出 `machineFormConfig`、`EntityModal`、`InputRowsEditor`）、資料提案彈窗 (`DataProposalModal`) 與神祕後門同步設定 (`SyncSettings`) |
| `src/components/Community/` & `Onboarding/` | 問題回報／資料更新／協作者申請中心 (`CommunityHub`) 與首次造訪 5 步聚光燈導覽 (`OnboardingTour`) |
| `tests/invariants.test.ts` | 核心物理與資料不變量單元測試（`npm test`） |
| `scripts/regression/` & `scripts/check/` | 黃金快照回歸測試（solver 1,008 + sandbox 378）與品質閘門 `npm run check`（含防擴張棘輪與本機 `dataHash` 嚴格檢查） |
| `docs/` | 兩層精實知識庫（`00` 架構地圖、`01` 物理、`02` Schema 與資料流、`03` 登錄 SOP、`04` 診斷手冊、`OVERHAUL_PLAN`、`CHANGELOG`） |

---

## 4. 有效規則與物理不變量 (Active Rules & Invariants)
> 以下為目前程式實際遵守之規則精華；細節與演進脈絡請查 `docs/01~03` 與 `docs/CHANGELOG.md`。

1. **自動廚師機**：最多 4 種固體（1:1:1:1）+ 1 種持續液體（1.0 fl/s）；產率 `0.2 × outputCount` 份/秒；出餐快捷鍵 12 / 24 / 36 份/分。
2. **流體泵機階梯**：超頻門檻「全廠有虛空產線 > 2 fl/s、無虛空 > 6 fl/s」；二級超頻虛空泵淨 7 fl/s（毛 8 − 汙泥自耗 1）、一級常規 2 fl/s；供液節點 $K = N_{1.0} + \lceil N_{0.5}/2 \rceil$，泵機需量 $\max(\text{BOM}, K)$。
3. **電網**：發電熔爐:採煤機 = 2:1（每台熔爐淨 3.5 FV/s）；二級超頻 2:1:1 模組（含供汙泥操縱機，淨 14 FV/s / 每 2 熔爐）。
4. **注入機原位轉化**：全廠單一環境池（每廠 1 台），抽取泵機依流體種類合併；不計入外採水/油管線。
5. **攪拌機**：額定 1.0 fl/s，1:1 獨立專線直供；不同流率嚴禁混管。
6. **熾熱配餐**：僅當終端料理本身含熾熱屬性時自動配對【胃復慘】（並聯時多道熾熱料理速率自動加總）。
7. **生化警示**：完全由 `items.json` 屬性驅動；「遇熱凝固」僅在產線存在熾熱物品時顯示；生熟物料嚴格隔離。
8. **底料供給策略**：專屬直供 / 智慧循環（祖源防護 + Round-Robin 個連一個配對）。
9. **圖示**：終端菜餚不建立圖示，一律以自動廚師機圖示或精簡徽章呈現。
10. **沙盒物理**：欠壓週期稀釋（週期等比拉長，不重複懲罰）、汙泥連線即超頻（供泥不足等比降載 sludgeSat = sludgeRate / 0.20）、注入機→抽取泵機原位規則、虛空汙泥空載凝結免底料、停機設備零產出強約束、四階段 DAG 拓撲結算。
11. **資料權威性（單一事實來源）**：全系統計算機、並聯規劃與沙盒一律由 4 份核心 JSON（`recipes.json`、`intermediateRecipes.json`、`items.json`、`machines.json`）透過 `buildUnifiedRecipeTree` 即時推導（`calculatorDb.json` 已於 Phase 6B 正式退役移除）。
12. **浮點精度**：1/3、1/6、1/11、2/11 等循環小數以精準浮點 + GCD 處理。
13. **物品分類一律資料驅動（`src/core/catalog.ts`，嚴禁 AI 推測或寫死名單）**：流體 = 水/油/虛空 + 被任何食譜引用為 `fluidType` 者；原料機台 = `items.json` 的 `source`；可發酵 = `isPerishable` 且有 `spoilProduct`；中和配餐 = `findRemedyRecipe`。分類有誤時請修正資料，而非改程式。
14. **官方料理藍圖執行期生成**：不存檔於 `sandboxBlueprints.json`（該檔只存自訂/修改專案）；資料庫變動時自動重建；GitHub 同步只推送與自動生成版本不同的藍圖。

---

## 5. 開發與交接流程 (Dev Workflow)
* **環境**：Node.js 22（建議）→ `npm install` → `npm run dev`（開發）/ `npm run build`（建置）。
* **品質閘門（提交前必跑）**：`npm run check` = `tsc` + 資料 lint + 程式守門（硬編碼物品名 / 單檔 800 行上限）+ 回歸指紋（solver 1008 + 沙盒 378 案例）。`npm install` 會自動安裝 pre-commit hook；GitHub Actions 未通過則不部署。規則與失敗處理見 `AGENTS.md` 第 6 節。
* **刻意改變計算結果**（新食譜、公式調整）：`npm run baseline` → commit 訊息寫 `BASELINE: 原因`（CI 檢查）。網頁工作台同步資料後，下一次開發先單獨跑一次 baseline。
* **逐欄比對差異**（除錯用）：`npx tsx scripts/regression/snapshot.ts before.json` → 修改 → `after.json` → `node scripts/regression/compare.mjs before.json after.json`（沙盒用 `sandboxSnapshot.ts`）。React 介面不在快照範圍，需以 `npm run build` + 實機操作確認。
* **跨裝置轉移**：`git clone` / `git pull` → `npm install` → `npm run dev`。
  > ⚠️ 只存在瀏覽器 localStorage 的編輯不會跟著 Git 走，須先在工作台「GitHub 同步」推上去，或匯出 JSON 後提交。

---

## 6. 開發進度 (Roadmap)
- [x] Markdown 知識庫（`docs/`）、Excel/Word 全面退役，100% 純文字 JSON 驅動
- [x] React + Vite Web 應用：產線計算機、多料理並聯規劃、資料工作台、★ 自由沙盒模擬器
- [x] GitHub API 雲端同步與 GitHub Pages 自動部署
- [x] 程式瘦身重構（並聯規劃拆分、基建結算單一化、黃金快照回歸測試）
- [x] 沙盒 `isFluidItem` 名稱後綴推測改為資料庫驅動判定（13 種真實流體白名單、156 項物品校準）
- [x] 沙盒程式瘦身重構第二輪（SandboxSimulator 2419 → 1435 行、沙盒 378 案例回歸快照）
- [x] C 組：官方藍圖執行期生成（打包 1406 → 727 KB）、物品分類全面資料驅動、移除覆寫使用者資料之遷移碼、合併重複按鈕
- [x] 品質閘門：`npm run check` + pre-commit hook + GitHub Actions 部署前檢查（讓任何 AI 的修改自動受檢）
- [x] ★ 沙盒正交圓角走線 (零切穿方塊)、懸停發光流向動畫與 500ms 延遲焦點過濾實裝
- [x] ★ 產線計算機與沙盒模擬器邏輯全面統一、副產物拓撲直連、全廠 42 道食譜 100% 稼動率滿載與自癒機台清零達成
- [x] ★ D 組：沙盒與計算機基建（泵機台數、總耗電、發電熔爐 2:1:1、哥布林數）42 道料理 100% 對齊、全機台數值由 `machines.json` 驅動、數位雙生第一關三項基建對帳實裝
- [x] ★ E 組：沙盒動態產線規劃生成器 (buildPlantBlueprint + SandboxPlannerTab)、非整數倍廚師機稼動率物理對齊、專案庫純自建重構 (移除 42 道預設專案)、即時物理監控面板收合
- [x] 【冰塊 → 糊糊】補登錄 `糊糊` 至 `items.json`、`itemIcons.json` 與 `public/icons/糊糊.png`（全庫品質檢查歸零警告）
- [x] Phase 6A：核心 JSON 空值統一 `null`、`items.attributes` 轉陣列、`machines.json` 結構化產率開放網頁修改、多來源指定與即時切換 UI
- [x] Phase 6B：統一配方樹引擎（熟成鏈 + 流體平分拆線）全線接管，徹底退役 `calculatorDb.json` 並消除 `src/core/solver/` 全數 76 處硬編碼名稱（42/42 數位雙生通過）
- [x] 社群回饋三通道、一般用戶資料高自動化更新（`community-data-update.yml` + Cloudflare Worker `worker/`）、神祕後門密碼門禁與首次造訪 5 步導覽實裝

---

## 7. 近期決策摘要 (Recent Decisions)
> 完整原文見 [`docs/CHANGELOG.md`](docs/CHANGELOG.md)。新紀錄請先追加詳細內容至 CHANGELOG 頂端，再於此更新摘要（保留最近約 10 筆）。

* **2026-12-11｜社群回饋三通道、一般用戶資料高自動化更新、神祕後門與初次使用者導覽系統實裝**：頂部移除 `GitHub 同步` 改為同大框三小框（`問題回報`／`資料更新`／`協作者申請`），原 PAT 同步更名「神祕後門」收納至頁尾右下角並設密碼 `Snacktorio`；實作 `communitySchemas.ts`、`dataProposal.ts`（1–10 筆純新增／修改無刪無新圖且過 `dataLint` 自動合併並部署，含刪除／>10 筆不限上限／附圖／警示自動建審核 PR）、`OnboardingTour.tsx` 5 步聚光燈導覽、`.github/ISSUE_TEMPLATE/`、`scripts/community/applyDataProposal.ts`、`community-data-update.yml` 與獨立 `worker/`（Cloudflare Worker 免登入中繼與私密 Email 申請）；45/45 單元測試、`npm run check`（1,386 指紋 0 變更）與 `npm run build` 全過。詳細決策見 `docs/CHANGELOG.md` 與 `docs/COMMUNITY_AND_ONBOARDING_PLAN.md`。

* **2026-12-09｜專案整改 Phase 6B：統一單一配方樹引擎全線接管、退役 `calculatorDb.json` 與消除 76 處硬編碼名稱（42/42 數位雙生全過）**：經玩家核准修正 `蒜泥蛋醬` (`攪拌機`)、新增 `生義大利麵` 與 `麵糊` 雙版本並補齊克洛維娜 5 道 `sourceOverrides`；實作 `recipeTree.ts` (`buildUnifiedRecipeTree`)、`fluidSplit.ts` (`Q-Data-3` 流體平分拆專線 DP) 與顯式工序元數據（`outputItem` / `outputIsFluid` / `recipeVariant` / `explicitInputs`），移除 `processIdentity.ts` / `fluidBom.ts` / `recipeTree.ts` 共 76 處硬編碼名稱（`baseline.json` `hardcodedNames` 由 123 降至 47）；刪除 `src/data/calculatorDb.json` 與全系統 `calculatorDb` 殘留；32/32 單元測試、42/42 數位雙生、`npm run check`（0 警告）與 `npm run build` 全過。詳細決策見 `docs/CHANGELOG.md`。
* **2026-12-09｜專案整改 Phase 6A：`糊糊` 補登錄、核心 JSON 空值與屬性陣列統一、機台效率結構化開放網頁編輯、`Q-Data-1/2/3` 對齊與雙層來源切換**：補齊 `糊糊` 與像素圖示（全庫 **0 警告**）；清除 155 筆 `{name:"無",count:0}` 哨兵列、空值統一 `null`、`items.attributes` 轉 `string[]`（新增 `dataNormalize.ts` 相容舊暫存）；`machines.json` 補結構化產率與發電數值並接入計算機／沙盒與 `MachineManager`；`intermediateRecipes` 標記 `variant`、`recipes` 加入選填 `sourceOverrides`（`SourceOverridesEditor.tsx` ＋ `ParallelPlanner.tsx` 即時切換）；29/29 測試、1,386 指紋 0 變更、`npm run check` 與 `npm run build` 全過。詳細決策見 `docs/CHANGELOG.md`。
* **2026-12-09｜專案整改 Phase 5：沙盒流暢度與 Undo/Redo、`Toast`/錯誤邊界/`React.lazy` 拆分、`UI-OPT-1` 安全改名與 `UI-OPT-3` 並聯明細**：抽離 `sandboxGeometry.ts`、拖曳增量走線快取、`React.memo` ＋ 穩定 callback、移除節點 `transition-all`、新增 `useSandboxHistory`（`Ctrl+Z`/`Ctrl+Shift+Z`/`Delete`/`Esc`）；新增 `FeedbackProvider` 取代全站 26 處原生 `alert`/`confirm`，補齊 `<ErrorBoundary>` 與 `React.lazy` 分頁拆包；實作 `referenceGuard.ts` 一鍵安全改名與刪除引用提示（`UI-OPT-1`）及 `DishBreakdownPanel.tsx`（`UI-OPT-3`）與並聯狀態 `sessionStorage` 保留；1,386 指紋 0 變更、`npm run check` 與 `npm run build` 全過。詳細決策見 `docs/CHANGELOG.md`。
* **2026-12-09｜專案整改 Phase 4：連分數最簡比、`ceilEps` 容差、菱形依賴記憶化與 16 筆截斷小數還原（42/42 數位雙生全過）**：`math.ts` 改用連分數有理逼近（`1667:2000 ➔ 5:6`、`0.091 ➔ 1/11`、`0.133 ➔ 2/15`、`0.067 ➔ 1/15`）並實作 `ceilEps`/`gtEps`；`capacity.ts` 改用 `memo` + 獨立環檢測並移除錯寫後備產率；`calculatorDb.json` 依玩家確認還原 16 筆截斷分數（【殺戮芝士麵】24/48 份與【咒語餃子】60 份台數正確），`dataLint.ts` 啟用 ≥6 位小數守門；`npm test` 24/24、42/42 數位雙生與 `npm run check` 全過。詳細決策見 `docs/CHANGELOG.md`。
* **2026-12-09｜專案整改 Phase 3：資料訂閱制、跨版本衝突視窗 (`UI-OPT-2`)、遠端 SHA 防覆蓋與沙盒 `v2` 原子存檔**：新增 `core/dataHash.ts` 與 `services/useAppData.ts`，將 `dataService` 升級為 `useSyncExternalStore` 單一訂閱狀態並以 `BASE_DATA_HASH` 偵測雲端新版與本機草稿分歧（搭 `DataConflictModal` 三選一安全處理）；存檔／匯入接入 `core/dataLint` 與儲存錯誤回傳；`githubSync.ts` 加入遠端 blob SHA 衝突檢查；工作台加入 `calculatorDb` 覆寫提醒與一鍵切換即時食譜樹；新增 `sandboxStorage.ts` 單一 `v2` 原子存檔與斷線清理；單元測試、1,386 指紋（0 變更）與 `npm run build` 全過。詳細決策見 `docs/CHANGELOG.md` 與 `docs/OVERHAUL_PLAN.md`。
* **2026-12-09｜專案整改 Phase 2：純函式修復、安全性加固與工作台／沙盒互動 Bug 排除**：新增 `syncConfigStore.ts` 將 PAT 預設存於 `sessionStorage`、統一分支 `main`、加固 `vite.config.ts` 本地存檔端點、修復 `parallelPlanner.ts` 共享物件原地改寫與 `topology.ts` 純度、`IntermediateManager` 假切換鈕改唯讀判定徽章，並排除沙盒清空、框選／連線懸空、數位雙生重複體檢、圖示快取與表格鍵等多項互動陷阱；`npm run check`（14/14 單元測試 ＋ 1,386 指紋）與 `npm run build` 全過。詳細決策見 `docs/CHANGELOG.md` 與 `docs/OVERHAUL_PLAN.md`。
* **2026-12-08｜專案整改 Phase 0 + Phase 1：兩層 `.md` AI 地圖、品質閘門棘輪與單元測試、四層模組化拆檔（1,386 組指紋零變更）**：完成舊試算表手冊／廢棄腳本／16 張未用圖檔與本地暫存清除；新增 `src/core/` 四層單向依賴架構，將 `solver.ts`、`SandboxSimulator.tsx`、`IntermediateManager.tsx` 全面拆降至 800 行以下（`baseline.json` `lineCounts` 清零），合併 `RecipeSearchSelect` 至 `SearchableSelect`，新增 `tests/invariants.test.ts` 與 `src/core/dataLint.ts`，強化本機 `dataHash` 防跳過與 `--allow-grow` 棘輪。詳細決策見 `docs/CHANGELOG.md` 與 `docs/OVERHAUL_PLAN.md`。
* **2026-10-20｜並聯規劃注入機原料扣減、專線工序整併、多對一分流孤島修復與實裝孤島機台檢驗**：全廠環境池恆為 1 台注入機並扣除超額原料需求，修復並聯共用注入機原料機（如採收辣椒）重複生成而懸空；專線名稱動態規範化整併消除重複奶酪專線機台；修復 `partitionTargetsToSuppliers` 裝箱分流在多上游供單一下游時未分配目標造成懸空；`sandboxPhysics.ts` 實裝零輸入機台未接線背壓阻斷閒置（稼動率 0%）；`digitalTwinAudit.ts` 雙階實裝 `ERR_ORPHAN_MACHINE_DETECTED` 孤島機台檢核與彈窗輸出接線狀態；全廠 88 組藍圖 0 孤島機台達成。`npm run check` 與 `npm run build` 通過。
* **2026-10-18｜並聯規劃廚師機液體路由與電網負載同步修復、移除42道食譜巡檢**：修復 `dishBlueprintGenerator.ts` 終端廚師機未依 `dishName` 篩選導致多料理共用攪拌機錯接飢餓；修復 `plantInfrastructure.ts` 超頻發電熔爐進位時操縱機負載未同步至 `totalLoad` 造成 1 FV/s 差距；`DigitalTwinModal.tsx` 徹底移除已退役的 42 道巡檢分頁（372 行）。`npm run check` 通過。
* **2026-10-18｜E 組：沙盒動態產線規劃生成器、專案庫純自建重構與物理監控收合**：左側「✨ 產線規劃」分頁動態生成單/多料理產線藍圖（`buildPlantBlueprint`）；非整數倍廚師機稼動率物理與體檢模型實裝（尾部機台達標即 100% 合格）；專案庫清理預設 42 道藍圖轉為純使用者自建（支援單筆刪除與做法 1 先預覽後存檔）；右側全廠即時物理監控支援收合。
* **2026-10-17｜D 組 Step 4（D8 + solver 流體修正）**：`digitalTwinAudit.ts` 第一關補入總耗電、泵機台數、發電熔爐數對帳；`solver.ts` 排除固體「水稻」誤判為水，並依 `intermediateRecipes.fluidType` 排除「炸哈瓦那魔椒」誤算入普通油。全廠 42 道料理在計算機與沙盒 100% 對齊（42/42 Healthy）。
* **2026-10-17｜D 組 Step 3（D4 + D6）**：新增 `machineSpec.ts` 統一由 `machines.json` 讀取耗電與哥布林（修正轉化抽取泵哥布林 0➔1）；沙盒發電模組改用計算機超頻 2:1:1 配置（16 FV/s 熔爐 + 採煤機 + 供汙泥操縱機），42 道料理熔爐數與計算機完全一致。
* **2026-10-17｜D 組 Step 2（D1 + D2 + D3）**：`dishBlueprintPower.ts` 改用 `sizeAutonomousPump` / `sizeVoidPump` 配置泵機階梯，供汙泥操縱機改讀 `machines.json`（1 FV / 1 隻）；`sandboxPhysics.ts` 超頻泵維持 1 FV / 1 隻。11 道超頻泵料理負載與哥布林回歸正確值，計算機 1008 案例不變。
* **2026-10-17｜D 組 Step 1（D5 + D7）**：`dishBlueprintGenerator.ts` 泵機 `machineName` 改從 `machines.json` 讀取為 `'虛空泵機'`；`dishBlueprintLayout.ts` 環境泵分類加入 `n.type === 'pump'`（排除 `pump-trans-`）。計算機 1008 案例完全不變。
* **2026-10-17｜程式清理 A/B/C（零計算變更）**：刪除約 250 行死碼、底料名稱判斷集中至 `itemTraits.ts`、沙盒連線走線快取（拖曳不再每幀重算）、數位雙生不再重複計算。淨 −181 行，指紋全數一致。
* **2026-10-17｜名稱寫法全面統一**：莎莎、菠蘿、混合、熾熱、麵團、豆蔻、姜（奶酪／芝士保留）；資料、圖檔、程式同步，移除所有異體字轉換。計算僅骨味炸米團折抵對象改變（總量不變）。⚠ 瀏覽器工作台需先按 ↺ 重置再同步。
* **2026-10-17｜恢復嚴格品質閘門**：撤銷 CI 自動重建基準（會讓回歸保護失效），閘門新增自我保護，AGENTS.md 新增「嚴禁削弱品質閘門」。
* **2026-10-13｜莎莎醬工序圖標解析修復**：廢除 `iconHelper.ts` 殘留的 `replace(/莎莎/g, '沙沙')`，統一以草字頭「莎」為單一事實來源並補齊直通別名。
* **2026-10-13｜數位雙生閉環檢查機制 (Digital Twin Verification) 實裝**：實裝第一關靜態鏡像審計 (`runMirrorAudit`)、第二關 60 週期無 UI 物理快進 (`runHeadlessPhysicsAudit`) 與全廠 42 道大體檢 (`runFullPlantAudit`)；0 底料需求不再生成孤島收割機；新增診斷卡彈窗與工具列狀態徽章。

