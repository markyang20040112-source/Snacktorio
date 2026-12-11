# Snacktorio 系統架構地圖 (Architecture Map)

> 本文件為 AI 與開發者的「程式碼總地圖」，說明四層積木架構、嚴格單向依賴規定、以及常見任務的標準修改路徑。

---

## 一、 四層單向依賴架構 (`data ➔ core ➔ services ➔ components`)

```mermaid
flowchart TB
  D["第 1 層 src/data/*.json（單一事實來源）"]
  C["第 2 層 src/core/（純 TS 數學 / 物理 / 沙盒引擎，零 React 依賴）"]
  S["第 3 層 src/services/（狀態儲存 / 本地暫存 / GitHub 同步）"]
  UI["第 4 層 src/components/（純 React UI 與互動操作）"]
  UI --> S
  UI --> C
  S --> C
  S --> D
  C --> D
```

### 絕對依賴鐵律
- **只能由外層往內層呼叫**：`components` ➔ `services` / `core` ➔ `types` / `data`。
- **嚴禁反向依賴**：`src/core/` 與 `src/services/` 內的任何檔案，**絕對禁止** import `src/components/`。

---

## 二、 各層檔案地圖與職責

### 1. 資料與型別 (`src/data/`, `src/types/`)
- `src/types/index.ts`：全系統共用資料型別（`Machine`、`Item`、`IntermediateRecipe`、`Recipe`、`ProcessNode`、`CalculationResult` 等）。
- `src/data/*.json`：遊戲核心純文字資料庫（詳見 [02_data_schema_and_pipeline.md](02_data_schema_and_pipeline.md)）。

### 2. 純邏輯與物理領域層 (`src/core/`，零 React 依賴，Node 與瀏覽器皆可直接測試)
| 路徑 | 職責 |
|---|---|
| `src/core/math.ts` | 分數解析 (`parseFractionOrNumber`)、分數格式化 (`formatFractionOrDecimal`)、GCD 與最簡整數比 (`computeIntegerRatio`) |
| `src/core/actionVerbs.ts` | 工序動作動詞前綴共用正則（`PROCESS_ACTION_VERBS`、`ITEM_ACTION_PREFIX`） |
| `src/core/catalog.ts` | **全系統唯一物品分類與機台規格查詢**：流體判定 (`buildFluidNameSet`、`isFluidName`)、原料來源機台 (`rawSourceMachine`)、可發酵物品 (`perishableItems`)、中和配餐推導 (`findRemedyRecipe`)、機台規格 (`machineSpec`)、祖源防死鎖 (`isUpstreamAncestor`) |
| `src/core/dataLint.ts` | 純 TS 資料完整性與錯字檢查（供 CLI `npm run check` 與網頁工作台共用） |
| `src/core/dataHash.ts` | 純 TS 資料集 64-bit 雜湊與表單差異比對（供偵測本機草稿與雲端新版衝突） |
| `src/core/referenceGuard.ts` | 純 TS 全庫引用檢查 (`findEntityReferences`) 與一鍵級聯安全改名 (`renameEntityCascade`) |
| `src/core/communitySchemas.ts` | Issue 三類規範驗證與 Markdown 格式化、協作者申請規範驗證與 HTML 郵件格式化（零 React 依賴） |
| `src/core/dataProposal.ts` | 資料工作台差異提取 (`buildDataProposalPatch`)、高自動化分流決策 (`evaluateProposalPolicy`) 與增量套用 (`applyDataProposalPatch`) |
| `src/core/solver/index.ts` | 單料理平衡解算入口 (`calculateSingleDish`) 與 `assembleResult` |
| `src/core/solver/processIdentity.ts` | 工序名稱顯式元數據／備援反推 (`matchMaterial`)，完全資料驅動無硬編碼 |
| `src/core/solver/recipeTree.ts` | 統一單一配方樹引擎 (`buildUnifiedRecipeTree`)，含 `Q-Data-2` 熟成鏈追蹤與 `explicitInputs` |
| `src/core/solver/fluidSplit.ts` | `Q-Data-3` 連續流體平分與專線拆分演算法 (`planFluidDistribution`) |
| `src/core/solver/capacity.ts` | 單台產率與過剩產能計算 (`getProcessItemOutputRate`、`getProcessRealSurplusRate`) |
| `src/core/solver/topology.ts` | 上下游拓撲層級排序 (`sortProcessesDownstreamToUpstream`) 與輸送帶分流拓撲 (`wireDownstreamTopology`) |
| `src/core/solver/fluidBom.ts` | 單料理水／油／虛空／醬汁／原位轉化流體需量結算 (`computeDishFluidDemands`)，完全資料驅動 |
| `src/core/solver/biochemicalRules.ts` | 五大生化隔離規則表與熾熱菜餚判定 (`buildBiochemicalWarnings`、`isScorchingDish`) |
| `src/core/solver/byproductMatching.ts` | 泛用底料副產物二分圖槽位折抵匹配 (`matchByproductFeeders`、`matchParallelByproductFeeders`) |
| `src/core/solver/plantInfrastructure.ts` | 單一基建結算引擎：雙階泵機階梯、虛空閉環、發電熔爐 2:1 / 2:1:1 閉環 (`settlePlantInfrastructure`) |
| `src/core/parallelPlanner.ts` | 多料理自由並聯純運算層 (`runParallelPlan`) |
| `src/core/sandbox/sandboxTypes.ts` | 沙盒節點、端口、連線、藍圖與儀表板型別 |
| `src/core/sandbox/sandboxGeometry.ts` | 沙盒節點尺寸估算與端口絕對座標唯一計算來源 |
| `src/core/sandbox/sandboxNodeUtils.ts` | `makeNode` 工廠、產率校準、子圖複製與視角估算 |
| `src/core/sandbox/sandboxDevicePhysics.ts` | 分流器與發酵緩衝物理 |
| `src/core/sandbox/sandboxPhysics.ts` | 沙盒四階段 DAG 拓撲物理模擬 (`simulateSandboxPhysics`) |
| `src/core/sandbox/sandboxRouting.ts` | 正交圓角避障走線演算法 |
| `src/core/sandbox/dishBlueprintGenerator.ts` | 單／多料理產線藍圖動態生成器 (`buildDishBlueprint`、`buildPlantBlueprint`) |
| `src/core/sandbox/dishBlueprintPower.ts` | 藍圖發電與環境流體泵機模組產生器 |
| `src/core/sandbox/dishBlueprintLayout.ts` | 藍圖階層自動排版 |
| `src/core/sandbox/dishBlueprintSplitter.ts` | 藍圖輸送帶自動裝箱與分流器拓撲連接 |
| `src/core/sandbox/digitalTwinAudit.ts` | 數位雙生雙關卡自動體檢 (`runMirrorAudit`、`runHeadlessPhysicsAudit`、`runBlueprintAudit`) |

