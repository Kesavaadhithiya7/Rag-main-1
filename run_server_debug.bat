@echo off
set PYTHONPATH=c:\Users\rames\Desktop\rag\agentic-rag-for-dummies-main;c:\Users\rames\Desktop\rag\agentic-rag-for-dummies-main\project
cd /d c:\Users\rames\Desktop\rag\agentic-rag-for-dummies-main
python -u fastapi_server.py > ..\server_debug.log 2>&1
