# Render + Neon 正式部署指南

本指南只用於建立「全新的 GitHub repository、全新的 Render Web Service、全新的 Neon PostgreSQL」。不要選擇、複製或修改任何既有 Render Service。

正式架構為 React 靜態檔案由 FastAPI 提供，資料庫使用 Neon PostgreSQL。development 仍使用本機 SQLite。Docker container 啟動時會先執行 `alembic upgrade head`，再以 `0.0.0.0:$PORT` 啟動 Uvicorn。

## A. 建立新的 GitHub repo

1. 在 GitHub 建立一個全新的空 repository，不要從既有 Render 專案匯入。
2. 確認準備提交的內容不包含 `.env`、`data/app.db`、Collector JSON、cookie、token、HAR、`node_modules` 或 `.venv`。
3. 在本機目前專案設定新的 remote，檢查後再自行 commit 與 push。本專案準備程序不會代替你 push。
4. 可用下列命令再次檢查：

   ```powershell
   git status
   git check-ignore .env data/app.db
   ```

## B. 建立 Neon PostgreSQL

1. 登入 Neon Console。
2. 選擇 **New Project**，建立全新的 project、branch、database 與 role。
3. 選擇離 Render 使用者較近的 region。
4. 不要沿用其他產品的 database 或 branch。

## C. 取得 DATABASE_URL

1. 在新 Neon Project 點擊 **Connect**。
2. 選擇新建立的 branch、database 與 role。
3. 複製 **Direct connection**（hostname 不含 `-pooler`）字串。Alembic 等 schema migration 工具應使用 direct connection。
4. Neon 字串通常如下，且應保留 `sslmode=require` 等 Neon 提供的安全參數：

   ```text
   postgresql://USER:PASSWORD@HOST/DATABASE?sslmode=require&channel_binding=require
   ```

5. 應用程式同時接受 `postgresql://...` 與 `postgresql+psycopg://...`；前者會自動轉成 psycopg driver。不要把完整 URL 寫入任何 repo 檔案。

PowerShell 當次視窗設定方式：

```powershell
$env:DATABASE_URL = 'postgresql://USER:PASSWORD@HOST/DATABASE?sslmode=require&channel_binding=require'
```

## D. 本機執行 Alembic

確認 `$env:DATABASE_URL` 指向全新的 Neon direct connection，再執行：

```powershell
.venv\Scripts\python.exe -m alembic upgrade head
.venv\Scripts\python.exe -m alembic current
```

預期 current revision 為 `20260812_0003 (head)`。這一步會在空 PostgreSQL 完整建立 schema，但不會加入 SQLite 資料。

## E. 把 SQLite 現有資料 migrate 到 Neon

保持相同的 Neon direct `DATABASE_URL`，執行：

```powershell
.venv\Scripts\python.exe scripts\migrate_sqlite_to_postgres.py --source data/app.db --target-env DATABASE_URL
```

工具會搬移：

- `semesters`
- `import_batches`
- `instructors`
- `course_identities`
- `course_offerings`
- `offering_instructor`
- `grade_records`
- `articles`
- `sync_jobs`

推薦分數、GPA 統計等是依上述資料即時計算，沒有獨立 statistics table。工具按 foreign-key 順序寫入，保留 ID，並重設 PostgreSQL sequences。整個 target 寫入使用單一 transaction；失敗會 rollback，原本 `data/app.db` 永遠不會被修改或刪除。

若任何 application table 已有資料，工具預設拒絕執行。只有在你確認這個「新 Neon database」內的既有 application rows 可以全部取代時，才使用：

```powershell
.venv\Scripts\python.exe scripts\migrate_sqlite_to_postgres.py --source data/app.db --target-env DATABASE_URL --force
```

`--force` 會刪除 target 的 application rows 後重匯；它不會刪除 schema，也不會修改 SQLite。

## F. 驗證資料

成功時 CLI 會逐 table 顯示 `SQLite rows` 與 `PostgreSQL rows`。所有主要 table 筆數必須相同，否則工具以失敗結束並 rollback。

再執行以下 smoke check：

```powershell
.venv\Scripts\python.exe -c "from backend.app.db.session import engine; from sqlalchemy import text; c=engine.connect(); print(c.execute(text('select count(*) from course_offerings')).scalar()); print(c.execute(text('select count(*) from grade_records')).scalar()); c.close()"
```

