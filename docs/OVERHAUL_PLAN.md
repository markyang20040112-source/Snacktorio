# Snacktorio 全專案模組化整改與架構升級總計畫 (Overhaul Plan)

> **文件性質**：本計畫為跨對話、跨階段的唯一施工總藍圖與進度追蹤清單。
> **撰寫原則**：白話易懂、明確區分「改程式不改結果」與「會改變計算或資料庫」的步驟；**任何不確定的遊戲物理或名稱配對，一律先與玩家核實再寫入程式**。

---

## 1. 整改總目標與三大最高鐵律

本次整改要把《異食工廠》(Snacktorio) 網頁規劃系統，從「雙帳本不同步、大檔卡死行數上限、靠猜中文名稱接管線」的狀態，整理成**「單一帳本 ＋ 四層積木 ＋ 兩層精實 AI 地圖文件」**的長期穩定架構，達成四個目標：
1. **好檢修**：算數、沙盒物理、資料存取、畫面操作各歸各的小抽屜，哪裡出錯就開哪裡修，不會牽一髮動全身。
2. **好改寫**：解除 3 個超載大檔卡住行數上限的瓶頸，補上單元測試與型別檢查，改動有自動化安全網。
3. **好加資料**：補齊資料模型缺口（替代配方、發酵鏈、空值統一），目標讓「網頁工作台改一處，計算機／並聯／沙盒全系統同步生效」。
4. **AI 不會迷路**：建立兩層精實 `.md` 地圖（過時文件與舊 Excel 殘留經檢查驗證後徹底刪除），讓任何新開對話的 AI 先讀地圖按圖索驥，不再誤讀過期文件。

### 三大最高鐵律（施工全程強制遵守）

1. **鐵律一：疑問必問（零臆測原則 / Ask-Before-Code）**
   * 凡遇到名稱配對、同名替代配方選擇、發酵／腐壞鏈來源、同種流體拆分專線條件、機台特殊產率、或資料矛盾等任何不確定的遊戲物理／工序問題，**一律暫停該項，列入本文件第 2 節「待玩家核實清單」向玩家確認，嚴禁自行猜測或將未確認假設寫進程式碼**。
2. **鐵律二：核心資料庫寫入前置授權（Zero-Surprise Protocol）**
   * 對 `src/data/*.json` 的任何修改、重構、清理或覆寫，**必須先向玩家提出清楚的變更明細與影響範圍，獲得明確同意後才可寫入**。
3. **鐵律三：品質閘門與回歸保護**
   * **純重構階段**：`npm run check`（1,008 個計算機案例 ＋ 378 個沙盒案例共 1,386 組回歸指紋）與數位雙生體檢必須 **100% 維持完全一致**，不得更新基準。
   * **刻意修正計算錯誤階段**：先用 `scripts/regression/snapshot.ts` 與 `compare.mjs` 產出逐欄差異清單給玩家核對確認後，才執行 `npm run baseline`，且 commit 訊息必須寫明 `BASELINE: 原因`。

---

## 2. 預先盤點：待與玩家核實的遊戲物理與資料配對清單

> 以下項目是預先掃描全庫後發現「不能由 AI 自行猜測」的問題。**施工到對應階段前，必須逐項向玩家提問核實並把結論記錄在此處。**

### Q-Data-1：同名「替代配方」要怎麼選？（✅ 已與玩家核實並於 Phase 6A 實作）
`src/data/intermediateRecipes.json` 中有 3 個中間物各自擁有 2 種做法：
- [x] **義大利麵團**：`蜘蛛蛋版`（`骨粉×1 + 蜘蛛蛋×1`）vs `蛇蛋版`（`骨粉×1 + 蛇蛋×1`）
- [x] **青醬**：`日桂葉版`（`日桂葉×1 + 豆肉蔻×1`）vs `歐琴版`（`歐琴×1 + 香豆蔻×1`）
- [x] **塔瑪茄泥**：`豆肉蔻版`（`塔瑪茄×1 + 豆肉蔻×1`）vs `香豆蔻版`（`塔瑪茄×1 + 香豆蔻×1`）
- **核實定案**：於終端食譜資料加選填 `sourceOverrides` 欄位預設指定，同時於產線計算機卡片提供即時下拉切換試算（不寫回資料庫）。`intermediateRecipes.json` 已補齊 `variant` 標籤。

### Q-Data-2：自然放置發酵／腐壞鏈與雙來源規則（✅ 已與玩家核實，6A 登錄、6B 接軌熟成鏈）
`src/data/items.json` 目前記載的放置轉化鏈：
- `麵包麵團` --(15s)--> `發酵麵團`（來源：混合機）
- `蛇蛋` --(30s)--> `臭蛇蛋`（來源：物質操縱機）
- `蟑螂奶油` --(30s)--> `酸奶油`（來源：混合機）
- `蟑螂酸奶` --(30s)--> `酸奶油`（來源：發酵罐）
- `軟質奶酪` --(20s)--> `中等熟成奶酪` --(30s)--> `硬質奶酪` --(60s)--> `藍紋奶酪`
- `冰塊` --(1s)--> `糊糊`（來源：冰塊融化；已於 Phase 6A 補登錄 `items.json` 與 `public/icons/糊糊.png`，`npm run check` 歸零警告）
- **核實定案**：
  - [x] `酸奶油` 預設走 **`蟑螂奶油`**，並在 `sourceOverrides` 與計算機卡片支援切換為 `蟑螂酸奶`。
  - [x] `冰塊 → 糊糊` 已將「糊糊」補登錄進 `items.json`（`斯科瓦拉`、`冰塊融化`、`isPerishable: false`、無特殊屬性）與圖示表。
  - [x] 放置熟成步驟於計算機採用**做法 A**（工序表僅列機台，警示區提示所需傳送帶格數）；沙盒藍圖自動生成時於上游與下游間插入對應秒數的發酵緩衝節點（將於 Phase 6B 實裝）。

