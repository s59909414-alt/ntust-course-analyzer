# NTUST GPA Collector

這是一個 Manifest V3 Chrome Extension，供 NTUST Course Analyzer 管理者本人使用。它只會被動複製 myNTUST 頁面本身已成功取得的 GPA response，並保存到 `chrome.storage.local`。

Full Auto Mode 只在管理者手動按下「開始自動收集」後，以一個正常、可見的 Chrome 工作分頁依序導覽 Queue 裡的課程頁。每一頁仍由 myNTUST 自己執行原有 request；Extension 絕不主動呼叫 `/api/grades`，也不會平行開頁、加入 headers、處理 fingerprint challenge 或繞過 access control。

## 建置與載入

```powershell
cd extension
npm install
npm run build
```

1. Chrome 開啟 `chrome://extensions`。
2. 開啟「開發人員模式」。
3. 選擇「載入未封裝項目」。
4. 選擇本專案的 `extension/dist`。
5. 正常登入 [myNTUST](https://myntust.com)。

## Full Auto Collect

1. 到 NTUST Course Analyzer `/admin`。
2. 在「GPA Collector Queue」選擇學期。
3. 確認 Course Offerings、NTUST Offerings、Unique NTUST Codes 數量。
4. 按「下載 Collector Queue」。
5. 點 Chrome 工具列的 NTUST GPA Collector，匯入 Queue JSON。
6. 初次建議使用預設 `Full History Refresh`。
7. 保持「完成後自動下載 JSON」勾選。
8. 按「開始自動收集」。

Extension 只使用一個 dedicated working tab，固定 concurrency 1。預設每門課至少等待頁面 settle 5 秒、最後一筆 GPA response idle 3 秒；完全沒有 GPA 時最多等待 30 秒，之後標記 `no_data`。每門完成後冷卻 3 秒才導覽下一門。

按「暫停」不會中斷頁面目前的 request，而是在目前課程完成後停止下一次 navigation。「停止」會立即停止 Queue runner，但已保存 GPA 與 Queue 進度都不會刪除。

如果 Chrome 關閉或 Extension reload，Queue 仍會保留，但狀態會改為 `PAUSED`，必須由管理者手動按「繼續收集」。

### Queue 模式

- `Full History Refresh`：每個 Queue 課號都正常開啟一次，預設模式。
- `New Courses Only`：只有完全沒有任何既有 GPA record 的課號會開啟；其他項目標記 `skipped`。

兩種模式都不會猜測缺少哪些學期，也不會主動呼叫 GPA API。

### 人工介入

- 偵測到登入頁：狀態改為 `NEEDS_LOGIN`。請在可見工作分頁正常登入，再按「繼續收集」。
- 偵測到 Cloudflare／human verification：狀態改為 `NEEDS_VERIFICATION`。請自行完成網站要求的人工驗證，再按「繼續收集」。
- 頁面自己的 GPA request 回傳 401／403：立即暫停，不會自動狂重試。
- navigation／錯誤頁：最多重試一次，再標記 `failed` 並繼續下一門。

Extension 不會自動填帳密、解 CAPTCHA、點擊 challenge、生成 fingerprint proof 或修改 `x-automation-detected`。

## 手動與自動匯出

Queue 完成後，預設自動下載：

```text
ntust-gpa-export-{semester}-YYYYMMDD-HHmmss.json
```

也可以隨時從 popup 或完整進度頁手動匯出。匯出只包含 sanitized GPA records；完成匯出不會刪除本機資料。最後仍由管理者手動到 Course Analyzer `/admin` 上傳一次 JSON，Extension 不會保存 Admin 密碼或 session，也不會自動上傳。

## 三門課 Smoke Test

第一次請勿直接跑完整學期。可使用：

```text
extension/examples/three-course-queue.json
```

該 Queue 包含 `ECG003301`、`ADG026301`、`ADG027301`。匯入後按一次「開始自動收集」，觀察同一工作分頁依序完成三門，最後進入 `COMPLETED` 並自動下載 JSON。

## 安全限制

禁止上傳或保存：

- HAR 或 Chrome Network export
- Copy as cURL
- Cookie 或 `Set-Cookie`
- Authorization／Bearer Token
- refresh token、session、XSRF／CSRF token
- `cf_clearance`
- browser fingerprint、proof、nonce

Extension 沒有 `cookies`、`debugger`、`webRequestBlocking` 或 `<all_urls>` 權限，沒有 telemetry、analytics、Sentry、remote logging、headless browser、hidden iframe 或 offscreen crawler。

## 除錯順序

1. MAIN world content script 是否在 `document_start` 載入。
2. myNTUST 頁面使用 `fetch` 或 `XMLHttpRequest`。
3. response URL 是否符合 `/api/grades/{course_no}/{semester}`。
4. isolated bridge 是否收到並通過 schema 驗證。
5. 工作分頁是否停在登入、Challenge 或錯誤頁。

不要把除錯方式改成 direct GPA request、Playwright、Selenium、Puppeteer、background crawler 或 anti-detection 技術。

## 測試

```powershell
npm test
npm run build
```

Chrome 載入未封裝項目的資料夾仍是：`extension/dist`。