### 3. 狀態、持久化與外部服務 (`src/services/`)
| 路徑 | 職責 |
|---|---|
| `src/services/dataService.ts` | 單一資料狀態來源、`subscribe`/`getSnapshot` 訂閱制、`baseDataHash` 衝突偵測、寫入前 `dataLint` 檢核與本地/匯出備份 |
| `src/services/useAppData.ts` | 封裝 `useSyncExternalStore(dataService.subscribe, dataService.getSnapshot)` 的 React Hook |
| `src/services/syncConfigStore.ts` | GitHub PAT 與同步設定集中存取（預設 `sessionStorage`，可選記住此裝置） |
| `src/services/githubSync.ts` | GitHub Git Data API 單一原子 Commit 雲端同步 ＋ 遠端 blob SHA 衝突防覆蓋檢查 |
| `src/services/builtInBlueprints.ts` | 官方料理藍圖執行期生成與去重 |
| `src/services/sandboxStorage.ts` | 沙盒畫布單一版本化 `v2` 原子存檔、舊四鍵自動遷移與失效連線清理 (`sanitizeSandboxConnections`) |
| `src/services/sandboxBlueprintService.ts` | 沙盒使用者自建專案庫存取 |
| `src/services/communityRelay.ts` | Cloudflare Worker 免登入中繼站 API 呼叫（Issue／資料提案／協作者申請）與未設定中繼時之備援工具 |
| `src/services/onboardingStore.ts` | 初次使用者導覽完成紀錄（`localStorage`）與神祕後門密碼雜湊驗證／工作階段鎖定（`sessionStorage`） |

### 4. 純介面與互動層 (`src/components/` & `src/utils/`)
| 路徑 | 職責 |
|---|---|
| `src/components/Sandbox/` | `SandboxSimulator`（畫布狀態與互動）、`sandboxNodeFactory`、`sandboxConnectionRules`、`useSandboxHistory`、`useSandboxClipboard`、`useSandboxAutoPan`、`useSandboxHover`、`SandboxNode`、各種彈窗與面板 |
| `src/components/ParallelPlanner/` | 產線平衡計算機 UI（`ParallelPlanner` + `DishBreakdownPanel` + 各分區面板） |
| `src/components/DataManager/` | 資料工作台：`RecipeManager`、`IntermediateManager`（搭配 `machineFormConfig`、`EntityModal`、`InputRowsEditor`）、`ItemManager`、`MachineManager`、`DataProposalModal`、`SyncSettings`（含神祕後門密碼門禁） |
| `src/components/Community/` | `CommunityHub`（問題回報／資料更新／協作者申請三小框）、`IssueFeedbackForm`、`DataContributionGuide`、`CollaboratorForm`、`TurnstileWidget` |
| `src/components/Onboarding/` | `OnboardingTour`（首次造訪 5 步互動式聚光燈導覽） |
| `src/components/Common/` | 共用 UI：`FeedbackProvider`（`<Toast>` + `<ConfirmDialog>`）、`ErrorBoundary`、`DataConflictModal`、`SearchableSelect`、`ItemIcon`、`IconUploader`、`DynamicBackground` |
| `src/utils/` | 前端輔助工具：`iconHelper.ts`、`imageBeautifier.ts`、`machineBadge.ts` |

---

## 三、 「我想改……應該動哪裡？」快速施工路由

| 需求 | 先讀哪份文件 | 修改目標檔案 |
|---|---|---|
| 新增新島嶼／新食譜 | [03_recipe_ingestion_sop_and_case_studies.md](03_recipe_ingestion_sop_and_case_studies.md) | 經使用者同意後修改 `src/data/*.json` |
| 調整泵機階梯／發電 2:1:1／物理數值 | [01_production_logic_and_physics.md](01_production_logic_and_physics.md) | `src/core/solver/plantInfrastructure.ts` 與 `src/core/sandbox/sandboxPhysics.ts` |
| 修改生化警告文字或新增屬性警告 | [01_production_logic_and_physics.md](01_production_logic_and_physics.md) | `src/core/solver/biochemicalRules.ts`（規則表） |
| 新增物品分類推導規則 | [02_data_schema_and_pipeline.md](02_data_schema_and_pipeline.md) | `src/core/catalog.ts` |
| 排查沙盒與計算機數字對不上 | [04_production_health_and_diagnostics.md](04_production_health_and_diagnostics.md) | `src/core/sandbox/digitalTwinAudit.ts`、`dishBlueprintGenerator.ts` |
| 調整工作台編輯表單 | [02_data_schema_and_pipeline.md](02_data_schema_and_pipeline.md) | `src/components/DataManager/*` |
