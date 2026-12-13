**繁體中文** · [English](README.en.md)

<p align="left">
  <a href="https://markyang20040112-source.github.io/Snacktorio/">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="assets/banner-dark.svg" />
      <img src="assets/banner-light.svg" alt="《異食工廠》自動化產線規劃網站" width="100%" />
    </picture>
  </a>
</p>

<p align="left">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/pipeline-badges-dark.svg" />
    <img src="assets/pipeline-badges-light.svg" alt="使用步驟：選料理與目標產量、自動算出機台液體與電力、自由沙盒連線試跑、一鍵體檢或分享新資料" />
  </picture>
</p>

> 選好料理與目標產量，一鍵算出機台、液體與電力配置，並在瀏覽器自由沙盒裡即時驗證整座《異食工廠》。

**[▶ 立即開啟《異食工廠》產線規劃網站](https://markyang20040112-source.github.io/Snacktorio/)**（免註冊、免安裝，打開瀏覽器即可使用）

[實戰畫面](#showcase) · [主要功能](#features) · [玩家共編與回饋](#contribute) · [本機開啟與手冊](#more)

---

<a id="showcase"></a>
## 實戰畫面一覽

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="assets/showcase/01-sandbox-closeup.png" alt="自由沙盒模擬" width="100%" />
      <br />
      <strong>自由沙盒模擬</strong>：一鍵展開產線，清晰圓角連線與即時負載狀態一目了然。
    </td>
    <td width="50%" valign="top">
      <img src="assets/showcase/02-parallel-planner.png" alt="產線平衡計算機" width="100%" />
      <br />
      <strong>產線與多料理並聯計算</strong>：同時規劃多道料理，自動合併共用機台與水電配置。
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="assets/showcase/03-health-audit.png" alt="一鍵產線體檢" width="100%" />
      <br />
      <strong>一鍵產線體檢</strong>：自動核對機台、液體、供電與接線狀態，快速排除卡料與漏接。
    </td>
    <td width="50%" valign="top">
      <img src="assets/showcase/04-workbench-community.png" alt="資料工作台與玩家共編" width="100%" />
      <br />
      <strong>資料工作台與共編入口</strong>：隨時瀏覽或修改資料，透過頂部三入口回饋或提交更新。
    </td>
  </tr>
</table>

---

<a id="features"></a>
## 網站能幫你解決什麼問題？

* **自由沙盒模擬**：在畫布上自由擺放與連線機台、支援復原與重做，也能直接從左側規劃面板一鍵生成整道或多道料理的產線實測。
* **產線計算與多料理並聯**：選好料理與每分鐘目標產量，立刻算出所需機台台數、液體專線與電力模組；支援切換不同做法來源、展開各料理明細，並自動提醒食材隔離注意事項。
* **一鍵產線體檢**：不必靠肉眼一條條找瓶頸，點一下體檢即可自動確認是否出現卡料、缺液、供電不足或漏接機台。
* **初次造訪互動新手導覽**：第一次進入網站會有聚光燈教學一步步帶你認識各區塊，之後也能隨時從頁首或頁尾按鈕重播。

---

<a id="contribute"></a>
## 免登入也能一起完善網站資料

前往 **[線上網站](https://markyang20040112-source.github.io/Snacktorio/)** 右上角，提供三個無須登入帳號即可使用的社群入口：

1. **問題回報**：遇到計算誤差、畫面異常或有優化想法，可直接填寫表單送出（支援附上截圖或影片連結）。
2. **資料更新**：遊戲改版出現新料理或數值微調時，直接在「資料工作台」調整並驗算，確認無誤後即可一鍵送出更新提案，通過自動檢查就會更新給所有玩家。
3. **協作者申請**：歡迎熟練玩家透過站內表單申請加入長期維護團隊。

---

<a id="more"></a>
<details>
<summary>想在自己電腦開啟，或查閱完整遊戲規則與維護手冊？</summary>

### 本機啟動方式

```bash
git clone https://github.com/markyang20040112-source/Snacktorio.git
cd Snacktorio
npm install
npm run dev
```

### 延伸參考手冊

* [產線物理機制與平衡推導規範](docs/01_production_logic_and_physics.md)
* [食譜登錄作業指南與範本](docs/03_recipe_ingestion_sop_and_case_studies.md)
* [產線閉環檢查與健康診斷手冊](docs/04_production_health_and_diagnostics.md)
* [系統架構地圖](docs/00_ARCHITECTURE_MAP.md)

</details>

---

[《異食工廠》Steam 官方商店頁](https://store.steampowered.com/app/1902940/Snacktorio/) · [MIT License](LICENSE)
