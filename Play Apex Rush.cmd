@echo off
cd /d "%~dp0"
node -e "fetch('http://127.0.0.1:5180/',{signal:AbortSignal.timeout(1200)}).then(r=>r.text()).then(t=>process.exit(t.includes('Apex Rush')?0:1)).catch(()=>process.exit(1))"
if not errorlevel 1 (
  echo Apex Rush is running at http://127.0.0.1:5180/
  if not "%BROWSER%"=="none" start "" "http://127.0.0.1:5180/"
  exit /b 0
)
if not exist "node_modules\vite\bin\vite.js" (
  call npm.cmd ci || exit /b 1
)
call npm.cmd run dev -- --host 127.0.0.1 --port 5180 --open