### Q-Data-3：同種流體「拆多條獨立專線」vs「合併為單行」的規則（✅ 已與玩家核實，6B 實作）
目前 `src/data/calculatorDb.json` 中對同一道菜同時需要「發酵罐（1.0 fl/s）」與「混合機（0.5 fl/s）」消耗蟑螂奶時，處理方式不統一：
- **有拆成兩行專線的料理**：【怪物庫克先生】、`撒旦紅燴飯`、`殺手薄餅`、`胃復慘`（例如寫成 `攪拌蟑螂奶(奶酪專線)` 與 `攪拌蟑螂奶(奶油專線)`）。
- **沒拆專線、合併寫單行的料理**：【殺戮芝士麵】（`攪拌蟑螂奶` 單行 `baseRate: 2/15`）、【恐慌帕尼爾】（`攪拌蟑螂奶` 單行 `baseRate: 0.25`）。
- **核實定案**：
  - [x] 遊戲內「液體管網平分 + 機器集滿單次數量即運轉」：只要平分所得流率 $\ge$ 該台實需流率即可合併共管，不強制拆線；若平分後會導致高需液機器欠液，預設**優先分組拆專線**（最省攪拌機台數），並附註「若合流不拆線則需增加至 X 台攪拌機」（將於 Phase 6B 實裝進單一配方樹引擎）。

### Q-Data-4：物質操縱機産率差異核對（Phase 4/6 前核實）
- `intermediateRecipes.json` 中，物質操縱機產出為：`泥沼蟑螂 = 5秒2個 (0.4/s)`，其餘 `巫妖骸骨 / 綠色史萊姆 / 蜘蛛蛋 / 蛇蛋 / 虛空汙泥 / 粉紅仙子` 皆為 `5秒1個 (0.2/s)`。
- 但舊 `solver.ts` 的後備程式碼寫死 `['蟑螂', '史萊姆', '骸骨'] => 0.4`，且 `calculatorDb.json` 中【殺戮芝士麵】記載 `重構巫妖骸骨 baseRate = 0.4`（應是下游客戶端 `骨粉` 1 變 2 換算成「料理份/秒」後的數值，對比【咒語餃子】的白醬雙倍產出為 `0.2`）。
- **待核實問題**：
  - [x] 確認遊戲中 `巫妖骸骨` 與 `綠色史萊姆` 的單台實際產率是否確定為 `0.2/s`（5 秒 1 個），只有 `泥沼蟑螂` 是 `0.4/s`（5 秒 2 個）？（已獲玩家確認「沒錯」，並於 Phase 4 修正）
  - [x] 確認後，舊 `solver.ts` 後備公式寫死 `0.4` 的錯誤（`solver.ts:487`）才可修正為一律讀取 `intermediateRecipes.json`。（已於 Phase 4 修正 `src/core/solver/capacity.ts`）

### Q-Data-5：`calculatorDb.json` 中 16 筆截斷循環小數還原核對（✅ 已獲玩家確認並於 Phase 4 完成）
以下 16 筆 `baseRate` 已於 Phase 4 全數還原為精準分數：
- [x] `咒語餃子`｜`混合蟑螂奶油`（混合機）：`0.1666666667` ➔ `"1/6"`
- [x] `咒語餃子`｜`攪拌蟑螂奶`（攪拌機）：`0.3333333333` ➔ `"1/3"`（已實測 60 份/分時修正為 3 台）
- [x] `咒語餃子`｜`重構泥沼蟑螂`（物質操縱機）：`0.6666666667` ➔ `"2/3"`
- [x] `怪物庫克先生`｜`混合蟑螂奶油`（混合機）：`0.1666666667` ➔ `"1/6"`
- [x] `怪物庫克先生`｜`開採鹽`（採掘機）：`0.09090909091` ➔ `"1/11"`
- [x] `奶酪飛濺盤`｜`發酵軟質奶酪`（發酵罐）：`0.1666666667` ➔ `"1/6"`
- [x] `恐慌帕尼爾`｜`開採鹽`（採掘機）：`0.1666666667` ➔ `"1/6"`
- [x] `殺戮芝士麵`｜`攪拌蟑螂奶`（攪拌機）：`0.1333333333` ➔ `"2/15"`（已實測 24 份/分從 4 修正為 3 台、48 份/分從 7 修正為 6 台）
- [x] `殺戮芝士麵`｜`重構泥沼蟑螂`（物質操縱機）：`0.6666666667` ➔ `"2/3"`
- [x] `殺戮芝士麵`｜`開採鹽`（採掘機）：`0.1666666667` ➔ `"1/6"`
- [x] `撒旦紅燴飯`｜`開採鹽`（採掘機）：`0.1666666667` ➔ `"1/6"`
- [x] `幽靈肉汁奶酪薯條`｜`開採鹽`（採掘機）：`0.1818181818` ➔ `"2/11"`
- [x] `痛擊漢堡`｜`開採鹽`（採掘機）：`0.1818181818` ➔ `"2/11"`
- [x] `刺菠蘿披薩`｜`開採鹽`（採掘機）：`0.1818181818` ➔ `"2/11"`
- [x] `殺手薄餅`｜`重構泥沼蟑螂`（物質操縱機）：`0.6666666667` ➔ `"2/3"`
- [x] `殺手薄餅`｜`開採鹽`（採掘機）：`0.1818181818` ➔ `"2/11"`

### Q-Tool-1：舊輔助腳本、廢棄圖檔與本機暫存夾清理確認（Phase 2 / 驗證後清除）
- [x] 確認本機工作流是否已不再需要 `scripts/github_push.py`（已獲玩家確認並於 Phase 0 清除）
- [x] 確認是否可刪除 `public/icons/` 中 14 張未被 `itemIcons.json` 引用的圖示，以及 `public/assets/` 中 2 張重複背景圖（已獲玩家確認並於 Phase 0 清除）
- [x] **⚠ 特別確認（未進 Git、無法從 Git 還原）**：`scratch/`、`.venv/`、`__pycache__/`（已獲玩家確認並於 Phase 0 永久清除）
- [x] 確認工作台 `IntermediateManager` 裡目前沒寫入資料的「固態／液態」切換按鈕（`outputType`），實際應該移除這個假 UI，還是真的需要這個欄位？（已與玩家確認：移除假切換鈕並改為依 `fluidNames` / `items.isFluid` 推導之唯讀判定徽章，於 Phase 2 完成）

---

## 3. 目標程式碼四層積木架構（`data` ➔ `core` ➔ `services` ➔ `components`）

