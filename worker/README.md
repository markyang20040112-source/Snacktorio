# Snacktorio 社群免登入中繼站（Cloudflare Worker）部署指南

這支約 250 行的無伺服器中繼函數，讓**沒有 GitHub 帳號的一般玩家**也能直接在網站內送出：
- 🐛 Bug／優化建議／點子 ➔ 自動在 GitHub 建立規範化 Issue
- 📊 資料工作台新增／修改 ➔ 自動觸發 GitHub Actions 驗證並自動合併（或建立審核 PR）
- 🤝 協作者申請 ➔ 私密寄送 Email 至您的信箱（收件信箱全程不暴露於前端）

全部使用免費額度（Cloudflare Workers 每日 10 萬次、免綁信用卡）。

---

## 步驟 1：建立最小權限 GitHub Fine-grained PAT（約 1 分鐘）
1. 前往 [GitHub Fine-grained Tokens](https://github.com/settings/personal-access-tokens/new)。
2. **Repository access** 選擇 `Only select repositories` ➔ 勾選 `Snacktorio`。
3. **Permissions ➔ Repository permissions**：
   - `Actions`：設為 **Read and write**（用於觸發自動資料更新工作流）
   - `Issues`：設為 **Read and write**（用於建立公開問題回報 Issue）
   - ⚠️ **`Contents` 保持 No access**（Worker 沒有權限直接改程式碼！）
4. 產生並複製這把 Token 備用。

---

## 步驟 2：準備免費寄信服務（擇一即可，約 1 分鐘）
- **方案 A：Resend（推薦，每月免費 3,000 封）**
  - 註冊 [Resend](https://resend.com/) 並建立一把 API Key（`RESEND_API_KEY`）。
  - 注意：Resend 測試發件人 `onboarding@resend.dev` 僅可寄給您在 Resend 帳號註冊時驗證的那個信箱（`MAINTAINER_EMAIL` 填該信箱即可免網域直接收信）。
- **方案 B：Web3Forms（最簡免設發件網域）**
  - 前往 [Web3Forms](https://web3forms.com/) 輸入您的收件信箱，即可免費取得 `WEB3FORMS_ACCESS_KEY`。

---

## 步驟 3：安裝並部署至 Cloudflare Workers（約 2 分鐘）
```bash
cd worker
npm install
npx wrangler login
npx wrangler deploy
```

部署成功後會顯示一串 `https://snacktorio-community-relay.<你的帳號>.workers.dev` 網址。接着依序寫入機密環境變數：

```bash
npx wrangler secret put GITHUB_TOKEN
npx wrangler secret put MAINTAINER_EMAIL
# 依步驟 2 二擇一執行：
npx wrangler secret put RESEND_API_KEY
# 或 npx wrangler secret put WEB3FORMS_ACCESS_KEY
```

*(選填防機器人驗證)* 若要在 Cloudflare 建立免費 **Turnstile** Widget：
- Secret Key 執行 `npx wrangler secret put TURNSTILE_SECRET_KEY`
- Site Key 記下供步驟 4 填入 GitHub Variables。

---

## 步驟 4：通知前端網站連線中繼站（約 1 分鐘）
1. 打開 GitHub 倉庫 `Settings` ➔ `Secrets and variables` ➔ `Actions` ➔ 切到 **`Variables`** 分頁。
2. 點 `New repository variable`：
   - Name：`VITE_COMMUNITY_RELAY_URL`
   - Value：填入步驟 3 取得的 Worker 網址（例：`https://snacktorio-community-relay.xxx.workers.dev`，結尾不加斜線）
3. （若有啟用 Turnstile）再新增 Variable `VITE_TURNSTILE_SITE_KEY`。
4. 重新執行一次 GitHub Actions 的 `Deploy to GitHub Pages`（或隨意 push 一次）即可生效！
