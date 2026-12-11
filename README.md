# 一鍋三饗 旗艦店｜各項表單（PDF 中心）

集中管理門市各項 PDF 表單的專屬入口頁，支援 **網頁直接上傳 PDF 至 Google 雲端硬碟**、**一鍵掃描雲端資料夾匯入**、**線上預覽／列印／下載**，以及 **管理密碼鎖（9003）**。

- **線上網頁**：https://junjwj.github.io/yiguosanxiang-forms/
- **返回餐廳小工具首頁**：https://junjwj.github.io/yiguosanxiang-tools/
- **PDF 存放雲端資料夾**：https://drive.google.com/drive/folders/1klulj-C8av-B_COhS-OZhdgLyimEa3xz
- **Google 試算表清單**：https://docs.google.com/spreadsheets/d/14-AhtcmycTur9z-hlPx0beZA46SB0nEFl4q9uzpDyhQ/edit

## 啟用雲端即時同步與 PDF 上傳步驟

1. 開啟對應的 Google 試算表，點選上方選單「**擴充功能**」→「**Apps Script**」。
2. 將 [gas-backend.gs](./gas-backend.gs) 全部程式碼貼上並儲存（`Ctrl+S`）。
3. 點右上角「**部署**」→「**新增部署作業**」→ 類型選擇「**網頁應用程式**」。
4. 執行身分選擇「**我**」，誰可以存取選擇「**所有人**」→ 點「**部署**」並完成授權。
5. 複製產生的 `/exec` 網址，寫入 `index.html` 的 `DEFAULT_GAS_URL` 並推送更新（或在網頁「**雲端設定**」貼上）。