> **核心規定：嚴格單向依賴！**
> 只能由外往內呼叫（`components` → `services` / `core` → `types` / `data`）。**嚴禁 `core` 或 `services` 反向 import `components` 內的任何檔案**。

```mermaid
flowchart TB
  D["第 1 層 src/data/*.json（單一事實來源）"]
  C["第 2 層 src/core/（純 TS 數學 / 物理 / 沙盒引擎，零 React 依賴）"]
  S["第 3 層 src/services/（狀態訂閱 / 本地暫存 / 雲端同步）"]
  UI["第 4 層 src/components/（純 React UI 畫面與互動）"]
  UI --> S
  UI --> C
  S --> C
  S --> D
  C --> D
```

### 目標目錄結構對照

```text
src/
├── types/                        # 型別定義（未來配合 Zod 自動推導）
├── data/                         # 純文字 JSON 核心資料庫（machines, items, intermediateRecipes, recipes, itemIcons, sandboxBlueprints）
├── core/                         # ★ 純邏輯與物理領域層（無 React、無瀏覽器 DOM 依賴，Node 與瀏覽器通用）
│   ├── math.ts                   # 分數解析、連分數最簡整數比、ceilEps 容差進位、GCD
│   ├── physicsConstants.ts       # 暫存物理常數集中處（Phase 6 後改由 machines.json 讀取）
│   ├── catalog.ts                # 原 itemTraits + RecipeIndex 快取查表 + machineSpec + findRemedyRecipe（全系統唯一物品分類與查表入口）
│   ├── dataLint.ts               # 跨表引用、重名、相似名、小數精度與格式驗證（CLI check 與網頁工作台共用）
│   ├── solver/                   # 由原 1,375 行 solver.ts 拆成乾淨小積木
│   │   ├── index.ts              # calculateSingleDish 對外統一入口
│   │   ├── processIdentity.ts    # 顯式／備援工序名稱正規化與來源選擇
│   │   ├── recipeTree.ts         # 統一單一配方樹展開引擎（含 Q-Data-2 熟成鏈 & explicitInputs）
│   │   ├── fluidSplit.ts         # Q-Data-3 連續流體平分與專線拆分演算法
│   │   ├── capacity.ts           # 單台產率、向上追溯最大可支援產能 (memo 化)、過剩產能
│   │   ├── topology.ts           # 上下游拓撲排序、輸送帶分流配比
│   │   ├── fluidBom.ts           # 連續流體 BOM 計算（資料驅動無硬編碼）
│   │   ├── biochemicalRules.ts   # 生化特性與管線隔離警告規則表
│   │   ├── byproductMatching.ts  # 副產物二分圖折抵匹配
│   │   └── plantInfrastructure.ts# 雙階流體泵機階梯 + 發電熔爐 2:1:1 閉環
│   ├── parallelPlanner.ts        # 多料理自由並聯純運算
│   └── sandbox/                  # 由 components/Sandbox/ 與 services/ 整合遷出
│       ├── sandboxTypes.ts       # 沙盒核心資料結構
│       ├── sandboxGeometry.ts    # 節點尺寸與端口座標唯一計算來源
│       ├── sandboxNodeUtils.ts   # makeNode 工廠、子圖複製、視角估算
│       ├── sandboxDevicePhysics.ts # 分流器與發酵緩衝物理
│       ├── sandboxPhysics.ts     # 沙盒四階段物理引擎
│       ├── sandboxRouting.ts     # 正交圓角避障走線演算法
│       ├── blueprintGenerator/   # 由 dishBlueprintGenerator 拆出 power / layout / splitter / assembly
│       └── digitalTwinAudit.ts   # 數位雙生雙關卡自動體檢
├── services/                     # ★ 狀態管理、本地暫存與外部 I/O
│   ├── dataService.ts            # 單一資料狀態來源 + subscribe (useSyncExternalStore) + baseDataHash 版本追蹤
│   ├── syncConfigStore.ts        # GitHub 同步設定與 Token 集中存取（預設 sessionStorage）
│   ├── githubSync.ts             # Git Data API 原子同步 + 遠端 SHA 衝突檢查
│   ├── builtInBlueprints.ts      # 官方藍圖執行期生成與去重
│   └── sandboxBlueprintService.ts# 使用者自建沙盒專案存取 + 單一版本化 localStorage key
└── components/                   # ★ 純 UI 介面與互動層
    ├── Common/                   # SearchableSelect（含分組模式）、ItemIcon、Toast、ConfirmDialog、ErrorBoundary
    ├── ParallelPlanner/          # 產線平衡計算機畫面（單料理 / 多料理並聯）
    ├── DataManager/              # 共用 EntityModal / Toolbar / InputRowsEditor + 4 個資料管理頁 + SyncSettings
    └── Sandbox/                  # 拆出 hooks（viewport, marquee, history Undo/Redo, clipboard）與 connectionRules / sandboxNodeFactory
```

---

## 4. 兩層精實 `.md` AI 地圖導航架構

為了讓未來任何開啟此專案的 AI 模型都能**「先讀地圖、按需翻閱對應文件、不被過時檔案誤導」**，把所有 Markdown 文件重整為兩層精實地圖；**舊版 Excel 手冊與已完成交接檔於新文件驗證就位後直接刪除（不額外堆積歸檔資料夾，僅保留 `docs/CHANGELOG.md` 作為決策歷史紀錄，其餘舊版皆可透過 Git 歷史查閱）**：

