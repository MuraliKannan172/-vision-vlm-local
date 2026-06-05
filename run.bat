@echo off
title Sketch VLM - Local

echo.
echo   Stopping any existing server on port 3000...
for /f "tokens=5" %%a in ('netstat -ano ^| findstr ":3000.*LISTENING"') do (
    taskkill /PID %%a /F >nul 2>&1
)
timeout /t 1 /nobreak >nul

echo   Starting Sketch VLM server...
echo   Make sure Ollama is running (ollama serve)
echo.
echo   Open http://localhost:3000 in your browser
echo.

node server.js

pause
