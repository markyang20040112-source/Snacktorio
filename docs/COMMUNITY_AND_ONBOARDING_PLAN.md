# 《異食工廠》Snacktorio 社群回饋、資料自動更新與新手引導系統實作計畫

> 本計畫書為專案開發藍圖，待維護者檢視並明確核准後，再依照分層清冊與品質閘門規範開始施工。

---

## 一、功能目標與整體架構

為純靜態託管於 GitHub Pages 的《異食工廠》(Snacktorio) 網站，建立一套**對沒有 GitHub 帳號的一般玩家也完全友善**的三通道互動與資料貢獻系統，並加入初次造訪者的互動式導覽與受密碼保護的維護者入口：

1. **一般用戶資料更新（高自動化模式）**：整合進現有「資料工作台 (`DataManager`)」與「資料更新」導引視圖，自動比對本機與官方資料庫差異並提供一鍵提交；符合安全邊界（純新增／修改、單次 1–10 筆、0 刪除、0 新上傳圖示、零 `dataLint` 錯誤與疑似錯字）即由 GitHub Actions **自動合併至 `main` 並重新部署上線**；其餘情形則自動建立 `needs-review` PR 供維護者審核。
2. **問題回報（GitHub Issue 規範通道）**：提供「Bug 缺陷回報 / 優化建議 / 想法點子」三類結構化表單，強制套用內容規範與字數門檻，三類皆支援選填截圖與操作影片外部連結（建議 Google Drive 共享連結或直接前往 GitHub 網頁版上傳），並附連結直接查看公開 GitHub Issues 進度；倉庫同步建立 `.github/ISSUE_TEMPLATE/` 並關閉空白 Issue。
3. **協作者申請（私密 Email 獨立通道）**：獨立申請表單，要求填寫聯絡方式、GitHub 帳號、協助方向、自我介紹與強制勾選三項協作切結條款；透過 Cloudflare Worker 呼叫免費郵件服務（Resend 或 Web3Forms）直寄維護者信箱，**收件信箱僅存於 Worker 環境變數，絕不暴露於前端原始碼**。
4. **「神祕後門」（原 GitHub 同步收納與密碼保護）**：移除頂部導覽列的「GitHub 同步」，將其改名為「神祕後門」低調置於網站頁尾右下角；點擊後須通過警語提示與密碼 **`Snacktorio`** 驗證，方可進入 PAT 同步頁面。
5. **初次使用者網站介紹引導（`OnboardingTour`）**：首次進入網站時自動啟動（支援隨時從頁首／頁尾重播），透過零依賴聚光燈遮罩分 5 步介紹各核心功能。

```mermaid
flowchart LR
  User["一般玩家（免 GitHub 帳號）"]
  subgraph Web["GitHub Pages 前端 SPA"]
    Tour["OnboardingTour\n首次造訪 5 步聚光燈導覽"]
    DM["資料工作台\n差異偵測 + DataProposalModal"]
    CH["頂部群組大框\n[問題回報] [資料更新] [協作者申請]"]
    Gate["頁尾右下角：神祕後門\n警語 + 密碼 Snacktorio ➔ SyncSettings"]
  end
  subgraph CF["Cloudflare Worker（免費中繼）"]
    W["CORS 白名單 / Honeypot / 速率限制\n選用 Turnstile / 後端二次規範檢核\n最小權限 Token（無 Contents:Write）"]
  end
  subgraph GH["GitHub 倉庫與自動化"]
    ISS["GitHub Issues\n(bug / enhancement / idea)"]
    ACT["Actions: community-data-update.yml\n套用 Patch + npm run check"]
    MAIN["main 分支 + deploy.yml\n自動合併並部署上線"]
    PR["needs-review PR\n（刪除 / >10筆 / 附新圖 / 檢核異常）"]
  end
  MAIL["維護者 Email 信箱\n（Resend / Web3Forms）"]

  User --> Tour
  User --> DM & CH
  User -.->|"僅維護者／授權協作者"| Gate
  DM -->|"POST /api/data-proposal"| W
  CH -->|"POST /api/issue"| W
  CH -->|"POST /api/collaborator"| W
  W -->|"workflow_dispatch (Actions:Write)"| ACT
  W -->|"Issues API (Issues:Write)"| ISS
  W -->|"Email API (隱私保護)"| MAIL
  ACT -->|"🟢 符合高自動化安全條件"| MAIN
  ACT -->|"🟡 觸發人工審核邊界"| PR
```

