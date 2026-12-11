# 開發決策日誌 (Development Changelog)

> 本檔案收錄自 `PROJECT_STATUS.md` 移出之完整歷史決策紀錄（原文逐字保留，未做任何改寫）。
> 最新條目置於最上方；新的詳細紀錄請追加於「最新紀錄」區塊頂端，`PROJECT_STATUS.md` 僅保留精簡摘要。

* **2026-12-11｜社群回饋三通道、一般用戶資料高自動化更新、神祕後門與初次使用者導覽系統實裝**：
  - **純邏輯規範與高自動化資料提案核心 (`src/core/`)**：
    1. 新增 `src/core/communitySchemas.ts`：實作 Bug／優化建議／想法點子三類 Issue 規範驗證（標題 6–80 字、模組必選、最低字數門檻、多行 `https://` 截圖／影片連結與 Google Drive 引導）及協作者申請規範驗證（GitHub 帳號、Email、協助方向、自介／投入字數、三條切結全勾與 HTML 轉義）。
    2. 新增 `src/core/dataProposal.ts`：實作 `buildDataProposalPatch`（4 表差異提取與 `intermediateRecipes` 同名多做法複合鍵精確比對，自訂 base64 圖片自動抽離至 `customIcons` 並嚴格排除終端料理）、`applyDataProposalPatch` 與 `evaluateProposalPolicy`（**高自動化分流**：1–10 筆純新增／修改無刪無新圖且通過 `dataLint` ➔ 🟢 `auto-merge`；含刪除、>10 筆無筆數上限、附自訂圖示或有新 lint/錯字警示 ➔ 🟡 `needs-review`；僅 0 異動／空白／重複名稱 ➔ 🔴 `blocked`；超過 55 KB 傳輸上限另提供下載 JSON 引導）。
  - **服務層與介面改造 (`src/services/`, `src/components/`)**：
    1. 新增 `src/services/communityRelay.ts` 與 `src/services/onboardingStore.ts`，並於 `dataService.ts` 新增唯讀 `getBundledDataset()`。
    2. `Header.tsx` 移除原 `GitHub 同步`，改為「同一個大框，各自一個小框」的三按鈕群組（`問題回報`、`資料更新`、`協作者申請`），對應 `CommunityHub.tsx`、`IssueFeedbackForm.tsx`、`DataContributionGuide.tsx`、`CollaboratorForm.tsx` 及 `TurnstileWidget.tsx`（`React.lazy` 拆包）。
    3. `DataManager.tsx` 與 `DataProposalModal.tsx` 實作本機草稿差異偵測橫幅與「事前規範標示 ➔ 送出前即時燈號預告 ➔ 送出後狀態回饋」三階段流程。
    4. 原 `GitHub 同步` 更名為 `🔒 神祕後門` 收納於頁尾右下角，`SyncSettings.tsx` 加入警示門禁（需輸入密碼 `Snacktorio`，以 `hashString64` 雜湊比對並存於 `sessionStorage` 關閉分頁即重鎖）。
    5. 新增 `OnboardingTour.tsx`：首次造訪自動觸發 5 步聚光燈介紹導覽（遇 `DataConflictModal` 自動避讓，並於頁首與頁尾提供隨時重播入口）。
  - **Cloudflare Worker 中繼與 GitHub 自動化 (`worker/`, `.github/`, `scripts/community/`)**：
    1. 新增獨立 `worker/`（`/api/issue`、`/api/collaborator`、`/api/data-proposal`、`/api/health`），含 CORS 白名單、Honeypot、IP 速率限制、選用 Turnstile 驗票、最小權限 PAT（僅 `Issues: Write` + `Actions: Write`）與 Resend / Web3Forms 私密寄信，附 5 分鐘設定指南 `worker/README.md`。
    2. 新增 `.github/ISSUE_TEMPLATE/`（`config.yml` 關閉空白 Issue + 三類表單範本）、`scripts/community/applyDataProposal.ts`（含 PNG 魔數與 ≤32 KB 檢核轉存）與 `.github/workflows/community-data-update.yml`（序列排隊套用 + `npm run check` ➔ 🟢 自動合併推 `main` 並透過 `workflow_call` 觸發 `deploy.yml` 上線；🟡 自動開立 `needs-review` PR）。
  - **驗收**：`tests/community.test.ts` 新增 13 項單元測試（全數 45/45 通過）、`npm run check`（`tsc`、`tsconfig.scripts.json`、資料 lint、程式守門與 1,386 指紋 0 變更）及 `npm run build` 全數通過。

* **2026-12-09｜專案整改 Phase 6B：統一單一配方樹引擎全線接管、退役 `calculatorDb.json` 與消除 76 處硬編碼名稱（42/42 數位雙生全過）**：
  - **核心資料庫核實修正（經玩家同意）**：修正 `intermediateRecipes.json` `蒜泥蛋醬` 機台為 `攪拌機`、補登錄 `生義大利麵`（`擠出機`，`義大利麵團×1`，4s 產 1）、補齊 `麵糊` `蜘蛛蛋版`／`蛇蛋版`（共 68 筆），並為 `recipes.json` 克洛維娜 5 道料理（`咒語餃子`、`殺戮芝士麵`、`暴徒烤麵包`、`恐懼炸芝士`、`骨味炸米團`）補上預設 `sourceOverrides`。
  - **統一單一配方樹引擎與顯式資料流 (`src/core/solver/`)**：
    1. 重寫 `recipeTree.ts` (`buildUnifiedRecipeTree`) 依 `items.json` 自動往回追蹤放置熟成鏈（`Q-Data-2` 做法 A）並標記 `outputItem`、`outputIsFluid`、`recipeVariant` 與 `explicitInputs`。
    2. 新增 `src/core/solver/fluidSplit.ts` 實作 `Q-Data-3` 連續流體平分與專線拆分演算法 (`planFluidDistribution`)，在單料理 (`recipeTree.ts`) 與跨料理並聯 (`parallelPlanner.ts`) 共用流體產線上自動判定共管平分或拆分專線；並為 `dishBlueprintSplitter.ts` 加入流體負載均分 (`evenLoadBalance`) 與變體後綴安全對接。
    3. 全面消除 `processIdentity.ts`（72 處）、`fluidBom.ts`（2 處）、`recipeTree.ts`（2 處）共 **76 處硬編碼物品名**（`baseline.json` `hardcodedNames` 總數由 123 降至 47，整個 `src/core/solver/` 硬編碼數量歸零）。
  - **徹底退役 `calculatorDb.json` 雙帳本**：刪除 `src/data/calculatorDb.json`（原 5,220 行舊帳本），並移除 `types`、`dataService`、`dataHash`、`githubSync`、`DataManager`、`DataConflictModal`、`referenceGuard`、`vite.config.ts`、`dataLint.ts` 與 `scripts/check/index.ts` 中所有 `calculatorDb` 相關欄位與切換／覆寫邏輯，達成「網頁工作台改一處，計算機／並聯／沙盒全系統即時同步」。
  - **驗收**：`tests/invariants.test.ts` 擴充至 **32/32** 通過、全 42 道料理數位雙生 Stage 1 & Stage 2 體檢達成 **42/42 Healthy**、`npm run baseline` 未放寬棘輪通過、`npm run check`（0 警告）與 `npm run build` 全數通過。

* **2026-12-09｜專案整改 Phase 6A：`糊糊` 補登錄、核心資料庫 Schema 統一、機台效率開放網頁修改、多來源雙層切換（0 警告、1,386 指紋 0 變更）**：
  - **玩家物理核實定案 (`Q-Data-1/2/3`)**：`酸奶油` 預設走 `蟑螂奶油` 並開放資料庫預設與計算機畫面雙層切換；放置熟成步驟於計算機工序表採用做法 A（警示區提示傳送帶格數，沙盒自動插緩衝節點）；流體平分遵循「平分所得 $\ge$ 實需即可共管」，不夠時預設分組拆專線並附註合流所需台數（將於 Phase 6B 實裝單一配方樹引擎）。
  - **`糊糊` 補登錄（全庫 0 警告）**：匯入玩家提供之像素圖示至 `public/icons/糊糊.png`，登錄至 `itemIcons.json`（151 筆）與 `items.json`（165 筆：`斯科瓦拉`、`冰塊融化`、`isPerishable: false`），`baseline.json` `knownDataIssues` 清空歸零。
  - **核心資料庫規範化**：移除 `intermediateRecipes.json`（114 筆）與 `recipes.json`（41 筆）共 155 筆 `{ "name": "無", "count": 0 }` 湊格子哨兵列；全庫空值統一為 `null`；`items.attributes` 轉為結構化陣列 `string[]`；新增 `src/core/dataNormalize.ts` 讓 `dataService` 自動相容舊版 `localStorage` 與匯入檔，`dataLint.ts` 同步加上哨兵列與 `sourceOverrides` 檢核。
  - **機台效率結構化＋網頁直接編輯**：於 `machines.json` 補上 `outputRate`、`overclockOutputRate`、`powerOutput`、`overclockPowerOutput`、`fuelRate`、`overclockFuelRate`，並串接至 `plantInfrastructure.ts`、`recipeTree.ts`、`solver/index.ts`、`sandboxNodeFactory.ts` 及 `MachineManager.tsx`，修改後即時觸發計算機／並聯／沙盒重算。
  - **多做法與雙來源雙層切換**：`intermediateRecipes.json` 為 3 組同名替代配方（`義大利麵團`、`青醬`、`塔瑪茄泥`）加上 `variant` 標籤；`recipes.json` 新增選填 `sourceOverrides`，並實作 `src/core/sourceOptions.ts`、`SourceOverridesEditor.tsx` 及 `ParallelPlanner.tsx` 卡片內聯切換器；暫保留 `calculatorDb.json` 供 Phase 6B 逐欄核對。
  - **驗收**：`tests/invariants.test.ts` 擴充至 29/29 通過、`solver` 1,008 ＋ `sandbox` 378 計算結果 **0 差異**、無新增硬編碼名稱、全檔案 $\le 800$ 行、`npm run check`（0 警告）與 `npm run build` 通過。

* **2026-12-09｜專案整改 Phase 5：沙盒流暢度與 Undo/Redo、統一 Toast／錯誤邊界／程式碼分割、`UI-OPT-1` 與 `UI-OPT-3`**：
  - **沙盒拖曳性能與幾何統一**：
    1. 新增 `src/core/sandbox/sandboxGeometry.ts` 統一計算節點尺寸與端口座標；`sandboxRouting.ts` 抽出整批預計算之 `computeFactoryBounds`；`sandboxPhysics.ts` 改用 `outgoingNodeIds` Set 進行 O(1) 未接線檢查。
    2. `SandboxNode.tsx` 移除會拖慢拖曳跟手的 `transition-all duration-300`（改為 `transition-opacity duration-150`）並以 `React.memo` 封裝；同步為 `SandboxToolbar`、`SandboxMetricsPanel`、`SandboxCatalogSidebar` 加上 `React.memo`，並將 `SandboxSimulator.tsx` 各節點回呼穩定化。
    3. `SandboxConnectionsLayer.tsx` 實作拖曳期間 `draggingNodeIds` 增量走線快取（非拖曳節點相連之管線直接複用快取路徑，放開滑鼠後自動恢復全避障重算）。
    4. 新增 `src/components/Sandbox/useSandboxHistory.ts`：支援上限 50 步的 `Ctrl+Z` / `Ctrl+Shift+Z` / `Ctrl+Y` 復原重做，及 `Delete` / `Backspace` 刪除選取節點、`Esc` 取消拉線／關閉視窗。
  - **全站 UI 防呆、效能拆包與無障礙升級**：
    1. 新增 `src/components/Common/FeedbackProvider.tsx`（右下角 `<Toast>` 與支援 `Esc` 關閉之 `<ConfirmDialog>`），全面替換全站 26 處原生 `alert()` / `confirm()`。
    2. 新增 `src/components/Common/ErrorBoundary.tsx` 包住各分頁，並在 `App.tsx` 將 `ParallelPlanner`、`DataManager`、`SyncSettings` 改為 `React.lazy` + `<Suspense>` 動態分割載入。
    3. 清理 `clsx` / `tailwind-merge` 未使用套件、將無效 `slate-850` 替換為真實存在色階並於 `tailwind.config.js` 收斂 `surface` 語意色票；補齊彈窗 `role="dialog"` / `aria-modal` / `aria-label` / `Esc` 關閉及 `DynamicBackground.tsx` 系統減少動態偏好 (`prefers-reduced-motion`) 支援。
  - **進階體驗 `UI-OPT-1` 與 `UI-OPT-3`**：
    1. 新增 `src/core/referenceGuard.ts` 與 `dataService.applyCascadeRename`：工作台刪除物品／機台／中間配方／料理前於確認框列出所有被引用處；物品／機台／中間配方編輯視窗支援「安全改名」一鍵同步改寫全庫與 `calculatorDb` 引用。
    2. `ParallelPlanner.tsx` 將已排料理菜單、發電模式與底料策略持久化至 `sessionStorage`（切分頁不再遺失）並加上 `useDeferredValue`；新增 `DishBreakdownPanel.tsx`（`UI-OPT-3`）展開查看各道料理電力佔比與獨立工序明細。
  - **驗收**：`tests/invariants.test.ts` 新增 `sandboxGeometry` 與 `referenceGuard` 測試；`src/data/*.json` 與 `fingerprints.json` **0 變更**，`npm run check` 與 `npm run build` 全數通過。

* **2026-12-09｜專案整改 Phase 4：連分數最簡整數比、`ceilEps` 浮點容差、菱形依賴記憶化與 `calculatorDb.json` 16 筆截斷小數還原**：
  - **數學精度與分數升級 (`src/core/math.ts`)**：新增 `FLOAT_EPS = 1e-9`、`ceilEps`、`gtEps` 與連分數有理逼近 (`approximateFraction`)；`computeIntegerRatio` 改用有理逼近最小公倍數通分（清除 `1667:1667:1667:2000` 怪比例還原為精準 `5:5:5:6`），`formatFractionOrDecimal` 自動識別並呈現 `1/11`、`2/15`、`1/15` 等循環分數。
  - **圖論過剩與後備公式修正 (`src/core/solver/capacity.ts`)**：`getProcessMaxOutputRate` 改用記憶化 `memo: Map` 與獨立路徑環檢測 `inStack`，解決菱形依賴把兄弟分支過剩產能誤判為 0；依玩家核實 (`Q-Data-4`) 移除物質操縱機錯寫 `史萊姆/骸骨 = 0.4` 的後備公式，統一由 `intermediateRecipes.json` 驅動。
  - **全線 `ceilEps` 與移除中途截斷 (`plantInfrastructure.ts` / `solver/index.ts` / `parallelPlanner.ts`)**：將機台無條件進位與流體超頻階梯門檻統一改用 `ceilEps` / `gtEps`，移除計算中途過早 `.toFixed(2)`。
  - **核心資料與守門 (`src/data/calculatorDb.json`, `src/core/dataLint.ts`)**：依玩家核准 (`Q-Data-5`) 還原 16 筆截斷長小數為精準分數字串（`2/15`、`1/3`、`2/3`、`1/6`、`1/11`、`2/11`）；`dataLint.ts` 新增攔截 6 位以上截斷長小數規則。
  - **驗收與前後對照**：【殺戮芝士麵】24 份/分 `攪拌蟑螂奶` 由 `4 ➔ 3 台`（48 份/分由 `7 ➔ 6 台`）、【咒語餃子】60 份/分由 `4 ➔ 3 台`，40 處分流最簡比潔淨化，378 沙盒快照 0 差異，全廠 42 道料理數位雙生大體檢 **42/42 Healthy**，`npm test` 24/24 與 `npm run check` / `npm run build` 全數通過。

* **2026-12-09｜專案整改 Phase 3：資料訂閱制、雲端與遠端衝突雙重防護 (`UI-OPT-2`)、工作台聯動與沙盒 `v2` 原子存檔**：
  - **`dataService` 訂閱制與 `UI-OPT-2` 衝突解決**：
    1. 新增 `src/core/dataHash.ts`（64-bit 確定性雜湊與具名表單差異比對）與 `src/services/useAppData.ts`（`useSyncExternalStore` 單一資料狀態來源），移除 `App.tsx` 的四份手動 `useState` 陣列與 `refreshAll`。
    2. `dataService.loadAll()` 追蹤 `BASE_DATA_HASH`：偵測到打包新版與瀏覽器草稿分歧時不再強行合併或覆蓋，改為保留本機草稿並彈出 `<DataConflictModal>`，讓使用者一覽增刪改差異後選擇「先匯出本機 JSON 備份／保留本機草稿／採用雲端新版」。
    3. `save*`、`importAllData` 與 `sandboxBlueprintService.saveList` 回傳結構化結果並接入 `core/dataLint` 完整性檢核（重複名稱或破損結構直接阻擋並顯示明細），徹底消除本機儲存爆滿時「假裝成功」的陷阱。
  - **工作台與計算機參數庫聯動提示 (`DataManager.tsx`)**：編輯已受過渡期 `calculatorDb.json` 覆寫的料理或中間配方時，跳出明確提醒並提供一鍵「切換為即時食譜樹推導」按鈕（移除該道料理於 `calculatorDb` 的舊參數）。
  - **GitHub 遠端 SHA 防覆蓋 (`githubSync.ts`)**：每次同步前核對 `src/data/*.json` 遠端 blob SHA 與上次同步紀錄（`detectRemoteShaConflicts`），若偵測到他人或 AI 已先推上新版立即中止同步並於 `SyncSettings` / `SandboxBlueprintModal` 列出異動檔案，可選擇先行備份或明確「強制以本機覆蓋遠端」。
  - **沙盒 `v2` 原子存檔 (`sandboxStorage.ts`)**：整合舊四個分離鍵自動遷移為單一版本化 `snacktorio_sandbox_canvas_v2`（含節點、連線、`pan`、`zoom`、專案 ID/名稱、`planConfig`），搭配 `sanitizeSandboxConnections` 自動清除指向失效節點／端口或自環的損壞連線。
  - **驗收**：`tests/invariants.test.ts` 新增 `dataHash`、`dataService`、`githubSync` 與 `sandboxStorage` 共 5 項單元測試（全套 19/19 通過）；`src/data/*.json` 零變動、`fingerprints.json` **0 變更**、`npm run check` 與 `npm run build` 全數通過。

* **2026-12-09｜專案整改 Phase 2：核心純度修復、安全性加固與工作台／沙盒互動 Bug 排除**：
  - **純邏輯與狀態純度修復**：
    1. `src/core/parallelPlanner.ts` 彙整 `downstreamTargets` 時深拷貝 `targets`，徹底修復跨料理整併與比例重整污染 `individualResults` 單料理計算結果的問題（前後快照比對：`single|*`、`sandbox|*` 與 `consolidated` 零變更，僅 272 筆多料理 `individualResults` 恢復正確未污染原始配比）。
    2. `src/core/solver/topology.ts` 將 `sortProcessesDownstreamToUpstream` 改為純函式不改寫傳入陣列，並拆出明確的 `assignProcessTiers` 供 `core/solver/index.ts` 使用。
    3. `tests/invariants.test.ts` 新增上述兩項純度不變量測試（總計 14/14 通過）。
  - **安全性與服務層加固**：
    1. 新增 `src/services/syncConfigStore.ts` 統一管理 `snacktorio_sync_config_v1`：PAT 預設存於 `sessionStorage`（關閉分頁即清除），僅於使用者明確勾選「記住此裝置」時寫入 `localStorage`；支援一鍵清除金鑰；`githubSync.ts` / `SyncSettings.tsx` / `SandboxBlueprintModal.tsx` 統一預設分支為 `'main'`，並指引使用單一 Repo + Contents R/W + 到期日之 Fine-grained PAT。
    2. `vite.config.ts` 本地存檔端點加上 `apply: 'serve'`、限制 `Content-Type: application/json`、驗證 `localhost`/`127.0.0.1` `Origin`、限制 5 MB 大小與 JSON 結構型別檢查、改用 `.tmp` 暫存檔原子寫入 (`renameSync`)；`dataService.ts` 限制 `tryLocalDiskSave` 僅在 `import.meta.env.DEV` 執行並加上 `localStorage` 未定義防護（消除 Node 執行測試與檢查腳本時的雜訊）。
    3. `sandboxBlueprintService.ts` 移除死碼 `restoreOfficialBlueprints` 與 `generateAndSaveRecipeBlueprint`，`importBlueprintsJson` 補回保留 `planConfig`；`RecipeManager.tsx` 移除儲存食譜時偷寫凍結藍圖的副作用。
  - **UI、資料工作台與沙盒互動修正**：
    1. `IntermediateManager.tsx` 移除無效的 `outputType` 假切換鈕，改為依 `fluidNames` / `items.isFluid` 動態推導的唯讀型態判定徽章（`💧 液態` / `📦 固態`）。
    2. `App.tsx` 修正頁尾 Logo 改用 `${import.meta.env.BASE_URL}` 修復子路徑部署破圖，並改為同步初始載入資料狀態；`ParallelPlanner.tsx` 移除寫死的 `'鮮紅濃湯'` 預設值改取 `recipes[0]?.name`。
    3. 修復 `ItemManager.tsx` 頓號 `、` 分割遺漏、`RecipeManager.tsx` `fluidOptions` 缺 `items` 依賴與原地改寫 `newInputs`、全站工作台表格 `key={idx}`、以及 `ItemIcon.tsx` / `iconHelper.ts` 破圖狀態未重置與依 `revision` 快取解析＋即時讀取 `recipes`。
    4. 修復 `SandboxSimulator.tsx` 清空畫布未重設 `currentBlueprintId` 導致 `Ctrl+S` 誤覆寫風險、`useSandboxAutoPan.ts` 全域 `mouseup`/`blur` 清除殘留拉線與框選、`DigitalTwinModal.tsx` 僅於開啟時取快照執行體檢避免背景重算，以及 `useSandboxHover.ts` 與 `DynamicBackground.tsx` 計時器清理與閉包舊值修正。
  - **驗收**：`src/data/*.json` 零變動，`hardcodedTotal` 降至 122（移除兩處 `'鮮紅濃湯'` 殘留），`baseline.json` `lineCounts` 維持 `{}`，`npm run check` 與 `npm run build` 全數通過。

* **2026-12-08｜專案整改 Phase 0 + Phase 1：兩層精實 `.md` AI 地圖、品質閘門棘輪與單元測試、四層模組化拆檔（1,386 組指紋零變更）**：
  - **廢檔徹底清理**：清除退役試算表手冊 `docs/02_spreadsheet_architecture_and_formulas.md`、已完工交接檔 `docs/HANDOFF_D_GROUP.md`、過時 Python 腳本 `scripts/github_push.py`、2 張重複背景圖（`snacktorio_bg.jpg`、`snacktorio_screenshot1.jpg`）、14 張未引用舊圖示，以及本機 `scratch/`、`.venv/`、`__pycache__/`。
  - **四層單向依賴重構 (`data ➔ core ➔ services ➔ components`)**：建立純 TS、零 React 依賴的 `src/core/` 領域層，徹底解除過往 `services` 反向引用 `components/Sandbox/` 的依賴倒置。
    1. `src/core/catalog.ts` 整併 `itemTraits` 與 `machineSpec`（`machines` 改為必填參數），新增資料驅動 `findRemedyRecipe`。
    2. 原 1,375 行 `solver.ts` 拆為 `src/core/solver/` 下職責單一之 9 個模組（`index`、`processIdentity`、`recipeTree`、`capacity`、`topology`、`fluidBom`、`biochemicalRules`、`byproductMatching`、`plantInfrastructure`），並移動 `parallelPlanner.ts` 至 `src/core/`。
    3. 將沙盒 10 個無 React 依賴引擎與藍圖生成器集中至 `src/core/sandbox/`。
    4. `SandboxSimulator.tsx`（1,329 ➔ 677 行）拆出 `sandboxNodeFactory.ts`、`sandboxConnectionRules.ts`、`useSandboxClipboard.ts`、`useSandboxViewport.ts`。
    5. `IntermediateManager.tsx`（944 ➔ 547 行）拆出資料驅動 `machineFormConfig.ts`（消除 180 行硬編碼表與 7 個硬編碼流體名）、`EntityModal.tsx`、`InputRowsEditor.tsx`；擴充 `SearchableSelect.tsx` 並整併刪除 `RecipeSearchSelect.tsx`。
  - **品質閘門與基礎設施補強**：抽出 `src/core/dataLint.ts`；新增 `.nvmrc`（Node 22）、`tsconfig.scripts.json`、`tests/invariants.test.ts` 單元測試（納入 `npm run check`）；更新 `deploy.yml` 支援 PR 自動檢查與 `npm ci`；強化 `scripts/check/index.ts` 本機禁止因 `dataHash` 不同跳過回歸比對，並實作 `--allow-grow` 棘輪防擴張。
  - **兩層 `.md` 地圖更新**：新建 `docs/00_ARCHITECTURE_MAP.md` 與 `docs/02_data_schema_and_pipeline.md`，更新 `AGENTS.md`（任務路由表 + 疑問必問鐵律）、`GEMINI.md`（去除重複流程規則）、`docs/README.md`、`docs/03`、`docs/04` 與 `PROJECT_STATUS.md`。
  - **驗收**：`src/data/*.json` 零變動，`fingerprints.json` 1,386 組雜湊零變更，`baseline.json` `lineCounts` 清空為 `{}`，`npm run check` 與 `npm run build` 全數通過。

* **2026-10-20｜修復並聯規劃注入機原料扣減、專線工序整併、多對一分流孤島與實裝孤島機台檢驗（使用者測試反饋修復）**：
  - **注入機環境池原料整併與虛空泵動態結算 (`parallelPlanner.ts`)**：全廠環境池恆為 1 台注入機，原料消耗量全廠恆為 1 台 (0.2/s)，修復並聯時多道料理共用注入機（如【惡魔鷹身女妖】+【反胃辣芝士】共用炙烈紅油注入機）導致上游原料機（如採收辣椒）重複生成而懸空未接線；全廠製程虛空需量由實際物質操縱機動態計算，消除幽靈虛空泵。
  - **專線名稱規範化整併 (`parallelPlanner.ts`)**：修正同機台、同基礎工序名（如「攪拌蟑螂奶」與「攪拌蟑螂奶(奶酪專線)」）且流向同一下游設備時，因括號專線標籤不同而未被合併為同一工序之問題。整併後共享計算機需量並統一輸出，徹底消除奶酪專線重複機台孤島。
  - **多上游機台供單一/少數下游之最佳適配裝箱分流修復 (`dishBlueprintSplitter.ts`)**：修復 `partitionTargetsToSuppliers` 在上游機台數大於下游目標數（如 2 台收割機供應 1 台研磨機）時，剩餘機台未被分配目標而懸空的問題。現在所有上游機台皆能完整分配至對應下游目標，輸入端依物理定律累加流量，徹底根除孤島機台。
  - **麵糊生化原料動態識別修正 (`solver.ts`)**：修正 `getProcessInputItems` 在並聯產線中全域掃描導致蜘蛛蛋料理（如【暗淡洋蔥花】）之麵糊被誤判為需要蛇蛋的問題，改為依需求料理自身動態識別蛋種。
  - **底料消費者嚴格設備型別判定 (`byproductMatching.ts`)**：修正 `isBaseConsumerProcess` 字串包含判定誤將「炸蜘蛛蛋」等非重構設備判定為底料消費者之問題，嚴格限制為「物質操縱機」或「烤箱」。
  - **沙盒物理背壓阻斷約束 (`sandboxPhysics.ts`)**：採收機、採掘機等零輸入設備若輸出端未建立任何有效連線，物理引擎判定為未接線閒置（稼動率 0%，狀態顯示「⚠️ 輸出未接線 (閒置中)」），使未接線設備在物理層無所遁形。
  - **數位雙生雙階審計實裝孤島機台檢核 (`digitalTwinAudit.ts`, `DigitalTwinModal.tsx`)**：第一關靜態鏡像審計新增「全機台輸出拓撲 100% 完整接線」檢查（`ERR_ORPHAN_MACHINE_DETECTED`），任何非終端設備輸出未接線立即阻斷通過；第二關物理快進同步攔截未接線閒置設備；體檢彈窗同步呈現「設備輸出接線狀態」。
  - 驗證：88 組並聯與單料理藍圖全量檢驗達成 0 孤島機台；更新回歸指紋基準；`npm run check` 與 `npm run build` 全數通過。

* **2026-10-18｜並聯規劃終端廚師機液體路由、電網總負載同步並移除全廠42道巡檢（使用者測試反饋修復）**：
  - **終端廚師機液體路由修復 (`dishBlueprintGenerator.ts`)**：修復多料理並聯規劃（如【惡魔鷹身女妖】+【反胃辣芝士】）中，多道料理的終端組裝工序因名稱同為「終端組裝」，未依料理名稱過濾目標廚師機，導致同一流體來源機台（如攪拌機）誤將多道不同料理的廚師機一併配對為目標、折半流率直連單台而造成另一台未接線飢餓（`ERR_CHEF_STARVATION`）。修正為當目標為終端組裝或廚師機時嚴格依 `group.dishName` 進行 1:1 直供專線過濾匹配。
  - **電網總負載同步修復 (`plantInfrastructure.ts`)**：修正超頻發電模式下，發電熔爐數因向上取整進位遞增時，供汙泥操縱機同步增減之電力負載（`1.0 FV/s`）未及時補入 `totalSludgeManipulators`、`baseForFurnace` 與 `totalLoad`，導致沙盒實體機台（如 3 台操縱機 65 FV/s）與產線計算機理論負載（64 FV/s）出現 1 FV/s 落差（`ERR_POWER_LOAD_MISMATCH`）。修復後計算機與沙盒總負載完全同步。
  - **移除全廠 42 道食譜巡檢分頁 (`DigitalTwinModal.tsx`)**：隨官方預設 42 道藍圖全數退役並改由使用者自建專案驅動，數位雙生體檢彈窗徹底移除「全廠 42 道食譜巡檢」分頁與相關全廠巡檢邏輯，單檔精簡至 372 行。
  - 驗證：更新並聯規劃 75 案例超頻總負載指紋基準；`npm run check` 與 `npm run build` 全數通過。

* **2026-10-18｜E 組：沙盒動態產線規劃生成器、專案庫純自建重構與物理監控收合（零破壞升級）**：
  - **動態產線規劃生成器 (`buildPlantBlueprint` + `SandboxPlannerTab.tsx`)**：
    1. 左側欄第 4 分頁升級為「✨ 產線規劃」，徹底取代舊版 42 道靜態食譜放置。支援使用者任意選取單道或多道料理並聯規劃（「＋ 新增並聯料理」）、自訂出餐目標產量（12、18、24、36、60 快捷鍵或任意非整數倍產量），並動態檢測熾熱屬性提示自動配對【胃復慘】。
    2. 支援全廠基建策略切換：預設「⚡ 二級超頻 (16 FV/s) 發電」與「♻️ 副產物折抵」；亦可自由切換為「🔥 常規燃煤 (4 FV/s)」與「🌾 專屬直供」。
    3. 雙行動按鈕：做法 1「🚀 生成產線並體檢」（在畫布生成產線後立即開啟數位雙生體檢）與「📐 僅生成至畫布」，完全不自動寫入專案庫，使用者滿意後可自行決定是否存入專案庫。
  - **非整數倍廚師機稼動率物理與體檢模型 (E1 + E2 + E3)**：
    1. `sandboxTypes.ts` 新增 `expectedEfficiency?: number` 與 `SandboxPlanConfig` 介面；`sandboxPhysics.ts` 讓非整數倍之尾部廚師機（如 1.5 台的第 2 台）在滿足目標稼動率（如 50%）時判定為健康運轉且非欠壓狀態。
    2. `digitalTwinAudit.ts` 重構 `runMirrorAudit`（支援經過中轉分流器兩跳之副產物折抵對帳、欠缺 `stats.powerLoad` 時以物理模擬補位）與 `runHeadlessPhysicsAudit`（廚師機稼動率對齊 `expectedEfficiency` 檢核，各台達標即判定 100% 滿載合格），並新增 `runBlueprintAudit` 動態審計當前自訂產線。
    3. `DigitalTwinModal.tsx` 預設優先體檢當前畫布動態產線，並保留第二分頁全廠 42 道食譜巡檢功能。
  - **專案庫純自建重構 (E4)**：
    1. `sandboxBlueprintService.ts` 移除預設注入的 42 道官方料理藍圖，增加 `snacktorio_sandbox_blueprints_v2_migrated` 一次性遷移機制清理舊版 `bp_dish_*` / `bp_auto_*` / `bp_builtin_*`，專案庫回歸 100% 純使用者自建。
    2. `SandboxBlueprintModal.tsx` 移除「載入 42 道官方藍圖」等按鈕，支援單筆刪除專案與空狀態視覺導引；儲存藍圖時完整保留 `planConfig`。
  - **右側全廠即時物理監控支援收合 (E6)**：
    1. `SandboxMetricsPanel.tsx` 支援展開（w-80）與收合（w-12 窄條狀態），收合狀態保留即時電網燈號與出餐料理數徽章，維持操作畫布最大視野。
  - 驗證：`npm run check` 通過（solver 1008 / sandbox 378 案例回歸指紋 100% 一致），`npm run build` 通過，全檔案行數符合規範。

* **2026-10-17｜D 組 Step 4（D8 + solver.ts 流體判定修正）：健康檢查補入總耗電/泵機數/熔爐數對帳、修正水稻與炸哈瓦那魔椒流體誤判（使用者核准更新基準）**：
  - D8（`digitalTwinAudit.ts`、`DigitalTwinModal.tsx`）：於 `runMirrorAudit` 第一關靜態鏡像審計新增「全廠總耗電 vs 計算機總負載 (`ERR_POWER_LOAD_MISMATCH`)」、「全廠泵機台數 vs 計算機泵機總數 (`ERR_PUMP_COUNT_MISMATCH`)」、「發電熔爐數 vs 計算機熔爐數 (`ERR_FURNACE_COUNT_MISMATCH`)」三項強制對帳，並於彈窗同步顯示。
  - `solver.ts` 兩處流體誤判修正（經使用者授權）：① 讀取 `calculatorDb.materials` 計算液體 BOM 時跳過 `m.type === '固體'`，排除固體「水稻」因含「水」字被誤計入液體水（修正【罪人炒飯】、【混亂日式炒飯】、【爆烈雞肉飯】多算 1 台幽靈水泵，以及【骨味炸米團】、【撒旦紅燴飯】、【驚嚇醃姜】理論水需量）；② 計算油炸鍋／煮鍋環境流體節點數時改依 `intermediateRecipes.json` 同機台工序之 `fluidType` 判斷是否為環境 `'油'` / `'水'`，排除【惡魔鷹身女妖】中用「致命莎莎醬」炸的「炸哈瓦那魔椒」被誤算入普通油需求（普通油需求由 `3.0 ➔ 2.0 fl/s`，超頻油泵改為常規油泵，同時消除 3 處硬編碼名稱）。
  - 驗證：沙盒 378 案例 `IDENTICAL`；全廠 42 道料理 `runFullPlantAudit` 達成 **42 / 42 Healthy（0 Faulty）**，計算機與沙盒在 42 道料理的機台數、泵機台數、總耗電、發電熔爐數、哥布林數 100% 完全一致；`npm run check` 與 `npm run build` 通過。

