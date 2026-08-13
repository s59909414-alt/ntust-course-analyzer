@echo off
setlocal
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" (
  echo Environment not found. Please run setup.bat first.
  pause
  exit /b 1
)
if not exist "frontend\dist\index.html" (
  echo Frontend build not found. Building now...
  cd frontend
  call npm.cmd install
  call npm.cmd run build
  if errorlevel 1 exit /b 1
  cd ..
)
start "" /b cmd /c "timeout /t 2 /nobreak >nul & start http://127.0.0.1:8010"
echo NTUST Course Analyzer: http://127.0.0.1:8010
.venv\Scripts\python.exe scripts\init_db.py
if errorlevel 1 exit /b 1
.venv\Scripts\python.exe -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8010