---

## 二、介面與互動設計定案

### 1. 頂部導覽群組（同一個大框，各自一個小框）
- **移除原本獨立的 `GitHub 同步` 分頁**，保留左側三個核心功能頁籤：`★ 自由沙盒`、`產線計算機`、`資料工作台`。
- 右側新增一個**外層群組大框**，內部並排放置三個各自獨立的小框按鈕：
  - `[ 問題回報 ]`：開啟 `CommunityHub` 的「問題回報」分頁（頂部附帶「前往 GitHub Issues 查看已知問題與進度 ↗」外部連結卡片，減少重複回報）。
  - `[ 資料更新 ]`：開啟 `CommunityHub` 的「資料更新」分頁（顯示目前本機未提交草稿筆數、高自動化收錄／轉人工審核規則說明，並提供一鍵跳轉「資料工作台」或直接開啟 `DataProposalModal` 提交按鈕）。
  - `[ 協作者申請 ]`：開啟 `CommunityHub` 的「協作者申請」分頁（Email 獨立通道表單）。
- 進入 `CommunityHub` 頁面後，上方亦維持一致的三小框分區切換外觀，讓一般玩家一眼看懂功能定位。

### 2. 頁尾右下角「神祕後門」（密碼保護）
- **低調入口**：將原「GitHub 同步」改名為 **`🔒 神祕後門`**，放置於網站 Footer 右下角角落（與版本號／公開 GitHub 倉庫連結並列但視覺低調）。
- **門禁關卡 (`SecretDoorGate`)**：點擊後進入 `sync` 視圖，未解鎖前不顯示任何 PAT 表單，而是顯示：
  - 醒目警示框：**「⚠️ 此為維護者與已授權協作者專用區，若您不是協作者或作者請離開。」**
  - 兩顆快速離開導引按鈕：「前往資料工作台（免帳號提交資料更新）」、「前往申請成為協作者」。
  - 密碼輸入框：驗證密碼 **`Snacktorio`**（前端不直接明文對照外，亦透過 `src/core/dataHash.ts` 的 `hashString64` 進行雜湊比對驗證）。
  - **解鎖狀態生命週期**：驗證成功後僅寫入 `sessionStorage`（關閉瀏覽器分頁即自動重鎖），解鎖後才渲染原本的 `SyncSettings`（並保留頁面頂部「維護者／協作者專用區」提示與一鍵鎖定按鈕）。

### 3. 初次使用者網站介紹引導（`OnboardingTour`）
- **技術方案**：採用零外部套件依賴、符合《異食工廠》工業霓虹暗色風格的 React + Tailwind 互動式聚光燈導覽元件。
- **觸發時機與衝突避讓**：
  - 首次造訪網站且 `localStorage` 鍵 `snacktorio_onboarding_completed_v1` 不存在時自動啟動。
  - 若畫面上同時出現 `DataConflictModal`（資料庫版本衝突視窗），自動延後顯示，直到衝突排除後再出現，避免雙彈窗重疊。
  - 於頁尾（或頁首輔助列）常駐 **`❓ 新手導覽`** 按鈕，方便任何使用者隨時重播介紹。
- **5 步精華導覽腳本**（以 `data-tour-id` 錨點定位）：
  1. **Step 1｜歡迎來到《異食工廠》產線規劃系統**：簡述本站四大核心價值（純遊戲資料驅動、高精度分數與連分數運算、免費開源無須帳號）。
  2. **Step 2｜★ 自由沙盒 (`data-tour-id="nav-sandbox"`)**：介紹無限畫布拖曳連線、欠壓週期稀釋模擬、即時電網與流體儀表板，以及一鍵生成整廠藍圖與數位雙生體檢。
  3. **Step 3｜產線計算機 (`data-tour-id="nav-calculator"`)**：介紹單／多料理並聯平衡推導、最簡整數比、智能泵機階梯與 2:1:1 發電熔爐閉環配置。
  4. **Step 4｜資料工作台 (`data-tour-id="nav-data"`)**：介紹如何檢視與編修食材、機器與配方；說明本機修改可即時在沙盒與計算機驗算，並可一鍵提交回官方資料庫。
  5. **Step 5｜問題回報・資料更新・協作者申請 (`data-tour-id="nav-community-group"`)**：高亮整個三小框導覽群組，說明發現 Bug、提出優化點子、貢獻遊戲數據與申請加入協作團隊的入口。