| 層級 | 檔案 | 職責說明 | 閱讀時機 |
|---|---|---|---|
| **第 0 層：總地圖與準則入口**（保持精簡，消除重複） | `AGENTS.md` | AI 唯一行為憲法：**三大鐵律 ＋ 「任務類型 ➔ 必讀 `.md` ➔ 程式碼目錄」路由表** ＋ 品質閘門規範 | **每次對話開工必讀** |
| | `GEMINI.md` | 專案角色定位與遊戲核心物理速查（移除與 `AGENTS.md` 重複的流程規則） | **每次對話開工必讀** |
| | `PROJECT_STATUS.md` | 現況總覽、路線圖進度、最近 10 筆決策摘要（資料筆數由檢查腳本自動核對，避免手動寫錯） | **每次對話開工必讀** |
| **第 1 層：現役專冊與歷史**（`docs/`，與新架構 1:1 對齊） | `docs/README.md` | 知識庫總目錄（清除所有已退役的 `.xlsx` 與 Excel Row 描述） | 查閱知識庫索引時 |
| | `docs/00_ARCHITECTURE_MAP.md` *(新增)* | 四層程式碼地圖、單向依賴規則、「加新功能／加資料欄位／改物理」標準修改路徑 | **動到 `src/` 架構前必讀** |
| | `docs/01_production_logic_and_physics.md` | 經玩家確認的遊戲物理機制完整定義 | **修改計算邏輯或沙盒物理前必讀** |
| | `docs/02_data_schema_and_pipeline.md` *(改寫並刪除舊 02)* | 現役 JSON 資料庫每個欄位的型別、空值與分數規範、物品分類推導與配方展開流程 | **修改 `src/data/` 或工作台表單前必讀** |
| | `docs/03_recipe_ingestion_sop_and_case_studies.md` *(更新)* | 純 JSON／網頁工作台登錄新食譜 SOP（清除舊 Excel A~G / N 欄說明）與核實提問清單 | **新增島嶼／新食譜時必讀** |
| | `docs/04_production_health_and_diagnostics.md` *(擴充)* | 數位雙生體檢說明 ＋ `npm run check` / `vitest` / 快照比對排錯手冊 | **體檢失敗或品質閘門報錯時必讀** |
| | `docs/OVERHAUL_PLAN.md` *(本文件)* | 全專案整改進度追蹤與待玩家核實清單（全階段完成驗證後可功成身退刪除） | **整改施工期間每次必對照** |
| | `docs/CHANGELOG.md` | 專案唯一保留之歷史決策日誌（若過長可依年份／月份切分純決策紀錄，不保留廢棄說明檔） | 追溯歷史修改原因時 |

---

## 5. UI 介面層完整整改規劃

本次保留你原本設計的工業風視覺風格與主要版面配置，**只修錯誤、補齊順手操作與效能，不任意大改外觀**。以下項目皆已確定納入必做清單（包含玩家核准的 3 項進階 UI 功能）：

### A. 必做 UI 修復與體驗升級
1. **切分頁不再遺失狀態**：從「產線計算機」切去沙盒或工作台再切回來，已排好的多料理菜單不會被清空重置。
2. **修掉工作台誤導 UI 與隱藏 Bug**：
   - `ItemManager` 屬性標籤支援頓號 `、` 分割（修復 `"熾熱、氣味刺鼻"` 黏成一個標籤）。
   - `ItemManager` 的「腐壞產物」改為可搜尋下拉選單，避免手動打錯字（如糊糊事件）。
   - `RecipeManager` 流體下拉選單補齊 `items` 依賴（新增流體物品後立刻看得到）。
   - 全站資料表格列改用唯一識別鍵取代 `key={idx}`，並修正 `ItemIcon` 載入失敗狀態在切換物品後未重置的殘留破圖問題；圖示表依 `revision` 快取加速，終端料理圖示禁用名單改讀即時 `recipes`。
   - 修正 `App.tsx` 頁尾 Logo 路徑改用 `import.meta.env.BASE_URL`（修復部署到 GitHub Pages 子路徑時破圖）。
   - 修正 `IntermediateManager` 寫死的 180 行機台預設表改由資料推導，並處理 `outputType` 假切換鈕（待 Q-Tool-1 確認）。
3. **消滅全站 27 處原生瀏覽器醜彈窗 (`alert` / `confirm`)**：
   - 換成統一風格的右下角非阻斷 `<Toast>` 提示與支援鍵盤 `Esc` 關閉、帶有無障礙屬性的 `<ConfirmDialog>` 確認視窗。
4. **沙盒操作手感與流暢度升級**：
   - **消除拖曳慢半拍**：移除節點卡片上會延遲位移的 `transition-all duration-300`，卡片緊跟游標，管線端點不再脫節。
   - **大廠不掉幀**：`SandboxNode`、左側元件庫、右側儀表板加上 `React.memo` 與穩定 callback；拖曳機器時只重新計算跟該機器相連的那幾條線（從 370 條全算 28.5 ms 降至 < 2 ms）。
   - **修好操作小坑**：在畫布外放開滑鼠自動取消拉線／框選；按「清空畫布」同時清除專案 ID 防止誤按 `Ctrl+S` 覆蓋舊專案；修復數位雙生彈窗在背後重複重跑體檢的問題；統一節點端口尺寸計算讓管線精準對準圓點；清除動態背景與懸停提示殘留的計時器。
   - **補上基本快捷操作**：實作 **`Ctrl+Z` / `Ctrl+Shift+Z` 復原與重做**、支援 `Delete` 刪除選取節點、`Esc` 取消連線與關閉彈窗；數字輸入改用 `useDeferredValue` 避免打字卡頓。
5. **主題色票、錯誤防護與載入效能**：
   - 修掉無效的 `bg-slate-850`（改為真實存在的色階）；把分散各處的 165 處色碼收斂進 `tailwind.config.js` 語意主題色票；移除未使用的 `clsx` / `tailwind-merge`。
   - 每個主分頁外層包上 `<ErrorBoundary>`（局部錯誤顯示「重試／重置」，不再整個白畫面當機），DataManager／ParallelPlanner／SyncSettings 改用 `React.lazy` 分開打包，減少初次載入大小。
   - 動態背景支援系統「減少動態效果 (`prefers-reduced-motion`)」偏好並僅預載下一張背景圖。

### B. 已核准納入之進階 UI 功能（★ 玩家已確認加入）
- [x] **UI-OPT-1（★ 已核准）：工作台「刪除前引用檢查」與「一鍵安全改名」**：刪除物品／機台／中間配方時，跳出清單提醒「目前被哪些食譜用到」；編輯名稱時可一鍵連帶更新全庫所有引用，不需手動到各表修改（已於 Phase 5 實作）。
- [x] **UI-OPT-2（★ 已核准）：雲端版本衝突解決視窗**：當網頁打開時發現 GitHub（打包版）比瀏覽器暫存更新，跳出清楚的對比視窗讓玩家選「採用雲端新版／保留本機草稿／先匯出本機 JSON 備份」（已於 Phase 3 實作）。
- [x] **UI-OPT-3（★ 已核准）：多料理並聯計算機「展開查看單道料理明細」**：在並聯總表外，可展開檢視各道料理的獨立佔比與單獨需求明細（已於 Phase 5 實作）。

