# 專案代理人準則 (Project AI Agent Guidelines)

這是一份針對《Snacktorio》產線規劃與資料庫維護專案的 AI 自主工作規範。每當任何 AI Agent 開啟此工作區時，必須嚴格遵守以下工作流程：

## 1. 啟動與地圖導航 (Session Start & Map Routing)
- **優先讀取總地圖**：開工前先讀取 `PROJECT_STATUS.md` 與 `GEMINI.md`。
- **兩層精實文件路由表（依任務按需翻閱，嚴禁臆測）**：

| 任務類型 | 必讀文件 | 主要程式／資料目錄 |
|---|---|---|
| 了解四層架構、依賴規定、拆檔位置 | [docs/00_ARCHITECTURE_MAP.md](docs/00_ARCHITECTURE_MAP.md) | `src/core/`, `src/services/`, `src/components/` |
| 修改遊戲物理（泵機、電網、沙盒模擬） | [docs/01_production_logic_and_physics.md](docs/01_production_logic_and_physics.md) | `src/core/solver/`, `src/core/sandbox/` |
| 修改資料欄位、工作台表單、物品分類 | [docs/02_data_schema_and_pipeline.md](docs/02_data_schema_and_pipeline.md) | `src/data/*.json`, `src/core/catalog.ts`, `src/components/DataManager/` |
| 新增島嶼／食譜或更新核心 JSON | [docs/03_recipe_ingestion_sop_and_case_studies.md](docs/03_recipe_ingestion_sop_and_case_studies.md) | `src/data/*.json` |
| 數位雙生失敗、回歸比對、檢查報錯 | [docs/04_production_health_and_diagnostics.md](docs/04_production_health_and_diagnostics.md) | `src/core/sandbox/digitalTwinAudit.ts`, `scripts/check/` |
| 持續專案架構整改施工 | [docs/OVERHAUL_PLAN.md](docs/OVERHAUL_PLAN.md) | 依各 Phase 勾選項目執行 |

## 2. 疑問必問 & 核心資料庫寫入授權 (Ask-Before-Code & Zero-Surprise)
- **疑問必問（零臆測原則）**：遇到任何不確定的名稱配對、同名替代配方、發酵／腐壞鏈來源、專線拆分條件、機台特殊產率等遊戲物理問題，**一律暫停並向使用者提問核實**，嚴禁自行猜測寫進程式或資料。
- **核心資料庫寫入前置授權**：對 `src/data/*.json` 執行任何「修改、清空、重構或覆寫」前，**必須先提出明確變更計劃**（目標檔案、修改內容與計算影響），**獲使用者明確同意後方可寫入**。

## 3. 三大擴充設計與防禦性原則
- **未來全面自適應**：演算法與結構須全自動適配未來新食譜，嚴禁硬編碼特定料理或物品。
- **純文字資料庫驅動 (Data-Driven)**：計算機、並聯規劃、自由沙盒與工作台一律由 `src/data/*.json` 動態驅動。
- **極致精簡與高精度**：提煉本質物理邏輯；處理循環小數（如 1/3, 1/6, 1/11, 2/11）確保計算精度無損。
- **圖片簡化原則**：終端食譜不建立料理成品圖示，圖標對照表嚴禁收錄終端菜餚，一律以自動廚師機圖示或精簡徽章呈現。

## 4. 即時記憶維護 (Memory Maintenance)
- **主動更新進度**：完成配方登錄、公式調整、產線優化或重要架構決策時，須主動更新 `PROJECT_STATUS.md`。
- **紀錄分層**：詳細決策原文追加至 `docs/CHANGELOG.md` 頂端；`PROJECT_STATUS.md` 僅保留現況摘要、有效規則與「近期決策摘要」（最近約 10 筆）。

## 5. Git 版本控制規範
- 完成重大更新後進行清楚的 Git Commit（由使用者確認時再推送至 GitHub）。
- **提交前必須執行 `npm run check` 並全部通過**（見第 6 節）。嚴禁使用 `git commit --no-verify` 跳過檢查。
- **嚴禁削弱品質閘門**：不得修改 `deploy.yml` 讓 CI 執行 `npm run baseline`、不得刪改 pre-commit hook 或 `check` 腳本、不得放寬 `scripts/check/` 的規則來讓自己的修改通過。

## 6. 品質閘門 (Quality Gate) — 強制
`npm run check` = `tsc` 型別檢查 + `tsconfig.scripts.json` 檢查 + `tests/*.test.ts` 單元測試 + 資料 lint + 程式守門 + 回歸指紋。pre-commit hook 會自動執行；GitHub Actions 未通過則**不會部署**。

| 檢查 | 失敗代表什麼 | 正確處理方式 |
|---|---|---|
| `[資料]` 引用不存在的名稱 / 重複 / 中間產物未登錄 | 名稱打錯或漏登錄 | 修正資料（須先徵得使用者同意）。**無法用 baseline 接受** |
| `[名稱]` 新出現只差一個字的名稱 | 高機率是錯字（如 沙沙醬 / 莎莎醬） | 是錯字就統一；確實是不同物品須先問使用者，同意後才 `npm run baseline` |
| `[程式]` 新增硬編碼物品名稱 | 違反資料驅動原則 | 改由 `src/data/*.json` 推導，見下方「寫程式慣例」 |
| `[程式]` 單檔超過行數上限（800 行） | 檔案過於攏長 | 拆出子元件 / 工具模組 |
| `[基準棘輪]` baseline 更新遭阻擋 | 硬編碼總數增加或超過行數上限 | 移除新增的硬編碼／拆小檔案；刻意擴張才加 `--allow-grow` |
| `[回歸]` 計算結果或 dataHash 與基準不符 | 計算邏輯被改動或本機改了資料未同步基準 | **重構**：代表改壞了，必須修正程式，不得更新基準。**刻意修改**（新食譜、公式調整）：`npm run baseline`，commit 訊息寫 `BASELINE: 原因`，並記入 CHANGELOG |

### 寫程式慣例
- **單向依賴鐵律**：嚴禁 `src/core/` 或 `src/services/` 反向 import `src/components/`。
- **物品分類與查表只能經由 `src/core/catalog.ts`**：流體判定 `buildFluidNameSet` / `isFluidName`、原料來源機台 `rawSourceMachine`、可腐壞食材 `perishableItems`、中和配餐 `findRemedyRecipe`、機台規格 `machineSpec`、環境流體 `ENV_FLUIDS`。需要新的分類時，在此檔新增「由資料欄位推導」的函式，**嚴禁自行判斷或寫死物品清單**。
- **沙盒節點一律用 `makeNode()`**（`src/core/sandbox/sandboxNodeUtils.ts`）建立，不要手寫整個 `SandboxNodeData` 物件。
- 官方藍圖由 `src/services/builtInBlueprints.ts` 於執行期自動生成，不要把藍圖寫回 `src/data/sandboxBlueprints.json`。
- 需要逐欄查看計算差異時：`npx tsx scripts/regression/snapshot.ts before.json` → 修改 → `after.json` → `node scripts/regression/compare.mjs before.json after.json`。
