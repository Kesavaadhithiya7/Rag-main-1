import os
import subprocess
import time
import sys
from pathlib import Path

# Paths
base_dir = r"C:\Users\rames\Desktop\rag\agentic-rag-for-dummies-main"
project_dir = os.path.join(base_dir, "project")
qdrant_db_path = os.path.join(project_dir, "qdrant_db")
lock_file = os.path.join(qdrant_db_path, ".lock")

# Environment
env = os.environ.copy()
env["PYTHONPATH"] = f"{base_dir};{project_dir}"
env["PYTHONUNBUFFERED"] = "1"

os.chdir(base_dir)

while True:
    print(f"\n[{time.ctime()}] --- STARTING RAG API ---")
    
    # 1. Force Clean Qdrant Lock if it exists
    if os.path.exists(lock_file):
        print(f"[{time.ctime()}] Found stale Qdrant lock. Cleaning up...")
        try:
            os.remove(lock_file)
        except Exception as e:
            print(f"[{time.ctime()}] Failed to remove lock: {e}. Another process might be holding it.")
    
    try:
        # 2. Start the FastAPI Server
        # Using sys.executable to ensure we use the same Python that's running this script
        process = subprocess.Popen(
            [sys.executable, "-u", "fastapi_server.py"],
            env=env,
            stdout=sys.stdout,
            stderr=sys.stderr,
            bufsize=1,
            universal_newlines=True
        )
        print(f"[{time.ctime()}] Server process started (PID: {process.pid})")
        
        # 3. Wait for process to exit (or stay running)
        process.wait()
        print(f"[{time.ctime()}] Server exited with code {process.returncode}")
        
    except Exception as e:
        print(f"[{time.ctime()}] Critical error starting server: {e}")
    
    print(f"[{time.ctime()}] Restarting in 10 seconds...")
    time.sleep(10)