- **互動與響應式保護**：
  - 支援「上一步 / 下一步 / 略過導覽 / `Esc` 關閉」與步驟進度點。
  - 透過 `getBoundingClientRect()` 與視窗監聽（`resize` / `scroll`）動態定位聚光燈框與說明氣泡；在窄螢幕或目標元素不在可視範圍內時，自動平滑捲動或降級為優雅置中卡片，確保不跑版、不裁切。

---

## 三、三通道內容規範與高自動化安全規則

### 1. 資料更新通道（高自動化模式）
- **操作入口**：
  - 主編輯與驗算流程直接整合於現有 **`DataManager`（資料工作台）**：只要偵測到本機草稿與隨包官方資料（`dataService.getBundledDataset()`）存在差異，工作台頂部立即顯示差異橫幅（`+新增 / ~修改 / -刪除` 與「🚀 提交至官方資料庫」按鈕），點擊即開啟 `DataProposalModal`。
  - 頂部三小框的 **`[ 資料更新 ]`** 提供清楚的自動收錄規則說明、當前差異預覽與一鍵跳轉工作台／直接開啟提交彈窗。
- **差異提取 (`buildDataProposalPatch`)**：
  - `machines`、`items`、`recipes` 以 `name` 比對新增／修改／刪除。
  - `intermediateRecipes` 支援同名替代做法，以複合鍵（`name + variant + machine + inputs`）精確比對，不誤覆蓋雙版本中間配方。
  - 自動抽離實體中 `data:image/...` 自訂上傳圖片至 `customIcons`（嚴格排除終端料理 `recipes`，遵守《圖片簡化原則》），保留既有 `/icons/...` 路徑。
- **高自動化分流決策 (`evaluateProposalPolicy`)**：

| 分流結果 | 觸發條件 | 後續動作 |
|---|---|---|
| 🟢 **`auto-merge`**（自動合併並部署上線） | 1. 異動總筆數 **1–10 筆**<br>2. **0 筆刪除**<br>3. **0 張自訂新上傳圖片**（引用既有圖庫不限）<br>4. 通過 `dataLint`（**0 新增錯誤**、**0 新增疑似只差一字錯字 `similarPairs`**）與 `npm run check` | `community-data-update.yml` 序列排隊直接 commit & push 至 `main`，並透過 `workflow_call` 觸發 `deploy.yml` 自動部署上線。 |
| 🟡 **`needs-review`**（自動建立 PR 待審核） | 符合下列任一項即轉人工審核（**不限異動筆數上限**）：<br>• 含 **任一筆刪除**（`deletedCount > 0`）<br>• 單次異動 **> 10 筆**（包含整島大更新等上百筆提案）<br>• 附帶 **自訂新上傳圖片**（由 Actions 驗證 PNG 魔數與 ≤ 32 KB 後存為 `public/icons/<名稱>.png` 並更新 `src/data/itemIcons.json`）<br>• `dataLint` 出現新警示／錯誤、疑似錯字或 `npm run check` 未通過 | 建立 `community-data/<tracking_id>` 分支並自動透過 `gh pr create` 開立 `needs-review` PR，詳列變更摘要與攔截原因供維護者一鍵檢視。<br>*(註：若因極大量內容或過多圖檔導致 Payload 超過 GitHub `workflow_dispatch` 單次傳輸技術上限 55 KB，系統不會阻擋貢獻，而會引導「一鍵匯出提案 JSON 檔附加於 PR / Issue，或分批送出」)* |
| 🔴 **`blocked`**（禁止送出） | 僅針對根本性無效或衝突資料：<br>• **0 筆實質異動**<br>• 名稱重複或空白名稱 | 前端與 Worker 雙重阻擋，明確列出衝突項目並停用送出鈕，待修正後即可提交。 |

