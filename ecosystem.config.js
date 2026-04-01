module.exports = {
    apps: [{
        name: "rag-api",
        script: "python",
        args: ["-u", "fastapi_server.py"],
        cwd: "c:\\Users\\rames\\Desktop\\rag\\agentic-rag-for-dummies-main",
        env: {
            PYTHONPATH: "c:\\Users\\rames\\Desktop\\rag\\agentic-rag-for-dummies-main;c:\\Users\\rames\\Desktop\\rag\\agentic-rag-for-dummies-main\\project",
            PYTHONUNBUFFERED: "1"
        },
        autorestart: true,
        min_uptime: "60s",
        restart_delay: 10000,
        listen_timeout: 120000,
        kill_timeout: 5000
    }]
}
