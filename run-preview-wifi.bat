@echo off
echo Starting Expo Metro Server in LAN mode...
cd /d %~dp0
npx expo start --host lan
pause