- **三階段用戶提示與事前規範標示（讓一般玩家清楚知道會觸發哪種燈號與原因）**：
  1. **事前規範標示**：在頂部 `[ 資料更新 ]` 導引頁面（`DataContributionGuide`）與提交視窗（`DataProposalModal`）頂部，皆預先以 🟢 / 🟡 / 🔴 說明卡明確標示自動收錄與人工審核條件。
  2. **送出前即時燈號預告**：使用者在提交視窗點下確認送出前，系統即會即時運算並顯示當前提案所觸發的燈號與白話原因清單（例如「🟡 本次含 12 筆異動（超過 10 筆自動合併門檻），送出後將自動轉為審核 PR」或「🔴 偵測到名稱重複，請先修正後再送出」）。
  3. **送出後分流結果回饋**：
     - 觸發 🟢：`✅ 已送出並排入自動合併佇列（追蹤編號），約 1–2 分鐘通過品質檢查後即自動更新至官方網站`，並附 GitHub Actions 進度連結。
     - 觸發 🟡：`🟡 已送入人工審核佇列（追蹤編號），系統將自動建立 PR 並列出異動明細，待維護者確認後合併上線`，並附查看連結。

### 2. 問題回報通道（GitHub Issue 規範）
- **三類切換**：`🐛 Bug 缺陷回報`（標籤 `bug`）、`✨ 優化建議`（標籤 `enhancement`）、`💡 想法點子`（標籤 `idea`）。
- **公開查詢防重複**：表單頂部固定顯示「查看已知問題與開發進度（前往 GitHub Issues ↗）」連結，引導玩家先快速瀏覽避免重複開單。
- **結構化強制規範**（前端即時檢核 ＋ Worker 後端二次檢核 ＋ `.github/ISSUE_TEMPLATE/` 同步強制並關閉空白 Issue）：
  - **共同必填**：標題（6–80 字，攔截 `測試` / `bug` / `rt` 等過短敷衍詞）、發生模組（`自由沙盒` / `產線計算機` / `資料工作台` / `介面與其他`）。
  - **🐛 Bug 缺陷回報**：重現步驟（≥ 15 字）、預期結果（≥ 5 字）、實際結果（≥ 5 字）、選填是否自動附帶環境診斷資訊（系統平台、瀏覽器、視窗解析度、網站版本）。
  - **✨ 優化建議**：目前痛點（≥ 15 字）、具體建議改法（≥ 15 字）。
  - **💡 想法點子**：功能構想與使用情境（≥ 20 字）、期待程度（高／中／低）。
  - **📸 截圖與操作影片欄位（三類表單皆提供，選填）**：
    - 多行 URL 輸入欄（最多 5 筆，僅接受 `https://` 合法網址）。
    - 明確提示建議貼上 **Google Drive 共享連結**（提醒務必將權限設為「知道連結的任何人皆可檢視」）、YouTube 不公開／公開影片連結，或點擊「前往 GitHub 網頁版直接拖曳上傳圖片／短片」。

### 3. 協作者申請通道（私密 Email 獨立通道）
- **申請規範與強制檢核**：
  - 稱呼／暱稱（2–30 字）
  - **GitHub 帳號**（嚴格符合 GitHub username 正則格式）
  - **回覆 Email**（嚴格 Email 格式檢核）
  - **協助方向**（多選至少 1 項：`資料維護與遊戲數據實測`、`前端介面與互動優化`、`產線與沙盒物理演算法`、`測試與文件校對`）
  - **自我介紹與相關經驗**（≥ 30 字）
  - **想協助的具體項目與預計投入頻率**（≥ 15 字）
  - **三條協作守則切結全勾**：
    1. 願意遵守本倉庫品質閘門規範（`npm run check`、`tsc`、單檔行數與資料驅動原則，絕不跳過檢查）。
    2. 尊重純文字 `src/data/*.json` 單一事實來源與遊戲物理規則，不確定之數據先提問核實再修改。
    3. 僅將協作者權限用於良善維護與開發，不進行惡意覆寫或未經討論的破壞性更動。