---

## 6. 分階段詳細施工清單（Phase 0 ～ Phase 6）

> 每一階段皆標註是否修改資料、回歸指紋是否允許變動、以及前置核實項目。所有 `@[Quote]` 提到的項目皆已納入以下勾選清單。

### Phase 0：建立兩層精實 `.md` AI 地圖 ＋ 補強品質閘門安全網（✅ 已完成）
* **不動 `src/data/*.json`｜回歸指紋 100% 不變｜需核實：無**
* [x] 撰寫 `docs/00_ARCHITECTURE_MAP.md`、撰寫新的 `docs/02_data_schema_and_pipeline.md`、更新 `docs/README.md` 與 `docs/03_recipe_ingestion_sop_and_case_studies.md`（全面清除 Excel 描述）、擴充 `docs/04_production_health_and_diagnostics.md`。
* [x] **驗證新文件就位後，徹底刪除過時舊檔**：直接刪除 `docs/02_spreadsheet_architecture_and_formulas.md` 與已完工的 `docs/HANDOFF_D_GROUP.md`（不留 archive 廢檔；`docs/CHANGELOG.md` 保留唯一決策歷史）。
* [x] 精簡重整 `AGENTS.md`（加入任務路由表）與 `GEMINI.md`（去除重複流程規則），確保 `PROJECT_STATUS.md` 與新地圖一致。
* [x] **修補品質閘門漏洞 (`scripts/check/index.ts`)**：
  * 本機執行時若 `dataHash` 與基準不同直接報錯阻擋（禁止「順便改一點資料就跳過全部 1,386 組回歸比對」）。
  * 修正 `npm run baseline` 的棘輪規則：預設只允許 `hardcodedNames` 總次數與 `lineCounts` 縮減，真的要放寬必須明確加 `--allow-grow`。
  * *(Phase 4 啟用)* 小數位數 ≥ 6 位守門於 Phase 4 同步開啟；`--diff` 仍可搭配 `snapshot.ts` + `compare.mjs`。
* [x] **補齊現代工程基礎設施**：
  * 新增 `.nvmrc`（鎖定 `22`）與 `package.json` `engines`，將 `.github/workflows/deploy.yml` 改為 `npm ci`，並補上 PR 觸發檢查。
  * 新增 `tsconfig.scripts.json` 讓 `scripts/` 與 `tests/` 也受 TypeScript 型別檢查。
  * 使用 Node 內建 `node:test` + `tsx --test` 撰寫 `tests/invariants.test.ts` 第一批核心不變量單元測試並納入 `npm run check`。
* **驗收**：`npm run check` 與 `npm run build` 通過；單元測試全數通過。

---

### Phase 1：拆解三大巨型檔案與矯正分層（純重構，零邏輯變更）（✅ 已完成）
* **不動 `src/data/*.json`｜回歸指紋 100% 不變｜需核實：無**
* [x] **矯正單向依賴**：將無 React 依賴的沙盒類型、物理、走線、節點工具、藍圖生成器、數位雙生體檢全部從 `src/components/Sandbox/` 與 `src/services/` 整併搬遷至 `src/core/sandbox/`；`machineSpec` 改為必填參數（不再偷連 `dataService`），`dishBlueprintSplitter` 直接由 `core/math` 引入 `computeIntegerRatio`；同步更新 `AGENTS.md` 中的路徑說明。
* [x] **拆分 `solver.ts`（1,375 行）➔ `src/core/solver/`**：拆出 `processIdentity.ts`、`recipeTree.ts`、`capacity.ts`、`topology.ts`、`fluidBom.ts`、`biochemicalRules.ts`（改為規則表）、`byproductMatching.ts`、`plantInfrastructure.ts`，並定義明確 `SolverAssembleParams` 型別（消滅 `assembleResult(params: any)`）。
* [x] **抽出 `src/core/catalog.ts` 與 `src/core/dataLint.ts`**：整合 `itemTraits` + `machineSpec` + `findRemedyRecipe`，以及共用資料 lint 模組（`RecipeIndex` 查表快取可於後續效能/消除模糊查表時補齊）。
* [x] **拆分 `SandboxSimulator.tsx`（1,329 ➔ 677 行）**：抽出 `sandboxNodeFactory.ts`、`sandboxConnectionRules.ts`、`useSandboxClipboard.ts`、`useSandboxViewport.ts`（`useSandboxHistory` 於 Phase 5 加入）。
* [x] **拆分並精簡 `DataManager/`（`IntermediateManager.tsx` 944 ➔ 547 行）**：抽出 `machineFormConfig.ts`（以資料推導取代 180 行寫死的 `MACHINE_CONFIGS` 並消除 7 個硬編碼流體名）、`<EntityModal>`、`<InputRowsEditor>`，將 `RecipeSearchSelect` 併入支援分組與關鍵字的 `SearchableSelect`。
* [x] **徹底刪除已被搬移取代的舊程式碼檔案**（確認 `npm run check` 1,386 組回歸指紋 0 變更後移除 `src/services/solver.ts`、`src/components/Common/RecipeSearchSelect.tsx`、舊路徑 `dishBlueprint*.ts` / `digitalTwinAudit.ts` 與搬入 `src/core/sandbox/` 的舊檔）。
* [x] 執行 `npm run baseline`（清空 `baseline.json` `lineCounts` 為 `{}`，`fingerprints.json` **0 變更**）。
* **驗收**：`npm run check`（1,386 組回歸指紋 **0 變更**）、`npm run build`、`npm test` 全部通過。

---

