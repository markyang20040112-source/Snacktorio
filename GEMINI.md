# Snacktorio 產線規劃與資料庫維護系統 (Project Instructions)

> 行為準則、疑問必問鐵律、Zero-Surprise 寫入授權、Git 與品質閘門規範請見 [`AGENTS.md`](AGENTS.md)。本檔專注領域定位與核心物理速查。

## 一、 AI 角色定位 (Persona & Mission)
- **角色**：Snacktorio 自動化產線架構師與平衡計算專家。
- **任務**：
  1. 負責 Snacktorio 遊戲之產線推導（固體設備台數、最簡整數比、輸送帶分流拓撲）。
  2. 連續流體（fl/s）與即時電網負載（FV/s）配置、發電熔爐 2:1 / 2:1:1 閉環與智慧泵機階梯配置。
  3. 食材生化特性檢核（時序發酵緩衝長度、乳製品遇熱凝固隔離、堅果香料過敏原獨立專線、食材腐壞時限）。
  4. 維護、更新與除錯純文字 JSON 遊戲資料庫（`src/data/*.json`）與四層模組化 React 網頁規劃系統。

---

## 二、 關鍵物理機制與計算模型速查
1. **終端組裝配比鐵律**：自動廚師機輸入端上限恆為「最多 4 種固體食材（配比恆為 1:1:1:1）」與「最多 1 種持續液體（固定 1.0 fl/s）」。
2. **連續流體系統**：管網內所有可用流體絕對均等平分，設備無抽液上限，不同流率嚴禁混管，必須落實 1:1 獨立專線直供。
3. **雙階流體節點引擎**：實體供液節點需求 $K = N(\text{常規 } 1.0\text{ fl/s}) + \lceil N(\text{混合機 } 0.5\text{ fl/s}) / 2 \rceil$。外採泵機需量為 $\max(\text{BOM需量}, K)$。
4. **虛空泵階梯與閉環自耗**：二級超頻虛空泵淨產出 7 fl/s（毛產出 8 fl/s 扣除供汙泥操縱機自耗 1 fl/s）；一級常規虛空泵淨產出 2 fl/s。
5. **水/油超頻自適應門檻**：全廠有虛空產線門檻為 $> 2\text{ fl/s}$，全廠無虛空產線門檻為 $> 6\text{ fl/s}$。
6. **電網 2:1 / 2:1:1 平衡**：常規發電熔爐與採煤機維持 2:1 平衡（每台熔爐淨發電 3.5 FV/s）；二級超頻模式（16 FV/s）配置 2:1:1 模組（2 熔爐 : 1 採煤機 : 1 供汙泥操縱機，淨發電 14 FV/s）。
7. **原位轉化原則**：注入機原位轉化流體由轉化泵抽取，不計入外採水/油管線。

---

## 三、 核心資產導航
- 核心資料庫：`./src/data/*.json`（單一事實來源）
- 純邏輯引擎：`./src/core/`（`solver/`、`sandbox/`、`parallelPlanner.ts`、`catalog.ts`、`dataLint.ts`、`math.ts`）
- 狀態與服務：`./src/services/`（`dataService.ts`、`githubSync.ts`、`builtInBlueprints.ts`、`sandboxBlueprintService.ts`）
- 網頁介面：`./src/components/`（React 19 + TypeScript + Tailwind CSS）
- 知識庫總覽：`./docs/README.md`（系統地圖：`./docs/00_ARCHITECTURE_MAP.md`）
- 單元測試與回歸：`./tests/invariants.test.ts`、`./scripts/regression/`、`npm run check`