- **寄送與隱私保護**：
  - 經由 Cloudflare Worker 呼叫免費郵件服務（自動偵測環境變數採用 **Resend** 或 **Web3Forms**）直寄 `MAINTAINER_EMAIL`，收件信箱全程保密。
  - 前端提供「📋 複製標準格式申請信」按鈕，作為留底與未部署 Worker 時的備援。

---

## 四、完整分層檔案變更清冊

> 嚴格遵守 `docs/00_ARCHITECTURE_MAP.md` 之四層單向依賴（`data ➔ core ➔ services ➔ components`）、單檔不超過 **800 行**上限、零硬編碼物品名稱、明確指定 `'zh-Hant'` 語系排序，且絕不擅自改寫 `src/data/*.json`。

### 1. 純邏輯與規範層（`src/core/`，零 React 依賴）
| 狀態 | 檔案路徑 | 核心職責 |
|---|---|---|
| `[NEW]` | `src/core/communitySchemas.ts` | Issue 三類規範驗證與 Markdown 格式化（含 Google Drive / 影片連結檢查）、協作者申請規範驗證與郵件內容格式化、密碼雜湊驗證輔助。 |
| `[NEW]` | `src/core/dataProposal.ts` | `buildDataProposalPatch`（4 表差異提取與自訂圖片抽離）、`evaluateProposalPolicy`（高自動化 `auto-merge` / `needs-review` / `blocked` 判定）、`applyDataProposalPatch`（合併至最新 `main` 基底）。 |

### 2. 服務層（`src/services/`）
| 狀態 | 檔案路徑 | 核心職責 |
|---|---|---|
| `[MODIFY]` | `src/services/dataService.ts` | 新增唯讀方法 `getBundledDataset()` 回傳隨包正規化後之官方預設資料，供即時差異比對。 |
| `[NEW]` | `src/services/communityRelay.ts` | 讀取 `VITE_COMMUNITY_RELAY_URL` / `VITE_TURNSTILE_SITE_KEY`，實作三通道 Worker POST 請求與未設定中繼時之優雅降級（GitHub 預填跳轉 / 複製申請信 / 匯出提案 JSON）。 |
| `[NEW]` | `src/services/onboardingStore.ts` | 管理新手導覽完成紀錄（`localStorage`）與神祕後門解鎖工作階段狀態（`sessionStorage`，密碼比對使用 `hashString64`）。 |

### 3. 前端介面層（`src/components/`）
| 狀態 | 檔案路徑 | 核心職責 |
|---|---|---|
| `[MODIFY]` | `src/components/Header.tsx` | 移除 `GitHub 同步`；新增右側群組大框內含 `[問題回報]`、`[資料更新]`、`[協作者申請]` 三小框；掛載 `data-tour-id` 導覽錨點。 |
| `[MODIFY]` | `src/App.tsx` | 擴充 `activeTab`（支援 `community-issue` / `community-data` / `community-collab` / `sync`）、`React.lazy` 載入 `CommunityHub`、Footer 右下角放置低調 **`神祕後門`** 與 **`新手導覽`** 按鈕、掛載 `OnboardingTour`（與 `DataConflictModal` 自動避讓）。 |
| `[NEW]` | `src/components/Onboarding/OnboardingTour.tsx` | 零依賴聚光燈 5 步互動導覽元件（動態座標追蹤、鍵盤 `Esc`/上下步、`localStorage` 記憶與響應式安全定位）。 |
| `[MODIFY]` | `src/components/DataManager/SyncSettings.tsx` | 加入 `SecretDoorGate` 密碼 **`Snacktorio`** 驗證關卡、醒目「非作者與協作者請離開」警語、返回資料工作台／申請協作者按鈕與一鍵鎖定功能。 |
| `[MODIFY]` | `src/components/DataManager/DataManager.tsx` | 自動比對本機與官方資料差異，有變更時顯示橫幅與「🚀 提交至官方資料庫」入口。 |
| `[NEW]` | `src/components/DataManager/DataProposalModal.tsx` | 顯示逐表變更摘要、自訂圖示預覽、即時政策判定卡片（🟢 自動合併 / 🟡 轉 PR / 🔴 阻斷）、提交者暱稱與變更說明、Turnstile 與送出追蹤結果。 |
| `[NEW]` | `src/components/Community/CommunityHub.tsx` | 社群中心主頁（維持與頂部一致的三小框子頁籤：`問題回報` / `資料更新` / `協作者申請`）。 |
| `[NEW]` | `src/components/Community/IssueFeedbackForm.tsx` | 三類問題回報表單、公開 GitHub Issues 連結卡片、截圖／影片 Google Drive 連結輸入與字數即時驗證。 |
| `[NEW]` | `src/components/Community/CollaboratorForm.tsx` | 協作者 Email 獨立申請表單、格式與切結檢核、隱私保護說明與複製留底功能。 |
| `[NEW]` | `src/components/Community/DataContributionGuide.tsx` | `[資料更新]` 小框分頁內容：本機草稿異動狀態偵測、高自動化合併 vs 人工審核規則表、快捷前往工作台或開啟提交彈窗。 |
| `[NEW]` | `src/components/Community/TurnstileWidget.tsx` | 零依賴 Cloudflare Turnstile 驗證元件（僅在設定 `VITE_TURNSTILE_SITE_KEY` 時自動載入顯示）。 |