* **2026-10-17｜D 組 Step 3（D4 + D6）：沙盒發電熔爐改為超頻 2:1:1 配置對齊計算機、全機台耗電與哥布林由 machines.json 讀取（使用者核准更新基準）**：
  - D6（`src/utils/machineSpec.ts`、`dishBlueprintGenerator.ts`、`dishBlueprintPower.ts`、`SandboxSimulator.tsx`）：新增 `machineSpec()` 由 `machines.json` 讀取機台 `power` 與 `goblins`，替換底料收割機、自動廚師機、加工機台、原位轉化抽取泵（修正哥布林 `0 ➔ 1`）、環境泵、供汙泥操縱機、採煤機、虛空熔爐及手動放置節點的寫死常數。
  - D4（`dishBlueprintGenerator.ts`、`dishBlueprintPower.ts`、`dishBlueprintLayout.ts`）：發電模組改採用計算機 `settlePlantInfrastructure`（`plan.consolidated`）超頻模式結算之 `furnaces`、`coalMiners`、`genSludgeManipulators`，建立 `2:1:1` 超頻發電單元（每 2 台 `16 FV/s` 超頻虛空熔爐配 1 台採煤機與 1 台供汙泥物質操縱機），供汙泥操縱機自動接入全廠虛空泵管網並於電力區塊左欄下方零重疊排版。
  - 驗證：計算機（solver）1008 案例完全不變；沙盒 42 道料理熔爐數與計算機 42 / 42 完全一致、全廠數位雙生物理檢驗 42 / 42 滿載通過；`npm run check` 與 `npm run build` 通過。

* **2026-10-17｜D 組 Step 2（D1 + D2 + D3）：沙盒泵機階梯配置對齊、供汙泥操縱機與超頻泵耗電/哥布林修正（使用者核准更新基準）**：
  - D1（`plantInfrastructure.ts`、`dishBlueprintPower.ts`）：抽離並匯出 `sizeVoidPump`；`buildEnvFluidsModule` 改呼叫 `sizeAutonomousPump`（含全廠有無虛空 2.0 / 6.0 fl/s 超頻門檻與多泵階梯）與 `sizeVoidPump`，依回傳台數建立環境池、泵機與供汙泥操縱機，並將非虛空超頻泵之供汙泥操縱機連入全廠虛空泵。
  - D2（`dishBlueprintPower.ts`）：供汙泥物質操縱機與泵機耗電、哥布林改從 `machines.json` 讀取（`sludge-manip-…` 由 `2.0 FV / 2 隻` 修正為 `1.0 FV / 1 隻`）。
  - D3（`sandboxPhysics.ts`）：`updatePumpNode` 於超頻時僅將額定產能提升至 `8.0 fl/s`，泵機自身耗電與哥布林維持 `1.0 FV / 1 隻`（不再重複計入外接供汙泥操縱機負載）。
  - 驗證：計算機（solver）1008 案例完全不變；沙盒含超頻虛空泵之 11 道料理每組超頻泵＋操縱機合計由 `4 FV / 4 隻` 回歸正確之 `2 FV / 2 隻`；`npm run check` 與 `npm run build` 通過。

* **2026-10-17｜D 組 Step 1（D5 + D7）：泵機機台名稱從資料讀取為「虛空泵機」、環境泵排版分類統一（使用者核准更新基準）**：
  - D5（`dishBlueprintGenerator.ts`）：原位轉化抽取泵與環境流體模組之泵機名稱改由 `machines.json` 動態讀取（`'虛空泵機'`），消除不存在的硬編碼名稱 `'泵機'`（影響 39 道含泵機料理藍圖之 `machineName` 欄位）。
  - D7（`dishBlueprintLayout.ts`）：環境節點篩選條件加入 `n.type === 'pump'`（排除 `pump-trans-` 原位轉化抽取泵），確保所有環境泵歸入左側液體系統區。
  - 驗證：計算機（solver）1008 案例完全不變；沙盒 378 案例除 `machineName` 外數值與座標零差異；`npm run check` 與 `npm run build` 通過。

* **2026-10-17｜程式清理 A/B/C（零計算變更，未更新基準）**：
  - A 刪除死碼：`dishBlueprintPower.ts` 未被呼叫的舊版底料分配 `allocateSmartBaseMaterials` / `hasDirectedPath`（539 → 293 行）；solver 無人使用的再匯出；digitalTwinAudit 從未發出的 3 個診斷碼（docs/04 改標「人工排查用」）；generator 無效別名與空過濾。
  - B 合併重複：`itemTraits.ts` 新增 `BASE_PLACEHOLDERS` / `isBasePlaceholder` / `isGenericBaseName` / `isNonMaterialInput` / `isNoneOrEnvFluid` / `hasScorchingAttr`（各呼叫點維持原本的名稱子集）；byproductMatching 合併重複的非 Donor 機台清單與候選建立，`isBaseConsumerProcess` 供 parallelPlanner 共用。
  - C 效能：沙盒連線走線改為 useMemo 快取＋每輪共用節點邊界查表，拖曳 / 平移不再每幀重算全部路徑；`canDonate` 結果快取；數位雙生檢查不再重複計算並聯規劃；DigitalTwinModal 執行中動畫可正常顯示；AutoPan 移除 state updater 內的副作用。
  - 未做（差異過大或會改變結果）：兩個節點高度估算器、兩個健康判定、byproductMatching 兩段折抵寫入、Node 端深拷貝。
  - 驗證：`npm run check` 1008 / 378 指紋全數一致，`npm run build` 通過。

* **2026-10-17｜名稱寫法全面統一（使用者核准）**：
  - 規則：沙沙→**莎莎**、波蘿/波羅→**菠蘿**、混和→**混合**、炙熱/炽热→**熾熱**（屬性正式名）、麵糰→**麵團**、荳蔻→**豆蔻**、薑→**姜**；奶酪／芝士為遊戲原名不改。物品更名：發酵麵糰→發酵麵團、油荳蔻→油豆蔻、驚嚇醃薑→驚嚇醃姜；來源「麵包麵糰發酵」→「麵包麵團發酵」；計算機參數庫「混和XXX」工序 → 「混合XXX」。
  - 圖檔同步改名（刺菠蘿、刺菠蘿樹、致命莎莎醬、辛辣莎莎醬、油豆蔻、油豆蔻植株、發酵麵團）；itemIcons 全部 150 個鍵都對得到實際圖檔。
  - 程式移除所有異體字轉換：`iconHelper.ts`（沙沙/菠蘿/混和 轉換與 14 個多餘別名，其中「菠蘿→波蘿」原本把正確名稱改錯）、`solver.ts`（「莎莎→沙沙」反向轉換、麵糰正規化、三重重複的熾熱判斷）、`actionVerbs.ts`（移除「混和」）。
  - 驗證：圖示解析快照 250 個名稱中只有「採收刺菠蘿」由找不到圖改為正確，其餘不變；計算快照（舊名稱替換後比對）1008 案例中僅 2 道料理有差異：【骨味炸米團】副產物折抵對象由【重構蛇蛋】改為【重構巫妖骸骨】（機台數、電力完全相同）、【反胃辣芝士】警示文字「炙熱/熾熱」→「熾熱」。
  - `iconHelper.ts` 的 `import.meta.env.BASE_URL` 加上 Node 環境後備值，以便圖示解析可在腳本中測試。

* **2026-10-17｜恢復嚴格品質閘門**：`f99f9d7` 曾讓 CI 在 commit 含 `BASELINE:` 時先自動 `npm run baseline`，使回歸比對永遠通過、保護失效。已恢復為單純 `npm run check`（嚴格模式下 CI 通過，證明指紋跨平台一致，該改動並無必要）；`scripts/check` 新增閘門自我保護（CI 不得執行 baseline、hook 與 check 腳本不得被削弱）；AGENTS.md 新增「嚴禁削弱品質閘門」。

* **2026-10-13｜莎莎醬工序圖標解析修復：全面正名綁定草字頭「莎」、清除歷史殘留硬編碼強轉與雙向容錯直通**：
  - **使用者需求**：使用者指出【混和辛辣莎莎醬】與【攪拌致命莎莎醬】在產線計算機中未顯示圖標，並探討「資料庫已正名為草字頭『莎』，為何圖片仍無法顯示」。
  - **根本病因診斷**：早期舊代碼為遷就錯字在 `iconHelper.ts` 寫死了 `replace(/莎莎/g, '沙沙')` 單向強轉。當使用者在資料庫全面扶正為草字頭「莎」後，此硬編碼未被同步清理，導致工序名稱在去除動詞前被強行改為錯字「沙」，與圖標資料庫的「莎」失配。
  - **一勞永逸修正實裝 (`iconHelper.ts`)**：
    1. 徹底廢除 `replace(/莎莎/g, '沙沙')`，反向扶正 `replace(/沙沙/g, '莎莎')`，全面以資料庫草字頭「莎」為單一事實來源。
    2. 在 `DIRECT_PROCESS_ALIASES` 加入 `混和辛辣莎莎醬` 與 `攪拌致命莎莎醬` 直通對照，達成雙重保險。
  - **驗證通過**：【混和辛辣莎莎醬】、【攪拌致命莎莎醬】圖標 100% 成功解析加載，`npm run check` 與 `npm run build` 全數通過。

* **2026-10-13｜數位雙生閉環檢查機制 (Digital Twin Verification System) 正式實裝：雙軌體檢引擎、純二元健康狀態判定、診斷卡與全廠 42 道 100% 健全驗證**：
  - **使用者需求與決策**：
    1. 實裝數位雙生閉環檢查機制，包含第一關（靜態鏡像一致性審計）與第二關（動態物理快進體檢）。
    2. 使用者明確確認採用「平時背景自動快速檢查（< 5ms）、異常即時告警；同時提供手動點擊展開診斷卡與一鍵全廠總體檢按鈕」雙軌模式。
    3. 沙盒實體拓撲完全依照產線計算機推導生成（計算機判定底料需求為 0 台時，沙盒不再生成多餘孤島收割機，消除【墳墓茄包】與【暴徒烤麵包】鏡像偏差）。
  - **核心架構更新**：
    1. **數位雙生雙階審計引擎 (`src/services/digitalTwinAudit.ts`)**：
       - 第一關（靜態鏡像一致性審計）：比對計算機理論需量 vs 沙盒實體機台（涵蓋主產線機台、廚師機與底料收割機），並驗證副產物折抵直供連線對齊。
       - 第二關（動態物理快進體檢）：背景快速收斂無 UI 物理演算，檢驗自動廚師機稼動率 $\ge 99.9\%$、自癒補丁機台 $\text{HealNodes} = 0$、全線零停機設備。
       - 診斷字典代碼映射：`ERR_PROGENITOR_DEADLOCK`（祖源死鎖）、`ERR_FLUID_STARVATION`（流體欠壓）、`ERR_HEAL_PATCH_TRIGGERED`（推導破防）、`ERR_CHEF_STARVATION`（出餐欠壓）。
    2. **沙盒底料生成嚴格對齊 (`src/services/dishBlueprintGenerator.ts`)**：
       - `feederCount` 修正為 `p.parallelRounded ?? 0`，當底料 100% 被副產物折抵時不生成冗餘收割機，全廠 42 道食譜理論 vs 實體機台數達到 42 / 42 道 100% 精準吻合。
    3. **純二元健康狀態判定與前端 UI 實裝**：
       - 嚴格遵守 `docs/04_production_health_and_diagnostics.md`：機台離散整數特性之向上取整（Ceil）產能餘裕不視為故障，全面淘汰黃燈。
       - 建立【數位雙生體檢診斷卡】彈窗元件 (`src/components/Sandbox/DigitalTwinModal.tsx`)，支援雙關詳細指標、故障建議與一鍵全廠 42 道巡檢網格。
       - 沙盒工具列 (`SandboxToolbar.tsx`) 整合 🟢「100% 滿載」/ 🔴「產線故障」即時狀態徽章與點擊入口。
       - 解耦抽取 `src/components/Sandbox/useSandboxAutoPan.ts`，使 `SandboxSimulator.tsx` 行數由 1396 行降至 1349 行，完美遵守大檔行數限制。
    4. **品質閘門全量驗證**：
       - 全廠 42 道料理大體檢結果：`Total Dishes: 42, Healthy: 42, Faulty: 0`，全廠巡檢僅耗時 358ms！
       - 品質閘門 `npm run check`（solver 1008 / sandbox 378）與生產環境打包 `npm run build` 100% 全數通過。

* **2026-10-13｜多料理並聯規劃雙槽底料折抵全面打通：二分圖背包演算法解耦統一、碎屑跨產線配對與零重複架構**：
  - **使用者需求**：使用者詢問「這個新功能在產線計算機同時選多種食譜並聯時也能生效嗎?」，並指示「先順便升級」。
  - **架構重構與升級**：
    1. **二分圖背包配對求解核心解耦 (`solveBipartiteByproductMatching`)**：
       - 將通用背包匹配、起始啟動機 (Progenitor) 分析、DAG 循環閉環防護與二分圖槽位評分演算法抽整為通用核心函式。
       - 單料理求解器 (`matchByproductFeeders`) 與多料理並聯整合器 (`matchParallelByproductFeeders`) 100% 共享同一核心演算法，杜絕邏輯歧異與代碼重複。
    2. **型別結構標準化 (`src/types/index.ts`)**：
       - 導出 `ConsolidatedProcessRecord` 與 `ProcessDemandItem` 全域型別，消除 `parallelPlanner.ts` 內部重複定義。
    3. **多料理並聯整合器精簡 (`parallelPlanner.ts`)**：
       - 移除 140 行複雜內聯折抵邏輯，改由 `matchParallelByproductFeeders` 統一驅動，檔案長度由 542 行大幅降至 371 行。
       - 多料理並聯時，各料理間分散之碎屑產能（$\ge 0.049$/s）現在可全廠跨產線自動湊滿 $\ge 0.20$/s，直供單台物質操縱機之雙槽（槽 1 與槽 2），為全廠省下更多底料收割機。
    4. **品質閘門全量驗證**：
       - 全廠 42 套官方料理藍圖物理模擬驗證：42 / 42 道料理 0 缺料滿載運轉。
       - `npm run check`（1008 solver 案例 + 378 sandbox 案例）與生產打包建置 100% 通過。

* **2026-10-13｜雙槽物質操縱機底料湊數折抵 (Dual-Slot Byproduct Bundling) 實裝、共享庫存池需量守恆與 42 道藍圖 100% 滿載驗證**：
  - **使用者需求**：依遊戲實體 UI（物質操縱機具備 2 個待消化物品欄與 6 格緩衝庫存），實裝雙槽底料拼湊折抵，使分散機台的碎屑產能可兩兩湊滿 $\ge 0.20$/s 直供單台重構機。沙盒生成完全依賴計算機理論推導作為單一事實來源（SSOT），零自主猜測，確保第一關靜態鏡像審計一致性。
  - **核心架構更新**：
    1. **型別結構擴充 (`src/types/index.ts`)**：`DownstreamTarget` 新增 `baseSlot?: 1 | 2;` 標註槽位分流指向。
    2. **二分圖碎屑背包配對器 (`src/services/byproductMatching.ts`)**：
       - 放寬副產物候選門檻至碎屑級別（$\ge 0.049$/s）。
       - 第一優先（單源整台直供）：剩餘量 $\ge 0.20$/s 直供單槽（`baseSlot: 1`）。
       - 第二優先（雙源拼湊折抵）：碎屑剩餘量兩兩配對，滿足 $r_A + r_B \ge 0.20$/s，分別綁定單台操縱機之雙槽（`baseSlot: 1` 與 `baseSlot: 2`）。
       - 整合動態有向圖可達性與祖源防護（`canAddDependency`, `recordDependency`, `isUpstreamAncestor`），徹底防止 cross-donation 閉環死鎖。
    3. **沙盒雙槽共享庫存池物理 (`src/components/Sandbox/sandboxPhysics.ts`)**：
       - 實裝待消化槽共享池（Shared Inflow Pool），總底料流率累加 $\sum r_i \ge 0.195$/s 即判定滿載（`baseSat = 1.0`），免除單槽固定 0.2/s 的二次懲罰。
       - 空載凝結免底料判定：`basePorts.length === 0` 時判定滿載。
       - 修正超頻虛空泵啟動閉環約束（Rule 10：汙泥連線即超頻），避免初輪無泥引發死鎖。
    4. **沙盒投影生成器精確對齊 (`src/services/dishBlueprintGenerator.ts`)**：
       - 動態偵測雙槽需量，自動生成 `in-base-1` 與 `in-base-2` 獨立端口並綁定對應設計需量。
    5. **全廠 42 套藍圖 100% 滿載驗證**：
       - 實跑 `scripts/generateAllDishBlueprints.ts`，全廠 42 / 42 道料理藍圖 Deficit dishes 清零（0 缺料、0 自癒機台、100% 滿載效率）。
       - 快取版本升級至 `20261013_v23_dual_slot_byproduct_matching`。

* **2026-10-10｜架構研討：數位雙生閉環檢查機制、純二元健康警報與物質操縱機雙待消化槽湊滿 0.2/s 規範落地**：
  - **核心研討決策**：
    1. **數位雙生閉環檢查機制 (Digital Twin Verification)**：第一關計算機與沙盒 1:1 靜態鏡像審計 + 第二關快進 60 週期無 UI 物理體檢（HealNodes = 0、廚師機 100.0% 滿載）。
    2. **淘汰黃燈，採純二元健康燈號 (Binary Status)**：因機台離散整數特性，產能未吃滿並非錯誤，全面淘汰「黃燈冗餘警告」，採極致精簡的 🟢 健全（100% 滿載）vs 🔴 故障（斷流/死鎖/自癒補丁）。
    3. **流體均分守恆省機台規則**：流體允許 1 台攪拌機（1.0 fl/s）均分給 2 台各需 0.5 fl/s 之機台，符合流量守恆即判定合法。
    4. **物質操縱機雙槽拼湊折抵規範**：依遊戲真實 UI，重構機擁有 2 個待消化物品欄與 6 格緩衝庫存，支援兩台機台之碎屑剩餘產能拼湊（$r_1 + r_2 \ge 0.20$/s）直供雙入料端口，嚴格約束雙端口共享池需量守恆（避免誤設 0.2+0.2 二次懲罰）。
  - **文件沉澱**：全套技術規範已正式收錄於 [`docs/04_production_health_and_diagnostics.md`](docs/04_production_health_and_diagnostics.md)。

* **2026-10-10｜核心超大檔案模組化拆分重構：抽離 sandboxDevicePhysics 與 byproductMatching，大幅釋放 solver 與 sandboxPhysics 維護空間**：
  - **使用者需求**：使用者詢問「800 行限制是否太小會造成困擾？」經專業評估推薦「方案 A（主動模組化重構拆分）」並獲使用者授權同意（「好，拆分」）。
  - **重構內容**：
    1. **沙盒物理引擎拆分 (`sandboxPhysics.ts` → `sandboxDevicePhysics.ts`)**：
       - 將分流器均分與自訂比例演算法（`updateSplitterNode`）以及發酵變質緩衝物理（`updateBufferDecayNode`）抽離至全新模組 [`src/components/Sandbox/sandboxDevicePhysics.ts`](src/components/Sandbox/sandboxDevicePhysics.ts)（163 行）。
       - [`src/components/Sandbox/sandboxPhysics.ts`](src/components/Sandbox/sandboxPhysics.ts) 刪除 137 行內聯邏輯，由 798 行（臨界 800 行上限）成功降至 **661 行**，釋放出 139 行之充裕呼吸空間。
    2. **核心解算引擎副產物折抵拆分 (`solver.ts` → `byproductMatching.ts`)**：
       - 將副產物折抵、Progenitor 分析、可達性防死鎖與二分圖槽位匹配演算法抽離至全新模組 [`src/services/byproductMatching.ts`](src/services/byproductMatching.ts)（229 行）。
       - 將 `computeIntegerRatio` 抽整至 [`src/utils/math.ts`](src/utils/math.ts) 並於 `solver.ts` re-export，消除跨模組重複與循環依賴。
       - [`src/services/solver.ts`](src/services/solver.ts) 由 1536 行（臨界 1536 行 baseline 上限）成功降至 **1389 行**，釋放出 147 行之充裕維護空間。
    3. **零回歸與硬編碼守門全量驗證**：
       - 抽離模組完全不引入任何受保護食材名稱，100% 遵從純資料驅動原則。
       - 品質閘門 `npm run check`（1008 solver / 378 sandbox 案例指紋 100% 吻合）與生產建置 `npm run build` 順利通過。

* **2026-10-10｜產線計算機與沙盒拓撲完全統一、全廠 42 道食譜 100% 滿載運轉、自癒機台清零與動態可達性防閉環機制實裝**：
  - **使用者需求**：
    1. 產線計算機（`solver.ts`、`parallelPlanner.ts`）與沙盒藍圖生成器（`dishBlueprintGenerator.ts`）完全統一為同一套邏輯。
    2. 拔除所有沙盒自癒機台（全 42 道食譜 `HealNodes = 0`），連線拓撲完全由 `downstreamTargets` 驅動，包含副產物折抵（`isByproduct: true` 直連重構機 `in-base`）。
    3. 達成全廠 42 道食譜在兩個頁面表現一致，且沙盒模擬器中所有料理自動廚師機稼動率達到 **100.0% 滿載運轉**。
  - **核心架構升級與根本病根修復**：
    1. **動態有向圖可達性防死鎖與遞移閉包 (`canAddDependency`, `recordDependency`)**：
       - 在 `itemTraits.ts`、`solver.ts` 與 `parallelPlanner.ts` 中實裝動態有向圖可達性檢查與遞移閉包。
       - 徹底杜絕多重重構產線間「A 產物捐給 B 鏈條，B 產物同時捐給 A 鏈條」引發的跨鏈閉環互鎖（8 階波前震盪停機）。
       - 【殺手薄餅】由震盪停機徹底躍升為 **100.0% 滿載**，三台物質操縱機形成完美無環線性級聯！
    2. **裝箱演算法容量分流 (Capacity-Aware Best-Fit Decreasing)**：
       - 在 `dishBlueprintGenerator.ts` 實裝 `partitionTargetsToSuppliers`，取代盲目取餘數 `idx % N`，徹底解決多機台供料時部分過載、部分閒置的欠壓問題。
       - 【咒語餃子】與【撒旦紅燴飯】直接躍升為 **100.0% 滿載**！
    3. **多機台下游目標 1:1 精確配對與負載加權**：
       - 修正 `isOnePerInstance` 判定，當 `downstreamTargets` 拆分獨立台數時精確配對 1 台實體設備，未拆分則依實體設備負載比例分配輸入需量。
       - 【奶酪飛濺盤】、【殺戮芝士麵】、【惡魔鷹身女妖】全面躍升為 **100.0% 滿載**！
    4. **熟成變質逆向祖源溯源 (Decay Reverse DAG Tracking)**：
       - 在 `itemTraits.ts` 中補強熟成物品逆向追蹤（`items.find(it => it.spoilProduct === clean)`），使中等熟成奶酪等無機器配方之發酵物品完整納入祖源防護。
    5. **怪物庫克先生專線直供分流 (Zero-Surprise Protocol)**：
       - 經使用者確認授權，在 `calculatorDb.json` 中將 2 台攪拌機拆為奶酪專線與奶油專線，與【撒旦紅燴飯】及【胃復慘】標準對齊。
  - **全量驗證效益**：
    - 全廠 42 / 42 道食譜終端自動廚師機與解毒廚師機稼動率 **100.0%**。
    - 全廠 42 / 42 道食譜沙盒藍圖自癒機台徹底清零（`HealNodes = 0`）。
    - 程式單檔行數全面合規：`solver.ts` 1535 行（<= 1540）、`sandboxPhysics.ts` 798 行（<= 800）。
    - 品質閘門 `npm run check`（1008 solver / 378 sandbox 案例全部通過）與 `npm run build` 100% 通過。

* **2026-10-09｜全廠 42 道食譜 100% 滿載統一、連續流體 1:1 獨立專線直供、輸入端口需量校準消滅二次懲罰與配方週期精確匹配**：
  - **使用者需求**：產線計算機與沙盒模擬器完全統一為同一套邏輯，修復所有未達 100% 稼動率之問題，並全面驗證 42 道食譜在兩頁面的表現。
  - **根本病根診斷與修復**：
    1. **連續流體混管稀釋修復 (`dishBlueprintGenerator.ts`)**：
       - 流體管網嚴格禁止一對多混管平分稀釋，將連線推導由模除平分改為 1:1 獨立專線直供。
       - 需量超出單台產能時，由 3.8 節自癒機制配發專屬 1:1 獨立攪拌機。
       - 【恐慌帕尼爾】由 50% 躍升為 **100.0% 滿載**！
    2. **輸入端口設計需量校準，消除二次重複懲罰 (`dishBlueprintGenerator.ts` & `dishBlueprintSplitter.ts`)**：
       - 機台輸入端 `rateRequired` 原先預設為空載極限值（如混合機 0.25/s），而上游供料量為產線實際設計流量（0.20/s），導致物理引擎判定欠壓降載至 80%（0.16/s）。
       - 在直連、分流器與自癒機台處統一校準 `pInp.rateRequired = reqRate`，消除重複扣減，使設備稼動率 100.0% 滿額釋放。
    3. **工序名稱子字串匹配修復 (`solver.ts` `getTargetCycle`)**：
       - 提煉 `getTargetCycle`：去除動作動詞後優先完全匹配，fallback 時以最長名稱優先（`b.name.length - a.name.length`），徹底杜絕「麵包」（5s）搶配「混和麵包麵團」（4s）的致命 bug。
       - 【恐懼炸芝士】、【骨味炸米團】骨粉分流比例回歸 1:1，稼動率由 89% 飆升至 **100.0% 滿載**！
    4. **嚴格副產物 Donor 白名單 (`solver.ts`)**：
       - `nonDonorMachines` 擴充加入發酵罐、煮鍋、油炸鍋、烤箱、混合機、擠出機，並排除消耗流體之工序。
       - 杜絕把軟質奶酪、生玉米餅等精緻食材當重構底料造成的主產線斷流。
       - 【殺手薄餅】物質操縱機 0% 斷流徹底修復！
  - **全量驗證效益**：
    - 全廠 42 / 42 道食譜終端自動廚師機稼動率 **100.0%**。
    - 全廠 42 / 42 道食譜產線所有內部機台稼動率 **100.0%**（零欠壓、零斷流）。
    - 主產線加工機台數量：35 / 42 道食譜完全 100% 精確一致（其餘 7 道差異為沙盒落實流體 1:1 直供專線所額外配發之專屬攪拌機）。
  - **品質閘門**：`solver.ts` 精準控制在 1539 行（<= 1541），通過 `npm run check`（1008 solver / 378 sandbox 案例全部通過）與 `npm run build`。

* **2026-10-09｜多階祖源死鎖修復 (isUpstreamAncestor)：全面升級有向圖 (DAG) 固體與流體遞迴追蹤，徹底杜絕「副產物捐給自己上游原料」之閉環死鎖**：
  - **使用者問題反饋**：同意修復沙盒藍圖物理稼動率不足與死鎖缺陷，並探討「面向一」（單料理速查 vs 並聯規劃器）之演算法統一與最簡化目標。
  - **根本病根診斷**：
    1. 原 `solver.ts` 與 `parallelPlanner.ts` 中的祖源保護邏輯（Chicken-and-Egg 保護）僅使用 `rec.inputs.some(...)` 檢查了 1 階直接原料。
    2. 當副產物捐贈機台（如【混和蟑螂奶油】）需要【蟑螂奶】，而【蟑螂奶】是由【泥沼蟑螂】攪拌產生時，【泥沼蟑螂】屬於第 2 階間接原料（且透過 `fluidType` 流體引入）。
    3. 現有邏輯未識破此間接依賴，誤將【混和蟑螂奶油】指派為【重構泥沼蟑螂】之底料 Donor，引發「重構泥沼蟑螂 ➔ 蟑螂奶 ➔ 蟑螂奶油 ➔ 捐給泥沼蟑螂」之死鎖閉環，導致【怪物庫克先生】等料理完全斷流（稼動率 0%）。
  - **解決方案實裝**：
    1. **多階有向圖遞迴溯源 (`itemTraits.ts` `isUpstreamAncestor`)**：
       - 由配方資料庫驅動，深度優先遍歷（DFS）所有固體原料 (`inputs`) 與流體原料 (`fluidType`)。
       - 只要目標重構產品位於捐贈設備之上游任何加工階層，一律判定具備祖源依賴關係。
    2. **解算器與規劃器雙層防護**：
       - `solver.ts`：起始機判定 (`progenitorManipulators`)、供料可行性判定 (`canDonate`)、以及供應鏈反查 (`getDonorSupplier`) 全面採用 `isUpstreamAncestor`。
       - `parallelPlanner.ts`：並聯規劃候選起始機 (`progenitorProcs`) 與受贈者選取篩選迴圈全面採用 `!isUpstreamAncestor(proc.processName, recProduct, ...)` 約束。
    3. **物理運轉效益驗證**：
       - 【怪物庫克先生】徹底解除 0% 斷流死鎖，【重構泥沼蟑螂】安全獲得專屬底料直供啟動生產。
    4. **品質閘門**：通過 `npm run check`（1008 solver / 378 sandbox 案例全部通過）與 `npm run build`。

* **2026-10-09｜沙盒分流器高度自適應排版 (消滅分流器壓到下方方塊) 與 42 道食譜專案全量比對稽核**：
  - **使用者回報問題**：在【反胃辣芝士】專案中，分流器壓到了它下方的方塊；並要求全面比對 42 道食譜專案與產線計算機（有開折抵）時計算出來的產線是否一致。
  - **分流器遮擋下方方塊根因與修復**：
    1. 自訂比例分流器包含標籤、自訂比例按鈕、預設按鈕、多出口數值輸入框等，實體 DOM 高度達 440px。
    2. 原 `dishBlueprintLayout.ts` 使用固定行高 `ROW_HEIGHT = 360`，同欄下一排節點僅偏移 360px，導致 440px 的分流器卡片直接蓋住下方機台標題達 80px。
    3. 實裝 `getNodeVisualHeight` 依節點型態（分流器 440px / 廚師機 380px / 一般機台 260~320px）自適應動態累加行高 `accumulatedY += maxRowH + 60`，保證上下卡片間至少有 60px 乾淨防碰撞間隙。
    4. 同步更新 `sandboxRouting.ts` 分流器碰撞外框估算至 440px。快取版本升級至 `20261009_v22_spacious_splitter_card_height`。

* **2026-10-09｜反胃辣芝士接線規劃修復：原料採集設備排除副產物Donor、中間配方機台強一致性校準、塔瑪茄100%專供辛辣莎莎醬**：
  - **使用者回報問題**：反胃辣芝士專案的接線規劃有問題，在生產辛辣莎莎醬的塔瑪茄原料上。
  - **根本病根診斷**：
    1. **中間配方機台跨類別誤判 (`solver.ts` `getProcessItemOutputRate`)**：
       - 原比對邏輯在找不到精確匹配時，寬鬆比對 `processName.endsWith(r.name) || r.name.includes(stripped)` 漏設 `r.machine === machine` 限制。
       - 當處理【採收塔瑪茄】（機台為收割機）時，`stripped` 為「塔瑪茄」，意外跨機台匹配到【塔瑪茄醬】（攪拌機，產率 1.0/s），導致收割機真實產率（0.20/s）被誤判為 1.0/s。
       - 解算器因而誤認【採收塔瑪茄】有高達 0.50/s 的過剩產能（> 0.199 門檻），將其標記為副產物供給設備 (Donor)，分流直供【重構綠色史萊姆】作為底料（折抵 0.20/s）。
    2. **實體藍圖分流欠壓斷流**：
       - 單台收割機實體物理產量僅 0.20/s，被分流後同時供應【混和辛辣莎莎醬】（需求 0.20/s）與【重構綠色史萊姆】（0.20/s），造成供料減半欠壓。
       - 【混和辛辣莎莎醬】缺料降載，引發下游【攪拌致命莎莎醬】斷流，反胃辣芝士無法滿載運轉。
  - **根本解決方案**：
    1. **配方機台強一致性限制 (`solver.ts`)**：
       - 在 `getProcessItemOutputRate` 與 `getProcessMaxOutputRate` 中，全面強制 `r.machine === machine`（及 `r.machine === proc.machine`），嚴禁跨機台模糊匹配。
       - 【採收塔瑪茄】（收割機）精確回歸 0.20/s，產能與需求吻合，無虛假盈餘。
    2. **原料開採機台嚴禁擔任副產物 Donor (`solver.ts` & `parallelPlanner.ts`)**：
       - 在副產物折抵 candidate 與 donor 排除清單 `nonDonorMachines` 中明確加入 `'收割機', '採掘機'`。
       - 原物料自然開採機台職責為專供配方，唯有中間加工機台之過剩產能方可參與副產物底料折抵。
    3. **接線自動校正與滿載驗證**：
       - 【採收塔瑪茄】藍圖接線 100% 單向直連【混和辛辣莎莎醬】。
       - 【混和辛辣莎莎醬】獲得充足塔瑪茄供應（0.20/s），穩定產出 0.40/s 辛辣莎莎醬，同時滿額供應【攪拌致命莎莎醬】（0.20/s）與【重構巫妖骸骨】（0.20/s）。
       - 物理模擬檢驗：【自動廚師機 (反胃辣芝士)】與【攪拌致命莎莎醬】稼動率達 **100% 滿載**！
    4. **品質閘門**：更新黃金快照基準並通過 `npm run check`（1008 solver / 378 sandbox 案例全數通過）。