### Phase 2：修復低風險程式 Bug、安全漏洞與操作陷阱（✅ 已完成）
* **不動 `src/data/*.json`｜回歸指紋：`single` / `sandbox` / `consolidated` 100% 不變（僅 `plan` 多料理 `individualResults.downstreamTargets` 恢復未污染原始值）｜需核實：`Q-Tool-1`（已解決）**
* [x] **（來自 `@[Quote]`）修復並聯規劃共享物件原地改寫**：`core/parallelPlanner.ts` 彙整 `downstreamTargets` 時改成複製副本，不再污染單料理結果（`individualResults`）；統一 `sortProcessesDownstreamToUpstream` 純函式語意（另拆出明確的 `assignProcessTiers`）。
* [x] **（來自 `@[Quote]`）修復頁尾 Logo 破圖**：`src/App.tsx` 頁尾圖片改用 `${import.meta.env.BASE_URL}assets/snacktorio_logo.png`，並改為同步初始化資料狀態。
* [x] **（來自 `@[Quote]`）GitHub Token 安全升級**：抽出共用 `src/services/syncConfigStore.ts`（統一使用 `STORAGE_KEYS` 並移除 `SandboxBlueprintModal` 重複讀寫），預設將 PAT 改存於分頁關閉即清除的 `sessionStorage`（「記住此裝置」為明確勾選選項），於 `SyncSettings` 與 `SandboxBlueprintModal` 文案明確指引使用單一 Repo + Contents R/W + 有期限的 Fine-grained PAT，提供一鍵清除金鑰按鈕；統一預設同步分支為 `'main'`。
* [x] **加固 Vite dev 本地存檔端點 (`vite.config.ts`)**：加上 `apply: 'serve'`、強制檢查 `Content-Type: application/json` 與本機 `Origin`（防範跨站 CSRF 惡意寫入 `src/data/`）、限制 5 MB 上限、驗證陣列／結構並先寫暫存檔再 rename；前端 `tryLocalDiskSave` 僅在 `import.meta.env.DEV` 執行，且 `dataService` 加上 Node 無 `localStorage` 防護。
* [x] **停止工作台偷存凍結藍圖**：移除 `RecipeManager.tsx` 的 `generateAndSaveRecipeBlueprint` 呼叫（並清理死碼 `restoreOfficialBlueprints` / `generateAndSaveRecipeBlueprint`，`importBlueprintsJson` 補回 `planConfig`）。
* [x] **修復沙盒資料遺失與互動 Bug**：
  * 按「清空畫布」同時重設 `currentBlueprintId` 與名稱，避免誤按 `Ctrl+S` 覆蓋已存專案。
  * `useSandboxAutoPan` 全域 `mouseup` / `blur` 一併清除懸空拉線與框選狀態。
  * `DigitalTwinModal` 僅在開啟瞬間取快照並改用 props 的 `recipes`，解決重複體檢。
  * 修正 `DynamicBackground`、`useSandboxHover` 計時器清理與閉包舊值；修正 `RecipeManager` `fluidOptions` 漏 `items` 依賴；修正 `RecipeManager` 直接修改 state 陣列物件；修正全站表格 `key={idx}` 與 `ItemIcon` 錯誤狀態殘留（並依 `revision` 快取圖示查詢、終端料理改讀即時 `recipes`）；修正 `ItemManager` 頓號 `、` 屬性分割。
  * 修正 `ParallelPlanner` 預設料理不寫死 `'鮮紅濃湯'` 改取 `recipes[0]?.name`。
* [x] *(已獲玩家確認並於 Phase 0 提前完成)* 徹底刪除過時的 `scripts/github_push.py`、移除 2 張重複背景 JPG（`snacktorio_bg.jpg`、`snacktorio_screenshot1.jpg`）、移除 14 張未引用舊圖示（`*植株.png`、`*(礦石方塊).png`、`*(香料方塊).png`）、清理本機 `scratch/`、`.venv/`、`__pycache__/`。
* [x] 處理 `IntermediateManager` 的 `outputType` 假切換鈕：移除假按鈕，改為依 `fluidNames` / `items.isFluid` 推導之唯讀型態判定徽章（`💧 液態` / `📦 固態`）。
* **驗收**：`npm run check`、`npm run build`、14/14 單元測試全數通過；快照比對確認 `single|*`、`sandbox|*` 與 `plan|*` `consolidated` 零變動，僅 272 筆多料理 `individualResults` 解除污染恢復原值。

---

### Phase 3：資料同步機制與狀態訂閱升級（解決兩邊改資料互蓋）（✅ 已完成）
* **不動 `src/data/*.json`｜回歸指紋 100% 不變｜已核准納入：`UI-OPT-2`（已完成）**
* [x] **`dataService` 訂閱制重構**：加入 `subscribe` 機制與 `useSyncExternalStore` 整合（新增 `src/services/useAppData.ts` 並以 `revision` 為快照鍵），移除 `App.tsx` 的 4 份重複 state 陣列與 `refreshAll`。
* [x] **雲端版本基準 (`baseDataHash`) 與防覆蓋保護**：
  * 新增 `src/core/dataHash.ts`，瀏覽器 `localStorage` 連同資料記下打包基準雜湊 `BASE_DATA_HASH`；`loadAll()` 發現倉庫更新且與本機草稿不同時不靜默覆蓋／強行合併，改以保留本機草稿於畫面並彈出 `<DataConflictModal>`（實作 `UI-OPT-2`：採用雲端新版／保留本機草稿／先匯出本機 JSON 備份）。
  * `dataService.save*` 與 `sandboxBlueprintService.saveList` 加上 `try/catch` 回傳 `{ ok, error, warnings }`，不再靜默吞掉儲存失敗；`importAllData` 與工作台存檔前先通過結構與 `core/dataLint` 檢核。
  * `githubSync.ts` 同步前比對遠端 `src/data/*.json` blob SHA（`detectRemoteShaConflicts`），偵測他人／AI 先行推上的修改，避免後寫盲目覆蓋（並於 `SyncSettings` 與 `SandboxBlueprintModal` 提供強制覆蓋與安全備份指引）。
* [x] **工作台與計算機聯動提示**：在工作台編輯已存在於 `calculatorDb.json` 的料理／中間配方時，明確提示並提供一鍵切換為即時食譜樹推導（`clearDishFromCalculatorDb`）。
* [x] **沙盒畫布原子存檔**：新增 `src/services/sandboxStorage.ts` 單一版本化鍵 `snacktorio_sandbox_canvas_v2`（自動遷移舊四鍵），連同 `pan` / `zoom` / `planConfig` 一併存取並透過 `sanitizeSandboxConnections` 驗證清理壞掉的連線。
* **驗收**：`npm run check`、`npm run build`、單元測試全數通過；`fingerprints.json` 與 `src/data/*.json` **0 變更**。

