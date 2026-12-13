@echo off
setlocal
cd /d "%~dp0"
if not exist node_modules\playwright-core\package.json (
  call npm ci || goto failed
)
if not exist dist\desktop\win-unpacked\Patrol.exe if not exist desktop\node_modules\electron\package.json (
  call npm --prefix desktop ci || goto failed
)
call npm run build || goto failed
call mvn -f server\pom.xml -DskipTests package || goto failed
node scripts\desktop3.cjs || goto failed
exit /b 0
:failed
echo Build failed. Check the console above and verify your JDK, Maven and Node.js installations.
pause
exit /b 1