### 4. Cloudflare Worker 中繼層（`worker/`，獨立目錄不進 Vite 前端打包）
| 狀態 | 檔案路徑 | 核心職責 |
|---|---|---|
| `[NEW]` | `worker/src/index.ts` | `/api/issue`、`/api/collaborator`、`/api/data-proposal`、`/api/health`；CORS 來源白名單、Honeypot 防呆、IP 頻率限制、選用 Turnstile 驗票、後端二次規範驗證、Resend/Web3Forms 郵件發送與最小權限 GitHub API 呼叫。 |
| `[NEW]` | `worker/wrangler.toml`、`worker/package.json` | Cloudflare Worker 部署設定與型別腳本。 |
| `[NEW]` | `worker/README.md` | 5 分鐘繁體中文部署教學與環境變數／PAT 權限設定指南。 |

### 5. GitHub 規範、自動化腳本與 CI/CD（`.github/` & `scripts/community/`）
| 狀態 | 檔案路徑 | 核心職責 |
|---|---|---|
| `[NEW]` | `.github/ISSUE_TEMPLATE/config.yml` | 關閉空白 Issue（`blank_issues_enabled: false`），提供網站資料更新與協作者申請導引連結。 |
| `[NEW]` | `.github/ISSUE_TEMPLATE/bug_report.yml` | 與前端對齊之 Bug 回報結構化 Issue 範本（含 Google Drive / 直接拖曳上傳說明）。 |
| `[NEW]` | `.github/ISSUE_TEMPLATE/feature_suggestion.yml` | 與前端對齊之優化建議結構化 Issue 範本。 |
| `[NEW]` | `.github/ISSUE_TEMPLATE/idea_proposal.yml` | 與前端對齊之想法點子結構化 Issue 範本。 |
| `[NEW]` | `scripts/community/applyDataProposal.ts` | 受 `tsconfig.scripts.json` 檢查之純 TS 腳本：解碼 payload、套用至最新 `main`、驗證 PNG 魔數與 ≤ 32 KB 寫入 `public/icons/*.png` 與 `itemIcons.json`（排除終端菜餚）、輸出 `decision` 與 PR 摘要。 |
| `[NEW]` | `.github/workflows/community-data-update.yml` | `workflow_dispatch` 序列化排隊 ➔ 套用變更 ➔ 跑 `npm run check` ➔ 🟢 符合高自動化條件直接 push `main` 並觸發 `deploy.yml`；🟡 否則自動建分支開 `needs-review` PR。 |
| `[MODIFY]` | `.github/workflows/deploy.yml` | 新增 `workflow_call` 支援（含 `ref` 參數）並於建置時注入 `VITE_COMMUNITY_RELAY_URL` / `VITE_TURNSTILE_SITE_KEY`；**完整保留 `run: npm run check` 與基準說明檢查**。 |