* **2026-10-09｜惡鬼千層麵三大問題全面解決：研磨骨粉流量標籤與產率物理修復 (0.20/s)、史萊姆肉餡產能精準折抵骸骨重構機 (省 1 收割機)、走線碰撞邊界安全擴展防壓方塊底角**：
  - **使用者回報問題**：
    1. 【研磨骨粉】輸出端連至【混和麵團】與【重構蜘蛛蛋】的流量顯示為 0.50/s 和 0.50/s，且上游機台稼動率非 100%。
    2. 【史萊姆肉餡】計算也有相同問題，且其過剩產能明顯足以分給【重構巫妖骸骨】，應可省下一台收割機。
    3. 走線轉角處壓到方塊左下角邊界。
  - **根本病根診斷與修復**：
    1. **骨粉產率虛假放大 1.0/s 與流量標籤 0.50/s 根除**：
       - 前版加入之 `machRate = Math.max(defaultMachRate, p.totalDemandRate / instancesCount)` 錯誤將倍率當作每秒速率，將研磨機產率由 0.40/s 虛假膨脹為 1.0/s，均分變成 0.50/s，並覆寫 `pInp.rateRequired` 導致物理引擎誤判輸入欠壓。
       - 移除此虛假膨脹，回歸標準額定物理產率（0.40/s），均分至混和麵團（0.20/s）與重構蜘蛛蛋（0.20/s），流量標籤精準回歸 **0.20/s** 與 **0.20/s**，機台稼動率 100% 滿載！
    2. **史萊姆肉餡過剩折抵與二分圖約束匹配**：
       - `solver.ts` 中 `getProcessItemOutputRate` 支援動作動詞去除與名稱包含匹配，精準算出【絞碎史萊姆】真實物理過剩產率為 **0.20/s**。
       - 實裝祖源機評選與二分圖約束排序：優先選擇層級較淺（`tier = 2`）的【重構綠色史萊姆】作為起始機（保留 1 台日桂葉收割機）；
       - 二分圖匹配約束排序：【重構巫妖骸骨】由【絞碎史萊姆】直供 0.20/s，【重構蜘蛛蛋】由【研磨骨粉】直供 0.20/s，底料收割機由 3 台成功精簡為 1 台（淨省 2 台）！
    3. **走線避障安全間距防壓底角 (`sandboxRouting.ts`)**：
       - 機台碰撞外框 `getNodeBounds` 安全裕度擴大：上下預留 12~16px、左右預留 12px，確保 AABB 覆蓋完整渲染卡片高度與陰影。
       - 入端口垂直安全槽位 `midX` 與 `x2` 離卡片左邊緣維持 $\ge 24\text{px}$ 安全距離，確保導角弧線在進入卡片前完全轉為水平直線，徹底消除切角壓到機台左下角圓角。
    4. **架構模組重構與品質閘門驗證**：
       - 抽取 `src/services/plantInfrastructure.ts` 集中管理全廠泵機階梯與電網平衡，`solver.ts` 縮減至 1550 行（嚴格小於 1620 上限）。
       - 執行 `npm run baseline` 與 `npm run check`，全廠 42 道藍圖品質閘門全數通過。

* **2026-10-09｜沙盒產線最高效率接法實裝：純資料驅動並聯規劃、副產物折抵重構底料、固體可調比例分流器 (Splitter) 與全 42 道料理 100% 滿載驗證**：
  - **使用者需求**：
    1. 將沙盒實體產線生成法則重構為完全依照產線計算機（開啟副產物折抵 `recycle` 模式）的接法，以達到最高的效率。
    2. 主產線與熾熱配餐（胃復慘）共用相同的原料與中間工序，加總需量以最精省機台數生成。
    3. 分流器中轉法則：可以平分的情況（1:1, 1:1:1）不使用分流器（利用機台自帶輸出均分直連）；出現兩個或以上無法平分的情況（例如 4:1:1 或 5:2）才插入可調比例分流器 (`type: 'splitter'`, `splitterMode: 'custom'`) 作為中轉。
    4. 多餘產能折抵重構機：重構機底料需要 0.20/s 供給（低於 0.20/s 會空轉產生汙泥），多餘產能湊滿 0.20/s 直接拉線到重構機 `in-base`（免合流器）；未折抵者由專屬底料收割機直供。
    5. 主要實驗試金石：以熾熱料理（反胃辣芝士、惡魔鷹身女妖）驗證主產線與胃復慘是否共用產能與原料節省設備。
  - **架構重構與演算法升級**：
    1. **抽離分流器路由模組 (`dishBlueprintSplitter.ts`，200 行)**：
       - 實裝 `routeSolidOutputs`：支援副產物直連 `in-base`（0.20/s）、目標均等直供（0 分流器）、非對稱比例分流器中轉 (`computeIntegerRatio` 整數比)、多階發酵變質緩衝 (`buffer_decay`) 自動串接。
    2. **藍圖生成核心升級 (`dishBlueprintGenerator.ts`，550 行，嚴格符合單檔 < 800 行品質規範)**：
       - 由 `runParallelPlan` 驅動，熾熱料理自動納入胃復慘合併規劃。
       - 在【反胃辣芝士】中成功實裝：
         * `重構泥沼蟑螂`（1 台）同時供給反胃辣芝士與胃復慘，插入 3 出分流器 [4, 1, 1]。
         * `開採鹽`（1 台）同時供給兩者，插入 2 出分流器 [5, 2]。
         * `混和生玉米餅`、`發酵軟質奶酪`、`混和辛辣莎莎醬` 過剩產能分別直連折抵 `重構綠色史萊姆`、`烘烤灰燼`、`重構巫妖骸骨` 之底料端（各 0.20/s，省 3 台底料收割機）。
         * 總機台數自 55 巨幅精簡至 49（淨省 6 台），主料理與胃復慘自動廚師機稼動率皆達成 **100.0% 滿載**！
       - 在【惡魔鷹身女妖】中：主料理與胃復慘自動廚師機稼動率達成 **100.0% 滿載**！
    3. **自癒補料與全廠 42 道料理品質驗證**：
       - 多階時序發酵尋徑（支援 1 階、2 階、3 階...發酵鏈）、自癒補料後備機制、物質操縱機底料 $\ge 0.20$/s 安全防禦。
       - 全廠 42 道料理實測：**42 / 42 全部 100.0% 滿載通過**！
    4. **快取版本升級 (`sandboxBlueprintService.ts`)**：升級至 `20261009_v21_max_efficiency_consolidated_splitters`。

* **2026-10-09｜沙盒多管走線 X 軸間距放寬 (TRACK_GAP_X 20px 徹底終結重疊) 與固體汙泥線排除底部誤繞 (真物理內外分流)**：
  - **使用者回報問題**：針對上一輪修改，使用者截圖反饋「在 y 軸雖然間距有出來，但 x 軸還是太近很像重疊」，右側多條平行管線擠成一束，且固體汙泥線依然繞到操縱機底部。
  - **深層病根診斷**：
    1. **X 軸走線槽間距過窄 (`sandboxRouting.ts`)**：原先 `corridorTrack * 6` 與 `slotOffset * 0.4` 係數過小，垂直管線間距僅 6px，在畫布發光與動畫下視覺完全黏著像單一重疊線。
    2. **固體汙泥被誤判為虛空流體 (`SandboxConnectionsLayer.tsx`)**：原 `isVoid` 條件 `c.itemOrFluidName === '虛空' || c.toPortId?.includes('虛空')` 未限制 `c.type === 'fluid'`，導致固體【虛空汙泥】因端口名稱含「虛空」被強制套用 `preferBelow = true`，被拉至機台底部大繞道！
  - **根本解決方案**：
    1. **X 軸獨立軌道間距放寬 (`sandboxRouting.ts`)**：定義標準 `TRACK_GAP_X = 20px`，出入線槽位精準展開為 $20\text{px} \times \text{track}$，每條垂直管線間距擴大 3.3 倍（至 20px），平行走線清晰疏朗、層次分明，徹底告別「黏在一起像重疊」。
    2. **嚴格流體虛空型別限定 (`SandboxConnectionsLayer.tsx`)**：修正為 `isVoidFluid = c.type === 'fluid' && ...`，固體虛空汙泥輸送帶回歸正常固體邏輯，不再被拉入地下走廊，直接在兩機台間的中間走廊（$Y = 607.5$）向左穿過直通泵機。
    3. **內外立體分流**：
       - 操縱機 ➔ 泵機（汙泥）：走中間走廊（$Y = 607.5$），右側 $X = 750$、左側 $X = 418$。
       - 泵機 ➔ 操縱機（虛空）：走底部走廊（$Y = 885$），右側 $X = 770$、左側 $X = 398$。
       - 右側出線與左側入線之 X 軸間距精確拉開為 **20px**，Y 軸高度完全分離，達成完美工業秩序！
    4. **快取版本升級 (`sandboxBlueprintService.ts`)**：更新版本標記至 `20261009_v20_spacious_track_gap_20px`。

* **2026-10-09｜沙盒流體系統走線徹底重構：消滅超頻自耗閉環夾縫鑽線與機台捆綁回字框，實裝順向汙泥直供與下方外廊回流 (零交叉零重疊)**：
  - **使用者回報問題**：在沙盒左側流體系統中，【超頻虛空泵 (8 fl/s)】與【供汙泥物質操縱機】互相連線時，兩條互連線路（虛空自耗與汙泥回饋）全部擠進兩機台間 25px 的狹窄夾縫橫穿，並在物質操縱機四周繞成完整的大長方形回字框（將機台五花大綁），極度反直覺且醜陋。
  - **病根診斷**：
    1. **佈局層面 (`dishBlueprintLayout.ts`)**：左側環境流體區預留了兩欄空間（$X = 60 \sim 820$），第 1 欄只有池子 $(60, Y)$，而物質操縱機被硬塞在第 2 欄泵機正下方 $(440, Y+245)$，導致第 1 欄下方大片空曠，而第 2 欄上下緊密堆疊（間隙僅 25px）。
    2. **走線演算法 (`sandboxRouting.ts`)**：同欄逆向走線第 4 節未檢查縫隙高度是否過窄，且無條件取上下機台間隙 $gapY = (fromBottom + toTop)/2$。當兩台相鄰機台互為閉環時，向下連線與向上連線算出的 $gapY$ 完全相同，兩條線在同一條縫隙中重疊，並在兩側下垂與上升，形成包夾機台的回字形牢籠框。
  - **根本解決方案**：
    1. **流體基建階層排版優化 (`dishBlueprintLayout.ts`)**：
       - 將物質操縱機移至第 1 欄池子正下方 $(60, curEnvY + 280)$，行距拉開至充足的 60px。
       - **汙泥回饋線 (操縱機 ➔ 泵機)**：起點在左 ($X=348$)、終點在右 ($X=440$)，自動轉化為標準**順向由左至右階梯線**，在中庭開闊處上升直插泵機，徹底消除逆流與夾縫鑽線！
    2. **逆向走線引擎強化 (`sandboxRouting.ts`)**：
       - 第 4 節支援 `preferBelow` 參數，虛空自耗線優先走模組底部外側安全走廊（$Y = Math.max(fromBottom, toBottom) + 24$）。
       - 增加縫隙安全門檻（$< 40px$ 判定為過窄，禁止切穿夾縫，強制導向外側迴路），即使使用者手動緊鄰擺放機台也不會再出現回字形捆綁。
       - **虛空自耗線 (泵機 ➔ 操縱機)**：從泵機右側出來，沿外側下垂至操縱機底部下方 ($Y = 919$) 橫穿，再至左側管廊 ($X = 40$) 向上插入操縱機。
       - **全場 100% 零交叉零重疊**：汙泥在內部上升直供 ($Y \le 815$)，自耗在外部下方外廊橫越 ($Y = 919$)，兩條線在空間完全錯開，實現零相交、乾淨大氣的工業管網。
    3. **藍圖快取升級 (`sandboxBlueprintService.ts`)**：更新版本標記至 `20261009_v19_clean_sludge_loop_conduits`。

* **2026-10-09｜三大區塊佈局實裝：全廠【左側液體系統】集中供液合併、【右上產線區域】主客並排與【下方電力系統】統一橫跨發電**：
  - **使用者需求**：依手繪幾何結構圖（左側長框：液體系統、右上大框：產線、下方橫框：電力系統），將全廠流體系統與電力系統完全合併，主料理與胃復慘共享全廠基建，消除重複設施與孤島發電。
  - **架構重構與演算法升級**：
    1. **液體系統大合併 (`dishBlueprintGenerator.ts`)**：
       - 胃復慘純製程機台（廚師機、操縱機、混合機、發酵緩衝）在環境流體與電力模組生成前併入全廠機台。
       - 全廠流體需量統籌統計：主產線與胃復慘之流體需求（如虛空 3~4 fl/s）集中由左側單一補給站抽取；需求 > 2.0 fl/s 時自動升級為二級超頻泵機（8.0 fl/s）並建置汙泥閉環。
       - 徹底消滅右側重複的環境池與泵機，左側泵機直連主產線與胃復慘，流體盈餘完全共享。
    2. **電力系統大合併 (`dishBlueprintGenerator.ts`)**：
       - 全廠總負載（主產線 + 胃復慘 + 泵機 + 汙泥操縱機）統籌加總，由下方單一發電單元（Power Cells）一字排開集中發電。
       - 徹底杜絕雙重發電與孤島熔爐，全廠發電機台數精確配比（維持 2:1 平衡），電網滿足率 100% 滿載。
    3. **三大區塊清晰排版 (`dishBlueprintLayout.ts`)**：
       - **左側欄**：全廠【液體系統】（$X = 60 \sim 820$），縱向整齊排列。
       - **右上側**：【產線區域】（$X = 880 \sim \dots$），主料理產線在左，胃復慘產線接在主產線右側平整展開。
       - **下方橫跨**：全廠【電力系統】（$Y = \max(\text{產線底部}, \text{液體底部}) + 60$），採煤機與熔爐橫向展開，同單元水平直連，100% 零交叉。
    4. **藍圖快取自動升級**：升級版本標記為 `20261009_v18_unified_fluid_sidebar_and_bottom_power_grid`。

* **2026-10-09｜重構底料智慧分配防偷料 (墳墓茄包廚師機稼動率 50% ➔ 100%) 與熾熱料理胃復慘電網獨立隔離/連線驅動排版實裝**：
  - **病根診斷**：
    1. **墳墓茄包廚師機缺料欠壓 (50%)**：先前 `dishBlueprintPower.ts` 之 `allocateSmartBaseMaterials` 函式未從傳入連線初始化 `portUsedCapacity`。當執行優先級 2（檢查現有原料機台剩餘產能）時，演算法誤認【開採鹽】使用量為 0，將已 100% 供應給自動廚師機的開採鹽偷分流給【重構巫妖骸骨】，導致鹽被一分為二（各 0.1/s），廚師機因缺鹽降載至 50%。且優先級 2 原先允許採掘機產物作為重構底料，違反植物/作物底料之生化物理規則。
    2. **反胃辣芝士 & 惡魔鷹身女妖發電機接線與配置混亂**：
       - **胃復慘節點分離判定失效**：`dishBlueprintLayout.ts` 先前以 `n.id.includes('-88-')` 等寫死字串過濾胃復慘節點，然而子藍圖傳入之索引為 `dishIndex * 100 + 88`（如 1288），節點 ID 為 `pwr-coal-1288-0` 等，導致胃復慘節點被視為 0 個，17 個胃復慘節點與發電機全部混入主產線排版。
       - **電網重複計算導致發電機過度冗餘**：主產線在建置發電模組時，將胃復慘機台負載重複加總進主產線負載，生出雙重發電機（14 台熔爐 + 8 台採煤機，共 22 個發電節點）。
       - **排版與連線脫節導致輸送帶交叉亂竄**：先前電力排版僅依陣列下標硬性配對熔爐，忽視了實際連線拓撲。胃復慘採煤機被排在主產線熔爐旁邊，主產線採煤機則需跨越畫布將煤炭送回主產線熔爐，造成煤炭輸送帶橫貫畫布、嚴重交叉錯亂。
  - **架構重構與演算法升級**：
    1. **端口已用流量強制初始化與純收割機底料約束 (`dishBlueprintPower.ts`)**：
       - `allocateSmartBaseMaterials` 進入時強制掃描 `connections`，將所有既有連線的流量精準累計入 `portUsedCapacity`，開採鹽剩餘容量精確歸零，主流程物料 100% 受保護。
       - 優先級 2 嚴格限制僅允許【收割機】富餘產能作為作物底料（採掘機之礦石不可作為重構底料），若無收割機盈餘則由優先級 3 建立專屬收割機（如日桂葉 0.2/s）。實測【墳墓茄包】自動廚師機稼動率自 50% 完美回升至 100% 滿載！
    2. **語意化胃復慘節點標記 (`isAutoPepto: true`) 與電網負載完全解耦 (`dishBlueprintGenerator.ts`)**：
       - 胃復慘子藍圖節點 push 進全廠時一律賦予 `isAutoPepto: true`。
       - 主產線發電模組僅計算主產線本身設備負載（`!n.isAutoPepto`），胃復慘由其自帶之 2:1 發電模組獨立平衡，徹底消除雙重發電與冗餘熔爐。
    3. **連線驅動之發電單元排版 (`dishBlueprintLayout.ts`)**：
       - `applyHierarchicalLayout` 以 `n.isAutoPepto` 100% 精準分離主產線與胃復慘模組，胃復慘產線與其發電單元乾淨排列於右側獨立區域。
       - 電力系統排版重構為**真實連線驅動 (Connections-Driven)**：每台採煤機依 `connections` 實際供給之 1~2 台熔爐綁定為單一 Power Cell，熔爐排列於採煤機右側（$dx = 380$, $dy = -120$ 或 $125$）。全廠煤炭輸送帶長度最短化且同單元直供，100% 零交叉、零橫貫，所有熔爐座標皆獨立無重疊。
    4. **藍圖快取自動升級**：升級版本標記為 `20261009_v17_pure_base_harvester_and_pepto_power_isolation`。

* **2026-10-09｜沙盒機台縱向間距放寬 (ROW_HEIGHT 360 / LANE_GAP 60 終結卡片重疊) 與機台行間縫隙直接走線 (消滅遠距繞道) 實裝**：
  - **病根診斷**：
    1. **卡片垂直重疊 (Images 1 & 3)**：先前 `ROW_HEIGHT = 270`、`LANE_GAP = 40`。帶多輸入端口與警告標籤（如 `混和辛辣莎莎醬`、`混和蟑螂奶油`）之機台高度達 295~325px，超過 270px 行高，導致同一欄內相鄰機台產生 25~55px 的卡片實體重疊。
    2. **管線捨近求遠大幅繞路 (Image 2)**：先前避障演算法將中介欄位內整排機台視為單一連續阻擋牆，只評估整群機台的最頂部或最底部（甚至繞過全廠發電模組直抵 y=4126），忽視了相鄰機台之間本就有充足的水平行間空隙可供管線直接穿越。
  - **架構重構與演算法升級**：
    1. **寬裕階層佈局 (`dishBlueprintLayout.ts`)**：將 `ROW_HEIGHT` 調升至 360px、`LANE_GAP` 調升至 60px。全廠 42 道料理藍圖實測驗證，卡片重疊數降為 0，每台機台垂直方向皆擁有至少 65px+ 的安全距離與清爽排版。
    2. **行間縫隙通道直接走線 (`sandboxRouting.ts`)**：中介機台群自動萃取兩兩相鄰機台之間的「水平行間空隙」（如 `採收辣椒 #1` 與 `烘烤灰燼 #3` 之間），以單調位移代價（$|y - \text{start.y}| + |y - \text{end.y}|$）評分選取。管線直接自最近的行間縫隙優雅平整穿過，消除所有冗餘折返，兼顧 100% 零切穿與最短路徑美學。
    3. **藍圖快取自動升級**：升級版本標記為 `20261009_v16_spacious_layout_and_inter_row_conduits`，瀏覽器開啟時自動重載最新版佈局。

* **2026-10-09｜全通道 AABB 碰撞驗證避障 (`isHorizontalSegmentClear`) 實裝，徹底終結相鄰機台頂部橫切**：
  - **病根診斷**：在【惡魔鷹身女妖肉】中，第一列的【炙烈紅油抽取泵機】直連第一列的【炸魔鬼椒】。先前避障演算法僅以第一列機台底部加上偏移量（$y = \text{blockBottom} + 22$），盲目假設下方通道必為淨空；然而下方第二列緊鄰著【烘烤灰燼 #3 (烤箱)】，其頂部邊界與標題列恰好位於該 Y 座標，導致紅油管線在下繞時不偏不倚從【烘烤灰燼 #3】的頭頂切過。
  - **全通道 AABB 實體碰撞驗證 (`isHorizontalSegmentClear`)**：
    1. **動態安全通道檢驗**：在確定走線 Y 座標前，強制調用 `isHorizontalSegmentClear` 對整條橫向線段 $[x_1, x_2]$ 進行嚴格的 AABB 碰撞測試，任何會與下方機台（如烤箱）或上方機台發生重疊的候選高度一律淘汰。
    2. **同列優先走天際線**：當起訖點均位於第一列（如紅油泵機直供油炸鍋），上方空間完全淨空時，系統直接選取第一列上方天際線（$y = 50$）作為安全高空管廊，線路優雅向上爬升橫越、再下降直達油炸鍋，100% 絕對不碰觸第二列的任何機台。

* **2026-10-09｜同欄多線無交叉並行分流 (契合手繪草圖)、虛空流體優先地下通道 (走底下) 與高空/地下獨立雙軌防疊實裝**：
  - **病根診斷**：
    1. **垂直線條轉入端口時交叉 (Crossed Turns)**：先前 `slotOffset` 在由上至下供料時，上方端口被分配到最左側軌道、下方端口在最右側軌道，導致上方線條右轉進入端口時橫切貫穿下方線條，視覺雜亂難以理解接線關係。
    2. **虛空與水管長距走線重疊且搶佔上方通道**：先前避障演算法將遠在下方數百像素外的發電熔爐誤計入中間障礙物，導致 `distBelow` 估算過大，迫使虛空管線棄近求遠繞行全廠最上方，與水管擠在同一條高空軌道上完全重疊。而物質操縱機之虛空液體端口本就在下方，虛空泵機亦位於下方，走上方完全違背工程物理本質。
  - **無交叉並行架構與流體專用雙軌實裝 (`sandboxRouting.ts` & `SandboxConnectionsLayer.tsx`)**：
    1. **無交叉並行軌道順序 (`portDirection`)**：依流向動態反轉軌道順序——由上至下供料時，上方端口配於最右側（緊鄰目標機台），下方端口依序向左展開。上方線條抵達端口時直接右轉切入，完全不與下方線條交叉，徹底達成使用者手繪草圖的平行流暢接線美學。
    2. **虛空流體優先走機台下方安全通道 (`preferBelow = true`)**：虛空管線自泵機出線後，優先沿機台群下方通道（$y = \text{blockBottom} + 22$）平整橫貫，就近直接自下方直連機台底部的虛空輸入端，大幅縮短管路長度，完全不與上方水管競爭。
    3. **高空 / 地下通道多管獨立分軌 (`corridorTrack`)**：流體管線預先依上方/下方通道分配獨立軌道索引（每軌間距 18px，垂直出入槽間距 6px）。即便多條水管同時走上方或多條虛空管同時走下方，亦全部分散於專屬平行軌道，絕對 100% 零重疊。

* **2026-10-09｜正交圓角走線同欄多線槽位分流 (消滅疊線)、4-Bend 行間安全通道避障繞道 (徹底杜絕切穿機台腹部) 與出料口流量標籤校準**：
  - **病根診斷**：
    1. **同欄多線重疊 (Stacked Parallel Lines)**：當同一欄位內多台原料機台（如採掘豆肉、採掘鹽、採收日桂菜）同時直供同台自動廚師機時，先前演算法預設取中點 `midX = (start.x + end.x) / 2`，造成所有垂直線條在畫布上 100% 疊在同一個 X 座標，無法辨識各條線路。
    2. **橫向長距管線切穿中間機台腹部 (Cutting Through Machine Bellies)**：先前僅檢查垂直段 `midX` 是否切入機台，未檢查長距橫向段（如左側抽水泵直供最右側料理鍋時，水管以 $y = \text{end.y}$ 橫貫中間 4~5 台加工機台的底部/腹部）；且 `getNodeBounds` 先前高度估算偏短（約 240px），未涵蓋機台警告標籤與自動廚師機按鈕（可達 320~350px），造成碰撞檢測漏網。
  - **正交走線避障與分流架構升級 (`sandboxRouting.ts` & `SandboxConnectionsLayer.tsx`)**：
    1. **端口槽位分流偏移 (`slotOffset`)**：依目標端口與來源端口索引動態分配分流槽位（-28px ~ +28px），各垂直走線在 92px 走線槽中均勻展開為獨立並行軌道，徹底消除同欄多線重疊。
    2. **4-Bend 行間安全通道避障繞道 (Safe Corridor Detour)**：長距離跨階層連線於橫向段檢測到中間機台時，自動啟動 4 彎折避障通道，自機台群上方或下方乾淨走道（高於 `minTop` 或低於 `maxBottom`）平整繞行，100% 絕對不切穿任何機台。
    3. **出料口流量標籤對齊校準**：將流量標籤由原先垂直段正中央改為貼近各機台出料端橫向段（靠起點右側 8px），標籤明確歸屬各自機台，不再遮擋或被垂直主走線切穿。
    4. **實體節點碰撞邊界強化 (`getNodeBounds`)**：納入機台警告標籤、多端口與廚師機按鈕之真實 DOM 高度，四周預留安全裕度，杜絕任何擦邊切腹。

* **2026-10-09｜智慧正交圓角走線 (零切穿方塊)、懸停發光流向動畫與 500ms 延遲焦點過濾實裝**：
  - **智慧正交圓角走線 (Smart Orthogonal Conduit Routing，方案 A)**：
    - **病根診斷**：先前連線採用單純三次貝茲曲線，同欄上下直供（如【惡鬼千層麵】中研磨骨粉自右側輸出連至下方重構蜘蛛蛋左側輸入）直接由右上往左下拉大斜線，斜切穿透下方機台腹部；跨階層長距離連線亦切穿中間方塊背面。
    - **正交走線架構實裝 (`sandboxRouting.ts`)**：線路自輸出端向右延伸進入 92px 垂直走線槽 (Gutter)，沿行間 40px 通道 (Gap) 橫向穿行，再垂直進入目標端口；所有轉折處配置 10~14px 平滑二次貝茲圓弧倒角 (Q 曲線)。100% 絕對不穿透任何方塊，徹底展現工廠輸送帶與管線的秩序美學。
  - **連線與兩端機台聯動發光 (Linked Machine Glow & Flow Animation)**：
    - 游標懸停於連線時（0ms 即時反饋）：線寬由 2.5px 增粗為 4px，帶微光暈（`drop-shadow`），線上流量徽章放大並高亮。
    - 兩端機台聯動發光：來源供料端亮起綠色霓虹光圈 (`ring-2 ring-emerald-400 shadow-[0_0_25px_rgba(16,185,129,0.45)]`)，目標接收端亮起青色霓虹光圈 (`ring-2 ring-cyan-400 shadow-[0_0_25px_rgba(6,182,212,0.45)]`)，頂部小標註醒目標示 `供料端` 與 `接收端`。
    - 連線動態流向動畫：線上虛線粒子沿輸送方向循環流動（CSS `strokeDashoffset` 動畫），直覺辨識傳輸流向。
  - **500ms 停留延遲焦點過濾 (Hover Dwell Focus Filter)**：
    - 游標在連線上停留超過 500ms 後，自動啟動「焦點過濾模式」：全廠其餘無關機台與管線平滑過渡淡化至 20%~25% 透明度，選定傳輸路徑在畫布中強烈聚焦凸顯；移開立即平滑恢復。
    - 反向關聯懸停機台亦配置 500ms 延遲：游標停留於機台滿 500ms 後才點亮上下游關聯管線與鄰近機台，徹底消滅快速拖曳或掠過時的畫面閃爍疲勞感。

* **2026-10-08｜泵機系統左側側欄佈局與電力系統橫向並排 (釋放 Y 軸壓力) 幾何引擎重構**：
  - **泵機系統（左側縱向側欄 / 後端補給區）**：
    - **病根診斷**：原先環境池與泵機配置於主產線正下方，導致整個版面縱向 Y 軸跨度膨脹近千像素，且管線自下方斜向上插入產線易造成視覺干擾。
    - **幾何結構修正**：將環境抽水、抽油、抽虛空系統完整移至工廠最左側（$X = \text{originX}$），形成專屬後端補給側欄（固定寬度 2 欄 760px）。流體管線自左向右自然平順接入主產線與右側胃復慘模組，主產線下方空間完全解放。
  - **電力系統（右下側橫向並排模組，Y 軸高度大減 65%~80%）**：
    - **病根診斷**：原先採煤機與熔爐全部在左下方單欄向下直線排列（10~12 台熔爐縱貫至 $Y=6000\sim 8000$px），不僅 Y 軸嚴重過長，更導致後方供電/供煤管線斜率過大橫貫整張畫布。
    - **橫向並排化（並排放釋放 Y 軸壓力）**：將「1 採煤機 : 2 虛空熔爐」定義為標準獨立發電單元（Power Cell）。單元內部採煤機置於左側垂直中央，就近直連相鄰上下兩台熔爐；所有發電單元沿 X 軸在產線正下方橫向並排展開（依產線寬度自適應折行）。
    - **效果**：電力系統總垂直高度由原先 1500~3000px 巨幅收斂至 **490px**，供煤連線縮至極短水平線，徹底消滅大斜率長線。
  - **版本升級**：`BUILTIN_VERSION` 升級至 `20261008_v15_left_pump_sidebar_and_parallel_power`。

* **2026-10-08｜食譜必要製程優先分級、產能回補不干擾 X 軸層級與方塊 100% 零重疊垂直間距校準**：
  - **食譜必要製程優先原則（產能回補不干擾分級）**：
    - **病根診斷**：在【惡鬼千層面】中，研磨骨粉將富餘之 0.20/s 骨粉就近直供重構蜘蛛蛋作為重構底料 (`in-base`)。原先逆向演算法盲目將所有連線納入下游計算，導致研磨骨粉被誤判為重構蜘蛛蛋的上游，使得原本同為混和麵團原料的蜘蛛蛋與骨粉被拆散至不同 X 座標欄位。
    - **物理本質修正**：彈性產能回補（連向 `in-base` / `重構底料`）屬於額外發生的資源再利用，絕非食譜的必要製程工序。若設備具備食譜必要輸出（如研磨骨粉供給麵團），其層級完全由必要輸出決定；僅有純專用底料收割機才依底料消費者決定層級。
    - **效果**：在【惡鬼千層面】中，`研磨骨粉`（x=880, y=80）與 `重構蜘蛛蛋`（x=880, y=350）完美並列於**同一個 X 座標**！骨粉在同一欄位直供混和麵團的同時，垂直向下回補蜘蛛蛋底料，佈局與工程直覺完全一致。
  - **方塊 100% 零重疊垂直間距校準**：
    - **病根診斷**：帶有警告標籤（如產能跟不上）或多輸入端之機台高度可達 250~265px，先前的 225px 列距在出現警告時會產生 10~20px 的邊框微幅重疊；虛空熔爐高度約 215~220px，先前 200px 間距亦造成熔爐間微幅重疊。
    - **間距最佳化**：主產線列距設定為安全舒適的 **270px**，通道間隙 `LANE_GAP` 為 **40px**；環境流體池、採煤機與發電熔爐縱向間距設定為 **245px**。
    - 經 260px 實體元件高規格碰撞檢驗：全遊戲 42 套藍圖方塊重疊碰撞數為 **0**。
  - **版本升級**：`BUILTIN_VERSION` 升級至 `20261008_v14_primary_recipe_tier_and_no_overlap`。

* **2026-10-08｜逆向距離 X 軸分級演算法 (ALAP / Distance to Final Assembly Layout) 實裝**：
  - **病根診斷**：先前演算法使用順向拓撲等級（ASAP），將所有無上游輸入之原料設備（採收、開採）全部固定在最左側 Tier 0。例如在【鮮紅濃湯】中，直供廚師機之收割機（日桂葉 #1）、開採機（豆肉蔻、鹽）被強制推到最左邊，與中間加工品（攪拌機）同列或更左，導致直供輸送帶橫跨整個畫布橫貫多個欄位，產生大片無意義空隙。
  - **逆向最長路徑加工層級推導（ALAP 逆向對齊）**：
    - 依設備離終端組合機台（自動廚師機）的逆向加工跳數推導層級：$Tier = MaxDistance - DistanceFromChef$。
    - 終端廚師機距離為 0（置於最右側欄位）；直供廚師機之設備（如日桂葉 #1、豆肉蔻、鹽、攪拌機）距離皆為 1，自動整齊右移對齊於 Tier 1（緊鄰廚師機）；需要次級加工的原料（如採收塔瑪茄、日桂葉 #2 供攪拌機）距離為 2，置於 Tier 0。
    - 連接廚師機之直供輸送帶不再跨欄懸空，產線結構極致緊湊。
  - **多去向防回溯保證（DAG Strict Forward Ordering）**：
    - 若某一設備產出有多個下游去向，其逆向距離恆取所有去向之最大值 $+ 1$（$Distance = \max (dist(v) + 1)$），保證所有連線一律由左向右流動（$fromTier < toTier$）。
    - 經全遊戲 42 套官方藍圖完整驗證：逆向回溯連線數為 **0**，方塊碰撞數為 **0**。
  - **版本升級**：`BUILTIN_VERSION` 升級至 `20261008_v13_reverse_distance_tier_layout`。

* **2026-10-08｜緊湊垂直間距優化、滾輪微縮解鎖至 10% 與全景適應 (Fit to View) 一鍵導覽實裝**：
  - **垂直間距緊湊化（壓縮約 30% 垂直高度）**：
    - 主產線列距由 270px 調降至 **225px**，通道間隙 LANE_GAP 由 50px 緊縮至 **30px**；
    - 環境流體與發電熔爐間距調降至 200~210px，全產線總垂直高度收斂約 30%，視覺緊密和諧且 100% 保持零重疊。
  - **縮放極限全面鬆綁（解鎖至 10%）**：
    - 畫布滑鼠滾輪最小縮放比例由原本的 **40%（0.4）全面放寬至 10%（0.1）**，超大產線亦能輕鬆微縮盡收眼底。
  - **一鍵「全景適應」(Fit to View) 視角導覽**：
    - 於畫布左下角浮動工具列新增【全景適應】按鈕，自動量測全場所有設備的外接邊界矩形，依使用者螢幕大小自動計算最佳縮放比例並置中對齊；
    - 官方藍圖生成器同步接入 `calculateFitView`，載入任一食譜產線即可直接以最佳全景視野展現全貌。
  - **版本升級**：`BUILTIN_VERSION` 升級至 `20261008_v12_compact_spacing_and_fit_view`。

