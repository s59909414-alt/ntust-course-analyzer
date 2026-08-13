# NTUST Course Analyzer

NTUST Course Analyzer 是公開 Web Application。一般使用者直接透過網站搜尋、篩選並比較台科、台大、師大的當學期課程；不需要下載程式、執行 bat 或上傳 Excel。

正式架構：React → FastAPI REST API → PostgreSQL。myNTUST 與文章搜尋 Provider 只能由 Backend 存取。開發環境仍可使用 SQLite。

## 功能

- 最新學期首頁、學期切換、搜尋、來源學校／修別／GPA 篩選、排序與分頁
- Course Identity 與 Course Offering 分離；identity 包含來源學校、正規化課名及教師集合
- weighted GPA、近期 GPA、可信度、穩定度、推薦分數與學期 percentile
- 課程詳細資料、GPA 趨勢、成績分布、歷年表格及同課其他教師比較
- Dcard 校板依台科／台大／師大切換；文章結果以學校、課程 identity、teacher key 快取
- 隱藏的 `/admin`：登入、Semester Excel import、myNTUST sync、SyncJob 進度及錯誤
- Admin 使用 signed HttpOnly cookie、production Secure、SameSite=Strict、CSRF token 與 Origin 檢查
- Alembic migrations、PostgreSQL driver、multi-stage Docker build、production health checks

## Local Development

Windows 可使用：

1. 雙擊 `setup.bat`，建立 `.venv`、安裝 dependencies、執行 migrations 並 build frontend。
2. 雙擊 `start.bat`，開啟 `http://127.0.0.1:8010`。

這兩個 bat 只是開發工具，不是一般使用者的產品流程。

也可以手動執行：

```powershell
python -m venv .venv
.venv\Scripts\python.exe -m pip install -r requirements.txt
.venv\Scripts\python.exe scripts\init_db.py
cd frontend
npm.cmd ci
npm.cmd run build
cd ..
.venv\Scripts\python.exe -m uvicorn backend.app.main:app --port 8010
```

開發預設使用 `DATABASE_URL=sqlite:///./data/app.db`。只有 development CORS 允許 `localhost:5173` 與 `127.0.0.1:5173`；production 前後端同網域，不使用 wildcard CORS。

### Local Collector Inbox（僅限開發環境）

本機開發不必登入 `/admin` 即可匯入 Collector JSON。將 Extension 匯出的 sanitized JSON 放進：

```text
data/collector_inbox/
```

啟動 FastAPI 後，watcher 會在啟動時掃描一次，之後預設每 5 秒掃描。寫入完成且通過既有 Collector 安全驗證的檔案會匯入資料庫並移至 `data/collector_processed/`；格式錯誤、含 credential、HAR 或 cURL 資料的檔案會移至 `data/collector_failed/`。處理報告位於 `data/import_reports/`。相同內容的檔案會標記為 `Already imported`，不會再次寫入資料庫。

```dotenv
ENVIRONMENT=development
LOCAL_COLLECTOR_INBOX_ENABLED=true
LOCAL_COLLECTOR_INBOX_INTERVAL=5
```

也可不等待 watcher，立即處理 inbox：

```powershell
.venv\Scripts\python.exe scripts\import_collector_inbox.py
```

System Status 只在 development 顯示 inbox 的相對路徑與 pending／processed／failed 數量。即使 production 誤設 `LOCAL_COLLECTOR_INBOX_ENABLED=true`，watcher 也不會啟動。

本機可直接從 development database 產生與 Admin 下載功能相同 schema 的 Full Auto Queue，不需要登入 `/admin`：

```powershell
.venv\Scripts\python.exe scripts\generate_collector_queue.py --semester 115-1
# 也接受 canonical 格式
.venv\Scripts\python.exe scripts\generate_collector_queue.py --semester 1151
```

Queue 會輸出至 `data/collector_queues/ntust-collector-queue-1151.json`。CLI 與受保護的 `GET /api/admin/grades/collector-queue` 共用同一個 Queue generation service；既有 HTTP Admin authentication 不受影響。

