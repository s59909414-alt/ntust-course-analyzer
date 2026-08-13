# Legacy / Optional：Windows EXE 封裝

此文件只保留作為歷史參考。Windows EXE 已不是產品部署目標；`setup.bat` 與 `start.bat` 也只供本機開發。

正式產品是一個公開 Web Application，使用 Docker 建置 React 與 FastAPI，透過 `DATABASE_URL` 連線外部 PostgreSQL。主要部署流程請見 [DEPLOYMENT.md](DEPLOYMENT.md)。若未來另有離線環境需求，才重新評估 PyInstaller，且不得影響 Web 架構。
