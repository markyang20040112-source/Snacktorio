# Snacktorio 核心資料庫 Schema 與計算資料流 (Data Schema & Pipeline)

> 本文件定義 `src/data/*.json` 各純文字資料庫的欄位結構、型別約定、資料驅動推導規則與計算引擎資料流。

---

## 一、 核心資料庫檔案總覽 (`src/data/`)

| 檔案 | 內容 | 主鍵／識別方式 | 備註 |
|---|---|---|---|
| `machines.json` | 機器設備（20 筆） | `name` | 耗電 (`power`)、妖精數 (`goblins`) 與流體規格之單一事實來源 |
| `items.json` | 食材與物品（165 筆，含 `糊糊`） | `name` | 記載來源 (`source`)、腐壞變質 (`isPerishable`, `spoilTime`, `spoilProduct`) 與結構化屬性 (`attributes: string[]`) |
| `intermediateRecipes.json` | 中間加工配方（66 筆） | `(name, variant / inputs)` | 允許同名替代做法（加註 `variant` 標籤，如「義大利麵團」`蜘蛛蛋版`／`蛇蛋版`） |
| `recipes.json` | 終端料理食譜（42 筆） | `name` | 自動廚師機終端出餐配方（最多 4 固體 1:1:1:1 ＋ 1 持續液體 ＋ 選填 `sourceOverrides`） |
| `itemIcons.json` | 圖標檔名對照（151 筆） | 物品／機台名 | **鐵律**：嚴禁收錄僅作為終端菜餚的料理名稱 |
| `calculatorDb.json` *(過渡期)* | 歷史展開工序表（412 筆）與流體需量（251 筆） | `dish` | 目前僅作為 Phase 6B 逐欄核對之過渡基準，待新統一引擎驗收完成後移除 |
| `sandboxBlueprints.json` | 使用者自訂／修改之沙盒專案 | `id` | 官方料理藍圖已改於執行期由 `builtInBlueprints.ts` 自動生成，不存於此 |

---

## 二、 各表欄位結構與寫入規範

### 1. `machines.json` (`Machine`)
- `category` (`string`)：設備分類（如「必備機器」、「收割機器」、「加工機器」）。
- `name` (`string`)：設備唯一名稱。
- `goblins` (`number`)：每台所需小妖精數量。
- `power` (`number`)：每台運轉耗電量（FV/s；發電熔爐自身記為 `0`）。
- `fluidType` (`string | null`) / `fluidRate` (`number`) / `baseRate` (`string | null`) / `notes` (`string | null`)：空值一律以 `null` 表示。
- **結構化效率數值（可於網頁工作台直接修改並即時重算）**：
  - `outputRate?` (`number | null`)：基礎產率（個/秒或 fl/秒，例如收割機/採掘機 `0.2`、常規泵機 `2`）。
  - `overclockOutputRate?` (`number | null`)：超頻產率（泵機 `8` fl/s）。
  - `powerOutput?` / `overclockPowerOutput?` (`number | null`)：發電熔爐常規 (`4` FV/s)／超頻 (`16` FV/s) 發電量。
  - `fuelRate?` / `overclockFuelRate?` (`number | null`)：發電燃料或超頻汙泥消耗率（/s）。
- `icon?` (`string`)：選填自訂 base64 PNG 圖示。

### 2. `items.json` (`Item`)
- `island` (`string`)：所屬島嶼（如「斯科瓦拉」）。
- `name` (`string`)：物品唯一名稱。
- `source` (`string | null`)：取得來源（如 `收割機`、`採掘機`、`物質操縱機`、加工設備或熟成來源；無則 `null`）。
- `isPerishable` (`boolean`)：是否會隨時間腐壞或發酵熟成。
- `spoilTime` (`number | null`)：變質所需秒數；不會變質者填 `null`。
- `spoilProduct` (`string | null`)：變質後產物名稱；無則填 `null`。
- `attributes` (`string[]`)：生化特性標籤陣列（如 `["熾熱", "氣味刺鼻"]`、`["遇熱凝固"]`；無屬性為 `[]`）。
- `notes` (`string | null`)：說明備註；無則 `null`。
- `isFluid?` (`boolean`)：選填，僅在無食譜引用但需強制視為流體時標記。

### 3. `intermediateRecipes.json` (`IntermediateRecipe`) & `recipes.json` (`Recipe`)
- `name` (`string`)：產物／料理名稱（中間配方產物必須同時存在於 `items.json`）。
- `variant?` (`string | null`)：同名替代做法標籤（僅 `IntermediateRecipe` 選填，如 `蜘蛛蛋版`／`蛇蛋版`）。
- `machine` (`string`)：使用機台名稱（必須存在於 `machines.json`）。
- `fluidType` (`string | null`) 與 `fluidRate` (`number`)：所需持續液體種類（無則 `null` 與 `0`）。
- `inputs` (`{ name: string; count: number }[]`)：純淨固體原料輸入陣列（最多 4 項；嚴禁含 `{ "name": "無", "count": 0 }` 假列）。
- `cycleTime` (`number`) 與 `outputCount` (`number`)：單次加工秒數與產出個數／流體單位（基準速率 `= outputCount / cycleTime`）。
- `island?` (`string`)：終端料理所屬島嶼（`Recipe` 必填）。
- `sourceOverrides?` (`Record<string, string>`)：終端料理選填指定中間配方或雙來源熟成鍵（如指定 `義大利麵團` 或 `酸奶油` 來源）。
- `notes?` (`string | null`)：製程備註（無則 `null`；「中和熾熱」標記用於資料驅動識別中和配餐）。

---

## 三、 純資料驅動分類推導規則 (`src/core/catalog.ts`)

程式嚴禁自行寫死物品名單，全系統統一呼叫 `src/core/catalog.ts`：
1. **流體集合 (`buildFluidNameSet`)**：`ENV_FLUIDS` (`水`、`油`、`虛空`) ＋ 所有被 `recipes` 或 `intermediateRecipes` 引用為 `fluidType` 的物品。
2. **原料來源機台 (`rawSourceMachine`)**：依 `item.source` 判斷為 `物質操縱機` / `採掘機`，其餘一律歸類 `收割機`。
3. **可發酵緩衝物品 (`perishableItems`)**：篩選 `item.isPerishable && item.spoilProduct`。
4. **中和配餐食譜 (`findRemedyRecipe`)**：由 `recipes` 篩選備註同時含 `'中和'` 與 `'熾熱'` 者（目前對應【胃復慘】）。

---

## 四、 計算資料流總覽

```text
src/data/*.json
  │
  ▼ (dataService 載入 + dataLint 檢核)
src/core/solver/index.ts (calculateSingleDish)
  ├─ 1. 取得工序表 (目前優先讀 calculatorDb.processes，缺項走 recipeTree.ts BFS)
  ├─ 2. 依 parseFractionOrNumber 計算精確需求台數與整數進位
  ├─ 3. topology.ts 推導上下游流向與分流配比
  ├─ 4. byproductMatching.ts 執行副產物折抵底料收割機
  ├─ 5. fluidBom.ts + plantInfrastructure.ts 統一結算泵機階梯與發電 2:1 / 2:1:1
  └─ 6. biochemicalRules.ts 依 items 屬性產出隔離警告
  │
  ├─► src/core/parallelPlanner.ts (多料理並聯去重與全廠基建合併)
  └─► src/core/sandbox/dishBlueprintGenerator.ts (投影為沙盒實體機台與管線拓撲)
```