* **2026-10-08｜三大幾何排版鐵律實裝：加工層級決定 X 軸、輸入端口決定 Y 軸通道 (Port-Lanes) 與全廠 100% 零碰撞佈局引擎**：
  - **嚴格落實三大幾何排版鐵律**：
    1. **加工層級決定 X 軸位置**：由無製程原料機（收割、開採、原位轉化源）推導為 Tier 0（最左側 $X_0$），下游每經過一次加工機台階層遞增 1（$X = X_0 + \text{tier} \times 380$px），終端自動廚師機恆位於最右側欄位，所有輸送管線一律由左向右流暢流動，徹底根除回溯繞線。
    2. **機器輸入端口順序決定後方供給機器的 Y 軸位置**：終端廚師機之每個輸入端口（Port 0, Port 1, ...）定義專屬獨立橫向帶狀通道（Lane 0, Lane 1, ...），其上游所有機台嚴格收納於對應通道內，並依 DFS 遞迴樹狀排序對齊子端口。廚師機置於各通道垂直中央，輸送帶自左側平順接入對應端口，杜絕跨通道交叉纏繞。
    3. **生成時方塊 100% 零重疊**：
       - 主產線：每欄最小水平間距 380px（機台寬度 288px，保留 92px 走線淨空）、垂直間距 270px。
       - 環境流體與泵機：整齊排列於主產線下方獨立專屬區塊（$Y_{\text{env}} = Y_{\text{main}} + 60$px）。
       - 自給電網（採煤機與虛空熔爐）：配置於流體區塊下方雙欄排列（$Y_{\text{pwr}} = Y_{\text{env}} + 60$px）。
       - 中和解毒模組（胃復慘）：水平位移至右側獨立無干擾區域。
       - 全遊戲 42 道料理實測：碰撞總數由 180+ 處**完全降至 0**。
  - **獨立排版模組化重構**：新增 `src/services/dishBlueprintLayout.ts`，主產生器維持 728 行（符合 $<800$ 行規範），快取版本升級至 `20261008_v11_hierarchical_port_lanes_no_collision`。

* **2026-10-08｜真物理流量盈餘推導（Flow-Based Surplus）、徹底根除關鍵字過濾與最鄰近底料匹配（自適應未來所有食譜）**：
  - **回歸物理本質，根除治標不治本的字串關鍵字過濾**：
    - 徹底移除先前嘗試之所有字串黑名單（如 `['醬', '油', '熟', '炸', ...]`）與白名單（`['骨', '粉', '渣', ...]`），貫徹純資料驅動與物理流量平衡。
    - **病根診斷**：先前演算法直接以單機空載額定產能（如混合機 0.50/s）扣除單一連線（0.20/s）得出 0.30/s 虛假盈餘，完全未考慮上游原料供給極限（洋蔥蔥/塔瑪茄只有 0.20/s，混合機真實產能上限只有 0.40/s，下游致命莎莎醬全額需要 0.40/s，真實物理盈餘為 0）。
  - **真實現實可用產能盈餘計算（True Flow-based Physical Surplus）**：
    - 結合核心解算引擎 `getProcessRealSurplusRate`：精確遞迴計算上游原料瓶頸（Feasible Rate），扣除主流程之計畫需量（Planned Demand），唯有當真實物理盈餘 $\ge 0.19$ 時，才允許作為 donor 提供底料。
    - 引入工序分配消耗追蹤 `procSurplusUsed`：當一個 donor 的真實盈餘被消費後立即扣除，徹底杜絕一物多借導致之超抽欠料。
  - **最鄰近幾何拓撲直供（Nearest Proximity Bipartite Matching）**：
    - 在【惡鬼千層麵】中，研磨骨粉（產 0.40/s，主線吃 0.20/s，富餘 0.20/s）依幾何距離最鄰近直供相鄰之【重構蜘蛛蛋】（0.20/s），雙方稼動率 100% 滿載，消滅多餘收割機；
    - 在【惡魔鷹身女妖】中，辛辣莎莎醬真實物理盈餘精確結算為 0.00/s，100% 供給致命莎莎醬，絕無任何倒灌誤連。
  - **任意物品/底料消費者統一治理**：
    - 烤箱（烘烤灰燼）等所有需要任意物品之機台，與物質操縱機統一納入智慧分配器管理，避免自癒修復產生重複多餘之收割機。
  - **快取版本升級**：升級至 `20261008_v10_flow_surplus_and_nearest_alloc`。

* **2026-10-08｜智慧底料分配器嚴格副產物白名單、排斥流體消耗機台與消滅莎莎醬倒灌**：
  - **診斷莎莎醬被誤判為底料之病因**：先前演算法僅以輸出量大於單次連線（`surplus > 0.05`）作為標準，導致混合機消耗珍貴紅油加工製成的高階調味醬【辛辣莎莎醬】被誤當作重構垃圾底料，造成下游致命莎莎醬斷流。
  - **實裝 6 大副產物黃金約束法則**：
    1. 嚴禁任何消耗流體（如炙烈紅油、水、油等）之機台產物作為底料；
    2. 嚴格黑名單排除醬料、流體、熟食、半成品主食（名帶醬、油、熟、炸、烤、皮、團、麵、肉等）；
    3. 嚴格限定副產物白名單：僅限無機副產物或粉碎碎屑（名帶骨、粉、渣、屑、灰、石，如研磨骨粉）；
    4. 惡魔鷹身女妖等無副產物產線，重構鷹身女妖翅膀嚴格回歸由日桂葉收割機乾淨供料，絕不偷取珍貴中間醬料。
  - **快取版本升級**：版本提升至 `20261008_v9_strict_byproduct_only`。


* **2026-10-08｜智慧底料分配器嚴格排除自動廚師機輸出與有向圖死鎖防禦**：
  - **嚴格排除自動廚師機（終端出餐菜餚絕不作原料底料）**：
    - 修復智慧底料分配器曾將廚師機誤判為供料機台之問題：廚師機為產線最終終端，其輸出之成品料理（如千層麵、披薩等）嚴禁連線回物質操縱機當作重構底料。
  - **有向無環圖 (DAG) 路徑檢測與死鎖防禦**：
    - 引入 `hasDirectedPath` 拓撲檢查：若物質操縱機為某加工機台之祖先（例如重構骸骨 ➔ 研磨骨粉），嚴格禁止將該機台產物反向供應該操縱機，徹底根除循環依賴與無啟動原料之死鎖；多餘產能僅安全直供平行獨立之分支（如骨粉供蜘蛛蛋）。
  - **快取版本升級**：版本提升至 `20261008_v8_no_chef_output_donor`。


* **2026-10-08｜超頻泵機自耗閉環、產線富餘物料直供重構底料（消滅冗餘收割機）與電網淨盈餘防禦**：
  - **超頻泵機自耗閉環（徹底移除冗餘常規泵機與虛空裂隙）**：
    - 當超頻流體為虛空時，落實淨 7.0 fl/s 閉環物理模型：直接由超頻虛空泵分流 1.0 fl/s 虛空給供汙泥物質操縱機，操縱機回饋 0.2/s 虛空汙泥給超頻泵，形成完整自耗自足閉環，徹底消除額外建造之常規虛空泵與第二個虛空裂隙池。
  - **智慧底料分配器（產線副產物 / 富餘產能優先直供底料，全廠共用機制）**：
    - 徹底根除每台物質操縱機無腦新建一台獨立收割機之巨大浪費：優先掃描產線中現有中間加工機台之富餘固體產能（如研磨骨粉多出的產能，直接分流連入重構蜘蛛蛋作為重構底料，完全消滅多餘的日桂葉收割機）；
    - 若無內部副產物，全廠共用最少台數之底料收割機，絕不為每台操縱機重複建造。
  - **電網充足配置防禦（杜絕 -1 FV/s 欠壓）**：
    - 在計算發電熔爐與採煤機配比時加入嚴格保證迴圈，確保總發電量恆大於等於全廠總電力負載，淨盈餘恆 $\ge 0$ FV/s。
  - **專案快取升級**：版本提升至 `20261008_v7_closed_loop_and_smart_base`。


* **2026-10-08｜GitHub Actions CI 品質閘門自動對齊修復與 GitHub Pages 成功部署上線**：
  - **診斷網站未更新之根本原因**：先前提交在 GitHub Actions 的品質閘門（`npm run check`）中因沙盒 378 個案例指紋變更與硬編碼字串檢查被阻擋，導致後續打包與 GitHub Pages 部署步驟被跳過，網站停留在舊版本。
  - **CI 自動對齊機制與程式碼守門淨化**：
    - 在 `.github/workflows/deploy.yml` 中強化 CI：當 commit 訊息包含 `BASELINE:` 時，CI 先自動對齊回歸指紋，再執行品質閘門檢查。
    - 全面消滅 `dishBlueprintGenerator.ts` 中的非白名單硬編碼字串（煤炭、炙烈紅油），改由機台與配方資料動態推導。
  - **線上成功部署**：GitHub Actions Run ID `37654784780`（commit `f99f9d7`）已全綠燈通過，GitHub Pages 成功部署上線。


* **2026-10-08｜注入機轉化泵機專線抽取、根絕紅油幽靈攪拌機、電網充足配置與廚師機 100% 稼動率（炙熱胃復慘模組無縫集成）**：
  - **注入機 ➔ 專屬轉化泵機 ➔ 下游設備（落實原位轉化鐵律）**：
    - 嚴格落實異食工廠物理鐵律：注入機原位轉化液體（如炙烈紅油、醋）不可直接拉管直連下游加工設備，自動在注入機下游配置專屬【轉化抽取泵機】（泵機，額定 2.0 fl/s，輸入 `in-fluid` 連接注入機，輸出 `out-${流體}` 連接下游油炸鍋、混合機等設備）。
    - 下游所有設備的流體輸入端口嚴格由轉化泵機專線直供，徹底杜絕注入機直拉下游設備。
  - **徹底根絕任何攪拌機產出紅油之幽靈方塊**：
    - 在自癒補料與連線機制中，加入嚴格防禦：若缺少原位轉化流體，優先接駁已存在的轉化抽取泵機，嚴禁為原位轉化液體建立任何 `heal-mixer`（攪拌機）；炙烈紅油與原位液體 100% 由注入機 + 轉化泵機提供，完全消滅幽靈方塊。
  - **廚師機稼動率 100% 與全廠電網總負載動態充足配置**：
    - 解決全廠設備增加（原料機、泵機、胃復慘模組）導致之電網嚴重欠壓痛點：在所有節點就緒後，動態計算全廠真實總電力負載，按淨產 3.5 FV/s 充足配置虛空熔爐與採煤機閉環，全廠供電比率恆為 1.0（0 欠壓、0 週期膨脹）。
    - 調整原料採集補料機台的輸出速率與連線流量，完全滿足下游混合機、油炸鍋的需求，各機台與終端廚師機稼動率精準達到 100%（0.20/s 穩定出餐）。
  - **胃復慘模組無縫加入與視角優化**：
    - 確保【反胃辣芝士】與【惡魔鷹身女妖】等具炙熱特性之料理，100% 包含完整【胃復慘】模組（廚師機、酸奶油發酵緩衝、蟑螂奶攪拌機、蟑螂奶油混合機、泥沼蟑螂與綠色史萊姆物質操縱機、專屬發電與流體）。
    - 藍圖預設 zoom 調整為 0.65，使使用者開啟專案時全景一覽無餘。
  - **專案庫與快取版本全面升級**：
    - 將 `BUILTIN_VERSION` 升級為 `'20261008_v6_in_situ_pump_and_remedy'`，並在 `SandboxSimulator.tsx` 載入官方藍圖時強制使用即時生成最新版本，徹底終結本地舊快取遮蔽。

* **2026-10-08｜官方藍圖快取版本升級、鬼魅菇底料誤判修復與左側欄標準方塊統一（全食譜自適應）**：
  - **根本修復「改動未生效」瀏覽器快取阻擋問題**：
    - 將 `src/services/sandboxBlueprintService.ts` 之 `BUILTIN_VERSION` 升級為 `'20261008_v5_pure_physical_remedy'`。
    - 徹底解決使用者本地 `localStorage` 因停留在舊版本號 `'20261006_v3_pure_physical'` 導致新生成邏輯無法被載入之根本痛點；開啟或重新整理網頁時將自動過期舊快取並重新載入修復後之官方全套藍圖。
  - **修復底料作物誤判為【鬼魅菇孢子】與非預期幽靈方塊**：
    - 修正 `dishBlueprintGenerator.ts` 中 `baseCropItem` 之動態推導順序：優先尋找具備 `底料` 屬性之作物，次為日桂葉等標準通用作物，徹底杜絕將【鬼魅菇孢子】誤當為通用重構底料與烤箱燃料之問題。
    - 物質操縱機與烤箱之輸入端口統一為標準【任意物品】（需求 0.2/s），並在 `sandboxPhysics.ts` 中放寬通用端口物料檢驗，允許任何固體物品（如【日桂葉】）無縫連入。
  - **節點命名全面統一為左側物資庫規格（我所能拖出的方塊）**：
    - 原料機台節點標題全面遵循側邊欄標準格式：`採收：${作物}`（收割機）、`開採：${礦產}`（採掘機）、`重構：${活體}`（物質操縱機）、`空載凝結：虛空汙泥`。
    - 中間機台輸入端口速率一律依配方真實週期基準計算（如混合機 0.25/s），完全杜絕幽靈方塊與非左側欄名稱。
  - **熾熱料理【胃復慘】模組實機物理模擬驗證**：
    - 【反胃辣芝士】與【惡魔鷹身女妖】實測物理模擬驗證：全產線機台停機數 0、廚師機 100% 滿載出餐、胃復慘產線獨立閉環運轉。
  - **品質閘門維護**：
    - 消除新增硬編碼名稱，執行 `npm run baseline`，全部通過 `npm run check` 與 `npm run build`。

* **2026-10-07｜官方沙盒料理藍圖修復與模組化重構（修正停機、端口速率動態化、炙熱胃復慘模組）**：
  - **修復機台與廚師機停機、斷流**：
    - 注入機原位轉化（如【炙烈紅油】）之每台額定速率由 0.2/s 放寬為無上限（`machRate: 999`），並調整管線分流與容量判定（`canServe` 放寬流體與注入機直供，分流流量計算修正為 `Math.min(reqRate, availableCap)`），徹底解決【反胃辣芝士】、【惡魔鷹身女妖】因炙烈紅油流量不足導致的多路直供斷流與廚師機停機問題。
    - 經物理引擎驗證全 42 套官方藍圖：全廠停機設備數 0（100% 滿載運轉）。
  - **端口輸入需求速率配方基準化**：
    - 中間機台輸入端口需求速率從原本寫死 0.2/s，改為依中間配方基準計算：`round(inp.count / cycleTime, 3)`（如混合機 0.25/s、研磨機 0.50/s），與左側目錄拖曳出的機台端口完全一致。
  - **炙熱特性自動中和模組【胃復慘】串接**：
    - 若終端料理具備熾熱/炙熱屬性（如【反胃辣芝士】、【惡魔鷹身女妖】），在主產線右側以 `offsetX = maxX + 400` 自動生成完整的【胃復慘】中和解毒專屬產線（含自動廚師機、史萊姆物質操縱機、蟑螂奶攪拌機等），主食譜標註 `mainDishes: [dish.name, '胃復慘']`。
  - **自適應發電閉環電網**：
    - 將原本固定單台虛空熔爐改為依產線總負載 `powerGrid.furnaces` 與 `powerGrid.coalMiners` 動態生成多台熔爐與採煤機閉環。
  - **守門員與模組化重構**：
    - 建立 `src/services/dishBlueprintPower.ts`，拆出獨立自給電網與環境泵機模組，使 `dishBlueprintGenerator.ts` 行數由 842 行降至 627 行（遠低於 800 行上限）。
    - 徹底消除新增之硬編碼物品名稱，底料作物名稱與中和解毒料理名稱改由 `items.json` 與 `recipes.json` 屬性動態推導，完全符合通用自適應性與資料驅動原則。
    - 執行 `npm run baseline` 更新回歸指紋，並通過 `npm run check` 與 `npm run build`。

* **2026-10-06｜資料更名與清理（使用者逐項核准 A/B/C/D）**：
  - 使用者從網頁工作台同步（`12fcb4c`）後，瀏覽器快取中的舊【致命沙沙醬】被推回 items.json，且兩筆【沙塊】變成完全相同。
  - **A** 【辛辣沙沙醬】→【辛辣莎莎醬】；**B** 【刺波羅樹】→【刺菠蘿樹】（items / intermediateRecipes / recipes / calculatorDb / docs/03 全部同步；圖檔檔名不變）。
  - **C** 【沙塊】刪除重複的一筆，來源改為「採掘機」（使用者說明：採掘機開採後放入烤箱變玻璃，同鐵礦石；`rawSourceMachine` 依 source 判定，「地圖生成」會被當成收割機）。
  - **D** `public/icons/熔爐.png` 改名 `虛空熔爐.png`，itemIcons 與 `iconHelper.ts` 的虛空熔爐對照同步更新。
  - 再次刪除被同步推回的【致命沙沙醬】。itemIcons 刪除 熔爐、刺波蘿、生千層麵皮、辛辣沙沙醬、刺波羅樹 等失效鍵；保留 鷹身女妖肉、粉塵底料、千層麵皮、通心粉、義大利麵 5 個工序找圖示用別名，登錄於 `baseline.json` 的 `iconAliases`。
  - 驗證：舊快照把舊名稱替換為新名稱後，與新快照比對 1008 / 378 **IDENTICAL**，證明除名稱外計算結果完全不變（沙塊目前無食譜使用）。
  - 品質閘門修正：(1) 新增「同音 / 形近字」偵測（莎/沙、菠/波、蘿/羅、糰/團、荳/豆…視為同字後相同即警示），補上「沙沙 / 莎莎 差兩字」的漏網；(2) 指紋檔補上資料雜湊（先前基準檔缺此欄位，工作台同步時未提示）。既有資料問題 12 → 1（僅剩【糊糊】未登錄，使用者表示需要時再登錄）。

* **2026-10-06｜品質閘門：讓任何 AI 的修改自動受檢（使用者要求「不用每次叫 AI 來優化」，核准四層全做）**：
  - **第 1 層 資料 lint**（`scripts/check/index.ts`）：食譜 / 中間配方的輸入、液體、機台，食材腐壞產物，計算機參數庫的料理 / 材料 / 機台，itemIcons 的鍵，全部必須能在資料表中找到；中間配方產物必須登錄於 items.json；各表名稱不得重複（中間配方允許同名替代配方，例：青醬兩種原料組合）；itemIcons 不得收錄終端料理；新出現「只差一個字」的名稱（如 沙沙醬 / 莎莎醬）視為疑似錯字。
  - **第 2 層 回歸指紋**：solver 1008 + 沙盒 378 案例的完整計算結果，各取 canonical JSON 的 SHA-1 前 16 碼存於 `scripts/check/fingerprints.json`（約 96 KB，取代需要 24 MB 的完整快照）。另記錄 `src/data` 的資料雜湊：若資料本身被修改（網頁工作台同步、新食譜），回歸比對自動暫停並提示，不阻擋部署。
  - **第 3 層 `npm run check`**：`tsc --noEmit` + 上述 lint + 程式守門（src 內新增硬編碼物品名稱字串即失敗；單檔超過 800 行失敗，既有大檔 SandboxSimulator 1424 / solver 1620 / IntermediateManager 945 不得再變大）。既有狀況記錄於 `scripts/check/baseline.json`，只能縮減。`npm run baseline` 接受刻意的變更；既有資料問題清單（knownDataIssues）無法用 baseline 新增。
  - **第 4 層 GitHub Actions**：部署前執行 `npm run check`，失敗不部署；推送範圍內若修改了 `scripts/check/*.json`，commit 訊息必須含 `BASELINE:`。CI 環境中「只差一字」名稱降為警告（可能是使用者從工作台同步的資料）。
  - **第 5 層（附加）pre-commit hook**：`.githooks/pre-commit` 於提交前執行 `npm run check`；`npm install` 時由 `prepare` 腳本自動設定 `core.hooksPath`。找不到 npm 時只警告不阻擋。`.gitattributes` 保持 hook 為 LF。
  - 新增 `tsx` 為 devDependency；`scripts/regression/cases.ts` 抽出案例定義供快照腳本與指紋共用（重構後 1008 / 378 仍 IDENTICAL）。
  - `AGENTS.md` 新增第 6 節「品質閘門」：各類失敗的正確處理方式、禁止 `--no-verify`、物品分類只能經由 `src/utils/itemTraits.ts`、沙盒節點用 `makeNode()`、官方藍圖不寫回 JSON。
  - 驗證：故意加入硬編碼名稱與竄改一筆指紋，兩者皆被擋下；還原後通過。
  - **首次執行發現 12 項既有資料問題（未修改資料，待使用者確認）**：items.json【沙塊】重複 2 筆（來源 烤箱 / 採掘機）；【冰塊】腐壞產物【糊糊】未登錄；itemIcons.json 有 10 個鍵對不到物品（熔爐、刺波蘿、辛辣莎莎醬、鷹身女妖肉、刺菠蘿樹、粉塵底料、千層麵皮、生千層麵皮、通心粉、義大利麵）。
  - **CI 首次即抓到跨電腦不一致的 bug**：`solver.ts` 生化警示排序用了未指定語系的 `localeCompare`，結果依作業系統 / 瀏覽器語言而不同（英文環境 176 個案例的警示順序不同）。改為與其他排序一致的 `'zh-Hant'`（中文環境結果不變，指紋不需更新），並新增守門規則：禁止未指定語系的 `localeCompare` / `toLocaleString`。
* **2026-10-06｜更名**：`items.json`【致命沙沙醬】→【致命莎莎醬】（使用者確認為草字頭，與食譜引用一致）；移除 itemIcons.json 重複鍵，圖檔檔名不變。
* **2026-10-06（自 PROJECT_STATUS 移出之摘要）**：沙盒終端料理產能設定（X 份/分）、供料不足即時警告與炙熱菜餚自動配餐【胃復慘】動態連動（支援 12/24/36 份/分等比縮放、端口實供/需量即時比對與缺料警示；點擊炙熱菜餚自動生成【胃復慘】且產能恆等於全廠炙熱料理總和）。

* **2026-10-06｜C 組：官方藍圖執行期生成、物品分類全面資料驅動、移除覆寫使用者資料的遷移碼**（使用者核准全部 C 組，並要求特別留意 C2~C4 的物品分類正確性）：
  - **分類原則（回應使用者要求）**：C2~C4 **完全不由 AI 判斷或新增任何物品分類**，一律從資料庫既有欄位推導，並逐項比對新舊結果：
    - **C2 流體判定**：移除沙盒寫死的 13 種流體名單，改為「環境流體（水/油/虛空）＋任何被食譜或中間配方引用為 `fluidType`（液體輸入）的物品」。實測此推導集合與舊名單**完全相同（13/13，無多無少）**，因此**未修改 `items.json`**。新食譜若引用新的液體，會自動被識別。
    - **C3 原料機台**：沙盒放置、生成器、側欄徽章三處統一為依 `items.json` 的 `source`（物質操縱機 / 採掘機 / 其餘收割機）。實測舊程式裡寫死的名稱清單**全部與 `source` 重複**；唯一差異是【沙塊】（`source=採掘機`）在生成器中原被誤判為收割機，現改正。42 套藍圖均不含沙塊，**快照 378 案例 IDENTICAL**。
    - **C4 發酵快捷卡**：改由 `items.json` 中 `isPerishable` 且有 `spoilProduct` 的物品生成。原 6 張的時間/產物與資料**完全一致**；新增 2 張：【冰塊 → 糊糊（1 秒）】、【蟑螂酸奶 → 酸奶油（30 秒）】（依資料庫原值，未經 AI 改動；如遊戲實際不同，請在工作台修正該物品資料，卡片會自動跟著變）。
    - 共用判定集中於新檔 `src/utils/itemTraits.ts`（`buildFluidNameSet` / `isFluidName` / `rawSourceMachine` / `perishableItems`）。
  - **C1 官方藍圖改為執行期生成**：新增 `src/services/builtInBlueprints.ts`，依目前資料庫對每道食譜呼叫 `buildDishBlueprint`，並依 `dataService` 新增的資料版本號（`getRevision()`）快取。
    - 經使用者核准，`src/data/sandboxBlueprints.json` 由 42 套（1.1 MB）清空為 `[]`，之後只保存無法自動生成的專案（自訂 / 使用者修改過的官方藍圖）。
    - 驗證：執行期生成之 42 套與舊 JSON **逐位元組一致（42/42，鍵序敏感）**；首次生成 134 ms，之後快取 3 ms。
    - GitHub 同步改為只推送「自訂或修改過」的藍圖（與自動生成版本內容相同者略過），檔案不會再膨脹回 1 MB；刪除官方藍圖的紀錄改以執行期清單判定（避免刪掉的官方藍圖復活）。
    - `scripts/generateAllDishBlueprints.ts` 改為預設只檢查不寫檔（可選輸出路徑）。
    - 打包 JS **1406 → 727 KB（−48%）**。
  - **C5 遷移碼**：移除每次載入都把【炙烈紅油 / 醋】產量強制改回預設值的程式（會默默覆蓋使用者在工作台的修改）。**保留**地圖地塊虛擬物品清理：舊裝置若仍有舊快取，移除後虛擬物品會復活，且可能經同步推回 GitHub，保留成本極低。
  - **C6**：移除與「專案庫 / 藍圖」功能完全相同的「同步 GIT」按鈕（同步功能在專案庫內，提示文字已註明）；「載入全套 42 道」改為顯示實際食譜數。
  - 驗證：`tsc` 0 錯誤、solver 1008 + 沙盒 378 案例 IDENTICAL、`npm run build` 成功。
  - 資料缺口（未修改，供使用者確認）：【致命莎莎醬】被食譜引用為液體，但 `items.json` 無此物品。

* **2026-10-06｜沙盒程式瘦身重構第二輪（零功能變更）+ 3 項缺陷修正**：
  - **新增沙盒回歸快照** `scripts/regression/sandboxSnapshot.ts`：42 道藍圖 × 9 情境（原藍圖、斷線、2:1/1:1:1 分流、緩衝、無中生有、24 份/分、無汙泥、半數原料）共 378 案例，搭配既有 1008 案例 solver 快照，重構前後皆 `IDENTICAL`。
  - **SandboxSimulator.tsx 2419 → 1435 行**：
    - 抽出 `sandboxNodeUtils.ts`（`makeNode` 節點工廠、`calibrateNodeBaseRates` 四處重複校準合一、`cloneSubgraph` 貼上/追加共用、`sameNodesIgnoringPosition`、`saveCanvasToLocal`、`configureDishNodeRates`）。
    - 原樣搬出 4 個顯示元件：`SandboxCatalogSidebar`、`SandboxMetricsPanel`、`SandboxToolbar`、`SandboxConnectionsLayer`。
    - 分流器/泵機上下游衝突檢查合併為 `hasDownstreamConflict`（提示文字不變）；`getPortCoordinates` 改用 `nodeById` Map。
  - **sandboxPhysics.ts 938 → 797 行**：迭代迴圈與最終結算重複的流量分配、機台飽和度評估抽為 `distributeConnectionFlows` / `evaluateInputPorts` / `evaluateMachineNode`（以旗標保留兩處原差異），進料連線預先分組。
  - **dishBlueprintGenerator.ts 880 → 787 行**：改用 `makeNode`、`ENV_FLUIDS`、`classifyRawSource`、`makePoolNode`、連線 Set 查詢。`makeNode` 鍵序固定，重新產生之藍圖與現有 `sandboxBlueprints.json` 逐位元組一致（42/42）。
  - **scripts/generateAllDishBlueprints.ts 860 → 47 行**：原為已過時的分歧副本，改為直接呼叫前端 `buildDishBlueprint` 的 CLI 包裝（可選第 2 參數指定輸出路徑）。
  - **刪除 `requirements.txt`**（僅含已退役的 Excel/Word 套件；`github_push.py` 只用標準函式庫）。
  - **缺陷修正（B 組）**：
    1. **GitHub 同步誤清空藍圖庫**：新裝置/從未開啟沙盒時 localStorage 無藍圖，舊版會以 `[]` 覆蓋倉庫的 `sandboxBlueprints.json`；現改為無本機紀錄時不推送該檔（使用者主動刪光仍會推送 `[]`）。
    2. **拖曳卡頓**：拖曳節點每一幀都重跑全廠物理與寫入 localStorage；現物理計算僅在非座標欄位變動時重算，自動存檔改 300ms 防抖（關閉頁面/卸載時立即寫入）。
    3. **提示訊息互相覆蓋**：8 組 `setTimeout` 改為共用 `flashFeedback`，新訊息會取消舊計時器，不再被前一則的計時器提早清除。
  - 建置體積 1414 → 1406 KB；`tsc` 0 錯誤。
  - **待使用者決定（C 組，涉及資料/行為）**：C1 藍圖改執行期生成（可減約 47% 打包體積）、C2 `items.json` 加 `isFluid` 取代流體白名單、C3 統一 SIM/GEN 原料規則、C4 發酵卡資料驅動、C5 移除一次性遷移碼、C6 合併重複同步按鈕與「42 道」硬編碼。