---

### Phase 4：浮點精度、循環小數最簡比與圖論正確性修正（✅ 已完成）
* **動到 `src/data/calculatorDb.json`（僅 16 筆截斷小數轉為分數）｜已獲玩家簽核 `Q-Data-5` 與 `Q-Data-4`｜已依差異報告執行 `npm run baseline`**
* [x] **（來自 `@[Quote]`）升級 `computeIntegerRatio` 與 `formatFractionOrDecimal` (`core/math.ts`)**：改用連分數有理逼近（取代 `Math.round(r * 10000)`），讓 `1/3 : 2/3` 永遠精準得出 `1 : 2` 而非 `3333 : 6667`（40 處 `1667:2000` 還原為 `5:6`），並支援 `1/11`、`2/15`、`1/15` 等循環分數自動顯示。
* [x] **（來自 `@[Quote]`）修復 `getProcessMaxOutputRate` 菱形依賴共用 `visited` (`core/solver/capacity.ts`)**：改用記憶化 `memo: Map` + 獨立路徑 `inStack` 環檢測，讓共用上游工序不再被誤算為 0 過剩產能，並移除錯寫的 `史萊姆/骸骨=0.4` 後備公式。
* [x] **修復 `Math.ceil` 無容差與階梯比較無 epsilon**：於 `core/math.ts` 新增 `FLOAT_EPS = 1e-9`、`ceilEps` 與 `gtEps`，替換計算機與並聯規劃中的 `Math.ceil` 及泵機門檻比較；清理計算中途過早的 `.toFixed(2)` 四捨五入。
* [x] **（經玩家核實 `Q-Data-5` 同意後）修復資料檔 16 筆截斷小數**：將 `calculatorDb.json` 中 16 筆改為精準分數字串（`"2/15"`、`"1/3"`…），並啟用 `dataLint` 禁止 6 位以上截斷小數規則。
* [x] 跑完 `snapshot.ts` / `sandboxSnapshot.ts` 完整前後差異報表與 42/42 數位雙生體檢給玩家確認（【殺戮芝士麵】24/48 份與【咒語餃子】60 份皆為精確台數，378 沙盒 0 變更，42/42 Healthy）➔ 執行 `npm run baseline` 並以 `BASELINE:` 提交。
* **驗收**：`npm test` 24/24 全過；`npm run check` 與 `npm run build` 通過。

---

### Phase 5：沙盒順暢度、UI 體驗升級與無障礙完善（✅ 已完成）
* **不動 `src/data/*.json`｜回歸指紋 100% 不變｜已核准納入：`UI-OPT-1`、`UI-OPT-3`（已完成）**
* [x] **沙盒拖曳性能大提升**：`SandboxNode` / `SandboxCatalogSidebar` / `SandboxMetricsPanel` / `SandboxToolbar` 包上 `React.memo` 與穩定 callback；移除 `SandboxNode` 上的 `transition-all duration-300`（改為 `transition-opacity duration-150`）；`sandboxRouting.ts` 改為整批算一次工廠外框 (`computeFactoryBounds`)，拖曳中僅重算端點連接到被拖節點的連線；物理引擎預建 `outgoingNodeIds` Set，並於並聯計算機數字輸入加上 `useDeferredValue`。
* [x] **沙盒新功能與幾何統一**：實作 `useSandboxHistory`（`Ctrl+Z` / `Ctrl+Shift+Z` / `Ctrl+Y` 復原重做，上限 50 步）與 `Delete` / `Esc` 鍵盤支援；抽離 `src/core/sandbox/sandboxGeometry.ts` 統一端口與方塊估算尺寸。
* [x] **全站 UI 防呆與體驗統一**：
  * 新增 `FeedbackProvider.tsx` 實作右下角 `<Toast>` 與支援 `Esc` 關閉之 `<ConfirmDialog>`，全面取代全站 26 處原生 `alert()` / `confirm()`。
  * 並聯計算機 `plannedList` / `powerMode` / `feederStrategy` 狀態持久化至 `sessionStorage` 不因切分頁遺失；實作 **`UI-OPT-3`**（`DishBreakdownPanel.tsx` 展開查看單道料理獨立佔比與工序明細）；修掉無效 `slate-850`，語意底色收斂至 `tailwind.config.js` `surface`，卸載未使用的 `clsx` / `tailwind-merge`。
  * 新增 `src/core/referenceGuard.ts` 與 `dataService.applyCascadeRename`，實作 **`UI-OPT-1`**（工作台刪除前列出被哪些食譜/物品引用＋一鍵安全改名同步更新全庫引用）。
  * 加入 `<ErrorBoundary>` 與 `React.lazy` 分頁程式碼分割；補齊彈窗 `role="dialog"` / `aria-modal` / `aria-label` / `Esc` 關閉與動態背景 `prefers-reduced-motion` 偵測。
* **驗收**：`npm run check`、`npm run build`（主檔拆分為多份獨立分頁 chunk）、單元測試與 1,386 指紋（0 變更）全部通過。

---

### Phase 6：資料模型終極統一（6A Schema 統一 ＋ 6B 單一帳本完成 ✅ 已完成）
* **Phase 6A（✅ 已完成）：動到 `items.json` / `machines.json` / `intermediateRecipes.json` / `recipes.json` / `itemIcons.json`（保留 `calculatorDb.json` 作比對基準）｜1,386 指紋 0 變更｜0 警告**
  * [x] 補登錄 `糊糊`（`items.json` + `public/icons/糊糊.png` + `itemIcons.json`），消除全庫最後 1 則警告。
  * [x] 統一空值寫法為 `null`，移除 155 筆湊格子假原料 `{"name":"無","count":0}`（`intermediateRecipes` 114 筆 + `recipes` 41 筆）；`items.attributes` 改為結構化字串陣列 `string[]`；新增 `src/core/dataNormalize.ts` 相容舊版暫存／匯入。
  * [x] 在 `machines.json` 補齊結構化效率欄位（`outputRate`、`overclockOutputRate`、`powerOutput`、`overclockPowerOutput`、`fuelRate`、`overclockFuelRate`），串接 `plantInfrastructure.ts` / `recipeTree.ts` / `solver/index.ts` / `sandboxNodeFactory.ts`，並開放 `MachineManager` 網頁直接編輯連動重算。
  * [x] `intermediateRecipes.json` 補上 3 組重複做法 `variant` 標籤；`recipes.json` 新增選填 `sourceOverrides`（涵蓋替代配方與 `酸奶油` 雙來源），實作 `src/core/sourceOptions.ts`、`SourceOverridesEditor.tsx` 及 `ParallelPlanner.tsx` 即時切換試算。