### 6. 測試與知識庫同步
| 狀態 | 檔案路徑 | 核心職責 |
|---|---|---|
| `[NEW]` | `tests/community.test.ts` | 涵蓋 Issue/協作者表單規範驗證、高自動化分流（1–10 筆 auto-merge、刪除 / >10 筆 / 自訂圖示 / lint 問題 / 疑似錯字轉 `needs-review`、重複阻斷、同名多做法中間配方比對、終端料理禁建圖示、密碼雜湊）。 |
| `[MODIFY]` | `docs/00_ARCHITECTURE_MAP.md`、`docs/CHANGELOG.md`、`PROJECT_STATUS.md` | 實作完成後同步記錄新模組地圖與決策摘要。 |

---

## 五、上線前一次性設定指南（約 5 分鐘）

程式碼開發完成後，只需依 `worker/README.md` 完成下列設定即可啟用完整免帳號直傳與寄信功能：
1. **建立最小權限 GitHub Fine-grained PAT**：僅授權 `markyang20040112-source/Snacktorio` 單一倉庫的 **`Issues: Read and write`** 與 **`Actions: Read and write`**（**不需要 `Contents: Write`**）。
2. **申請免費郵件服務**：註冊免費 **Resend**（或 **Web3Forms**）取得 API Key，並準備接收協作者申請的 `MAINTAINER_EMAIL`。
3. **部署 Cloudflare Worker**：於 `worker/` 目錄執行 `npx wrangler deploy`，並透過 `wrangler secret put` 寫入 `GITHUB_TOKEN`、`MAINTAINER_EMAIL`、`RESEND_API_KEY`（或 `WEB3FORMS_ACCESS_KEY`）及（選填）`TURNSTILE_SECRET_KEY`。
4. **設定 GitHub Actions 公開變數**：於倉庫 `Settings ➔ Secrets and variables ➔ Actions ➔ Variables` 新增 `VITE_COMMUNITY_RELAY_URL`（填入剛部署好的 Worker 網址；若有啟用 Turnstile 再新增 `VITE_TURNSTILE_SITE_KEY`）。
5. **未設定前之運作保證**：在填入上述變數前，網站所有介面依然可完整操作，會清楚提示「尚未連線至中繼站，已自動切換備援模式」，並提供一鍵跳轉預填 GitHub Issue、複製標準格式申請信與匯出提案 JSON。

---

## 六、驗證計畫（Verification Plan）

### 自動化驗證
1. **單元測試與品質閘門**：執行 `npm run check`，確認以下項目全數通過：
   - `tsc --noEmit` 與 `tsconfig.scripts.json`（含 `scripts/community/applyDataProposal.ts`）零型別錯誤。
   - `tests/invariants.test.ts` 與 `tests/community.test.ts` 全數通過。
   - `scripts/check/index.ts`：單檔皆 ≤ 800 行、零新增硬編碼物品名稱、`deploy.yml` 閘門保護規則通過、solver 1,008 + sandbox 378 黃金指紋 **0 變更**。
2. **生產建置驗證**：執行 `npm run build`，確認 `CommunityHub` 成功拆包且無建置錯誤或警告。

### 實機手動驗證（`npm run dev`）
1. **初次使用者引導**：清除 `localStorage` 中 `snacktorio_onboarding_completed_v1` 後重整頁面，確認自動啟動 5 步聚光燈導覽，逐一高亮沙盒、計算機、資料工作台與頂部三小框群組；關閉後點擊「新手導覽」按鈕確認可隨時重播。
2. **頂部三小框群組與三通道**：確認原 `GitHub 同步` 已從頂部移除，改為一個大框內含 `[問題回報]`、`[資料更新]`、`[協作者申請]` 三個小框；驗證 Issue 表單字數與 Google Drive 連結提示、公開 Issues 連結，以及協作者申請切結全勾與複製功能。
3. **神祕後門**：點擊頁尾右下角 `🔒 神祕後門`，確認顯示「非作者與協作者請離開」警語，輸入錯誤密碼被擋下、輸入 **`Snacktorio`** 後成功顯示原 PAT 同步介面，且重新開啟分頁會自動恢復鎖定。
4. **資料工作台差異偵測與分流判定**：在工作台新增 1 筆測試食材，確認頂部出現差異橫幅與 🟢 自動合併判定；再測試刪除或上傳自訂圖片，確認即時切換為 🟡 轉人工審核 PR 並清楚列出原因。