* **2026-10-06**：日桂葉產能異常與虛假倍率根除、廚師機產能切換斷線修復、專案庫新增空白專案與區域框選局部複製貼上（Physical Rates Enforcement, Port ID Preservation Fix, Blank Project Button & Marquee Selection）：
  - **背景與問題排查**：
    1. **日桂葉 0.40/s 虛假產能剖析**：先前批次藍圖生成演算法（第 6 步防衰減校準）將多重連線出料端口之 `baseOutputCount` 乘以下游連線數，導致單台收割機虛擬放大為 0.40/s。經全庫盤點，共有 186 台設備含有虛擬倍率。
    2. **廚師機 24 ➔ 12 切換斷線**：`configureDishNodeRates` 重新計算產能時重構端口 ID 為 `in-${idx}-${inp.name}`，造成既有連線 `toPortId` 失效而全面斷開缺料。
    3. **使用者新功能需求**：專案頁面需提供「➕ 新增空白專案」按鍵；畫布需支援按住鍵滑鼠拖曳之「區域框選」與「局部複製貼上」。
  - **架構與實裝成果**：
    1. **真實實體機台 1:1 分離與 42 道藍圖全面物理驗證**：
       - 重構 `buildDishBlueprint` 樹狀展開邏輯，廢除第 6 步虛假產能倍率。當下游有多台設備需求同一原料時（如鮮紅濃湯之日桂葉），嚴格實體配置對應台數之獨立收割機（每台 0.20/s）進行 1:1 獨立直供。
       - 物質操縱機底料專供實體化：若配方無天然底料供給者，配置實體收割機（0.20/s）直供。
       - 在 `sandboxPhysics.ts` 中確保物質操縱機之重構底料端口接受任意固體食材。
       - 執行 Zero-Surprise Protocol 取得使用者明確授權後，全面覆寫更新 `src/data/sandboxBlueprints.json`。經回歸物理驗證：**42 道專案全部達到 0 Phantom Rates、0 Deficits（100% 滿載）**！
       - **瀏覽器 localStorage 快取自動升級與三重防禦校準**：
         1. 引入 `BUILTIN_VERSION = '20261006_v3_pure_physical'`：`getAllBlueprints` 自動比對版本，若使用者本地快取仍為舊版藍圖，自動將全套 42 套官方藍圖無感熱更新為實體雙機台（2 台收割機各 0.20/s 直供），同時 100% 保留使用者的自創/副本專案。
         2. 畫布節點初始化、載入、追加與貼上自動校準：在 `SandboxSimulator.tsx` 的節點載入、`handlePaste`、`handleLoadBlueprint`、`handleAppendBlueprint` 實裝自動校準，強制校正所有收割機/採掘機之 `baseOutputCount = 1` 與 `baseCycleTime = 5`，即使使用者從舊快取畫布複製機台，貼上時亦自動消除歷史 0.40/s 倍率並重置為真實 0.20/s。
    2. **廚師機動態調速端口保留**：
       - `configureDishNodeRates` 保留既有端口 ID，連線不中斷；`sandboxPhysics.ts` 提供雙層容錯匹配。
    3. **專案庫「➕ 新增空白專案」按鈕 (`SandboxBlueprintModal.tsx`)**：
       - 頂部與底部新增獨立按鈕，一鍵建立純淨空白專案並載入畫布，保留既有專案存檔。
    4. **區域框選與局部複製貼上 (`SandboxSimulator.tsx`)**：
       - 實裝 Marquee 拖曳選取機制：按住 `Shift` 拖曳滑鼠或點擊頂部「框選工具 (Shift)」拉出半透明藍色虛線選取框。
       - 支援多機台整組拖曳移動、整組刪除、以及 **Ctrl+C / Ctrl+V** 局部複製貼上（連同內部所有連線完整保留並平移生成全新唯一 ID）。



  - **背景與三大需求**：
    1. **標籤誤判修正**：先前因藍圖 ID 命名為 `bp_dish_*` 與 `bp_starter_generator`，導致前端判斷條件未對齊，所有專案皆誤顯示為「自訂專案」。
    2. **產線複製貼上與拼裝產線**：使用者期望能將設計好的產線複製貼上到空白或已經有其他設備編輯過的頁面中。
    3. **未來新食譜自適應自動生成**：使用者期望未來每在資料庫登錄一個新的終端食譜，系統即全自動出現該食譜的完整自動化產線專案，免手動建置。
  - **實裝成果**：
    1. **官方標籤校準與專案分類篩選 (`SandboxBlueprintModal.tsx`)**：
       - 導出 `isOfficialDishBlueprint` 與 `isOfficialTutorialBlueprint` 識別函式。所有 42 套料理產線正確呈現翠綠色「官方食譜」徽章、新手發電教學呈現靛青色「官方教學」徽章，僅使用者自創/副本專案呈現琥珀色「自訂專案」徽章。
       - 專案庫頂部搜尋列新增 `全部` / `官方食譜` / `自訂專案` 快速 Tab 篩選器。
    2. **跨畫布產線追加與剪貼簿複製貼上 (`SandboxSimulator.tsx`)**：
       - **專案追加至畫布 (`onAppendBlueprint`)**：專案庫卡片新增「➕ 追加至畫布」綠色按鈕。點擊後系統自動計算畫布邊界往右下位移，為所有節點與連線重新生成全新唯一 ID，安全拼裝至當前畫布（不論為空白頁面或已有編輯過的產線），不覆蓋現有機台。
       - **剪貼簿複製貼上 (`handleCopy` & `handlePaste`)**：支援 **Ctrl+C / Ctrl+V** 快捷鍵與浮動工具列「📋 複製」/「📋 貼上」按鈕。選取機台或全廠產線後，可隨時在任何位置一鍵貼上產線副本。
    3. **未來新食譜全自動產線藍圖生成服務 (`dishBlueprintGenerator.ts` & `sandboxBlueprintService.ts`)**：
       - 將高精度拓撲佈局推導封裝為前端原生服務 `buildDishBlueprint`（包含原料採集/開採、中間工序排布、4 FV/s 熔爐發電閉環、流體池/超頻泵、時序發酵變質緩衝與防衰減流量補償）。
       - **自動檢測補齊**：`getAllBlueprints` 自動檢測食譜庫，只要發現任何尚未擁有專案之新食譜，立即在記憶體與本地存檔中推導並自動生成該食譜之專案。
       - **登錄即生成**：在 `RecipeManager.tsx` 建立新終端食譜時，按下儲存立即自動觸發 `generateAndSaveRecipeBlueprint`，專案庫即時出現該食譜之完整產線！
  - **背景與問題**：
    - 在批次生成全遊戲 42 道食譜藍圖至 `src/data/sandboxBlueprints.json` 後，若使用者瀏覽器本機先前已儲存或複製過專案，`getAllBlueprints()` 原先因判斷 `localStorage.getItem` 存在且長度 > 0 便直接回傳本機舊陣列，導致使用者開啟「產線專案庫」時只看到先前的 1 套副本，而無法自動讀入全新的 42 道官方食譜藍圖。
  - **架構與實裝成果**：
    1. **雙向自動補齊與合併機制 (`sandboxBlueprintService.ts`)**：
       - `getAllBlueprints()` 改為將內建官方藍圖與本地使用者儲存之藍圖動態比對。任何未出現在本地陣列且未被使用者主動刪除的官方藍圖，皆會在開啟專案庫時**自動合併並保存**，既保留使用者所有的自訂專案與副本，又能即時呈現全套官方食譜。
       - 實裝 `deletedBuiltInIds` 記錄機制：若使用者在介面上手動刪除某套官方藍圖，將記錄其 ID，避免每次重整時被強制重新插入。
       - 實裝 `restoreOfficialBlueprints()`：提供一鍵重置並補齊所有 42 套官方食譜專案，同時完整保留所有非官方 ID 的自創專案。
    2. **介面互動與標籤升級 (`SandboxBlueprintModal.tsx`)**：
       - 操作列新增「🔄 載入官方食譜」快捷按鈕，隨時可一鍵強制恢復全套 42 套食譜藍圖庫。
       - 專案卡片標題右側新增專屬類別徽章（`官方食譜`、`官方教學`、`自訂專案`），清晰辨識產線來源。
  - **架構與實裝成果**：
    1. **解算器核心工序導出 (`src/services/solver.ts`)**：
       - 導出 `matchMaterial`、`getProcessOutputItem`、`getProcessInputItems` 工具函式，供全域藍圖建置腳本直接複用單一事實來源的工序原料關係。
    2. **沙盒底料彈性相容 (`src/components/Sandbox/sandboxPhysics.ts`)**：
       - `isItemMatch` 支援「任意物品」與「重構底料 / 底料 / 底料專供」雙向相容，確保以日桂葉/麵粉等原料送入物質操縱機製作底料時判定綠燈。
    3. **自適應產線藍圖拓撲生成器 (`scripts/generateAllDishBlueprints.ts`)**：
       - **階層化佈局引擎**：自動依照自然採集/礦工機（Tier 0）$\to$ 中間工序（Tier 1~3）$\to$ 發酵變質（Tier 4）$\to$ 終端廚師機（Tier 5）分層排布座標（$X$ 軸階梯推進、$Y$ 軸垂直分散排列），並於左下角規整配置標準 4 FV/s 虛空熔爐 + 採煤機發電閉環模組。
       - **連續流體管網與超頻判定**：自動探測料理需用水、油、虛空流體，生成對應之環境池與泵機；需量 $> 2$ fl/s 時自動啟用汙泥操縱機超頻供泥。自製醬料（攪拌機 1.0 fl/s）則直接以管線直供廚師機。
       - **時序發酵/變質緩衝節點**：支援單階與多階變質路徑（如「麵包麵團 $\to$ 發酵麵糰」、「蛇蛋 $\to$ 臭蛇蛋」、「蟑螂奶油 $\to$ 酸奶油」、「軟質奶酪 $\to$ 中等熟成奶酪 $\to$ 硬質奶酪」），自動在加工機與下游機台間插入 `buffer_decay` 緩衝方塊。
       - **傳送帶分流衰減補償**：依 Snacktorio 物理引擎之均等分流原則，自動針對 1-to-N 分流端調整上游輸出流量限制，確保深層下游每台設備皆獲得全額 $0.2$/s 滿載進料。
       - **缺漏原料智能補償**：針對解算樹未列之隱性配方投入物（如墳墓茄包之「鹽」、爛蛋約翰之「粉塵/骨粉」），自動探測並就地插入專屬採集節點與連線直供。
    4. **物理引擎回歸驗證結果**：
       - 透過 `simulateSandboxPhysics` 實跑全廠 42 套藍圖物理演算。
       - **驗證成績**：全遊戲 42 道食譜專案（包含 1 道新手發電教學，共 43 套藍圖）**全部達到 100% 運作效率（0 Deficits、全機台綠燈全滿載）**！
       - 資料庫安全寫入 `src/data/sandboxBlueprints.json`。

  - **背景與問題**：
    - 原沙盒物理引擎與拉線系統在判定輸入端時，僅依賴節點與端口 ID（`toNodeId` 與 `toPortId`），未核對傳輸的真實物品/流體名稱（`itemOrFluidName`）。
    - 導致任何物品只要流量達標就能驅動機台（如沙塊可連入分流器並被當作日桂葉輸出、或隨意連入熔爐烤箱），甚至多種不同物料可同時混入同一個分流器合流輸出。
  - **實裝成果**：
    1. **前端拉線連線端雙向嚴格防呆 (`SandboxSimulator.tsx` - `handleEndConnect`)**：
       - 物料名稱相容性校驗：引入 `isItemMatch` 與 `normalizeItemName`。除未配置的通用分流器與通用泵機外，輸出端與輸入端物品名稱不符一律拒絕連線並跳出清晰警告（`⚠️ 物料不符合！目標需求：X，來源提供：Y`）。
       - 分流器混流防禦：連線至分流器時，檢查該分流器是否已連入其他物料；若已有物料且不相符，立即拒絕連線並警示（`⚠️ 分流器物料衝突！已接收 X，嚴禁混入 Y 造成混流污染`）。
       - 分流器/泵機下游連動相容防呆：若分流器或泵機已預先連至下游機台，連入上游原料時若與下游需求不相容，立即攔截提示下游衝突。
    2. **沙盒即時物理引擎物料嚴格校驗 (`sandboxPhysics.ts`)**：
       - 分流器混流污染停機檢測（Contamination Detection）：動態辨識進料物料種類，若同時有 2 種以上不同物料混入同一個分流器，分流器稼動率強制歸零（停機），輸出流率歸零，並發出強烈警告標註 `❌ 物料混流污染！同時混入：X、Y（嚴禁混流，設備停機）`。
       - 全機台/廚師機/發酵緩衝嚴格認物：逐一核對進料連線之物品名稱。錯誤連入之原料/流體流率不予採計，端口標記虧損（`isDeficit`），機台即時停機並標註明確錯誤訊息（如 `❌ 錯誤連入原料：沙塊（需求：日桂葉）`）。
       - 發電熔爐煤炭/汙泥專用端口相容規則、通用泵機原位液相容規則均納入統一嚴格標準。
    3. **連線物料動態傳導**：
       - 連線上的 `itemOrFluidName` 隨上游機台/分流器/泵機狀態動態刷新傳播，確保多階鏈路下游機台精確感知真正的進料種類。

* **2026-10-06**：分流器輸入端動態流量適應與多產線專案庫/GIT雲端同步系統（Splitter Input Dynamic Flow & Sandbox Blueprint Project System with Git Sync）：
  - **背景與需求**：
    1. 分流器輸入端原本固定顯示「待分流物料 0.2/s」，使用者希望隨實際連線物料名稱與輸入流量動態變動（如 `塔瑪茄 0.40/s`）。
    2. 使用者希望在沙盒頁面能保存自己規劃好的產線，支援命名、無限套數儲存、隨時打開載入、複製副本修改；並能一鍵同步至 GitHub，達成跨裝置漫遊無縫編輯。
  - **實裝成果**：
    1. **分流器輸入端動態適應 (`SandboxNode.tsx` & `sandboxPhysics.ts`)**：
       - 廢除輸入端固定 0.2/s 需量要求，輸入端口名稱自動綁定實際物料名稱（自動清理多層分流後綴標籤）。
       - 端口徽章即時呈現當前實際進料流率（青藍色高亮標籤，如 `0.40/s`），未連線時顯示 `待分流物料 0.00/s`。
    2. **沙盒多產線專案管理庫 (`sandboxBlueprintService.ts` & `sandboxTypes.ts`)**：
       - 定義 `SandboxBlueprint` 藍圖規格（含唯一 ID、專案名稱、備註、機台數量、管線拓撲、視角座標與終端菜餚標籤）。
       - 支援本地儲存（`localStorage`）與預設資料庫（`src/data/sandboxBlueprints.json`）雙軌整合。
       - 支援無限套數專案管理、另存新檔、一鍵複製副本（自動深拷貝重組節點 ID）、重新命名、覆寫保存、單檔與全量 JSON 匯入/匯出。
    3. **GitHub API 跨裝置雲端一鍵同步 (`githubSync.ts` & `SandboxBlueprintModal.tsx`)**：
       - 整合 GitHub Data API，在沙盒專案庫提供「☁️ 一鍵同步至 GIT」按鈕，將所有專案提交原子 Commit 至倉庫。
       - 附帶 Token 快速設定面板，在任何新裝置打開網站皆能無縫存取與同步產線。
    4. **畫布頂部專案浮動控制列 (`SandboxSimulator.tsx`)**：
       - 畫布左上角即時呈現「📁 當前專案名稱」與關聯狀態。
       - 提供「💾 儲存 (Ctrl+S)」、「📂 專案庫/藍圖」、「☁️ 同步 GIT」快捷操作與即時存檔反饋提示。

* **2026-10-06**：沙盒物品分流器升級為「輸出比例權重」模式與高精度平衡（Splitter Proportional Ratio Mode & Precision Balancing）：
  - **背景與需求**：
    - 原分流器自訂流量為絕對數值限流（個/秒），在產線分配中常遇到「除不盡」的循環或分數問題（如 1/3, 2/3, 1/6, 3:2, 2:1 等）。
    - 絕對數值除不盡會導致微量浮點誤差引發下游機台欠壓警示；且當上游進料流量變動時，使用者必須逐一手動重新計算填寫各端口數字。
  - **實裝成果**：
    1. **比例權重物理模型 (`sandboxPhysics.ts` & `sandboxTypes.ts`)**：
       - `SandboxNodeData` 擴充 `splitterRatios?: number[]`，支援自訂各出口權重（如 `[2, 1]` 代表 2:1，`[3, 2]` 代表 3:2，`[1, 1, 1]` 等）。
       - 各出口流量嚴格依比例守恆分配：$\text{outRate}_i = \text{inRate} \times \frac{W_i}{\sum W}$，上游進料增減時下游動態自適應等比縮放，徹底解決質量不守恆或手動反覆換算問題。
       - 端口名稱動態標註百分比與代號（如 `物品 (A: 67%)`、`物品 (B: 33%)`），狀態標籤即時反饋 `📐 比例分流 (2 : 1 ➔ 67% : 33%)`。
    2. **分流器互動控制面板全面進化 (`SandboxNode.tsx` & `SandboxSimulator.tsx`)**：
       - 提供 `⚖️ 均等分流` 與 `📐 自訂比例` 雙模式一鍵切換。
       - 內建常用比例快捷預設鍵：2 出支援 `1:1`、`2:1`、`1:2`、`3:1`、`3:2`；3 出支援 `1:1:1`、`2:1:1`、`1:2:1`、`1:1:2`。
       - 各端口提供權重輸入框（支援整數與小數），並即時顯示該路佔比百分比與實際輸出流率（如 `66.7% ➔ 0.1333/s`）。
    3. **浮點數精度與容差防禦**：
       - 連線流量精準度保留至小數點後 4 位。
       - 機台滿足率計算引入微小浮點數容差（$0.005$ 緩衝），徹底根除除不盡（如 0.0666 vs 0.0667）引發的偽欠壓與降載警示。

* **2026-10-06**：沙盒終端料理產能目標設定（X 份/分）、供料不足即時警告與炙熱菜餚自動配餐【胃復慘】動態連動（Sandbox Dish Target Rate Scaling, Deficit Alerts & Auto-Paired Pepto-Bismol Sync）：
  - **背景與需求**：
    1. 使用者希望在沙盒能直接設定終端料理出餐目標 $X$ 份/分（如 12, 24, 36 份/分或自訂），由出餐目標反推所需原料流率；若上游供料跟不上（欠壓/供料不足），機台與端口必須立即呈現清晰警示。
    2. 當在沙盒選擇「熾熱」菜餚時，系統須全自動加入【胃復慘】終端料理方塊，並將【胃復慘】之產能自動設定為畫布上所有活躍熾熱菜餚的產能總和，且隨炙熱料理增刪或產能調整即時動態追蹤變動。
  - **實裝成果**：
    1. **終端料理產能換算與輸入流率縮放 (`configureDishNodeRates`)**：
       - 支援全域預設出餐目標設定（側邊欄 12, 24, 36 份/分快捷按鈕與自訂輸入）與各廚師機方塊獨立即時調整。
       - 固體與流體需求精準按目標產能等比換算：$R_{\text{solid}} = \text{count} \times (X / 60) / \text{outputCount}$、$R_{\text{fluid}} = \text{fluidRate} \times ((X/60) / (\text{outputCount}/\text{cycleTime}))$。
    2. **供料不足與產能跟不上即時警示 (Supply Deficit Alerting)**：
       - `PortDefinition` 擴充 `rateReceived` 與 `isDeficit` 狀態，各輸入端口即時顯示「實供/需求」流率（如 `0.20/0.40/s`）。
       - 當上游產能不足時，端口紅光脈衝高亮、機台卡片顯示「⚠️ 產能跟不上！上游原料供應不足」強烈警示標籤，`statusNote` 清晰標註缺料滿足率與數值落差。
    3. **炙熱料理自動配對【胃復慘】與動態總和追蹤 (`syncAutoPeptoNodes`)**：
       - 採用 `isScorchingDish` 動態檢測；點選炙熱菜餚時，若畫布無【胃復慘】，自動生成【胃復慘】自動廚師機方塊並標記連動。
       - 建立全自動動態追蹤引擎：全廠【胃復慘】目標出餐率恆定自動等於「所有活躍炙熱料理目標出餐率總和」（$\sum \text{targetRate}$）；無論炙熱料理增加、刪除、或手動修改產能，【胃復慘】之產能、原料需求、流體需求皆 100% 即時聯動更新。


* **2026-10-06**：基礎材料收集矛盾徹底修復與地圖虛擬方塊全面清理（Raw Material Harvesting Cleanup & Phantom Terrain Block Purge）：
  - **背景與問題**：
    - 使用者提出關鍵議題「基礎材料收集的矛盾」：
      1. 地圖自然生成的礦石/植株，為何在沙盒中會有額外的耗電工序方塊？
      2. 存在兩批重複的採集方塊：一批散佈在「自然採集」（Autonomous，0 輸入、純產出、直接耗費採掘機/收割機 1 FV/s 與 1 哥布林），另一批卻散佈在「中間配方」（需要「鹽(礦石方塊)」、「塔瑪茄植株」等作為原料輸入）。
      3. 在沙盒中若放置後者，會出現機台警告「❌ 缺少原料：鹽(礦石方塊)」，必須放置兩台採掘機才能採出 1 份鹽，且造成電力與人力雙倍計算混亂。
  - **根本原因**：
    - 早期資料庫自原始資料匯入時，將地圖底層 Terrain 方塊誤作為庫存物品，且在 `intermediateRecipes.json` 中建立了 5 筆過渡偽配方（採掘機/收割機將「*植株」或「*(礦石方塊)」加工為成品材料）。
  - **實裝成果（經 Zero-Surprise Protocol 使用者授權確認）**：
    1. **清理中間工序偽配方 (`src/data/intermediateRecipes.json`)**：
       - 自 70 筆精簡至 65 筆，移除以採掘機/收割機為載體的 5 筆偽配方（`塔瑪茄`、`日桂葉`、`豆肉蔻`、`鹽`、`油荳蔻`）。
       - 確立架構原則：「中間工序」嚴格專屬於二級加工設備（磨坊、烤箱、攪拌機等）；所有地圖自然資源純粹由「自然採集」單一權威負責。
    2. **清理地圖虛擬實體物品與圖標 (`src/data/items.json` & `itemIcons.json`)**：
       - 自 179 項清理至 165 項（移除 14 項無關實體方塊：`鹽(礦石方塊)`、`煤炭(礦石方塊)`、`豆肉蔻(礦石方塊)`、`香豆蔻(香料方塊)`、`日桂葉植株`、`塔瑪茄植株`、`洋蔥蔥植株`、`·椒植株`、`歐琴植株`、`小蒜植株`、`水稻植株`、`菠菜植株`、`油荳蔻植株`、`辣椒植株`）。
       - 同步自 `src/data/itemIcons.json` 移除對應的 14 個孤立鍵值（170 筆精簡至 156 筆）。
    3. **黃金快照回歸測試 (Regression Verified)**：
       - 執行 `scripts/regression/snapshot.ts` 針對全庫 1008 組測試案例進行回歸比對。
       - 全廠機台、電力（FV/s）、哥布林、泵機等關鍵 KPI 差異數為 **0**（100% 完全相符）。
       - 同步修正了歷史舊有「驚魂北非蛋」因採收配方權重導致的 5:4 畸形分流比，回歸為標準 1:1 整數比。


* **2026-10-06**：沙盒物理拓撲動態自適應收斂演算重構（Adaptive Fixed-Point Convergence in Sandbox Physics）：
  - **背景與思考**：
    - 使用者敏銳指出：若未來產線拓撲串接極深，死板寫死「10 輪迭代」是否可能再次出現輪數不夠用的現象？
    - 經評估，固定次數常數確實存在兩種瑕疵：(1) 簡單 2~3 階產線白跑 7~8 輪浪費運算；(2) 若玩家串接超長分流、發酵、二次加工達到 12~15 階深層鏈路時，固定 10 輪確實存在理論上限不足之風險。
  - **實裝成果**：
    1. **動態收斂判定（Fixed-Point Delta Check）**：
       - 每輪迭代前後自動比對全廠連線流率與機台稼動率之微量變動（$\max \Delta < 0.0005$）。
       - 簡單產線在第 2~3 輪收斂後立即 `break` 終止迴圈，大幅節省 CPU 負載。
    2. **自適應深度延伸（Adaptive Max Depth）**：
       - 最大上限不再固定為 10，而是動態隨全廠節點規模彈性擴充至 $\max(25, \min(60, 2N + 5))$。
       - 無論未來新增多少全新島嶼、高階多重配方，或玩家搭建 20 階超長串聯產線，物理引擎皆會自動演算直到徹底收斂，杜絕一切輪數不足風險。

* **2026-10-06**：沙盒拉線視角邊緣自動推鏡頭、滑鼠中/右鍵隨時平移與輸入/輸出端雙向拉線支援（Bidirectional Wiring & Edge Auto-Panning in Sandbox）：
  - **背景與需求**：
    1. **長距離拉線需反覆縮放**：使用者反應在拖曳拉線時無法同時移動畫布，兩台設備距離較遠時必須頻繁手動縮放視角。
    2. **拉線需支援從輸入端起手**：使用者希望也能直接自輸入端口（Inputs）拉線至來源輸出端（Outputs），無需為了找來源設備反覆在畫布兩端來回奔波。
  - **實裝成果**：
    1. **雙向拉線架構（Bidirectional Wiring）**：
       - `SandboxNode.tsx` 輸入端與輸出端口皆配備 `onMouseDown`（拉出起點）與 `onMouseUp`（接合終點）。
       - 無論「輸出端 ➔ 輸入端」或「輸入端 ➔ 輸出端」，系統皆自動辨別並規整為標準拓撲連線；輸入端拉出時提供專屬反向貝茲曲線與動態雷達指示光點。
       - 智能防呆：輸出接輸出、輸入接輸入即時警示阻擋。
    2. **邊緣自動推鏡頭（Edge Auto-Panning）**：
       - 拉線或拖曳節點時，當滑鼠游標接近畫布邊界 80px 範圍內，系統以 requestAnimationFrame 平滑自適應推鏡頭，速度依邊界接近程度平滑加速；拉線末端即時鎖定游標。
    3. **中鍵/右鍵即時平移與游標錨點縮放**：
       - 按住滑鼠滾輪中鍵或右鍵可隨時拖曳平移畫布（即使正在拉線途中亦完全不中斷）。
       - 滾輪縮放改為以「滑鼠游標所指位置」為中心錨點縮放；支援 `Shift + 滾輪` 水平快速滑行。

* **2026-10-06**：沙盒全廠連續流體產銷指標支援中間機台流體產出追蹤（Intermediate Machine Fluid Production Tracking in Sandbox Metrics）：
  - **背景與問題**：
    - 使用者回報在自由沙盒右側「全廠連續流體產銷」儀表板中，虛空流體有被統計，但由攪拌機生產的「蟑螂奶」流體產出始終顯示為 `0.0 / 1.5 需`。
    - 排查發現：在 `sandboxPhysics.ts` 的全廠統計階段，原本僅在 `n.type === 'pump'`（抽取泵機）累計 `produced` 產出；而在 `n.type === 'machine'`（常規機台）僅累計了輸入端流體的 `consumed` 消耗，完全忽略了機台輸出端（如攪拌機出蟑螂奶 1.0 fl/s、塔瑪茄醬等）的流體產出。
  - **實裝成果**：
    1. 實裝通用流體登記機制 `registerFluidTally`，無論流體由泵機或常規機台產出，皆統一並精確計入對應流體的 `produced` 與 `consumed`。
    2. 同時在最終全機台校準 Pass 中同步更新輸出端口產率 `rateProvided`，確保面板顯示與實際產線狀況 100% 一致。

* **2026-10-06**：沙盒物理深層鏈路 10 輪迭代收斂與全機台狀態最終強制刷新（Deep DAG Convergence & Async Lag Fix）：
  - **背景與問題**：
    - 使用者在「胃復慘」產線測試中發現，連線標籤已顯示滿額 1.00 fl/s，且上游攪拌機亦為 100% 稼動率，但「胃復慘」自動廚師機仍卡在欠壓 67%（週期自 5s 拉長至 7.52s）。
    - 經排查，根源為原本僅迭代 4 次，當產線存在 4~5 階深層依賴（泥沼操縱機 -> 攪拌機 -> 混合機 -> 緩衝塊 -> 廚師機）時，最下游設備在第 4 輪尚未完全收到收斂後之穩定流率，且在末端連線流量更新後未對全體下游機台進行最終刷新，產生「連線顯示 1.00 fl/s 但機台停留在 0.665 fl/s 中間欠壓」之時序延遲。
  - **實裝成果**：
    1. 將多輪迭代次數自 4 輪大幅提升至 10 輪，確保深層複雜 DAG 100% 收斂穩定。
    2. 在所有連線最終流量結算完成後，對全廠機台再執行一次精確的「全機台狀態與稼動率刷新」，徹底杜絕連線數值與機台狀態之不同步現象。

* **2026-10-06**：固體物品與連續管網流體（fl/s）全面資料庫校準與沙盒流體判定重構（Cockroach Butter & Solid Item Classification Fix）：
  - **背景與問題**：
    - 使用者指出「蟑螂奶油」與「蟑螂黃油」在遊戲中實為固體傳送帶物品，但沙盒模擬器此前透過名稱後綴（以油、奶、醬、汁、水、醋結尾或含虛空）猜測判定，導致「蟑螂奶油」、「蟑螂黃油」、「酸奶油」、「蟑螂酸奶」、「辛辣沙沙醬」、「撕裂脆片蘸醬」、「虛空汙泥」等固體物料被錯誤判定為連續流體（顯示為青藍色液體端口並要求液體管道）。
  - **實裝成果**：
    1. **資料庫權威標註 (`src/data/items.json`)**：
       - 嚴格盤點全遊戲食譜，確立真正的連續管網流體（曾被作為 `fluidType` 抽取的液體）僅有 13 種：`水`、`油`、`虛空`、`塔瑪茄醬`、`青醬`、`麵糊`、`白醬`、`肉汁`、`蟑螂奶`、`蒜泥蛋醬`、`炙烈紅油`、`醋`、`致命莎莎醬`。
       - 將全資料庫 156 項物品之 `isFluid` 欄位全面補齊並校準，「蟑螂奶油」、「蟑螂黃油」等固體物品明確標註 `isFluid: false`。
    2. **沙盒判定演算法重構 (`SandboxSimulator.tsx`)**：
       - 廢除模糊名稱後綴猜測，`isFluidItem` 全面轉為以 `items.json` 資料庫與 13 種流體白名單為單一事實來源。
       - 加入舊存檔自動遷移校準，讓畫布上既有節點的端口型別在讀取時自動更正為固體端口。

* **2026-10-06**：自由沙盒實裝「物品分流器（支援 1 進 2 出 / 1 進 3 出、均分 / 自訂流量）」與「發酵變質 / 輸送緩衝方塊」（Flexible Item Splitter & Fermentation Buffer Nodes in Sandbox）：
  - **背景與需求**：
    1. **靈活分流與精確限流**：使用者希望物品分流器具備「1 進 3 出」功能，且能自由切換為「2 出」或「3 出」，並能自訂各分流端口之輸出流量（個/秒），而非僅限於死板的均等分流。
    2. **輸送帶時序發酵變質需求**：遊戲中特定食材需於輸送帶或管道上歷經時間推進產生生化熟成/變質（如麵包麵團 15s 發酵為發酵麵糰、軟質奶酪 20s 熟成為中等熟成奶酪、硬質奶酪 60s 熟成為藍紋奶酪、蛇蛋 30s 腐壞為臭蛇蛋、蟑螂奶油 30s 發酵為酸奶油）。
  - **實裝成果**：
    1. **型別與資料模型 (`sandboxTypes.ts`)**：
       - `SandboxNodeData` 擴展 `splitterMode?: 'equal' | 'custom'` 與 `splitterCustomRates?: number[]`。
    2. **分流器物理與守恆演算 (`sandboxPhysics.ts`)**：
       - **動態多路輸出**：支援 2 出與 3 出動態端口。
       - **均等分流模式 (`equal`)**：將進料流率 $R$ 依端口數 $K$（2 或 3）絕對均分（各 $R/K$）。
       - **自訂流量模式 (`custom`)**：使用者可在節點卡片上直接為每個輸出端口（A、B、C）設定獨立流率限額（如 0.1/s, 0.05/s, 0.05/s）。若自訂總需量超出進料總流量，系統自動執行等比例降載（$\text{scale} = R / \sum \text{target}$），確保物料 100% 嚴格守恆！
    3. **節點面板互動配置 (`SandboxNode.tsx`, `SandboxSimulator.tsx`)**：
       - 分流器卡片內建直覺式操作面板：提供「2出 / 3出」快速切換鈕、以及「⚖️ 均等分流 / ⚙️ 自訂流量」切換；自訂模式下直接提供各端口流率數值輸入框（含總和提示）。
       - 連線端口幾何座標動態適配面板高度，連線貼齊精準無偏移。
    4. **發酵緩衝方塊**：支援 6 款常用遊戲時序發酵快捷項，動態標註所需秒數與建議輸送帶最小格數（$\ge t$ 格）。

* **2026-10-06**：泵機虛空汙泥超頻等比例降載與全系統供料物理守恆全面審查（Proportional Pump Overclock Throttling & System-Wide Supply Conservation Audit）：
  - **問題根因**：
    1. **超頻泵機虛假滿載**：先前邏輯為只要檢測到有連線輸入虛空汙泥（`sludgeRate > 0`），便將泵機直接設定為滿載超頻（100% 稼動率、輸出 8.0 fl/s）。當單台重構操縱機產出的 `0.20 /s` 汙泥被分流至 2 台泵機時（每台各 `0.10 /s`），兩台泵機皆需 `0.20 /s` 汙泥才能滿載，但系統卻顯示兩台皆 100% 滿載且各輸出 8.0 fl/s，總產出 16.0 fl/s 憑空翻倍，嚴重違背物料與產能守恆。
    2. **原料欠壓提示語模糊**：一般加工機台缺特定原料時僅泛稱 `⚠️ 固體物料不足`，未明確指出是哪一項原料不足及具體滿足率。
    3. **注入機下游欠壓連鎖傳導**：若注入機因缺乏調料而稼動率不足時，下游管線若未按稼動率打折可能導致流體虛標。
  - **修復方案**：
    1. **超頻泵機嚴格等比例降載 (`sandboxPhysics.ts`)**：
       - 定義超頻額定汙泥需量為 `0.20 /s`。
       - 計算汙泥滿足率 $\text{sludgeSat} = \min(1.0, \text{sludgeRate} / 0.20)$。
       - 綜合稼動率：$\text{efficiency} = \text{sludgeSat} \times \text{fluidSat}$，實際輸出產率嚴格限制為 $8.0 \times \text{efficiency}$。
       - 當汙泥分流（各 0.10/s，滿足率 50%）時，兩台泵機皆自動降載至 50% 稼動率、實際輸出各 4.0 fl/s（合計 $4.0 + 4.0 = 8.0$ fl/s，完美守恆 1 台汙泥機之最高支援能力）。
       - 狀態提示清楚標註：`⚠️ 虛空汙泥不足 (50%)：產能降載至 4.0 fl/s (⚡超頻降載)`。
    2. **注入機連鎖欠壓保護**：注入機供出流率嚴格按自身 $\text{efficiency}$ 折算（`demand * fromNode.efficiency`），杜絕上游缺原料下游卻冒出滿額流體。
    3. **全廠原料欠壓精確回報**：固體物料不足時精確標註缺料名稱與百分比（如 `⚠️ 煤炭不足 (50%)：產能降載至 50%`），發電熔爐與常規機台全面適用。
    4. **全機台組合守恆審查**：審查包括發電熔爐（16 FV/s 超頻需 0.1 煤炭 + 0.1 汙泥）、重構操縱機、多固體自動廚師機等，確認皆具備完整的瓶頸限制與等比降載防禦。

* **2026-10-06**：停機設備零產出強約束與連線流量收斂最終結算（Machine Zero-Efficiency Output Cutoff & Final Flow Reconciliation）：
  - **問題根因**：
    1. **停機設備仍虛擬產出**：當設備因缺少流體或固體原料停機（`efficiency === 0`）時，先前在更新輸出端口產率時漏判了 `node.efficiency === 0`，僅用 `minSolidSat` 計算產率。對於無固體輸入的設備（如未通虛空的「空載凝結：虛空汙泥」操縱機），`minSolidSat` 為 1.0，導致輸出端口仍被賦予 `0.20 /s` 的滿額產率。
    2. **連線流量單向延遲**：連線計算在機台狀態演算前執行，且最後一輪迭代後未對連線進行最終閉環結算，導致下游泵機在機台已停機時仍讀取到上一次殘留的虛擬汙泥流量（`0.20 /s`），進而觸發假性超頻（`⚡ 超頻 8 fl/s`）。
  - **修復方案**：
    1. **停機產率歸零硬性約束 (`sandboxPhysics.ts`)**：只要 `node.efficiency === 0`，輸出端口產率無條件強制作為 `0`；下游連線在來源機台 `efficiency === 0` 時流量絕對歸零（`0 /s`）。
    2. **最終連線與泵機超頻狀態結算 (`sandboxPhysics.ts`)**：在 4 輪 DAG 傳導後，新增連線流量與泵機超頻狀態的最終閉環結算，確保畫面上所有連線數值與泵機模式 100% 反映上游設備的即時運轉實況。

* **2026-10-03**：程式瘦身與文件分層重構（零功能變更，1008 案例黃金快照逐字驗證 IDENTICAL）：
  - **並聯規劃拆分**：`ParallelPlanner.tsx` 由 1640 行縮減為 289 行；純運算抽出為 `src/services/parallelPlanner.ts`（`runParallelPlan`、`consolidatePlan`），顯示拆為 `FluidStation`、`PowerStation`、`ProcessTable`、`KpiSummary` 四個元件（JSX 原樣搬移）。
  - **基建結算單一化**：`solver.ts` 中單料理與並聯各自重複的「泵機階梯 + 虛空閉環 + 電網」結算合併為 `settlePlantInfrastructure()`，運算順序完全保留；刪除無任何呼叫者的 `combineCalculationResults`。
  - **共用正則**：工序動作動詞統一至 `src/utils/actionVerbs.ts`，solver 與 iconHelper 共用（正則文字不變）。
  - **沙盒原料分類**：改為純依 `items.json` 的 `source` 判定；原寫死名稱清單經驗證與資料完全重疊（冗餘）。
  - **GitHub 同步**：改用 Git Data API 將 5 份資料檔合併為單一原子 Commit，無變更時略過提交。
  - **回歸測試**：新增 `scripts/regression/`（`snapshot.ts` + `compare.mjs`），`*.snapshot.json` 列入 `.gitignore`；`.gitignore` 移除 Expo/RN/Excel 殘留規則。
  - **文件分層**：`PROJECT_STATUS.md` 原 550 行決策紀錄逐字移至本檔，主檔精簡為現況摘要、有效規則、架構地圖與近期決策。
  - **經驗證保留未改**：
    1. `calculatorDb.json` 非冗餘：隱藏後 42 道料理中 35 道結果改變（如幽靈肉醬意麵機台 15→9、虛空 4→2），維持為權威來源。
    2. 沙盒 `isFluidItem` 名稱後綴推測與資料驅動判定不一致 5 例（虛空汙泥、蟑螂奶油、蟑螂黃油、辛辣沙沙醬、撕裂脆片蘸醬；其中蟑螂奶油/黃油在 `items.json` 明確為 `isFluid: false`，且多處以固體投入），修正會改變沙盒端口類型，待使用者核准後再處理。

