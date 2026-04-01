@echo off
setlocal
cd /d "c:\Users\rames\Desktop\rag\agentic-rag-for-dummies-main"

:: Set up PYTHONPATH so imports work
set PYTHONPATH=c:\Users\rames\Desktop\rag\agentic-rag-for-dummies-main;c:\Users\rames\Desktop\rag\agentic-rag-for-dummies-main\project
set PYTHONUNBUFFERED=1

:loop
echo [%time%] Starting FastAPI server...

:: Clean up stale Qdrant lock if any (fail-safe)
if exist "project\qdrant_db\.lock" (
    echo [%time%] Removing stale Qdrant lock...
    del /f /q "project\qdrant_db\.lock" >nul 2>&1
)

:: Run the server
python -u fastapi_server.py

echo [%time%] Server exited with error code %errorlevel%.
echo [%time%] Restarting in 10 seconds...
timeout /t 10 /nobreak >nul
goto loop
