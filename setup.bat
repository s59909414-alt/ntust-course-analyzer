@echo off
setlocal
cd /d "%~dp0"
where py >nul 2>nul
if %errorlevel%==0 (
  py -3 -m venv .venv
) else (
  python -m venv .venv
)
if errorlevel 1 goto :error
call .venv\Scripts\activate.bat
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
if errorlevel 1 goto :error
cd frontend
call npm.cmd install
if errorlevel 1 goto :error
call npm.cmd run build
if errorlevel 1 goto :error
cd ..
python scripts\init_db.py
if errorlevel 1 goto :error
echo.
echo Setup complete. Run start.bat to launch NTUST Course Analyzer.
pause
exit /b 0
:error
echo Setup failed. See the messages above.
pause
exit /b 1