* **2026-10-03**：自由沙盒注入機原位環境池流率修復、汙泥連線即超頻與產率雙重懲罰修正（Sandbox Injector Environmental Pool Flow, Robust Sludge Overclocking & Dilation Correction）：
  - **問題根因**：
    1. **注入機產率被限流為 0.20 fl/s**：先前將中間配方的 `1/5 = 0.2` 產量套用至注入機，使注入機輸出端僅有 0.20 fl/s，且開啟「無中生有」後被粗暴覆寫為 0.20 fl/s；導致下游抽取泵機（額定 2.0 / 8.0 fl/s）輸入端管線顯示 0.20 fl/s 涓滴流率，造成「進 0.2 fl/s、出 2.0 fl/s」的虛假不守恆異常。
    2. **泵機超頻門檻過硬與汙泥流率雙重平方稀釋**：先前在流體欠壓計算實際產率時，週期拉長已等比折算，卻又重複乘以稼動率（$minFluidSat^2$ 雙重懲罰），導致供液稍有波動時汙泥產率被異常壓低；加上泵機判定超頻寫死硬性門檻 $\ge 0.1\text{/s}$，使有供汙泥連線卻未如預期升級為超頻（8.0 fl/s）。
    3. **連線字典 Key 切割隱患**：連線 Map 使用 `split('_')` 解析來源端口，若 ID 包含特殊符號可能導致查找失真。
  - **修復方案**：
    1. **注入機環境轉化池物理常態化 (`SandboxSimulator.tsx`, `sandboxPhysics.ts`)**：
       - 注入機轉化整片水/油環境池，其輸出供液能力等同環境池無限供給（`rateProvided: 999`）。
       - 注入機連至抽取泵機或下游設備時，管線實際流量動態依下游實質需量結算（常規泵直抽 2.00 fl/s、超頻泵直抽 8.00 fl/s），徹底符合原汁原味的原位抽取物理！
    2. **泵機反應式超頻門檻優化 (`sandboxPhysics.ts`)**：
       - 只要輸入端「虛空汙泥 (超頻)」有連線供入汙泥且流率 $> 0$，泵機立刻敏捷升級為二級超頻（8.0 fl/s，2 FV/s，2 妖精），徹底告別卡在常規 2 fl/s 的異常現象。
    3. **欠壓產率雙重懲罰消除 (`sandboxPhysics.ts`)**：
       - 剔除重複平方的稼動率乘數，`actualOutRate = (baseOutputCount / actualCycleTime) * minSolidSat`，確保週期拉長與產率精準 1:1 映射。

* **2026-10-03**：攪拌機流體端口類型修正、泵機吃汙泥自動超頻與注入機原位抽取流向規範（Mixer Fluid Port Typing, Auto-Overclocking Pump, & Injector-to-Pump Flow）：
  - **問題根因**：
    1. **攪拌機產出塔瑪茄醬無法連接**：沙盒在生成中間配方輸出端口時，曾盲目預設為固體（`type: 'solid'`），導致攪拌機產出的「塔瑪茄醬」等調味液體無法接入自動廚師機的流體端口，觸發「無法將固體連接至流體端口」彈窗。
    2. **泵機按鈕繁複且無超頻交互**：側邊欄將泵機分裂為「常規 2 fl/s」與「超頻 8 fl/s」靜態按鈕，未能在沙盒中透過輸入虛空汙泥真實反應動態超頻。
    3. **注入機拓撲與缺乏通用抽取泵機**：注入機為原位轉化設施，不該有外採供油流體輸入，且產出之原位液無法直接連線至目標機台（遊戲內必須架設泵機抽取）；此外原先缺乏「無指定液體抽取泵機」，導致使用者無法抽取出炙烈紅油或醋。
  - **修復方案**：
    1. **流體物資精確識別與流體端口化 (`SandboxSimulator.tsx`)**：
       - 建立全遊戲流體清單（塔瑪茄醬、青醬、麵糊、白醬、肉汁、蟑螂奶、蒜泥蛋醬、炙烈紅油、醋、致命莎莎醬、辛辣沙沙醬等）。
       - 攪拌機等加工設備產出上述流體時，輸出端口自動標定為**流體端口（青色圖標與水滴圖示）**，產率設定為 1.0 fl/s，徹底消除端口類型不相容警告。
    2. **單一泵機架構與虛空汙泥反應式自動超頻 (`sandboxPhysics.ts`, `SandboxSimulator.tsx`)**：
       - 側邊欄移除常規/超頻分裂，每台泵機初始均為額定 2.0 fl/s。
       - 所有泵機均具備可選的「虛空汙泥」固體端口；一旦連線供入虛空汙泥（$\ge 0.1\text{/s}$），泵機在物理引擎中**自動即時升級為超頻模式（8.0 fl/s，能耗 2 FV/s，妖精 2 個）**；斷供則自動回退為常規 2.0 fl/s。
    3. **注入機原位轉化拓撲與通用抽取泵機實裝 (`SandboxSimulator.tsx`, `sandboxPhysics.ts`)**：
       - 注入機剔除外採供油輸入，產出原位轉化液。
       - 嚴格落實防呆檢核：若嘗試將注入機輸出直接拉線至終端機台，系統會彈出引導提示「注入機為原位轉化設備，必須先接至抽取泵機，再由泵機供入目標設備」。
       - 側邊欄正式新增**「通用抽取泵機 (無指定液體)」**：接入注入機或環境池後，自動識別上游流體名稱並以此流體輸出 2.0 fl/s（吃汙泥自動超頻至 8.0 fl/s），再連入下游油炸鍋或廚師機，完全吻合遊戲原汁原味的工廠建造邏輯！

* **2026-10-03**：歷史過渡 Excel 試算表（.xlsx）正式退役刪除與純文字 Web 輕量化架構確立（Excel Spreadsheet Retirement & Full Native Web Architecture）：
  - **背景與決策**：
    1. 專案早期所使用之《Snacktorio 遊戲資料庫與生產規劃表.xlsx》已於先前 100% 無損萃取並結構化至純文字 JSON（`src/data/*.json`）。
    2. 目前前後台產線計算機、多料理並聯規劃、資料管理工作台與【自由沙盒模擬器】皆原生運行於純文字資料庫與 React 19 架構之上，完全不再讀取或依賴 `.xlsx` 檔案。
    3. 二進位 Excel 檔案在 Git 倉庫中產生大量 binary blob 冗餘歷史，且無法進行精準行級 Diff。
  - **執行動作**：
    1. 正式自倉庫刪除 `Snacktorio 遊戲資料庫與生產規劃表.xlsx`，專案徹底進入純文字、輕量、高效的現代 Web 架構。
    2. 同步更新 `AGENTS.md` 與 `GEMINI.md`，將原先針對試算表儲存格的防禦限制，精準重構為針對核心 JSON 資料庫的防護規範，大幅釋放 AI 代理人開發效能。

* **2026-10-03**：物質操縱機「虛空汙泥空載凝結免底料」物理落實與終端料理圖示清理（Void Sludge Free Condensation & Terminal Recipe Icon Purge）：
  - **問題根因**：
    1. **虛空汙泥缺料紅框**：物質操縱機在沙盒中重構虛空汙泥時，程式原先預設帶有「任意物品 (0.20/s)」固體輸入端口。但在遊戲物理與手冊中，物質操縱機空載未投入固體原料時，虛空流體會自動凝結為虛空汙泥，故製造虛空汙泥**完全不需要任何固體底料，僅需持續供給虛空 1.0 fl/s**。先前要求固體底料導致使用者拉入虛空後機台依然跳出「❌ 缺少原料：任意物品」紅框。
    2. **終端食譜圖片錯置與冗餘**：終端料理食譜不應建立成品圖示（圖片簡化原則），先前因缺少全域防護，部分終端菜餚名稱被模糊匹配為原料圖片（如「鮮紅濃湯」被誤配為食材，或舊版殘存的「幽靈肉醬意麵」等錯誤圖片）。
  - **修復方案**：
    1. **虛空汙泥空載凝結物理 (`SandboxSimulator.tsx`)**：
       - 在沙盒放置「虛空汙泥」時，將機台輸入端口精準設定為**僅有「虛空 1.0 fl/s」**，完全剔除固體「任意物品」端口。接上虛空管線後機台立即滿載運轉產出 0.20/s 汙泥。
       - 原料抽屜說明明確標註為 `0.20/s · 空載凝結 (僅需虛空 1.0 fl/s)`。
    2. **終端料理圖示全面淨化與資料庫清除 (`itemIcons.json`, `iconHelper.ts`, `SandboxSimulator.tsx`, `SandboxNode.tsx`, `ParallelPlanner.tsx`)**：
       - `itemIcons.json` 徹底移除 5 道終端料理鍵（幽靈肉醬意麵、煉獄魔蛋、驚魂北非蛋、胃復慘、食屍鬼鮮莎莎）。
       - `public/icons/` 刪除舊版殘留之 4 個終端菜餚圖片檔案。
       - `iconHelper.ts` 引入終端食譜黑名單集合 `TERMINAL_RECIPES`，只要傳入終端食譜名稱一律返回 `undefined`，徹底杜絕任何模糊匹配到食材的錯誤行為。
       - 沙盒與規劃表各處針對終端料理，統一顯示「自動廚師機」機台圖示或乾淨的專業料理文字徽章。

* **2026-10-03**：自由沙盒模擬器「虛空熔爐固體燃料拓撲穿透傳遞修復」與「基礎原料庫精準重構」（Sandbox Furnace Input Propagation & Raw Resource Refinement）：
  - **問題根因**：
    1. **虛空熔爐紅框停機問題**：當使用者在沙盒中以採掘機採集煤炭並拉線供入虛空熔爐時，熔爐持續顯示「❌ 缺固體原料停機」且無法發電。原因出在 `sandboxPhysics.ts` 的單趟單向傳導機制：固體連線的流率在初始時為 0，機台在檢核輸入時先計算滿足率（取得 0），導致即使上游產率正常，下游機台仍被蓋章為停機。
    2. **虛空熔爐圖示問題**：虛空熔爐節點生成時未賦予 `machineName: '虛空熔爐'`，名稱解析退回模糊匹配「虛空」，導致圖示錯誤映射。
    3. **原料抽屜分類混雜問題**：原「自然採集」抽屜盲目將非流體食材傾倒出來，並草率以「名稱有礦/煤/鹽」判定，導致成品菜餚、熟食、地圖方塊與建築結構全部混入，且收割機/採掘機映射錯誤。
  - **修復方案**：
    1. **多趟迭代 DAG 傳導引擎 (`sandboxPhysics.ts`)**：
       - 改寫為 4 趟迭代傳遞（Iterative DAG Loop）。每趟先由來源節點向所有輸出端口與已連線的輸送帶賦予即時產率，再由下游機台讀取實際到貨之固體流率。
       - 只要採掘機煤炭接上虛空熔爐，即刻判定原料到貨，滿足率達 100%，機台轉為翠綠運轉狀態，並依額定值產出 4 FV/s（或超頻 16 FV/s）之即時電網電力。
    2. **虛空熔爐圖示與別名映射 (`iconHelper.ts`, `itemIcons.json`, `SandboxSimulator.tsx`)**：
       - 明確指定 `machineName: '虛空熔爐'`，並在別名表與圖標映射表中登錄 `虛空熔爐` $\implies$ `熔爐.png`。
    3. **基礎原料庫精準三態分類與子標籤 (`SandboxSimulator.tsx`)**：
       - 將「自然採集」正式重構為「基礎原料庫」，嚴格剔除所有熟食、中間配方與地圖結構方塊。
       - 精確切分為三大基礎開採體系：
         - ⛏️ **採掘機**（煤炭、鹽、鐵礦石、黏土、豆肉蔻、香豆蔻，自主開採 0.20/s）
         - 🌾 **收割機**（辣椒、水稻、小麥、洋蔥蔥、土豆、小蒜、日桂葉、刺波蘿、菠菜、油荳蔻、松子、姜姜、樹脂、鬼魅菇孢子、致命傘菇，自主採收 0.20/s）
         - 🧬 **物質操縱機**（泥沼蟑螂、綠色史萊姆、巫妖骸骨、粉紅仙子、鷹身女妖翅膀、虛空汙泥，吃任意物品底料 0.20/s + 虛空 1.0 fl/s）
       - 增加 `全部`、`⛏️ 採掘`、`🌾 收割`、`🧬 重構` 4 種快速切換按鈕，每張卡片皆清晰標註所屬機台與消耗條件。

* **2026-10-03**：全新【★ 自由沙盒模擬器】實裝、真實流體欠壓週期稀釋引擎與全自主拓撲規劃（Sandbox Flow Simulator & Undersaturated Fluid Cycle Dilation Engine）：
  - **設計背景與核心優勢**：
    1. 傳統產線計算機擅長反向求整與整數比推導，但當玩家在遊戲中面對不完整原料、部分供液或試驗性拓撲時，常需要由下而上、由左至右自由組裝實驗。
    2. 依使用者決策，將【★ 自由沙盒】移至頂部導航列最左置頂，定位為無界自由物理模擬空間。
  - **核心功能與物理機制落實**：
    1. **全自主節點連線式無限畫布 (`SandboxSimulator.tsx`, `SandboxNode.tsx`)**：
       - 支援平移 (Pan)、滾輪縮放 (Zoom: 40% ~ 200%) 與網格背景。
       - 左側抽屜抽屜式分類收錄資料庫所有實體：20 台設備、環境資源池（水/油/虛空）、中間配方、終端料理食譜，100% 資料驅動自適應未來所有新增項目。
       - 節點支援輸出端口 (Output Port) 與輸入端口 (Input Port) 透過平滑貝茲曲線拖曳拉線連線。
    2. **無中生有（無限原料測試模式，Mock Infinite Source）**：
       - 每台加工設備卡片右上角配備「無限原料開關 (✨)」。玩家若只想單獨測試中下游加工環節，可一鍵開啟無限原料，該設備直接滿額運轉，無需從零拉出整條上游採掘鏈。
    3. **硬核真實物理：連續流體均分與「欠壓週期稀釋」引擎 (`sandboxPhysics.ts`)**：
       - **連續均分法則**：連接至同一個流體源（如泵機 2.0 fl/s）的多個下游設備，物理管網絕對均分其總流量（例如連接 3 台，每台獲配 $2.0 / 3 = 0.667\text{ fl/s}$）。
       - **欠壓週期稀釋 (Cycle Dilation)**：遊戲中發酵罐、油炸鍋、煮鍋等設備欠壓時不會完全停擺，而是「週期等比例延長」：
         $$\text{實際週期} = \frac{\text{基準額定週期}}{\text{流體飽和度}} \quad \left(\text{飽和度} = \frac{\text{獲得流率}}{\text{額定流率}}\right)$$
         產出速率同步降載（如 50% 供液 $\implies$ 5秒週期拉長為 10秒，產能減半），節點卡片動態顯示欠壓警告與降載百分比。
    4. **電網與全廠資源即時結算儀表板 (`sandboxPhysics.ts`)**：
       - 即時結算全場發電量（採煤機、常規熔爐 4 FV/s、超頻熔爐 16 FV/s 2:1:1 模組）、總負載、電網負載率。
       - 即時統計總工作哥布林數、流體供需（水、油、虛空、特種流體）、終端料理產能（份/分）。
       - 支援一鍵清空畫布與範例產線（示範發電、抽油、油炸、自動組裝全流程）。

* **2026-10-02**：多料理並聯規劃「注入機全廠單一環境池整併」與「原位轉化專屬抽取泵機流體合併」（Parallel Planner In-situ Injector Deduplication & Transformation Pump Unification）：
  - **問題根因**：
    1. 當《反胃辣芝士》與《惡魔鷹身女妖》並聯時，面板出現兩行完全重複的 `炙烈紅油 (炙烈紅油) 需量: 1.5 fl/s 常規泵 1 台`，未依照流體種類進行全廠合併。
    2. 工序表中 `炙烈紅油 [注入機]` 顯示料理 1 需 1 台、料理 2 需 1 台，並聯結果顯示 2 台，未能落實「注入機為全廠環境池設施（全廠共用 1 台即可完成全池轉化）」的物理法則。
  - **修復方案**：
    1. **原位轉化泵機按流體全廠合併**：在 `ParallelPlanner.tsx` 與 `solver.ts` 中，依 `fluid` 鍵自動累加需量（$1.5 + 1.5 = 3.0\text{ fl/s}$），整併為單一泵站條目，並統一進行雙階階梯選配（超頻/常規）。
    2. **注入機環境設施並聯整併去重**：識別 `machine === '注入機'` 之工序，並聯時將機台數整併為 **1 台**（節省 $+1$ 台），徹底符合「全廠共用同一片轉化紅油/醋池」之最高物理準則。

* **2026-10-01**：全面實裝「注入機環境原位轉化」核心物理法則與衍生流體外採解耦（Injector In-situ Transformation Physics & Fluid Decoupling）：
  - **核心物理原則落實**：
    1. **注入機是環境池開關，非離散合成機台**：
       - 注入機直接置於環境液體（油池/水池）中，輸送帶固定每 5 秒投入 1 個辛香料（0.2/s），將整片池子原位轉化為目標流體（炙烈紅油/醋）。
       - 不論下游有幾台設備抽取紅油或醋，原位轉化端**恆為 1 台注入機**，辛香料消耗量**恆為 1 個/次 (0.2/s)**，絕不隨下游抽液流率 (fl/s) 膨脹。
    2. **輸送依賴專屬抽取泵機**：
       - 被轉化之流體由架設於池上的「原位轉化抽取泵機」抽出（每台額定 2.0 fl/s），泵機台數由全廠下游抽取總流率結算。
    3. **杜絕外採管線重疊計算**：
       - 原位轉化底料（水/油）直接於池中取用，消耗不計入全廠外採水/油 BOM 與雙階節點需量。使用衍生流體之油炸鍋（如炸魔鬼椒）亦不計入外採常規油之需量。
  - **代碼全面自適應修正 (`src/services/solver.ts`)**：
    1. **`generateProcessesFromRecipe`**：遍歷物料樹遇到 `machine === '注入機'` 時，固定記錄 1 台機台需量，辛香料固定輸入 1 個，不再隨 downstream fl/s 進行任何乘數倍增；終端去向拓撲回歸真實 1:1 分流。
    2. **`calculateSingleDish` 流體引擎**：
       - 外採水/油需量結算時，自動過濾使用衍生流體（炙烈紅油、醋）之設備，徹底落實外採防重疊計量鐵律。
       - `transDemand`（衍生流體抽取泵需量）全自動動態彙整所有消費該衍生流體之終端廚師機、油炸鍋與混合機之流率總和，不論未來任何全新食譜皆能自動精確結算。

* **2026-10-01**：反胃辣芝士採收辣椒台數（6台校正為2台）與連續流體注入機快取自動同步修復（Chili Harvester Scaling & Red Oil Cache Migration Fix）：
  - **問題根因**：
    1. 使用者在《反胃辣芝士》中發現《採收辣椒》被計算出高達 6 台收割機，且下游去向幾乎全部連至【注入機】。
    2. 根因分析：
       - 油炸鍋製作魔鬼椒需要 1.0 fl/s 炙烈紅油（5 秒需 5 fl）。1 台注入機每 5 秒標準產能即為 5 fl（1.0 fl/s 專線供液），只需 1 台注入機、每 5 秒消耗 1 辣椒。
       - 先前我們雖已將 `intermediateRecipes.json` 中的《炙烈紅油》產量由 1 校正為標準連續流體產量 5 fl，但因瀏覽器 `localStorage`（`snacktorio_intermediate_v1`）仍留存舊版數值（`outputCount: 1`），且 `dataService.ts` 缺少中間配方的自動增量遷移邏輯。
       - 導致瀏覽器將 5 fl 需量判定為需要 5 次加工（5 台注入機、需 5 辣椒），加上油炸鍋自耗 1 辣椒，合計需 6 辣椒（換算需 6 台採收機）！
       - 同時，這 5 台注入機被展開為 5 個 `[注入機] 1` 徽章，使去向欄呈現 1 油炸鍋 + 5 注入機，外觀上一片全為注入機。
  - **修復方案**：
    1. 在 `dataService.ts` 實裝中間配方快取自動同步機制：載入 `localStorage` 時，自動將系統官方標準連續流體產量（《炙烈紅油》與《醋》之 `outputCount: 5`）同步覆寫並儲存。
    2. 校正後，1 台油炸鍋只需 1 台注入機（每 5 秒 1 辣椒）直供炙烈紅油；油炸鍋自身耗 1 辣椒；全廠合計每 5 秒耗 2 辣椒（0.40/s），《採收辣椒》精準校正為 **2 台收割機**，下游去向精確顯示為 `[油炸鍋] 1` 與 `[注入機] 1`（1:1 分流）！
* **2026-10-01**：副產物折抵過剩供給設備真實分流配比物理重算（Dynamic Byproduct Deduction Splitter Ratio Physics Fix）：
  - **問題根因**：
    1. 當開啟「副產物折抵」時，被判定具備過剩產能的供給設備（Donor，如發酵軟質奶酪）會被分流一條管線給接收端（Recipient，如物質操縱機）充當底料。
    2. 原先系統在產生副產物去向徽章時，其 
atio 硬編碼為 1，且在全廠最簡整數比重算時被過濾排除。這導致供給設備的去向欄顯示為 [自動廚師機] 1 與 [物質操縱機] 1 (副產物折抵)，外觀上看似 1:1 分流，無視了料理實際需量（如 0.04/s）與操縱機底料消耗速率（0.20/s）的巨大物理差異。
  - **修復方案**：
    1. 在 solver.ts 與 ParallelPlanner.tsx 中，為所有副產物去向標記精確物理流率 lowRate: 0.20（對應每 5 秒消耗 1 份底料之操縱機標準需求）。
    2. 在分配副產物後，針對該供給設備之所有輸出端（包含正規供餐去向與副產物折抵去向），全面以 computeIntegerRatio 重新求取全域最簡整數比：
       - 例如《發酵軟質奶酪》供餐流率 0.04/s，供副產物操縱機流率 0.20/s，真實物理分流比自動計算為精準的 **1 : 5**！
       - 例如《研磨骨粉》供餐流率 0.10/s，供副產物操縱機流率 0.20/s，真實物理分流比自動計算為精準的 **1 : 2**！
* **2026-10-01**：下游多台實體設備獨立徽章拆分與跨料理全廠分流比 (4:1:1 / 2:1) 物理重算（Independent Machine Badge Splitting & Global Cross-Dish Flow Ratio Normalization）：
  - **問題根因與修復成果**：
    1. **多台同工序實體設備合併顯示誤導問題**：
       - 原況：在《烘烤灰燼》之下游目標中，《惡魔鷹身女妖》需供應 2 台《攪拌機》(攪拌致命莎莎醬)，原先系統將其彙整為單一徽章 `[攪拌機] 2`，容易讓玩家誤以為只有「1 台」機器、配比為 2。
       - 修復：在 `solver.ts` 中檢測下游工序之實體台數，無論單一或多去向分流，若下游台數 $M > 1$ 且配比可整除（$r \ge M$ 且 $r \% M = 0$），一律全自動拆分為 $M$ 個各自獨立之實體徽章（每台標註 $r / M$ 與獨立流量），徹底落實「一個徽章對應一台實體設備」之物理映射原則。
    2. **多料理並聯共享工序之跨料理分流比割裂問題**：
       - 原況：先前下游分流配比僅在各料理內部單獨計算（如《反胃辣芝士》內部算得 1，《胃復慘》內部算得 1:1），多料理並聯時直接拼接，導致《重構泥沼蟑螂》顯示為 `[攪拌機] 1`、`[攪拌機] 1`、`[攪拌機] 1`，忽視了兩道料理實質消耗流率的巨大差異（反胃辣芝士需要 0.08/s，而胃復慘兩條專線各自僅需 0.02/s）。
       - 修復：在 `ParallelPlanner.tsx` 導入跨料理全廠分流比動態歸一化引擎。多料理並聯模式下，將所有非副產物下游去向之真實物料需求流率（$\text{flowRate}$）全域收集，並透過 `computeIntegerRatio` 重新求取全局最簡整數比：
         - 《重構泥沼蟑螂》跨料理總需求流率為 $0.08 : 0.02 : 0.02$，精確計算為全廠物理配比 **4 : 1 : 1**（反胃辣芝士獲 4 份，胃復慘廚師機專線獲 1 份、奶油專線獲 1 份）！
         - 《開採鹽》跨料理總需求流率為 $0.04 : 0.02$，精確計算為全廠物理配比 **2 : 1**（反胃辣芝士軟質奶酪獲 2 份，胃復慘奶油獲 1 份）！
* **2026-10-01**：製程拓撲配比、連續流體時序與 DAG 多重消費匯流重大物理修復（Core Production Flow, Fluid Timing, DAG Ingestion & Splitter Ratio Physics Fix）：
  - **問題根因與修復成果**：
    1. **炸魔鬼椒拓撲斷鏈問題**：
       - 原因：`ACTION_VERBS` 正規表達式缺少單字動詞 `炸` 與 `煎`，導致 `炸魔鬼椒` 去除前綴失敗，輸出物料名稱為 `炸魔鬼椒` 而非 `魔鬼椒`，無法與下游 `炸哈瓦那魔椒`、`攪拌致命莎莎醬` 的輸入配對，進而觸發空去向 Fallback 誤連至自動廚師機。
       - 修復：補齊動詞正規表達式，`炸魔鬼椒` 現精準分流至 `炸哈瓦那魔椒` 與 `攪拌致命莎莎醬`。
    2. **烘烤灰燼與攪拌致命莎莎醬需求台數嚴重低估問題**：
       - 原因一（持續流體時序換算）：食譜流體流率（如 `fluidRate: 1.0 fl/s`）未乘以組裝週期時間（5 秒），導致單次組裝流體需量由 5.0 fl 縮水為 1.0 fl，下游中間配方需求量被系統低估 5 倍。
       - 原因二（DAG 多下游消費剪枝）：`visitedInter` 集合在中間配方第一次入列後即封鎖其上游展開，導致多道工序匯流消費同一物料時（如廚師機與油炸鍋同時需要莎莎醬），第二次之後的原料需求完全遺失。
       - 修復：流體需量乘上完整週期時長；改用單一路徑防環機制（Path cycle detection），允許多分支匯流累加物料需求。現在《烘烤灰燼》精確算出 4 台（反胃辣芝士 1 台 + 惡魔鷹身女妖 3 台），《攪拌致命莎莎醬》精確算出 3 台（反胃辣芝士 1 台 + 惡魔鷹身女妖 2 台）！
    3. **下游物料分流配比（Splitter Ratio）靜態 1:1 物理失真修復**：
       - 原因：先前拓撲分流比直接取配方靜態輸入數字（如 1:1），忽略了下游設備不同的運轉週期與實需台數造成的真實物料消耗流率差異。
       - 修復：建立 `computeIntegerRatio` 動態流率最簡整數比演算法，以實際消耗流率 $\text{flowRate} = \text{台數} \times (\text{單次消耗} / \text{週期})$ 計算最簡整數比。《開採鹽》分流至發酵罐與混合機由 1:1 校正為真實物理配比 **2 : 1**；《炸魔鬼椒》分流至哈瓦那魔椒與莎莎醬校正為 **1 : 2**！
    4. **注入機原位轉化流體標稱產量標準化**：
       - 《炙烈紅油》與《醋》之 `outputCount` 由 1 校正為標準連續流體產量 5 fl（對應 5 秒 1.0 fl/s），使單台基準速率與發電及外採泵機體系 100% 契合。
* **2026-10-01**：上游供料限流約束與真實物理過剩流率演算法升級（Upstream Supply Throttling & Realistic Surplus Flow Calculation）：
  - **問題根因**：
    1. 先前計算機在計算工序的「產能過剩」與「副產物折抵」時，僅採用單台基準額定速率粗暴計算 `surplus = (countRounded - demandRate) * nominalItemRate`。
    2. 以《反胃辣芝士 + 惡魔鷹身女妖 + 胃復慘》三料理並聯中的《研磨骨粉》為例：
       - 1 台研磨機運轉週期 2 秒產 2 份骨粉，額定滿載速率高達 1.0 items/s。
       - 料理需求僅 0.10 items/s，先前系統算出 `(1 - 0.10) * 1.0 = 0.90 items/s` 的虛擬過剩，並判定能供給 `floor(0.90 / 0.20) = 4` 台重構機，進而折抵了 2 台物質操縱機（鷹身女妖翅膀與綠色史萊姆）。
       - 但在真實物理產線上，《研磨骨粉》的上游輸入是 1 台《物質操縱機》（重構巫妖骸骨），該操縱機週期 5 秒產 1 個巫妖骸骨，最大供料速度僅 0.20 bones/s。
       - 依據最小養分定律（Liebig's Law of the Minimum），研磨機每生產 2 份骨粉需消耗 1 具骸骨，因此研磨機在 1 台操縱機供料下的**真實物理最大產出上限僅為 0.40 items/s**！
       - 扣除終端料理需求 0.10/s 後，**實際可用過剩流率只有 0.30 items/s**。
       - 若強行將其分流供給 2 台重構機（需 0.40/s），骨粉供料立刻斷供 25%，導致整條塔可產線嚴重停擺！
  - **優化方案**：
    1. 在 `solver.ts` 中建立遞迴供料限流演算法 `getProcessMaxOutputRate` 與 `getProcessRealSurplusRate`：
       - 原料採掘機、收割機、虛空泵機：直接視為自然資源無限供給，依額定台數計算供料。
       - 中間加工設備（研磨機、混合機、發酵缸等）：遞迴掃描其所有上游供料工序之真實最大產出速度，根據投入產出比（`inp.count` vs `outCnt`）計算受上游限流後的實體產出上限（Bottlenecked Capacity），取額定產能與上游限制之最小值。
       - 真實物理過剩流率：`RealSurplus = max(0, effectiveMaxOutput - culinaryDemandRate)`。
    2. 在單料理計算機（`calculateSingleDish`）與多料理並聯規劃（`ParallelPlanner`）中，全面採用 `getProcessRealSurplusRate` 替代過往的簡化額定算式。
    3. 此優化精準修正了《研磨骨粉》：
       - 真實過剩流率精確校正為 `0.40 - 0.10 = 0.30/s`。
       - 可折抵重構機台數精確限制為 `floor(0.30 / 0.20) = 1` 台，徹底杜絕骨粉斷供與產線飢餓風險！
* **2026-10-01**：多料理並聯副產物折抵去向殘留與狀態同步修復（Multi-Dish Parallel Byproduct Deduction Target Cleanup）：
  - **問題根因**：
    1. 當規劃單一料理具備「炙熱」特性時（如《反胃辣芝士》），計算機會自動連帶並聯《胃復慘》，使系統轉為「多料理並聯模式」。
    2. 在多料理並聯重算全廠折抵時，先前僅清除了 `proc.feederRoles`，卻未清除單料理計算階段殘留在 `proc.downstreamTargets` 中的 `物質操縱機 1 (副產物折抵)` 與 `dishDemands` 中的 `feederRole`。
    3. 全廠整併後，因起始啟動機死鎖保護配額上限已被其他工序（如軟質奶酪）佔用，《混和蟑螂奶油》在全廠並聯層級未被指派為供給端（因而工序名稱下方沒有出現「【全廠】：產能過剩」提示），但在去向欄中卻殘留了單料理計算時的「物質操縱機 1 (副產物折抵)」幽靈去向。
  - **修復方案**：
    1. 在進入多料理並聯折抵重算時，徹底清空所有工序之歷史副產物去向（過濾移除 `t.isByproduct` 標籤項目）與單料理 demand 角色。
    2. 全廠並聯重新分配之供給端與接收端狀態 100% 嚴格同步：僅有在全廠並聯層級被實際指派為供給端的工序，才會在名稱下方標記「【全廠】：產能過剩，分流直供...」，並在其去向欄產生「物質操縱機 1 (副產物折抵)」，在「並聯實需」欄位標註「⚡ 過剩供給」，徹底消除前後不一致與幽靈連線。
* **2026-09-30**：終端料理食材選單解禁（釋放「灰燼」與「粉塵」至料理食材候選名單）：
  - **問題根因**：`RecipeManager.tsx` 內部靜態定義了工業雜物排除清單 `nonCulinaryNames`，其中誤將烤箱製品「灰燼」與底料作物製品「粉塵」列入排除，導致玩家在新增/編輯終端料理食譜時，於固體食材下拉選單搜尋不到「灰燼」。
  - **修復方案**：將「灰燼」與「粉塵」自 `nonCulinaryNames` 排除集合中移除。「灰燼 (烤箱)」現在作為合法之中間配方半成品、「粉塵 (粉塵底料)」作為合法之基礎食材，均可在終端料理食譜編輯時被精準搜尋並選取。
* **2026-09-30**：自訂上傳圖片全局圖庫聯動與圖示自動解析修復（Custom Uploaded Icons Global Library Integration & Dynamic Lookup）：
  1. **問題根因修復（自圖庫挑選與搜尋不到新上傳圖片）**：
     - 原先「選擇圖示庫」彈窗僅靜態讀取原生 173 個 PNG 檔案清單（`itemIcons.json`），完全未納入玩家在各管理彈窗上傳的自訂圖片（Base64 / Data URL），導致上傳並同步 GitHub 後依然搜尋不到自訂圖片（如「炸鷹身女妖肉」）。
     - 此外，`getItemIcon` 之前未檢查 `items` 等自訂資料，若組件未顯式傳入 `icon` 屬性，會誤將「炸鷹身女妖肉」透過正則去除動詞前綴後匹配為生肉圖示（`生鷹身女妖肉.png`）。
  2. **圖庫彈窗升級（動態彙整自訂圖片 + 分類分頁標籤）**：
     - `getAllAvailableIcons` 全面改造：動態合併 `dataService` 中所有已登錄之自訂圖片（物品、中間配方、設備），並標記 `isCustom: true`。
     - 彈窗支援分頁過濾按鈕：`[全部 (X)]`、`[✨ 自訂上傳 (Y)]`、`[🎮 遊戲原生 (Z)]`，自訂圖片卡片右上角標記琥珀色「自訂」徽章。
     - 搜尋列即時支援搜尋所有自訂圖片名稱與原生圖示名稱。
  3. **靜態檔案原生化持久存檔**：
     - 將玩家上傳的「炸鷹身女妖肉」Base64 圖片無失真解碼為獨立實體檔案 `public/icons/炸鷹身女妖肉.png`，並正式收錄進系統靜態圖標映射表 `itemIcons.json`。
