# Production Deployment

正式架構為同網域的 React + FastAPI Web Application，FastAPI 提供 `/api/*` 與 React `dist`，資料儲存在外部 PostgreSQL。myNTUST 與文章搜尋服務只由 Backend 存取。

## 必要環境變數

```dotenv
ENVIRONMENT=production
DATABASE_URL=postgresql+psycopg://USER:PASSWORD@HOST:5432/DATABASE
PORT=8000
ADMIN_PASSWORD_HASH=pbkdf2_sha256$...
ADMIN_SESSION_SECRET=<至少 32 bytes 的隨機字串>
MYNTUST_BASE_URL=https://myntust.com
MYNTUST_GRADE_ENDPOINT=/api/grades/{course_no}/{semester}
MYNTUST_REQUEST_INTERVAL=1.0
MYNTUST_TIMEOUT=15
MYNTUST_MAX_RETRIES=3
MYNTUST_MIN_SEMESTER=1081
MYNTUST_SERVER_SYNC_ENABLED=false
LOCAL_COLLECTOR_INBOX_ENABLED=false
ARTICLE_SEARCH_PROVIDER=
ARTICLE_SEARCH_API_KEY=
ARTICLE_CACHE_TTL=604800
```

產生 Admin 密碼雜湊：

```bash
python scripts/hash_admin_password.py
```

把輸出放入 deployment secret manager 的 `ADMIN_PASSWORD_HASH`，不要提交 `.env`。`ADMIN_SESSION_SECRET` 可用平台的 secret generator 或 `python -c "import secrets; print(secrets.token_urlsafe(48))"` 產生。

## Docker

```bash
docker build -t ntust-course-analyzer .
docker run --rm -p 8000:8000 --env-file .env ntust-course-analyzer
```

Container 啟動時會先執行 `alembic upgrade head`，成功後才啟動 Uvicorn。部署平台需提供持久的外部 PostgreSQL；不要把 container 內的 SQLite 當 production database。

Health checks：`/api/health` 與 `/api/health/database`。兩者不會輸出連線字串或 secrets。

## Admin operations

公開網站導覽不會顯示管理入口。管理者直接前往 `/admin`，登入後可上傳 Semester Excel 或啟動 myNTUST GPA sync。Session 使用 signed HttpOnly cookie；production cookie 為 Secure、SameSite=Strict，所有修改操作另驗證 CSRF token 與 Origin。

上傳的 Excel 只寫入系統 temporary directory，解析完成或失敗後立即移除。長時間 GPA 同步會建立 `SyncJob`，管理頁輪詢 `/api/admin/jobs/{id}` 顯示進度與錯誤。

若 deployment 有多個 web replicas，第一版應先限制為單一 application replica，以免 in-process background task 在 rolling deployment 中斷。未來流量需要多 replicas 時，再把 SyncJob executor 換成平台 background worker；資料模型與 Admin API 不需重寫。