* **Phase 6B（✅ 已完成）：消除雙帳本與 76 個寫死名稱（42/42 數位雙生通過，0 警告）**
  * [x] 經玩家核准修正 `蒜泥蛋醬` (`攪拌機`)、補登錄 `生義大利麵` (`擠出機`)、補齊 `麵糊` (`蜘蛛蛋版`/`蛇蛋版`)（`intermediateRecipes.json` 68 筆），並為 `recipes.json` 克洛維娜 5 道料理補齊預設 `sourceOverrides`。
  * [x] `recipeTree.ts` (`buildUnifiedRecipeTree`) 實作 `items.json` 自動往回追蹤放置熟成鏈（做法 A ＋ 沙盒緩衝節點）與 `fluidSplit.ts`（`Q-Data-3` 流體平分／自動分組拆線 DP 演算法），生成工序直接帶上 `outputItem`、`outputIsFluid`、`recipeVariant` 與 `explicitInputs`；消除 `processIdentity.ts` / `fluidBom.ts` / `recipeTree.ts` 共 76 處硬編碼物品名（`baseline.json` `hardcodedNames` 由 123 降至 47，`src/core/solver/` 歸零）。
  * [x] 更新 `dishBlueprintGenerator.ts` / `dishBlueprintSplitter.ts` / `parallelPlanner.ts` 串接 `explicitInputs`、流體負載均衡分線與並聯流體平分擴容，全 42 道數位雙生 Stage 1 & Stage 2 體檢達成 **42/42 Healthy**。
  * [x] **徹底刪除 `src/data/calculatorDb.json`** 與程式內所有 `calculatorDb` 相關欄位／狀態／API／同步殘留（`types`、`dataService`、`dataHash`、`githubSync`、`DataManager`、`DataConflictModal`、`referenceGuard`、`vite.config`、`dataLint`、`scripts/check`）。
* **驗收**：32/32 單元測試通過、42/42 數位雙生體檢全數健康、`npm run baseline`（未放寬棘輪）、`npm run check`（0 警告）與 `npm run build` 全過。

---

## 7. 驗證通過後舊檔與歷史包袱徹底清除清單 (Post-Verification Cleanup Policy)

> **原則：驗證通過就清乾淨，不留「備份版／舊版／廢棄檔」污染目錄與干擾 AI 判斷。**（專案內目前已經沒有 `.xlsx` 本體，以下是現存殘留與重構過程中會淘汰的檔案總表，全數受 Git 追蹤者刪後仍可由 Git 歷史查閱；未受 Git 追蹤者須玩家特別確認。）

### 類別 A：試算表時代殘留（確認淘汰即刪除）
- [x] `docs/02_spreadsheet_architecture_and_formulas.md`（舊試算表公式手冊）➔ **Phase 0 已直接刪除**。
- [x] `docs/README.md`、`docs/03_recipe_ingestion_sop_and_case_studies.md` 內的 `.xlsx` / `A~G 欄` / `N 欄公式` / `Row 16+` 殘留文字 ➔ **Phase 0 已全面清除**。
- [x] `src/data/calculatorDb.json`（5,220 行 / 115 KB 的舊 Excel 匯出工序死帳本）與 `dataService.ts` / `vite.config.ts` / `githubSync.ts` / `types` 內相關讀寫殘留 ➔ **Phase 6B 已徹底刪除並全面切換至單一統一配方樹引擎（42/42 數位雙生通過）**。

### 類別 B：重構搬移後被取代的舊程式碼與過時文件／腳本
- [x] `docs/HANDOFF_D_GROUP.md`（已完工階段交接檔）➔ **Phase 0 已直接刪除**。
- [x] `src/services/solver.ts`、`src/components/Common/RecipeSearchSelect.tsx`、以及搬遷入 `src/core/sandbox/` 後的舊路徑檔案（`services/dishBlueprint*.ts`、`services/digitalTwinAudit.ts`、`components/Sandbox/sandboxPhysics.ts` 等）➔ **Phase 1 已搬移驗證後直接刪除**。
- [x] `scripts/github_push.py`（過時 Python 推送腳本，寫死 13 個檔案且繞過檢查）➔ **已獲玩家確認於 Phase 0 直接刪除**。

### 類別 C：未使用的重複圖片與廢棄地塊圖示（Git 追蹤中）
- [x] `public/assets/snacktorio_bg.jpg`、`public/assets/snacktorio_screenshot1.jpg`（與 `bg_scene_1.jpg`、`bg_scene_2.jpg` 完全重複，約 607 KB）➔ **已獲玩家確認於 Phase 0 刪除**。
- [x] `public/icons/` 中 14 張未被 `itemIcons.json` 與任何程式碼引用的舊圖示（10 張 `*植株.png` ＋ `煤炭(礦石方塊).png`、`豆肉蔻(礦石方塊).png`、`香豆蔻(香料方塊).png`、`鹽(礦石方塊).png`）➔ **已獲玩家確認於 Phase 0 刪除**。

### 類別 D：本機未受 Git 追蹤的暫存目錄（⚠ 刪除後無法從 Git 還原，已獲玩家同意永久清除）
- [x] `scratch/`（內含早期切圖 Python 腳本 `extract_and_clean_icons.py`、`clean_icons.py`、`debug_lasagna.ts` 與 `sample_icons/` 樣本圖）➔ **已獲玩家同意於 Phase 0 永久清除**。
- [x] `.venv/`（Python 虛擬環境）與根目錄 `__pycache__/`（舊除錯編譯快取）➔ **已獲玩家同意於 Phase 0 永久清除**。