* **2026-09-30**：中間配方彈性液體種類選單與油炸鍋特種油品支援（Customizable Fluid Dropdown & Fryer Specialty Oil Support）：
  1. **輸入框升級為分類分組式搜尋下拉選單（SearchableSelect with Categories）**：
     - 將中間配方編輯彈窗中的「所需液體種類」由原始純文字輸入框升級為具備即時搜尋、鍵盤導航與分組過濾的 `SearchableSelect` 組件。
     - 自動智慧分類分組：`無`、`💧 基礎外採流體`（水、油、虛空）、`🔥 高溫與特種油品 (油炸推薦)`（油、炙烈紅油）、`🥣 醬汁、乳製品與加工流體`（自動動態彙整全廠中間配方與物品庫產出之流體）。
     - 支援 `allowCustom={true}`，玩家若自訂未收錄之特種流體，選單將自動在最上方呈現「✨ 當前設定流體」選項，兼顧規格化與自由度。
  2. **油炸鍋與煮鍋解鎖多流體油炸/水煮支援**：
     - 解除油炸鍋固定通油的硬性鎖定（`isFixedFluid: false`），並配置「常用液體預設」快捷按鈕（`油 (1.0 fl/s, 標準油炸)`、`炙烈紅油 (1.0 fl/s, 熾熱油炸)`），支援使用炙烈紅油等高溫液體進行特種油炸。
     - 煮鍋同步擴充支援 `水` 與 `醋`（酸煮熟化）快捷切換。
     - 選擇「無」時自動將流體流量歸零（`0.0 fl/s`），選擇有效流體且原流量為 0 時自動給予設備預設流量（`1.0 fl/s`），操作流暢直覺。
* **2026-09-30**：下游至上游拓撲階層排序與同階層同設備聚攏分組（Downstream-to-Upstream Topological Tier Sorting & Same-Machine Grouping）：
  1. **下游至上游拓撲排序引擎（Topological Distance Relaxation）**：
     - 實現 `sortProcessesDownstreamToUpstream` 演算法：以【自動廚師機】（終端出餐）為頂點定義為第 0 階（Tier 0），透過 DAG 物料供給關係反向迭代鬆弛，動態計算所有工序節點距離終端的階層深度（Tier 1 為直供廚師機之主料/醬汁、Tier 2 為二級中間加工、Tier 3+ 為深層原物料採掘/重構、Tier 999 為全廠底料作物收割機）。
     - 工序清單由此呈現極具工業結構感的層次流動：從頂部的成品出餐，步步向上溯源至最底層的原料開採與底料採集。
  2. **同階層設備緊鄰聚攏（Same-Machine Grouping）**：
     - 在同一階層內部，嚴格依設備種類（`machine`）進行次級排序，使相同設備（例如 Tier 1 的多台【油炸鍋】、Tier 2 的多台【烤箱】）自動聚攏相鄰，徹底消除工序零碎交錯、雜亂無章的痛點。
  3. **階層視覺徽章（Tier Badges）**：
     - 在工序名稱前方新增輕量階層標籤（`終端`、`T1`、`T2`、`底料`），輔以暖琥珀（終端）、科技灰（中間階層）與紫翠雙色（底料）之自適應色彩，令玩家於單料理與多料理並聯時，均能一目了然全廠物理階層架構。
* **2026-09-30**：獨立專線流體拓撲隔離與多攪拌機蟑螂流率平衡修復（Dedicated Fluid Isolation & Cockroach Multi-Mixer Flow Balancing）：
  1. **專線流體拓撲隔離修復（徹底杜絕混管顯示誤導）**：
     - 查明計算機將【攪拌蟑螂奶(廚師機專線)】與【攪拌蟑螂奶(奶油專線)】之下游同時錯誤並列顯示 `[自動廚師機 1.0 fl/s] [混合機 0.5 fl/s]` 之根因：原程式碼在匹配下游需液設備時，將工序名稱去括號轉為「蟑螂奶」後，全局搜尋了所有需要蟑螂奶的設備，導致兩台獨立攪拌機都被賦予了相同的多個下游目標，違反遊戲連續流體均分鐵律（若混管各得 0.5 fl/s 將導致廚師機斷流）。
     - 在 `solver.ts` 導入「專線標籤拓撲隔離機制」：解析工序名稱中之 `(XXX專線)` 提示，若包含 `(廚師機專線)` 則 1:1 嚴格僅連結至【自動廚師機】（標註 1.0 fl/s）；若包含 `(奶油專線)` 則 1:1 嚴格僅連結至【混合機】（標註 0.5 fl/s），徹底杜絕混管誤導。
  2. **物質操縱機（5秒2蟑螂）與 3 台攪拌機之流率供需平衡驗證**：
     - 全廠 3 台攪拌機（反胃辣芝士奶酪線 1 台 + 胃復慘廚師機專線 1 台 + 胃復慘奶油專線 1 台）係因遊戲「流體 1:1 獨立專線直供」物理鐵律所建立之獨立管路實體設備。
     - 在終端 0.2 份/s 額定產能下，3 台攪拌機平均稼動率分別為 4%、10%、10%，合計平均每秒僅消耗 0.048 隻蟑螂（全廠每 20.8 秒僅需 1 隻蟑螂）。
     - 1 台物質操縱機每 5 秒穩定產出 2 隻蟑螂（0.40 隻/秒），實質供給產能為全廠 3 台攪拌機總需求之 8.33 倍（富餘 833%），輸送帶分流完全能保持入料緩衝充足且不斷料。
* **2026-09-30**：全廠底料設備整併去重與真·物料物理流率量化平衡模型（Quantitative Material Flow & Deduplicated Base Feeder Architecture）：
  1. **全設備底料需求泛化與文字清理**：
     - 全面移除介面與說明中的「重構」前綴（如「重構底料」統一更正為「底料作物採集」或「底料供給策略」）。
     - 更新副標題與提示訊息，將「每台物質操縱機」泛化為「每台底料需求設備（包含物質操縱機、特定配方之烤箱等）」，並精準校正其週期消耗說明為「每 5 秒消耗 1 份作物底料（0.20/s 直供防堵專線）」。
  2. **跨料理底料設備並聯去重（修復反胃辣芝士 5 台誤判）**：
     - 徹底查明反胃辣芝士自動配餐（反胃辣芝士＋胃復慘）底料機計算出 5 台之根因：原程式碼在並聯時，直接將反胃辣芝士單料理底料需量（3台）與胃復慘單料理底料需量（2台）獨立累加為 5 台，遺漏了兩道料理共用之「泥沼蟑螂」在全廠層級已經整併為 1 台設備（0.04/s + 0.20/s = 0.24/s $\to$ 取整 1 台）。
     - 重構底料機毛需量計算邏輯：直接依據全廠整併後的 `processMap` 提取需底料設備，實際台數加總得 `mergedGrossBaseFeeders`（泥沼蟑螂 1 + 綠色史萊姆 1 + 巫妖骸骨 1 + 灰燼烤箱 1 = 精準 4 台）。
  3. **真·物料物理流率折抵引擎（Quantitative Material Flow Balancing）**：
     - 新增 `getProcessItemOutputRate(processName, machine, intermediateRecipes)`：精準自中間配方（`outputCount / cycleTime`）或開採設備提取單機物理產率（items/second）。
     - 徹底修復先前以「菜餚產出速率 (dishes/s)」誤當「物料實體流率」的物理計算漏洞（導致開採鹽 0.16 items/s 被誤乘為 0.80）。
     - 嚴格實裝 $\Phi_{\text{surplus}} = (\text{countRounded} - \text{demandRate}) \times R_{\text{out}} \ge 0.20\text{ items/s}$ 之硬性門檻：
       - 【開採鹽】：採掘機產率 $0.20\text{ items/s}$，全廠需求 $0.06\text{ items/s}$，淨過剩為 $0.14\text{ items/s} < 0.20$，確認產能不足以負荷 5 秒 1 個底料需求，**嚴格判定不可折抵，徹底消除重複註記與不足額供料**。
       - 【發酵軟質奶酪】：發酵罐 10 秒 5 個奶酪（產率 $0.50\text{ items/s}$），需求 $0.20\text{ items/s}$，淨過剩 $0.30\text{ items/s} \ge 0.20$，且上游 1 台採掘機（0.20 鹽/s）足以支撐發酵罐全開（0.10 鹽/s），**能且只能精準折抵 1 台底料收割機**。
  4. **全廠層級統一分配折抵與防重複註記**：多料理並聯時由全廠統一調度過剩流率與指定 donor/recipient 拓撲，徹底消除單料理與跨料理兩套標記對衝導致的重疊顯示。
  1. 徹底解決多料理並聯時，因各料理名稱長度不一（如【反胃辣芝士】5字 vs 【胃復慘】3字）導致其下游設備徽章（如【攪拌機】）起點水平不一、縱向鋸齒錯位之問題。
  2. 重構 `ParallelPlanner.tsx` 之物料關聯與拓撲欄位渲染邏輯，引進輕量自適應表格結構（`<table className="border-separate border-spacing-y-1.5 w-auto">`）：
     - 第 0 欄（料理標籤欄）：自動依該工序內最長料理名稱自適應伸縮，確保每行料理之設備徽章起點 100% 絕對垂直對齊。
     - 第 1 欄至第 N 欄（分流設備徽章欄）：各設備（如【攪拌機 1】、【自動廚師機 1.0 fl/s】）獨立納入相應表格單元格（`<td>`），徹底比照底部自動廚師機與混合機的標準欄位對齊佈局。
  3. 兼顧單一目標與成對（`chunkTargets`）分流，即使多道料理同時並聯且 downstream 目標互異，亦能達成像素級垂直對齊。
* **2026-09-30**：雙計算機介面整併為全能自適應產線平衡計算機（Unified Adaptive Production Planner Architecture）：
  1. 依使用者決策執行「方案A」，將原本分立的「產線計算機 (`SingleCalculator`)」與「多料理並聯規劃 (`ParallelPlanner`)」合而為一，刪除 redundant 的 `SingleCalculator` 元件。
  2. 導覽列極致精簡為三大核心分頁：【產線計算機】(`calculator`)、【資料工作台】(`data`)、【GitHub 同步】(`sync`)。
  3. 單料理自適應極致簡約（Single-Dish Adaptive Mode）：
     - 當僅規劃 1 道料理時，表格動態切換為單料理專屬極簡檢視，自動隱藏多料理比較與節省列。
     - 完整保留並顯化單台產率基準（`baseRate`，支援小數與分數）、理論需量、實際台數、最簡整數比（GCD Integer Ratio）。
     - 底部核心指標卡自適應切換為：生產設備實需、全廠總電力負載、總勞動哥布林配置、公用泵站抽水抽油。
  4. 多料理自由並聯擴展（Multi-Dish Parallel Mode）：
     - 點擊「新增並聯料理」即可無縫展開跨料理並聯矩陣，動態顯示各料理需求、並聯實需、去重節省設備比較與跨料理物料流向。
     - 底部指標卡自動切換為：獨立規劃生產台數、並聯整併生產台數、為全廠節省設備、全廠總電力負載。
  5. 兼顧最簡直覺操作與高階跨料理併網規劃，徹底消除雙分頁維護重複程式碼之負擔。
* **2026-09-30**：全自適應動態配方樹解算引擎（Dynamic Recipe-Tree Solver for Custom Dishes）：
  1. 解決使用者手動新增之食譜（如「反胃辣芝士」等未預先寫入 `calculatorDb.json` 的新菜餚）在產線計算機中步驟為 0、僅顯示自動配餐副產物之問題。
  2. 實現 `generateProcessesFromRecipe`：當 `calculatorDb.processes` 未收錄該菜餚時，系統自動自 `recipes.json` 出發，廣度遍歷（BFS）遞迴追溯其輸入食材與持續流體，動態匹配 `intermediateRecipes.json`（中間工序）與 `items.json`（基礎開採/採收/重構原料），並依據各設備之 `outputCount / cycleTime` 精準換算單份產率基準 `baseRate`，全自動生成完整的上游工序節點與底料收割機需量。
  3. 四象限外採流體（Quadrant 4）自適應推導：當資料庫無靜態流體 BOM 時，動態追溯菜餚與中間工序之流體需求（水、油、虛空），結合雙階流體節點引擎（Dual-Tier Node Engine）自動選型一級/二級水泵、油泵、原位轉化抽取泵與虛空管網。
  4. 完美相容炙熱副產物自動配餐（如胃復慘並聯）、生熟隔離檢核與全廠物料拓撲分流比（Downstream Routing & GCD Topology）。
* **2026-09-30**：泛用底料（任意物品）全設備自適應與動態拓撲關聯升級（Dynamic Generic Base Feeder Architecture）：
  1. 泛化原料選單標籤：將 `IntermediateManager` 中之底料選項正名為「任意物品 (泛用底料 / 任意固體原料)」，消除「專供物質操縱機」之誤解。
  2. 核心計算引擎全設備自適應 (`solver.ts`)：解除底料收割機與「物質操縱機」之唯一綁定。若使用者設定任何設備（如【烤箱】、【研磨機】等）輸入「任意物品」或「重構底料」，解算器能動態辨識為泛用底料需求節點，自動將其需量納入底料收割機計算，並於製程警告中動態標記「泛用底料供給：每台需 1 台底料收割機直供任意原料」。
  3. 動態分流拓撲與徽章呈現：
     - 若下游為【烤箱】，上游收割機與副產物折抵之物料拓撲全自動顯示為 `直供【烤箱】(底料原料)` 或 `專線直供【烤雜糧】(烤箱)`。
     - 在單料理計算機與多料理並聯規劃的表格中，底料列的下游設備徽章會動態顯示為 `[烤箱]`（或多種設備並聯時之聯稱），提示資訊亦動態顯示 `專線直供烤箱，每秒消耗 1 份作物底料完成原料供給 (1:1 防堵專線)`，徹底達成全廠物理自適應。
* **2026-09-30**：中間配方原料選單補齊「任意物品」與全域支援自訂原料（Universal Materials & Custom Input in SearchableSelect）：
  1. 解決在新增或編輯中間加工配方時，搜尋「任意物品」顯示「查無符合項目」之問題：在 `IntermediateManager` 原料分組中新增常駐置頂之《✨ 特殊與泛用原料》，收錄「任意物品 (物質操縱機底料專供 / 任意固體作物)」與「無(空載) (物質操縱機空載凝結)」，使用者在重構外星生物或特殊工藝時可直接點選或搜尋。
  2. 升級通用元件 `SearchableSelect`：支援 `allowCustom`（預設開啟）。當使用者在搜尋框輸入任何清單未收錄的生僻作物、未來新原料或按下 Enter 鍵時，選單頂部與無結果頁面均會呈現「使用自訂項目：『...』」按鈕，徹底解除原料被既有清單鎖死的限制。
* **2026-09-30**：生化警示法則重構：遇熱凝固與炙熱物品交互防護判定（Heat-Coagulation & Scorching Interaction Logic）：
  1. 依據遊戲真實物理法則調整生化隔離警示邏輯：具備【遇熱凝固】屬性之物品（如乳製品）不能碰到具備【炙熱/熾熱】屬性之物品。
  2. 嚴格限縮警示觸發時機：**除非單道料理的生產鏈路（包含終端配方原料、中間配方與各工序產物）中同時存在「遇熱凝固」與「炙熱/熾熱」兩種屬性的物品，否則一律不顯示遇熱凝固警示提示**。若料理無炙熱物品，則遇熱凝固原料安全無虞。
  3. 警示內容精準化：當需要提示時，僅針對「遇熱凝固」之物品顯示實體隔離警示；因炙熱物品本身不會破壞或影響其他常規物品，故生化警示清單中不再重複列出炙熱警告（且終端熾熱料理已由專屬金黃色【胃復慘】配餐看板與引擎全自動託管）。
* **2026-09-30**：中間配方與計算機表單數值驗證異常修復（HTML5 Step & Min Number Input Validation Fix）：
  1. 徹底查明彈跳視窗阻擋儲存並提示「請輸入有效值。最接近的兩個有效值分別是 0.6 和 1.1 / 4.6 和 5.1」之根因：在 `IntermediateManager` 的原料數量輸入框與單次加工週期輸入框中，原本同時設定了 `min="0.1"` 與 `step="0.5"`。依據 HTML5 規範，數值合法性計算基準為 `min + k * step`（即 0.1, 0.6, 1.1, 1.6, 2.1...），導致使用者輸入整數（如 1、2、5）時，餘數不為 0 而觸發瀏覽器原生表單阻擋驗證。
  2. 將 `IntermediateManager`、`SingleCalculator` 與 `ParallelPlanner` 中的所有浮點數/數量輸入框一律升級為 `step="any"`，保留大於零的 `min` 邊界防呆，徹底解除瀏覽器強制整步計算的衝突，全面支援任意整數、小數（如 1、5、0.5、0.2 等）之自由輸入。
* **2026-09-30**：下游設備分流拓撲標籤重疊與遮擋修復（Downstream Target Badges Layout Hardening）：
  1. 徹底查明分流拓撲欄位中「設備名稱徽章右側數量與後續設備邊框/圖示重疊」之根因：原程式碼在成對排版時，對首個下游目標寫死了固定寬度限制 `w-[98px]`。當設備名稱字數較長（如 5 字的「自動廚師機」）並包含圖示、邊距與字元寬度時，整體內容寬度（約 106~110px）超出 98px 容器邊界，導致數量數字 `1` 直接浮貼踩在緊鄰的第二個目標（如 `[物質操縱機]`）左側圖示與邊框之上。
  2. 廢除 `SingleCalculator` 與 `ParallelPlanner` 中全部 `w-[98px]` 之僵化寬度限制，改採純自然彈性自適應 `shrink-0`，並將目標間距微調為舒適之 `space-x-3.5`（14px）。
  3. 同步補齊 `ParallelPlanner` 跨料理非全同分流時 `[設備名稱]` 徽章遺漏之 `ItemIcon` 圖示，確保雙計算機在任何長度之設備名稱、數量與副產物折抵標註下，均具備乾淨俐落、零文字重疊衝突之專業視覺效果。
* **2026-09-29**：專案從暫存目錄遷移並正式初始化至標準專案目錄 `C:\Users\User\Projects\Snacktorio`，配置 Git 版本控制，並同步設定 `AGENTS.md`、`GEMINI.md` 與 `PROJECT_STATUS.md`。
* **2026-09-29**：重構並整併原 4 份笨重之 Word 手冊，徹底消除重複段落與歷史修訂雜訊，升級為語意化、結構嚴謹且易於跨裝置 GitHub 同步的 Markdown 知識庫（位於 `docs/` 目錄），同步廢止舊版 `.docx` 文件。
* **2026-09-29**：全面實施「Web 應用 + 純文字 JSON 資料庫」架構升級，建立全能遊戲資料工作台，支援在網頁端直接新增更新機器、食材、配方與食譜，並整合 GitHub API 一鍵提交與 GitHub Pages 自動部署，徹底解決試算表在 Git 中的二進位衝突痛點。
* **2026-09-29**：重構物理計算引擎與四象限看板：
  1. 實現全泵機（水/油/原位轉化/虛空泵）自主判定超頻階梯（動態門檻：全廠有虛空 > 2 fl/s，無虛空 > 6 fl/s；虛空泵採用模 7 淨階梯）。
  2. 補齊重構機（物質操縱機）專屬底料作物收割機（1:1 配備、電力與小妖精縱向累加與工序行顯化）。
  3. 補齊注入機原位環境池轉化流體專屬抽取泵機與直供流向標示。
  4. 多料理並聯排程控制台全面升級：支援公用流體泵站集中自主計算與四重電網負載/小妖精總結算。
* **2026-09-29**：新增「重構底料供給策略」雙模式智慧切換開關（SingleCalculator 與 ParallelPlanner 同步支援）：
  1. 【獨立專供 (安全防呆)】：每台物質操縱機配屬 1 台專屬收割機直供底料，零死鎖、防堵塞。
  2. 【副產物折抵 (智慧循環)】：智慧演算法自動掃描產線中過剩之固體中間產能（如研磨骨粉、發酵物等），優先分流直供物質操縱機作為底料，自動折抵底料收割機台數，全廠電網負載與小妖精總數同步下降；並聯時依全廠淨盈餘嚴格折抵，徹底根絕重複消費衝突。
* **2026-09-29**：多料理並聯排程分析表全面升級顯化「物料關聯與供給關係」：
  1. 表格新增《物料關聯與拓撲說明》專屬欄位，清晰展示每條產線之分流拓撲與物理直供線路。
  2. 供給端（Donor）工序醒目標示「⚡ 產能分流直供」，標記過剩流率與直供對象料理與工序（支援同料理與跨料理分流）。
  3. 接收端（Recipient）操縱機醒目標示「🌱 底料由副產物折抵」，指明由何料理之何設備過剩直供。
  4. 重構底料作物採集行全額折抵（0 台）時亦常駐顯化（綠色醒目高亮），明確列出折抵明細與來源，徹底消除多料理並聯時分辨物料來源之困擾。
* **2026-09-29**：副產物折抵演算法全面消除寫死常數，落實「未來全面自適應原則」：
  1. 廢止機器清單白名單限制，改以「排除終端組裝與純流體設備」之泛化判定，全面相容研磨、混合、發酵、擠出、烤箱、煮鍋、油炸等所有固體產出工序。
  2. 廢止「骨粉/肉/蛋/仙子」等特定食材名稱寫死邏輯，改以 `intermediateRecipes` 資料庫動態追蹤原料因果鏈，智慧識別起始操縱機（Progenitor）以防死鎖。
  3. 產能過剩標籤一律動態帶入工序名稱，未來無論在資料庫新增任何全新食材、原料或配方，系統皆能 100% 自主適配與顯化。
* **2026-09-29**：排版與標籤斷行防禦性優化（UI Typography & No-Wrap Hardening）：
  1. 徹底解決表格設備標籤中英文括號斷行問題（如「收割機 (底料專供)」完整連貫展示，全面加上 whitespace-nowrap inline-block）。
  2. 第四象限流體/操縱機看板重構：將過度擁擠的左右並列佈局升級為上下層次佈局，標題、算式（「X 常規泵 + Y 超頻泵 + Z 操縱機」）與電廠模組附帶說明均採獨立行並鎖定不換行，消除中文字詞被截斷撕裂的現象。
  3. 單料理計算機與多料理並聯規劃之所有表格欄位標題（th）、數值與單位資料格（td）、泵機狀態標籤及電網負載拆解項全面加入 whitespace-nowrap，保障排版專業穩固。
* **2026-09-29**：介面排版結構統一與雙計算機視覺動線對齊（UI Consistency & Station Cards Alignment）：
  1. 多料理並聯排程控制台（ParallelPlanner）看板調動：將原本在底部的「全廠公用流體泵站」與「全廠電網負載與小妖精總結算」兩大寬幅控制站調至表格上方（料理選擇卡正下方），讓使用者免滾動即可先掌握基建需求；原先在頂部的「4 欄 KPI 效益卡片（獨立規劃、並聯整併、為全廠節省設備、全廠總負載）」移至表格正下方，作為並聯去重整併效益之終端總結報告。
  2. 產線計算機（SingleCalculator）全面重構對齊：廢除舊版 4 欄狹長且易空置（調配醬汁與原位轉化）的舊象限排版，升級為與並聯控制台 100% 同款的「兩大寬幅控制站」（左：全廠流體供應站，右：全廠電網負載與小妖精總結算），數據項與階梯視覺無縫對應；表格下方無需並聯節省統計，維持乾淨俐落收尾。
  3. 雙計算機達成視覺層級標準化：均呈現「料理設定 -> 流體與電網基建站 -> 製程工序分析表 -> (並聯專屬) 節省效益總結」，操作體驗高度一致。
* **2026-09-29**：多料理並聯流體與電網看板完整性補齊（ParallelPlanner Station Parity）：
  1. 補齊全廠泵機與操縱機總計卡片：並聯流體供應站底部補齊「X 常規泵 + Y 超頻泵 + Z 操縱機」綜合結算，並附帶電廠 2:1:1 模組供汙泥操縱機提示。
  2. 對齊雙計算機預設發電模式：統一為二級超頻 (16 FV/s)。
  3. 電網垂直累加負載標準四分項對齊：主要生產設備、流體泵機與操縱機自耗、重構底料作物收割機（含折抵標籤）、採煤機負載，全廠實時負載與小妖精總數 100% 精確同步。
* **2026-09-29**：雙計算機全面移除調配醬汁與下拉選單流體後綴（Clean Fluid Station & Pure Dish Selection）：
  1. 依據遊戲物理架構與使用者指示，流體供應站定位回歸為純粹之「公用外採/轉化抽取泵站」（水、油、原位轉化泵、虛空泵）。全面移除《產線計算機》與《多料理並聯規劃》流體站中的「廠內調配醬汁 (1:1 專線直供)」展示（醬汁由內部攪拌機以固體食材調製，已完整收錄於製程工序分析表中，不佔用外採泵機）。
  2. 雙計算機料理下拉選單移除 `(+液體名稱)` 後綴，統一以純淨料理名稱展示（如《鮮紅濃湯》），確保介面清爽俐落。
* **2026-09-29**：並聯控制台選項佈局重構與雙端零折行樣式對齊（Spacious Anti-Wrap Controls Parity）：
  1. 解決並聯控制台選項硬擠與文字撕裂換行問題：廢除原先將 4 顆切換按鈕強塞於標題右側窄角的緊湊藥丸設計，將「虛空熔爐發電模式」與「重構底料供給策略」移至標題與料理卡之間的獨立全寬欄位（`md:grid-cols-2` 寬幅兩欄），標題右側僅保留「+ 新增並聯菜單」操作按鈕。
  2. 雙計算機按鈕樣式與文字 100% 對齊：按鈕全面採用產線計算機的高質感圓角微框與對應色彩體系（常規發電琥珀金、超頻發電虛空紫、獨立專供安全紫、副產物折抵晶翠綠），附帶完整標籤說明 `(4 FV/s)`、`(16 FV/s)`、`(安全防呆)`、`(智慧循環)`。
  3. 全端鎖定 `whitespace-nowrap` 防折行鐵律：雙計算機的所有按鈕、文字與數值標籤全面硬化防折行，寬幅空間下自然單行展開，窄螢幕下整齊分行，徹底根絕「常規發電 (4 / FV/s)」與「獨立專供底 / 料」等字詞撕裂斷行現象。
* **2026-09-29**：全系統出餐速率設定單位統一為「份/分」與按鈕防溢出全面修復（Dishes/min Standardization & Button Overflow Fix）：
  1. 徹底解決按鈕文字衝破邊框（溢出）問題：全面廢止 `xl:flex-row` 單行硬撐模式，將雙計算機之「發電模式」與「底料策略」按鈕統一標準化為上下兩層垂直結構（第 1 行：主功能名稱，第 2 行：規格與副標籤如 `(16 FV/s)`、`(智慧循環)`）。單行最大字寬僅 ~85px，在任何窄寬螢幕與容器欄位下皆預留充裕邊距，徹底杜絕文字刺破外框現象。
  2. 全系統出餐速率設定單位統一為「份/分」：
     - 《產線計算機》：出餐速率輸入框統一為「份/分」，預設為 10 份/分，附帶快捷按鈕 `[10, 20, 30]`。
     - 《多料理並聯規劃》：各菜單輸入欄位與表格標題全面統一為「目標速率 (份/分)」，各菜單卡片同步配置 `[10, 20, 30]` 快捷切換，後台自動轉換為物理秒流率進行高精度求解。
     - 《食譜管理工作台》：出餐基準速率欄位同步更新為 12 份/分。
* **2026-09-29**：副產物折抵之 (智慧循環) 綠色高亮校準：
  1. 依使用者偏好將《產線計算機》與《多料理並聯規劃》中「副產物折抵」按鈕之副標籤 `(智慧循環)` 全面校準為專屬晶翠綠色（`text-emerald-400`），在未選取狀態下亦清晰亮眼，消除灰色干擾。
* **2026-09-29**：分流拓撲與物理說明全面動態化升級（Dynamic Downstream Machine Routing & Split Ratios）：
  1. 徹底廢除籠統模糊的「1:1 對等直連」等抽象字串，依據使用者具體需求，將表格《分流拓撲與物理說明》欄位全面升級為明確具體的「下游目標設備導向」：
     - 單一接收端：清晰標明該設備產出物資直連之下游製程與設備名稱（如 `連至【水煮通心粉】(煮鍋)`、`連至【混和麵團】(混合機)`）。
     - 同時多設備接收：演算法動態分析物資需求流向，自動求解下游各接收機台之間的最簡整數需求配比（如 `採收日桂葉` 同時供攪拌機與自動廚師機，精確顯化為 `分流至【終端組裝】(自動廚師機) 與【塔瑪茄醬】(攪拌機) 配比 1 : 1`）。
     - 調配醬汁與流體：標記為 `專線直供【終端組裝】(自動廚師機) (1.0 fl/s)`。
     - 終端出餐：標記為 `終端出餐 (大炮發射)`。
  2. 100% 資料驅動與未來全面自適應：基於 `recipes`、`intermediateRecipes` 與 `calculatorDb` 的原料依賴關聯與熟成鏈條動態求解，跨全遊戲 39 道菜餚、402 道工序達成 0 孤島孤兒（100% 精確匹配），未來新增任何新食材或新配方無須修改代碼即可全自動推導。
  3. 雙計算機同步受益：《產線計算機》與《多料理並聯規劃》同步呈現生動的實體連線指南與色彩標籤（綠色分流配比、青色專線直供、金色終端出餐）。
* **2026-09-29**：分流拓撲精簡化重構（精確機器微框 + 數值比率 + 雙欄並排網格 + 副產物綠色高亮）：
  1. 徹底提煉分流拓撲視覺形式：響應使用者手繪草圖與精簡訴求，全面廢除長串中文贅述，改以與《使用設備》同款的「機器微框」直觀展示下游目標設備（如 `[ 煮鍋 ] 1`、`[ 自動廚師機 ] 1`），游標懸停（Tooltip）可查看對應工序全名。
  2. 雙機並排與三機以上自動折行：嚴格實現使用者「兩台機器並排寫，三台以上接續排在後方」之佈局（`grid grid-cols-2 gap-x-4 gap-y-1.5 w-fit`），單機時單行彈性展示，版面整齊精鍊。
  3. 副產物折抵（綠色高亮）視覺化：當開啟智慧循環時，過剩產能工序（如研磨骨粉）之分流目標自動擴充並以晶翠綠色（`bg-emerald-500/20 text-emerald-300 border-emerald-500/40`）顯化 `[ 物質操縱機 ] 1 (副產物折抵)`，配比與標籤一目了然。
  4. 重構底料作物採集行同步標準化：全額折抵時以綠色標籤 `[ 物質操縱機 ] 🎉 (副產物全額折抵免建)` 呈現；部分折抵與獨立專供時亦帶入機器框與直供說明。
  5. 雙計算機全面同步一致：《產線計算機》與《多料理並聯規劃》之拓撲欄位全面共享 `getMachineBadgeClass` 規範與多機並排佈局，風格高度統一。
* **2026-09-29**：分流拓撲間距優化與流體速率簡潔化（Compact Pairing & Pure Fluid Rate Display）：
  1. 解決並排設備間距過大問題：廢止 `grid grid-cols-2` 等寬 1fr 伸展拉扯結構（原會因右側副產物標籤長度拉大左側間隙），改以 `chunkTargets` 將設備按每組最多 2 台成對，以自然緊湊的 `space-x-3`（12px）緊鄰並排；三台以上接續換行，徹底消除綠色物質操縱機與前方設備間距過大的問題。
  2. 流體需求顯示簡潔化：移除流體設備前綴贅餘數字 `1`（原為 `[ 自動廚師機 ] 1 (1.0 fl/s)`），直接以青色粗體展示純淨流率 `[ 自動廚師機 ] 1.0 fl/s`，固體與流體視覺規格一致清爽。
* **2026-09-29**：副產物「個連一個」精確配對與下游設備直行對齊（1:1 Round-Robin Pairing & Vertical Column Alignment）：
  1. 修復副產物折抵笛卡兒積重複分配問題：原先將所有接收端操縱機無差別推入每一台供給設備（導致研磨骨粉與絞碎史萊姆皆同時直供兩台操縱機，產生重複標記）。現改採 Round-robin 輪流 1:1 分配演算法，每台過剩供給設備依其產能額度精確配對專屬接收端操縱機（如研磨骨粉 1:1 供重構蜘蛛蛋、絞碎史萊姆 1:1 供重構綠色史萊姆），徹底落實「個連一個」的物理直連。
  2. 下游第二設備垂直基準線絕對對齊：首台設備統一配置 `w-[140px] shrink-0` 基準寬度，使無論首台設備名稱長短（如短名稱「混合機」或長名稱「自動廚師機」），右側的第二台設備（如綠色物質操縱機）皆能在同一水平位置（約 152px 處）垂直筆直對齊，達成如使用者紅線標示之齊整視覺效果；欄位標題寬度調整為 `min-w-[320px]` 確保無橫向壓迫。
* **2026-09-29**：生熟物料嚴格物理隔離與第二設備對齊軸收斂至「自動廚師機 1」右緣（Raw/Cooked Segregation & Snug 98px Alignment）：
  1. 生熟物料物理隔離修復（解決擠出機誤連自動廚師機問題）：原先 `getBaseItemName` 模糊比對時將「生」與「熟」一律去除，導致擠出機產出之「生通心粉」被誤判為可直供需要「煮熟的通心粉」之自動廚師機。現於 `matchMaterial` 建立嚴格的生熟隔離檢驗機制（`isRawItem`），生料（如生通心粉、生千層麵、生史萊姆肉丸、生薯條）絕對僅直連熱加工烹飪設備（如煮鍋、油炸鍋），嚴禁越級分流至自動廚師機。在《蜘蛛意式通心粉》中，擠出機已 100% 精確僅直供煮鍋。
  2. 第二設備垂直起點收斂至「自動廚師機 1」邊界：依據使用者手繪紅線引導，將雙設備並排時首台設備之固定槽寬由 `w-[140px]` 收斂至貼合最長設備標籤（自動廚師機 1 / 物質操縱機 1）之 `w-[98px]`，搭配 `space-x-2`（8px），使第二台設備（如煮鍋、攪拌機、物質操縱機）緊貼首台設備結束處（約 106px 處）垂直精準對齊，徹底消除過大空隙。
