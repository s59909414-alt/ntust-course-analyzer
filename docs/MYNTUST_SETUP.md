# myNTUST GPA Provider

系統使用 myNTUST 公開且不需登入的唯讀 API：

```text
GET https://myntust.com/api/grades/{course_no}/{semester}
```

`course_no` 使用 NTUST Excel 匯入後保留的完整課號；學期採民國年加第 1 或第 2 學期，例如 `1142`。HTTP `204` 與 `404` 會視為正常的無歷史資料，不會記為同步失敗。

```dotenv
MYNTUST_BASE_URL=https://myntust.com
MYNTUST_GRADE_ENDPOINT=/api/grades/{course_no}/{semester}
MYNTUST_REQUEST_INTERVAL=1.0
MYNTUST_TIMEOUT=15
MYNTUST_MAX_RETRIES=3
MYNTUST_MIN_SEMESTER=1081
MYNTUST_SERVER_SYNC_ENABLED=false
```

先預覽請求數量：

```bash
python scripts/sync_myntust.py --semester 1151 --dry-run
```

只同步單一課號的限定學期範圍：

```bash
python scripts/sync_myntust.py --course-code ECG003301 --min-semester 1141 --max-semester 1142
```

同步固定為單一序列請求，會依 `MYNTUST_REQUEST_INTERVAL` 節流；逾時、429 與 5xx 依設定重試並遵守 `Retry-After`。401 或 403 會立即終止，不會嘗試 Cookie、登入或繞過存取限制。已存在的 `source + course_code + semester` 預設跳過，只有明確傳入 `--force` 才會重新抓取並更新。

目前 server-side provider 需要 myNTUST 官方支援的 credentials，因此 `/admin` 預設不提供直接 API 同步主流程；只有正式取得支援方式後才設定 `MYNTUST_SERVER_SYNC_ENABLED=true`。日常更新請使用 [NTUST GPA Collector](../extension/README.md) 匯出的 sanitized JSON。

Admin 可透過 `GET /api/admin/grades/collector-queue?semester=1151` 下載只包含該學期 NTUST unique course codes 的 Full Auto Queue。Extension 只以單一可見 Chrome 分頁正常導覽課程頁，GPA 仍由既有 passive fetch/XHR observer 收集，不會主動呼叫 GPA API。