記下 course offerings 與 grade records 筆數，稍後與正式網站比對。驗證完成後可關閉此 PowerShell 或執行 `Remove-Item Env:DATABASE_URL`，避免把正式連線誤用於本機開發。

## G. Render → New Web Service

1. 登入 Render Dashboard。
2. 點擊 **New +** → **Web Service**。
3. 不要開啟或修改既有 Service。

## H. 選新的 GitHub repo

1. 連接 GitHub 時只選步驟 A 建立的新 repository。
2. 選擇要部署的 branch。
3. 確認畫面顯示的新 repo URL，而不是任何舊專案。

## I. 選 Docker

1. Runtime／Language 選擇 **Docker**。
2. Dockerfile Path 使用 repo root 的 `./Dockerfile`。
3. 不需要填寫自訂 Build Command 或 Start Command；Dockerfile 已包含兩階段 React build 與 production 啟動命令。
4. 選擇需要的 instance type（可先使用 Render 提供的 Free 選項）。
5. Health Check Path 設為 `/api/health/database`，讓部署同時驗證 app 與 database connectivity。

## J. 設定 Environment Variables

在新 Render Service 的 Environment 加入：

```dotenv
ENVIRONMENT=production
DATABASE_URL=<Neon direct connection string>
ADMIN_PASSWORD_HASH=<由本機 hash_admin_password.py 產生>
ADMIN_SESSION_SECRET=<獨立的高熵 random secret>
LOCAL_COLLECTOR_INBOX_ENABLED=false
ARTICLE_SEARCH_PROVIDER=
ARTICLE_SEARCH_API_KEY=
MYNTUST_SERVER_SYNC_ENABLED=false
```

產生 Admin password hash：

```powershell
.venv\Scripts\python.exe scripts\hash_admin_password.py
```

`ADMIN_SESSION_SECRET` 必須和登入密碼不同，且不能留空。將兩者只貼到 Render Environment，不要寫入 `.env.example` 或 GitHub。

Render 會提供 `$PORT`；不要在 production 固定為本機的 8010。Dockerfile 會監聽 `0.0.0.0:${PORT}`。8010 只由 Windows `start.bat` 使用。

## K. Deploy

1. 再次確認這是新的 Service、新 repo、新 Neon database。
2. 點擊 **Create Web Service**／**Deploy**。
3. 查看 build log：應先完成 `npm run build`，再安裝 Python dependencies。
4. 查看 runtime log：應看到 `alembic upgrade head` 成功，接著 Uvicorn 啟動。
5. 不要在 Render 掛載或啟用 Local Collector Inbox。production 的資料維護只走受保護的 `/admin`。

## L. 驗證 /api/health

開啟：

```text
https://<NEW-SERVICE>.onrender.com/api/health
```

預期 HTTP 200，且 JSON 的 `status` 為 `ok`。

## M. 驗證 /api/health/database

開啟：

```text
https://<NEW-SERVICE>.onrender.com/api/health/database
```

預期 HTTP 200 與 `{"status":"ok"}`。若失敗，先檢查 Render 的 `DATABASE_URL` 是否為正確的新 Neon direct URL，以及 URL 是否保留 SSL 參數。

## N. 驗證首頁與 course detail

1. 開啟 Render Service 首頁。
2. 確認學期清單、115-1 Course Offering、GPA 統計可讀取。
3. 搜尋一門已知課程並開啟 course detail。
4. 確認歷年 GPA、教師與成績分布和本機資料一致。

## O. 驗證 /admin

1. 開啟 `https://<NEW-SERVICE>.onrender.com/admin`。
2. 使用設定 `ADMIN_PASSWORD_HASH` 時對應的密碼登入。
3. 確認 Semester Excel upload 與 Collector JSON upload 仍存在。
4. 可用小型且不含 credential 的 sanitized Collector JSON 驗證匯入；不要上傳 HAR、Cookie、Bearer token 或 Copy as cURL。
5. production 不使用 `data/collector_inbox`；所有正式資料更新都由受保護的 Admin session + CSRF 流程完成。

## 官方參考

- [Render Web Services](https://render.com/docs/web-services)
- [Render Docker](https://render.com/docs/docker)
- [Render Health Checks](https://render.com/docs/health-checks)
- [Render Environment Variables](https://render.com/docs/configure-environment-variables)
- [Neon Connection Pooling 與 migration 連線注意事項](https://neon.com/docs/connect/connection-pooling)
- [Neon 使用 psql／取得 connection string](https://neon.com/docs/connect/query-with-psql-editor)
