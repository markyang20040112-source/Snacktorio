# Snacktorio 產線規劃與資料庫維護系統知識庫

歡迎查閱《Snacktorio》產線規劃與平衡計算系統文檔庫。本知識庫採用兩層精實的 Markdown 地圖架構，讓開發者與 AI 代理人能先讀總地圖，再按需查閱對應專冊，確保所有邏輯皆以 `src/data/*.json` 為單一事實來源。

---

## 知識庫架構與模組導航

```text
根目錄（第 0 層總地圖）
├── AGENTS.md                  # AI 唯一行為憲法、疑問必問鐵律與任務路由表
├── GEMINI.md                  # 專案角色定位與遊戲物理速查
└── PROJECT_STATUS.md          # 現況摘要、有效規則與近期決策

docs/（第 1 層領域與架構專冊）
├── README.md                                  # 知識庫總覽（本文件）
├── 00_ARCHITECTURE_MAP.md                     # 四層程式碼地圖、單向依賴規則與修改路徑
├── 01_production_logic_and_physics.md         # 產線物理機制與平衡推導規範
├── 02_data_schema_and_pipeline.md             # JSON 資料庫欄位規格、推導規則與資料流
├── 03_recipe_ingestion_sop_and_case_studies.md# 食譜登錄 SOP 與實戰範本
├── 04_production_health_and_diagnostics.md    # 數位雙生檢查、品質閘門與排錯手冊
├── OVERHAUL_PLAN.md                           # 全專案整改進度追蹤與待玩家核實清單
└── CHANGELOG.md                               # 開發決策歷史紀錄
```

### 各文件核心職責與查閱時機

| 文件 | 核心內容與職責 | 查閱使用情境 |
|---|---|---|
| [00_ARCHITECTURE_MAP.md](00_ARCHITECTURE_MAP.md) | 詳解 `data ➔ core ➔ services ➔ components` 四層積木與單向依賴鐵律。 | 動到 `src/` 程式碼結構或跨模組呼叫前。 |
| [01_production_logic_and_physics.md](01_production_logic_and_physics.md) | 定義傳送帶物流、連續流體、雙階泵機階梯、虛空閉環、電網 2:1:1、生化隔離與自動廚師機極限。 | 推導設備台數、調整物理常數、排查管網混流或生化警告時。 |
| [02_data_schema_and_pipeline.md](02_data_schema_and_pipeline.md) | 詳解 `src/data/*.json` 欄位型別、物品分類資料推導（`src/core/catalog.ts`）與計算資料流。 | 修改資料庫結構、工作台表單或新增分類規則時。 |
| [03_recipe_ingestion_sop_and_case_studies.md](03_recipe_ingestion_sop_and_case_studies.md) | 規範 Zero-Surprise 前置確認、JSON／工作台食譜登錄步驟與 `npm run check` 校驗標準。 | 收到新食譜截圖／文字準備寫入 `src/data/*.json` 前。 |
| [04_production_health_and_diagnostics.md](04_production_health_and_diagnostics.md) | 規範數位雙生雙關卡檢查、故障代碼字典，以及 `npm run check` / `vitest` / 快照比對排錯指南。 | 體檢失敗、回歸指紋變動或排查物理對帳落差時。 |
| [OVERHAUL_PLAN.md](OVERHAUL_PLAN.md) | 跨階段整改清單與預先盤點之「待玩家核實遊戲物理清單」。 | 進行專案架構重構與階段驗收時。 |
| [CHANGELOG.md](CHANGELOG.md) | 完整開發歷史決策紀錄（最新在上）。 | 追溯某項規則或演算法演進原因時。 |

---

## AI 5 大防禦性禁忌紅線

1. **嚴禁未經確認逕行寫入核心資料庫 (Zero-Surprise Breach)**：任何對 `src/data/*.json` 的寫入、修改或覆寫，必先提出變更明細與影響，獲得使用者明確授權後方可執行。
2. **疑問必問、嚴禁臆測遊戲物理 (Ask-Before-Code)**：遇到同名替代配方、發酵／腐壞鏈來源、專線拆分規則或特殊產率等疑問，一律停下向玩家核實，嚴禁猜測寫入程式。
3. **嚴禁寫死物品清單 (Data-Driven Only)**：前端計算機、並聯規劃、沙盒與工作台一律由 `src/data/*.json` 動態驅動，物品分類統一走 `src/core/catalog.ts`。
4. **嚴禁循環小數截斷近似 (No Truncated Decimals)**：除不盡之產率基準應以精準分數或高精度浮點處理，避免無條件進位誤差。
5. **嚴禁管網混流與不同流率合流**：不同流率需求與不同液體嚴禁併入同一共用管線，必須落實 1:1 獨立專線直供。