## Production Deployment

正式部署使用外部 PostgreSQL：

```dotenv
ENVIRONMENT=production
DATABASE_URL=postgresql+psycopg://USER:PASSWORD@HOST:5432/DATABASE
PORT=8000
ADMIN_PASSWORD_HASH=pbkdf2_sha256$...
ADMIN_SESSION_SECRET=<random secret>
LOCAL_COLLECTOR_INBOX_ENABLED=false
```

Docker image 會先 build React，再安裝 Backend，複製 `frontend/dist`，啟動時先執行 `alembic upgrade head`，最後依 `$PORT` 啟動 FastAPI：

```bash
docker build -t ntust-course-analyzer .
docker run --rm -p 8000:8000 --env-file .env ntust-course-analyzer
```

全新 Render + Neon 的逐步部署與 SQLite 搬移流程請見 [docs/RENDER_DEPLOYMENT.md](docs/RENDER_DEPLOYMENT.md)；一般環境說明另見 [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)。Windows EXE 已不是部署目標。

## Admin Operations

產生密碼雜湊：

```powershell
.venv\Scripts\python.exe scripts\hash_admin_password.py
```

把結果與獨立的 `ADMIN_SESSION_SECRET` 放到 `.env` 或 production secret manager。不要提交 plaintext password、token、cookie 或 `.env`。

登入 `/admin` 後可：

- 上傳新學期 `.xlsx`；檔案只在解析時暫存，完成後立即移除
- 使用 replace 重建同學期 Course Offering，不刪除 GPA 或其他學期
- 啟動 myNTUST GPA background sync
- 輪詢 SyncJob 進度並查看錯誤

CLI maintenance tool 仍保留：

```powershell
.venv\Scripts\python.exe scripts\import_semester.py --file "115-1.xlsx" --semester "115-1"
.venv\Scripts\python.exe scripts\import_semester.py --file "115-1.xlsx" --semester "115-1" --replace
.venv\Scripts\python.exe scripts\import_grades.py --file "grades.csv"
.venv\Scripts\python.exe scripts\migrate_sqlite_to_postgres.py --source data/app.db --target-env DATABASE_URL
```

## myNTUST

主要 GPA 更新方式是同 repo 的 Chrome Extension「NTUST GPA Collector」：管理者可手動瀏覽，或從 `/admin` 下載指定學期的 NTUST-only Queue，再由 Extension 以單一可見工作分頁依序導覽。GPA 仍只由 passive fetch/XHR observer 收集；完成後下載 sanitized JSON，再由 `/admin` 匯入。安裝、Full Auto 與安全限制請見 [extension/README.md](extension/README.md)。

production／遠端部署仍使用受保護的 `POST /api/admin/grades/import/myntust-browser`（Admin session + CSRF）上傳 Collector JSON；Local Collector Inbox 是本機 development 維護工具，不會取代或放寬該 HTTP 權限。

既有 server-side provider 與 CLI 保留，但 myNTUST 目前拒絕未具官方支援 credentials 的 server request，因此 Admin 預設停用直接 API 同步：

```powershell
.venv\Scripts\python.exe scripts\sync_myntust.py --semester 1151 --dry-run
.venv\Scripts\python.exe scripts\sync_myntust.py --course-code ECG003301 --min-semester 1141 --max-semester 1142
```

CLI 請求固定為單一序列並具備節流及重試；401/403 會立即停止。完整設定請見 [docs/MYNTUST_SETUP.md](docs/MYNTUST_SETUP.md)。不要提供 Cookie、Bearer token、`cf_clearance` 或密碼。

## Tests

```powershell
.venv\Scripts\python.exe -m pytest
cd extension
npm.cmd test
npm.cmd run build
cd frontend
npm.cmd run build
```

Public API 全部 read-only。修改資料的 API 位於 `/api/admin/*` 或受相同 Admin session + CSRF 保護；一般導覽不顯示管理入口。