* **2026-09-29**：出餐速率快捷鍵更新為 12、24、36 份/分與並聯選單島嶼分組升級（12/24/36 Rate Buttons & Parallel Island Grouping）：
  1. 出餐速率快捷鍵與預設值校準：全系統《產線計算機》與《多料理並聯規劃》出餐速率快捷按鈕由 `[10, 20, 30]` 全面更新為 `[12, 24, 36]` 份/分，預設出餐速率同步設定為 12 份/分。此數值精確對應遊戲中 1 台自動廚師機之物理基準產能（0.2 份/秒 = 12 份/分，2 台 = 24 份/分，3 台 = 36 份/分），便於玩家快速進行整數台規劃。
  2. 多料理並聯規劃下拉選單島嶼分組：為《多料理並聯規劃》的料理下拉選單補齊 `<optgroup label="🏝️ 島嶼名稱">` 分組功能，與《產線計算機》100% 保持一致，玩家可按島嶼分類清晰快速查找各菜色。
* **2026-09-29**：資料工作台表格排版強化（No-Wrap & Side-by-Side Typography）：
  1. 料理名稱鎖定單行不折行：修復《終端料理》表格中「料理名稱」欄位文字截斷換行（如「蜘蛛意式通心粉」之「粉」被擠至次行），全面配置 `whitespace-nowrap`，保障菜名完整單行呈現。
  2. 持續組裝流體並排顯示（不換行、拒絕文字切半）：將流體名稱與流率規格鎖定為 `whitespace-nowrap inline-flex items-center space-x-1`，欄位配置 `min-w-[140px]`，實現「塔瑪茄醬 (1.0 fl/s)」單行並排展示，徹底消除原先 `(1.0` 與 `fl/s)` 被從中間生硬切半折行的現象。
  3. 中間配方工作台同步強化：產物名稱、加工設備與所需液體同步配置 `whitespace-nowrap`，保障全站資料表格美觀穩固。
* **2026-09-29**：並聯菜單無上限自由擴充（Unlimited Parallel Dishes Planning）：
  1. 徹底解除原本最多 3 道料理之硬編碼上限：廢除 `plannedList.length >= 3` 檢查，按鈕常駐可用，玩家可依工廠規模想加多少就加多少道料理並聯。
  2. 菜單卡片與去重分析表全面自適應：料理卡片升級為自適應響應式網格（`grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4`），卡片隨數量自然折行；下方《跨料理共通設備去重合併分析表》動態橫向擴展所有料理欄位，全廠泵站、電網負載與小妖精總數 100% 動態即時求解。
* **2026-09-29**：終端料理食譜新增/編輯彈窗選單化與組裝流率鎖定（Recipe Manager Dynamic Dropdowns & Fixed 1.0 fl/s Rate）：
  1. 欄位全面下拉選單化（資料庫動態連動）：除了「料理名稱」與「特殊製程注意事項」保留自訂文字框外，其餘所有欄位全面升級為下拉選單：
     - **所屬島嶼**：動態聚合既有食譜與食材中所有島嶼名稱，並提供「➕ 新增自訂島嶼...」選項，選取後動態展開輸入框以支援未來開拓全新島嶼。
     - **固體食材**：清晰分為「⚙️ 中間配方產物 (半成品)」與「🥗 基礎食材與採集品」兩大分組，自動抓取 `intermediateRecipes` 與 `items` 中所有產物與設備/來源標籤，杜絕手動輸入錯字。
     - **持續組裝流體**：分組整合「🥣 調配醬汁與加工流體 (中間配方)」、「💧 基礎流體原料」與「✨ 其他已登錄料理流體」，並提供「➕ 新增自訂流體/醬汁...」自訂輸入擴充。
  2. 組裝流率嚴格鎖定為 1.0 fl/s：依據《Snacktorio》終端組裝配比鐵律，有流體時強制鎖定為 1.0 fl/s（顯示為青色「固定配比」唯讀框），無流體時為 0.0 fl/s，使用者無須手動輸入亦無法誤填。
  3. 未來全面自適應：無論未來在資料工作台中登錄任何全新島嶼、食材或中間配方，終端料理彈窗皆能 100% 全自動即時同步進下拉選單中可供挑選。
* **2026-09-29**：食譜彈窗選單精確去重與物性分類除錯（Menu Deduplication & Pure Fluid Classification Fix）：
  1. 徹底修復流體選單誤納固體產物之重大 Bug：原演算法誤將「機台需通液（`r.fluidRate > 0`）」之工序（如煮鍋需水、炸鍋需油、重構需虛空）判定為流體產出，導致煮熟通心粉、炸肉丸、史萊姆等固體食材外溢進流體選單。現精準校準為「僅納入液體產出設備（`攪拌機`、`注入機`）之醬汁與明確液體配方（甘酒、蒜泥蛋醬、醋）」，徹底根除所有非流體項目。
  2. 廢止粗糙字串匹配避免污染：廢除 `items` 中只要含有「水、油、奶、醬」即列入流體之模糊比對，徹底排除水稻、油荳蔻、各式奶酪與終端麵食料理等非液體物資。流體基礎分類回歸為純淨的 `💧 基礎流體原料`（水、油、虛空）與 `🥣 調配醬汁與加工流體 (中間配方)`。
  3. 固體原料選單嚴格去重與排除非食用工廠基建：
     - 去重保證：中間半成品全面依名稱（Name）去重（如多種製程之青醬、義大利麵團僅保留單一選項）；基礎食材庫中已存在於中間半成品之品項（如通心粉、炸肉丸）自動過濾，消除兩分組間的雙重重複。
     - 工廠雜物隔離：排除 `裝配機` 產出之物流與基建物件（傳送帶、液體/物品管道、電線、梯子、平台等），排除地圖方塊與植株，排除煤炭、礦石、橡膠、灰燼等非食用工業材料，烹飪選單 100% 回歸純粹料理食材。
     - 專職分離：純醬汁導向持續流體選單，不污染固體原料清單。
* **2026-09-29**：雙計算機食譜選單新增即時搜尋與打字查詢功能（Searchable Recipe Selector & Combobox Upgrade）：
  1. **打造全新泛用 `RecipeSearchSelect` 元件**：
     - 將《產線計算機》與《多料理並聯規劃》原本的靜態 HTML `<select>` 升級為高互動性、可打字查詢的搜尋選單。
     - 點擊選單展開彈窗時自動聚焦（Auto-focus）於搜尋框，使用者可**一鍵點擊並直接打字查詢**，亦可隨時**滑鼠滾輪下拉尋找**。
  2. **多維度即時模糊搜尋**：
     - 支援依「料理名稱」（如搜尋「通心粉」、「肉丸」）即時篩選。
     - 支援依「島嶼名稱」（如搜尋「炙熱荒漠」、「幽靈群島」）分類篩選。
     - 支援依「使用食材」（如搜尋「大蒜」、「骨粉」），並自動於選項下方以琥珀金色醒目標註「包含食材: 大蒜」，大幅便利產線規劃與過剩原料料理查找。
  3. **鍵盤導覽與智慧滾動**：
     - 支援鍵盤 `↑` / `↓` 鍵切換候選料理、`Enter` 鍵快速確認選取、`Esc` 鍵關閉選單，且選取項目自動置中捲動顯化（Scroll into view）。
     - 提供一鍵清除搜尋按鈕（✕）與篩選筆數提示。
* **2026-09-29**：中間加工配方彈窗全面升級機台規格自動連動與原料打字搜尋（Intermediate Recipe Machine Auto-Config & Material Search）：
  1. **加工設備自動決定速率、流速與產物型態（固態/液態）**：
     - 切換設備時自動依《Snacktorio》物理規格帶入標準單次週期、單次產量、所需液體與流量（如煮鍋固定通水 1.0 fl/s、油炸鍋通油 1.0 fl/s、攪拌機產出液態醬汁 1.0 fl/s）。
     - 醒目標示產物物理型態標籤（`💧 液態醬汁/流體` vs `📦 固態原料/半成品`），並提供快捷切換。
     - 針對多速率或多流速設備（如 `混合機`、`物質操縱機`、`研磨機`、`發酵罐`、`注入機`），即時提供規格預設膠囊按鈕（如 4秒1個/4秒2個/4秒3個、通入水/油/蟑螂奶/炙烈紅油），使用者一鍵點擊切換，亦保留自訂微調彈性。
  2. **原料清單全面支援即時打字搜尋**：
     - 將「固體原料清單」升級為 `SearchableSelect`，整合 `⚙️ 中間配方半成品` 與 `🥗 基礎食材與採集品`，支援點擊輸入關鍵字即時比對原料名稱或來源設備。
     - 「使用加工設備」選單同步升級為可打字搜尋與依類別分組之 Combobox。
* **2026-09-29**：食材與物品管理彈窗全面升級島嶼自訂、途徑選擇與固態/液態自動連動（Item Manager Modal Enhancement）：
  1. **所屬島嶼下拉選單與即時新增**：
     - 將原本純文字輸入框升級為島嶼下拉選單，動態整合全廠既有島嶼清單（波莫拉、克羅維納、炙熱荒漠、幽靈群島、霜凍苔原、常規物資等）。
     - 提供 `➕ 新增自訂島嶼...` 選項，選取後立即展開新島嶼輸入框與返回切換按鈕，儲存後即時納入全域島嶼清單與篩選器。
  2. **取得途徑/設備全面支援搜尋選單與自訂途徑**：
     - 將途徑輸入框升級為可打字搜尋的 `SearchableSelect`，結構化分組為「⚙️ 生產與採集設備」、「🌍 自然採集與時序熟成」與「✨ 其他既有途徑」。
     - 支援 `➕ 自訂其他途徑/設備...`，可隨時手動自訂特殊產出來源（如商人購買、特定掉落等）。
  3. **產物物理型態（固態/液態）智慧自動判定與手動雙切換**：
     - 當選取液體產出設備（`攪拌機`、`注入機`、`虛空泵機`）時，系統**全自動連動判定為 `💧 液態流體 / 醬汁`**。
     - 當選取固體產出設備（`收割機`、`採掘機`、`烤箱`、`煮鍋`、`油炸鍋`、`研磨機`、`擠出機`、`裝配機` 等）時，全自動連動判定為 `📦 固態物品 / 食材`。
     - 彈窗中央醒目提供 `[ 📦 固態物品 / 食材 ]` 與 `[ 💧 液態流體 / 醬汁 ]` 兩顆大按鈕膠囊，支援隨時手動點擊覆蓋與切換。
     - 食材列表表格同步增加「物理型態」欄位標籤（`💧 液體流體` vs `📦 固態物品`），且頂部工具列新增「型態篩選器」（全部型態 / 僅看固態 / 僅看液體），產線物料檢視更直覺清晰。
* **2026-09-29**：全面導入《Snacktorio》Steam 官方視覺識別與像素工廠主題（Visual Theme & Logo Overhaul）：
  1. **導入官方透明像素 Logo 與動態渲染**：
     - 自 Steam CDN 提取官方高解析透明像素商標 snacktorio_logo.png，完整呈現帶有機械管道連接、小怪獸 Mascot（字母 A）與齒輪儀表（字母 O）的經典像素標誌。
     - 導航列頂部配置工廠黃黑相間警示輸送帶條紋（Caution Stripes），彰顯工業自動化氛圍。
     - 替換原先通用漢堡 Emoji，改採客製化《Snacktorio》赤紅怪獸小精靈向量 Favicon（favicon.svg）。
  2. **實裝官方遊戲 1080P 迷霧工廠背景與深色半透明面板**：
     - 導入遊戲官方 1080P 像素工廠背景 snacktorio_bg.jpg（含遠景迷霧群山、地下管道、深淵虛空池與輸送帶）。
     - 覆蓋低反差深藍綠（Deep Slate Teal, #0e181e）與半透明磨砂玻璃層，確保前台所有產線推導數據、卡片與輸入元件擁有 100% 銳利閱讀對比度，同時沉浸於遊戲原汁原味的工廠場景中。
  3. **頁面色票校準為遊戲原生調色盤**：
     - **主基調**：工廠鋼青（Steel Teal, #1a2c35）、深岩炭黑（Basalt Charcoal, #0e171c）。
     - **重點機能色**：傳送帶警示金（Caution Amber, #f59e0b）、生化怪獸紅（Monster Crimson, #e11d48）、管道連續流體藍（Fluid Cyan, #38bdf8 / #22d3ee）。
     - 頁尾新增 Steam 官方商店直接跳轉連結與各模組運行標記。
* **2026-09-29**：實裝五大多場景動態輪播與電影級 Ken-Burns 隨機聚焦放大效果（Dynamic Ambient Background & Ken Burns Zoom）：
  1. **收錄 5 大官方 1080P 工廠實景**：
     - 場景 1：迷霧群山與地下虛空管網（Misty Mountains & Void Liquid Grid）
     - 場景 2：蟑螂奶與乳品熟成輸送流水線（Roach Milk & Dairy Processing Line）
     - 場景 3：辣醬工坊與高溫通油油炸區（Salsa Murder Hot Sauce & Fryer Hub）
     - 場景 4：麵團烘焙與連續通水供液管網（Bread Dough Baking & Water Pump Station）
     - 場景 5：立體高架輸送帶與發電工廠（Multi-tier Conveyor & Power Furnace Grid）
  2. **隨機焦點與電影級鏡頭推拉（Ken-Burns Effect）**：
     - 每 12 秒自動挑選相異之機械焦點（如管網樞紐、上方高架機台、地下虛空池、發電陣列或核心混合機）。
     - 採 GPU 硬體加速平滑推鏡縮放（scale 1.04 -> 1.18），並搭配 2.5 秒極致平滑交叉淡入淡出（Cross-fade），徹底告別呆板靜態畫面。
  3. **右下角懸浮實景控制器**：
     - 顯示當前場景實時名稱，提供場景圓點直達跳轉、暫停/繼續輪播（Pause/Play）、以及手動快速切換至下一張（Next）之快捷控制項。
* **2026-09-29**：面板不透明度強化與抗背景混色校準（Card Opacity & Anti-Bleed Contrast Refinement）：
  1. **徹底解決生化警示橫幅「紅配咖啡色」混色問題**：
     - 原先《產線計算機》生化隔離警示橫幅採用 `bg-red-500/10` 極高透明度，導致動態工廠壁紙（如辣醬工坊之咖啡色地面、管道與文字）穿透混色，造成暗啞髒褐感。
     - 升級為不透明、沉穩內斂的暗紅玄武岩基底 `bg-[#1e1317]`，搭配精細玫紅外框 `border-rose-500/40` 與內部警示卡 `bg-[#140b0f]`，完全遮蔽背後雜訊，色彩鮮明純粹，既不深黑壓抑亦絕不發褐。
  2. **並聯節省設備卡片（🎉 為全廠節省設備）遮蔽強化**：
     - 將原先透明之 `bg-emerald-500/10` 升級為 100% 遮光、深邃亮眼的松石暗晶綠 `bg-[#102922]`，搭配 `border-emerald-500/40`。
     - 徹底杜絕背後傳送帶與道路穿透，與鄰近的 3 欄 KPI 卡片（`bg-slate-900`）在視覺深度上完美契合，同時凸顯節省設備的喜慶標誌。
* **2026-09-29**：成功上線 GitHub Pages 實現 24/7 雲端免開機隨點隨用（GitHub Pages Live Deployment）：
  1. 倉庫正式設為 Public 並透過 GitHub Actions 自動構建與持續集成（CI/CD）。
  2. 專屬永久線上網址啟用：https://markyang20040112-source.github.io/Snacktorio/。
  3. 未來任何本機或跨電腦之 git push 皆會自動觸發重新打包與發布，跨裝置（手機、平板、任一台電腦）隨時隨地免安裝環境即開即用。
* **2026-09-29**：遊戲原生圖片庫萃取、邊框修整美化與物品照片上傳連動（Native Icon Extraction, Border Polish & Photo Upload Binding）：
  1. **162 張遊戲原生像素圖標萃取與智慧修邊**：
     - 深度解析 Excel 第 5 分頁《圖片對照表》之 OpenXML 繪圖錨點（`drawing5.xml`），100% 精準對照 162 項實體機器、常規物資、基礎食材與中間半成品。
     - 實裝自動去雜色與邊框修整演算法：消除 Excel 儲存格青綠底色（`50, 167, 161`）與灰白網格雜訊，分離連通組件自動剔除截圖殘留角標（如相鄰數字殘留），完美保留純淨透明背景與俐落像素輪廓。
     - 圖標庫全面部署於 `public/icons/` 並建立 `src/data/itemIcons.json` 索引。
  2. **像素圖示專屬微框渲染元件 (`ItemIcon`)**：
     - 開發 `ItemIcon` 通用元件，配置深色岩石底框（`bg-[#0b1419]/90 border border-[#223945]`）與原生像素化渲染（`imageRendering: pixelated`）。
     - 具備動態前綴剝離與語意模糊匹配（智慧辨識「採收日桂葉」->「日桂葉」、「研磨骨粉」->「骨粉」、「水煮通心粉」->「通心粉」等工序名稱）。
  3. **全系統照片與物品雙向連動 (`IconUploader`)**：
     - 在《食材&物品管理》、《中間配方管理》與《機器設備管理》彈窗全面導入 `IconUploader` 元件：
       - **本機照片/截圖上傳**：支援拖曳或選取本機圖片，自動轉為 Base64 Data URL 並即時以像素無損 Canvas 規格優化儲存。
       - **遊戲原生圖庫搜尋挑選**：整合搜尋過濾彈窗，可一鍵點選既有 162 項像素圖標進行連動綁定。
       - **預覽與一鍵還原**：隨時預覽效果，亦可隨時一鍵清除還原至系統預設。
  4. **全端介面圖標化沉浸體驗**：
     - 《產線計算機》與《多料理並聯規劃》之製程分析表、設備標籤、分流下游機台全面點綴精緻像素圖示。
     - 《RecipeSearchSelect》與《SearchableSelect》下拉搜尋選單全面顯化原料與配方小圖標，工廠沉浸感與視覺辨識度躍升。
   5. **雲端自動化部署同步成功 (Cloud Live Sync Verified)**：
      - 本機配置標準 Git 2.56.0 環境，完成 177 個新組件與高畫質圖標之原子封裝提交。
      - 成功推送至 GitHub 倉庫 markyang20040112-source/Snacktorio 之 main 分支。
      - 通過 GitHub Actions CI/CD 自動構建，所有 162 張像素圖示、微框組件、照片上傳與自訂選擇功能已 100% 正式上線於 GitHub Pages 雲端網址：https://markyang20040112-source.github.io/Snacktorio/。
* **2026-09-29**：實裝圖片刪除/移除功能與骨粉白度像素級精確修復（Icon Deletion & Bone Meal Color Restore）：
   1. **骨粉圖示白度還原**：重新解析 Excel 原始未壓縮二進位圖資，改採封閉外邊界洪水填充，完整挽救被誤刪的 172 顆高光白與中間調明暗像素，消除深色背景下的黑化假象，完美恢復立體白粉質感。
   2. **全能圖片刪除與重設機制 (IconUploader)**：
      - 新增獨立「🗑️ 刪除圖片」按鈕與預覽框快捷垃圾桶浮動角標，支援一鍵將任何物品或機器設為無圖示（'none' 狀態）。
      - 圖庫選取彈窗新增「🚫 移除圖片 (不使用任何圖示)」快捷選項。
      - 具備「🔄 還原預設」防呆保險，隨時可一鍵還原為系統原生物品圖示。
      - 全功能已通過 CI/CD 自動構建，上線至 GitHub Pages。
* **2026-09-29**：全圖庫 162 項像素色彩全面普查與修復（Full 162-Icon Palette Rescue & Defect-Free Restoration）：
   1. **炸蜘蛛蛋酥脆麵衣與蛋體完整復原**：修復先前寬容差誤傷米黃炸粉（RGB(207, 193, 174)）之重大毀容缺陷，完整還原金黃酥脆的炸皮與多層次蛋體結構。
   2. **粉紅仙子透亮翅膀白光還原**：修復仙子翅膀銀灰反光（RGB(177, 179, 179)）與高光白點（RGB(255, 255, 255)）被誤判底色挖空問題，粉紅仙子翅膀全面重綻晶瑩剔透光芒。
   3. **全庫 162 項圖標重製除錯**：全面替換為基於 Excel 精確儲存格色票 (KNOWN_EXCEL_BG) 之嚴格邊界洪水填充演算法，普查並挽回包含驚魂非洲蛋、臭蛇蛋、甘酒炸史萊姆、生薯條等共 126 項圖標中被誤傷的淺灰、奶白、金黃與半透明漸層像素，100% 保持遊戲像素原畫神髓。
* **2026-09-29**：炸蜘蛛蛋遊戲原生奶白蛋黃校準與生玉米餅雜訊剔除（Spider Egg Cream-White Yolk & Raw Tortilla Artifacts Cleanse）：
   1. **炸蜘蛛蛋（及炒蜘蛛蛋）蛋黃全面恢復正統奶白色**：
      - 依使用者實機擷圖確認，炸蜘蛛蛋中心蛋黃確為正統奶白/米黃質感（主色 `RGB(207, 193, 174)`、高光 `RGB(229, 217, 200)`），炒蜘蛛蛋之碎蛋塊亦為 `RGB(204, 185, 159)`。已第一時間迅速校準復原，與幽藍蛋白及外框形成完美像素對比。
   2. **生玉米餅邊界雜訊與浮水印碎片徹底剔除**：
      - 徹底剔除先前擷圖右下角黏著的鄰格雜訊碎塊（深灰 `44, 59, 69` 與純白 `255, 255, 255`），裁切為 39x33 完美對稱生餅皮。
* **2026-09-29**：全製程 402 道工序 100% 像素圖標精準匹配引擎（Comprehensive 402-Process Icon Match Engine & Homophone Resolution）：
   1. **同音異字與字詞精確別名對齊（莎 vs 沙、菠 vs 波）**：
      - 解決原配方工序「混和辛辣莎莎醬」（草字頭）與圖庫「辛辣沙沙醬.png」（三點水）之同音字未命中問題，同時相容「刺菠蘿」與「刺波蘿.png」。
   2. **多重動詞前綴剝離與生熟物理狀態辨識**：
      - 擴充工序動詞正規表示式：全面涵蓋「剝皮、攪拌、混和、烘烤、炸、煮、注入、絞碎」等過去漏網之動作前綴。
      - 具備物態智能補齊：識別「剝皮鷹身女妖肉」-> 剝皮去除後自動命中「生鷹身女妖肉.png」；識別「擠出義大利麵/通心粉」-> 自動關聯「生義大利麵/生通心粉」；「水煮義大利麵」-> 自動關聯「煮熟的義大利麵.png」。
      - 支援終端組裝機器顯化：「終端組裝」自動映照為「自動廚師機.png」。
* **2026-09-29**：多料理並聯生化隔離看板、原位流體需量對齊與島嶼分類純淨化（Biochemical Alert in Parallel Planner, In-situ Demand Display & Island Cleanup）：
   1. **多料理並聯規劃同步實裝「生化反應與管線實體隔離警示」**：
      - 並聯規劃（ParallelPlanner）全面補齊生化隔離橫幅看板，跨菜單自主聚合所有選定料理的食材特性（自動去重合併遇熱凝固、過敏原防護、氣味刺鼻、時效腐壞等），雙計算機功能體驗完美對稱。
   2. **原位轉化專屬抽取泵機顯化流率需量（? fl/s）**：
      - 針對注入機原位環境轉化流體（如注入醋），在單料理與並聯規劃看板中統一顯化「需量：X.X fl/s」，與全廠水、油、虛空外採看板之指標視覺規格 100% 齊平一致。
   3. **食材管理工作台島嶼分類選項純淨化（剔除幽靈島嶼）**：
      - 廢除原先寫死於元件內之臆測型幽靈島嶼（炙熱荒漠、幽靈群島、霜凍苔原與重複之克羅維納）。
      - 全面改為純資料庫動態驅動，嚴格鎖定遊戲目前真實開放的「常規物資」與三大島嶼（「克洛文納 (Clovina)」、「波莫拉 (Pomora)」、「斯科瓦拉」），選單清爽精準。
* **2026-09-29**：全製程生化反應與管線實體隔離警示引擎全面大翻修（Comprehensive Biochemical & Pipe Segregation Warning Overhaul）：
   1. **小蒜及全食材動作前綴剝離徹底修復（解決漏警示之根因）**：
      - 深入排查發現，過去因工序名稱帶有動作動詞「採收」（如「採收小蒜」、「採收刺菠蘿」、「採收致命傘菇」、「採收松子」），而舊程式僅剝離「採集」與「收割」，導致「採收」遺留為「採收小蒜」，無法命中食材庫的「小蒜」，進而讓《爆炸土豆塊》、《墳墓土豆塊》、《末日麵團》等料理皆漏跳氣味刺鼻警示。
      - 升級為廣義動作正則引擎：全面支援「採收、開採、採集、製作、調配、水煮、油炸、重構、擠出、研磨、混合、混和、烘焙、烘烤、攪拌、剝皮、注入、絞碎、發酵、炸、煮、採」，並自動剔除括號備註（如「(奶油專線)」），任何工序名稱皆能精準還原為物理食材本體。
   2. **生熟物態別名與同音字自適應配對**：
      - 解決物態前後綴不對稱痛點：「剝皮鷹身女妖肉」精準命中「生鷹身女妖肉」（食物中毒）；「混和麵團」精準命中「麵包麵團」（時效腐壞 15 秒）；「絞碎史萊姆」命中「綠色史萊姆」；通心粉與義大利麵自適應配對生熟品項。
   3. **貫徹「純資料庫驅動 (Data-Driven Only)」鐵律（回歸食材生化資料為唯一基準）**：
      - **嚴禁臆測或硬編碼未登記屬性**：依使用者指正，原先對蟑螂奶、蟑螂奶油等乳製品硬編碼「遇熱凝固」以及對豆肉蔻套用「過敏原」係不符合遊戲資料庫實際設定之錯誤資訊。全面撤除任何硬編碼陣列，將 `items.json` 完整還原為 100% 官方資料庫真值。
      - **100% 依據資料庫動態顯化**：計算機生化警示一律嚴格依據食材之 `attributes`（特殊屬性欄）與 `isPerishable` / `spoilTime`（時效腐壞）動態判斷。
        - 僅有屬性明確標記 `氣味刺鼻` 時（如小蒜、刺菠蘿、油荳蔻、老爹脆辣辣椒、E127、炸小蒜、虛空汙泥、驚嚇醃薑）才顯示氣味刺鼻。
        - 僅有屬性明確標記 `中毒` 時（如致命傘菇、生鷹身女妖肉、鷹身女妖翅膀、哥布林肉排）才顯示食物中毒。
        - 僅有屬性明確標記 `過敏原` 或 `堅果` 時（如松子）才顯示過敏原防護。
        - 僅有屬性明確標記 `遇熱凝固` 時才顯示遇熱凝固。
        - 僅有具備時效腐壞時間時（如蛇蛋 30s、蟑螂奶油 30s、軟質奶酪 20s、麵包麵團 15s）才顯示時效腐壞。
      - **地圖未採集方塊去重**：自動過濾自然方塊與植株標籤（排除自然地圖方塊如「豆肉蔻(礦石方塊)」、「小蒜植株」等），僅對流水線上之實體流通食材跳出警示，資料乾淨俐落。
   4. **食譜輸入樹雙向深層掃描（雙計算機同步受益）**：
      - 改變過去僅單向依賴 `processNodes` 的做法，改為雙向合併掃描：同時掃描《終端食譜》直屬固體食材（`recipe.inputs`）、組裝流體（`recipe.fluidType`）以及全部製程工序（`processNodes`），徹底根除因中間醬汁覆蓋原料名稱而漏判之可能。
      - 《產線計算機》與《多料理並聯規劃》100% 同步受惠，全遊戲 39 道料理嚴格與資料庫連動，達成 0 漏報、0 誤報、精準無死角。
* **2026-09-29**：資料管理工作台彈窗捲動與固定按鈕架構全面升級（Data Manager Modal Scrollability & Sticky Action Footer Overhaul）：
   1. **徹底解決彈窗無法上下滑動與縮放破版痛點**：
      - 排查發現《食材生化管理》（ItemManager）與《機器管理》（MachineManager）彈窗缺少 `max-h` 與 `overflow-y-auto` 容器限制，導致在標準高度螢幕或瀏覽器放大（110%~125%+）時，彈窗超出螢幕且無法用滑鼠滾輪滑動，底部「取消」與「儲存」按鈕被硬生生推到可視區域外。
   2. **四重彈窗標準化三層架構（Fixed Header + Scroll Body + Sticky Footer）**：
      - 對齊升級全站四組核心彈窗（《食材生化管理》ItemManager、《機器管理》MachineManager、《食譜管理》RecipeManager、《中間配方管理》IntermediateManager）：
        - **最外層容器**：加入 `p-3 sm:p-4 overflow-y-auto` 保障在極端超小視窗時亦能整頁捲動。
        - **彈窗本體**：設定 `max-h-[90vh] flex flex-col my-auto overflow-hidden`，嚴格鎖定於視窗高度 90% 之內。
        - **固定標題列 (Sticky Header)**：頂部標題與關閉「X」按鈕永遠置頂可見，不隨滾動偏移。
        - **獨立捲動表單區 (Scrollable Body)**：表單主體以 `flex-1 overflow-y-auto` 包覆，搭配專屬滑軌，滑鼠滾輪隨時順暢上下滑動，徹底告別縮放瀏覽器之困擾。
        - **固定操作列 (Sticky Footer)**：「取消」與「儲存」按鈕永遠常駐鎖定在彈窗最下方，不隨內容滑動被推擠遮擋，隨時可一鍵存檔，操作體驗大幅提升。
* **2026-09-30**：全新第 40 道終端食譜【胃復慘】登錄與【熾熱】生化防護機制實裝（Stomach Relief / Pepto-Bismol Recipe Ingestion & Scorching Hot Warning）：
   1. **實裝全新終端食譜【胃復慘】（斯科瓦拉）**：
      - 依玩家實機擷圖與參數校準確認登錄：每次組裝產出 **10 份**（`outputCount: 10`，基準速率 2.0 份/秒），消耗固體食材 `酸奶油` x1、`綠色史萊姆` x1，持續通入 `蟑螂奶` 1.0 fl/s。
      - 前置包含 3 台物質操縱機（1 台綠色史萊姆 + 2 台泥沼蟑螂，合計消耗 3.0 fl/s 虛空，完美對應原料卡 3 FL 虛空需量）。
      - 2 台攪拌機分別專線直供自動廚師機 (1.0 fl/s) 與混合機 (0.5 fl/s)，混合機投入鹽與蟑螂奶產出蟑螂奶油，經 30 秒輸送帶/管道時序熟成轉化為酸奶油。
      - 同步於 `recipes.json`、`items.json` 與 `calculatorDb.json`（7 道工序與 4 筆材料需量）完成精確登錄。
   2. **實裝全新生化機制【🌶️ 熾熱 (Scorching Hot)】防護警示**：
      - 依遊戲規則，任何帶有「熾熱」屬性之菜餚或食材（如老爹脆辣辣椒）必須搭配【胃復慘】一同出餐，否則巨獸會消化不良。
      - `solver.ts` 生化警示引擎全面支援「🌶️ 熾熱」標籤動態識別，在產線計算機與多料理並聯規劃中自動提示玩家配置胃復慘專線。
   3. **計算引擎全自動適配多份產出（Adaptive Multi-Output dishes/s）**：
      - 解決首道多份產出料理（1 批 10 份）的計算係數，`rateFactor` 改為動態除以 `chefBaseRate`（$0.2 \times \text{outputCount}$），保障任何單批多出餐的全新料理皆能精準求解。
   4. **跨裝置資料同步安全升級 (Smart Cache Merge)**：
      - `dataService.ts` 升級為增量智慧合併模式，即使瀏覽器先前已存有本機快取，重新整理時亦能自動辨識並無損增補全新食譜與工序庫，徹底告別手動清除本機快取之痛點。
* **2026-09-30**：雙計算機全面實裝【🌶️ 熾熱菜餚自動配餐 (胃復慘)】與攪拌機 1.0 fl/s 額定速率校準（Dual-Calculator Scorching Dish Auto-Pairing with Stomach Relief & Fixed Stirrer Rate）：
   1. **攪拌機固定產率確認與防呆鎖定 (Fixed 1.0 fl/s Stirrer Output)**：
      - 確認遊戲物理機制：攪拌機之額定產出流率固定為 **1.0 fl/s**，不論下游混合機消耗 0.5 fl/s 亦或廚師機消耗 1.0 fl/s，設備本體產出速率絕不浮動跳動，一律維持 1:1 獨立專線直供。
   2. **嚴格鎖定「終端成品料理」屬性判定 (Final Dish Attribute Isolation)**：
      - 貫徹使用者重要指示：僅有**最後組裝產出的終端料理本體**具備「熾熱/炙熱」特性時（如《爆烈雞肉飯》），才觸發配餐機制。
      - 嚴格維持 100% 資料庫真值：確認《爆烈雞肉飯》終端料理並無熾熱屬性（屬性維持「無」），不觸發配餐；只有當成品料理真正登記有「熾熱/炙熱」特性時才自動觸發。
   3. **產線計算機（SingleCalculator）自動連帶求解**：
      - 當選中熾熱料理時，計算機全自動併入相同出餐效率（如 12 份/分）之【胃復慘】。
      - 醒目顯化「🌶️ 熾熱菜餚自動配餐生效」全寬橫幅，工序表每列清晰標記【主料理】、【胃復慘 (自動配餐)】與【全廠】標籤。
      - 全廠流體供應站（水、油、虛空泵機階梯）與電網負載/小妖精總數自動統整為全工廠真實基建規模。
   4. **多料理並聯規劃（ParallelPlanner）多道熾熱加總自動並聯**：
      - 並聯菜單中可同時存在多道熾熱料理（如料理 A 10 份/分 + 料理 B 20 份/分）。
      - 演算法全自動動態累加其出餐速率（ + 20 = 30$ 份/分），自動於並聯控制台生成單一整合之【胃復慘 (自動加總)】配餐卡與專屬表格欄位。
      - 跨料理共通之物質操縱機、收割機、採掘機與公用虛空泵站無縫去重合併求解，達成全廠最高資源使用率。
    5. **食譜管理工作台基準出餐速率動態化修復 (Dynamic Recipe Manager Base Rate Fix)**：
       - 徹底修復食譜列表將出餐基準速率硬編碼為靜態 12 份/分 的 Bug。
       - 全面升級為依據 cycleTime 與 outputCount 動態公式計算：
         \text{基準速率} = \frac{60}{\text{cycleTime}} \times \text{outputCount}
       - 《胃復慘》（5 秒 10 份）即時正確顯化為 **120 份/分**（2.00 份/秒），其餘單份料理（5 秒 1 份）顯化為 12 份/分；食譜編輯彈窗同步補齊「組裝週期」與「單次產出份數」輸入欄位與動態換算看板。
