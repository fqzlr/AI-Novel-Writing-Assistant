@echo off
setlocal enabledelayedexpansion
title AI Novel Studio

set "NODE_DIR=C:\Program Files\nodejs"
set "PROJECT_DIR=E:\AI\AI-Novel-Writing-Assistant"
set "WEB_PORT=5173"
set "BRIDGE_PORT=8787"
set "CFG_REL=.workbuddy\wbcli\config.json"
set /a IDLE=0

rem ================= preflight (runs once) =================
if not exist "%NODE_DIR%\node.exe" goto :no_node
set "PATH=%NODE_DIR%;%PATH%"
for /f "delims=v." %%v in ('node -v') do set "NODE_MAJOR=%%v"
if not defined NODE_MAJOR goto :old_node
if !NODE_MAJOR! LSS 24 goto :old_node
if not exist "%PROJECT_DIR%\package.json" goto :no_project
cd /d "%PROJECT_DIR%"

if exist "server\.env" goto :env_ready
echo [i] Creating server\.env from example ...
copy /y "server\.env.example" "server\.env" >nul
powershell -NoProfile -Command "(Get-Content -Raw 'server\.env') -replace 'RAG_ENABLED=true','RAG_ENABLED=false' | Set-Content -Encoding ASCII 'server\.env'"
echo     RAG disabled by default.
:env_ready

rem Bridge port comes from config.json; fall back to 8787.
if not exist "%CFG_REL%" goto :port_ready
for /f "delims=" %%p in ('powershell -NoProfile -Command "try{(Get-Content '%CFG_REL%' -Raw | ConvertFrom-Json).port}catch{}"') do set "BRIDGE_PORT=%%p"
if not defined BRIDGE_PORT set "BRIDGE_PORT=8787"
:port_ready

rem ================= menu =================
:menu
cls
call :probe_bridge
echo ============================================
echo   AI Novel Studio   -   Control Panel
echo ============================================
echo.
echo   Node runtime : 
node -v
echo   Web port     : %WEB_PORT%
echo   Bridge       : %BRIDGE_STATE% on port %BRIDGE_PORT%
echo.
echo   [1] Start services   (bridge + app)
echo   [2] Bridge status
echo   [3] WorkBuddy login  (scan QR)
echo   [4] Bridge settings  (config.json)
echo   [5] Restart bridge
echo   [6] Open app in browser
echo   [0] Exit
echo.
set "C="
set /p "C=Select [1]: "
if defined C set /a IDLE=0
if not defined C set /a IDLE+=1
if !IDLE! GTR 10 goto :no_input
if "!C!"=="" set "C=1"
if "!C!"=="1" goto :start_all
if "!C!"=="2" goto :do_status
if "!C!"=="3" goto :do_login
if "!C!"=="4" goto :do_config
if "!C!"=="5" goto :do_restart
if "!C!"=="6" goto :do_open
if "!C!"=="0" goto :quit
goto :menu

rem ================= [1] start everything =================
:start_all
echo.
call :ensure_bridge
call :web_up
if not errorlevel 1 goto :web_already

if exist "node_modules" goto :deps_ok
echo [i] node_modules missing, running pnpm install ...
call pnpm install
if errorlevel 1 goto :install_failed
:deps_ok

echo [i] Starting services. Browser opens once both %WEB_PORT% and 3000 are ready.
rem 等前端与后端都就绪再开浏览器，避免页面一打开就是一堆 proxy ECONNREFUSED
start "" /min powershell -NoProfile -WindowStyle Hidden -Command "for($i=0;$i -lt 300;$i++){$ok=0;try{$a=New-Object Net.Sockets.TcpClient;$a.Connect('127.0.0.1',%WEB_PORT%);$a.Close();$ok++}catch{};try{$b=New-Object Net.Sockets.TcpClient;$b.Connect('127.0.0.1',3000);$b.Close();$ok++}catch{};if($ok -eq 2){Start-Process 'http://localhost:%WEB_PORT%';break};Start-Sleep -Seconds 1}"

call pnpm dev
echo.
echo [i] Dev server exited.
ping -n 2 127.0.0.1 >nul
goto :menu

:web_already
echo [i] Dev server already running on port %WEB_PORT%.
echo     Not opening another browser tab - use [6] when you want it.
ping -n 3 127.0.0.1 >nul
goto :menu

rem ================= [6] open in browser =================
:do_open
echo.
echo Opening http://localhost:%WEB_PORT% ...
start "" "http://localhost:%WEB_PORT%"
ping -n 3 127.0.0.1 >nul
goto :menu

rem ================= [2] bridge status =================
:do_status
cls
echo ============================================
echo   WorkBuddy CLI  -  Bridge Status
echo ============================================
echo.
powershell -NoProfile -Command "try{$h=Invoke-RestMethod -Uri ('http://127.0.0.1:%BRIDGE_PORT%/health') -TimeoutSec 8;Write-Host ('Bridge      : UP on port %BRIDGE_PORT%');Write-Host ('CLI version : ' + $h.cli.version);Write-Host ('CLI source  : ' + $h.cli.sourceLabel);Write-Host ('CLI path    : ' + ($h.cli.args -join ' '));Write-Host ('Node        : ' + $h.nodeVersion);Write-Host ('Models      : ' + $h.models.Count + ' available');Write-Host ('Default     : ' + $h.defaultModel);$s=Invoke-RestMethod -Uri ('http://127.0.0.1:%BRIDGE_PORT%/login/status') -TimeoutSec 8;if($s.authenticated -eq $true){Write-Host ('Login       : signed in (' + $s.nickname + ')')}elseif($s.running -eq $true){Write-Host 'Login       : waiting for scan'}else{Write-Host ('Login       : not confirmed' + $(if($s.error){' / ' + $s.error}else{''}))};Write-Host ('Settings    : ' + $h.config.path)}catch{Write-Host ('Bridge      : DOWN (nothing on port %BRIDGE_PORT%)');Write-Host 'Press [1] on the menu to bring it up.'}"
echo.
echo App endpoint  : http://127.0.0.1:%BRIDGE_PORT%/v1
echo.
pause
goto :menu

rem ================= [3] login =================
:do_login
cls
echo ============================================
echo   WorkBuddy CLI  -  Login (scan QR)
echo ============================================
echo.
call :ensure_bridge
echo.
echo [i] Requesting an authorization link ...
powershell -NoProfile -Command "$r=Invoke-RestMethod -Uri ('http://127.0.0.1:%BRIDGE_PORT%/login') -Method POST -ContentType 'application/json' -Body '{}' -TimeoutSec 25;if($r.authUrl){Write-Host '';Write-Host '  Open this link and scan the QR code with WeChat:';Write-Host ('  ' + $r.authUrl);Write-Host '';Start-Process $r.authUrl;Write-Host '[i] Browser opened. The link is valid for about 4 minutes.'}else{Write-Host ('[i] ' + $r.message)}"
echo.
echo [i] Waiting for authorization (Ctrl+C or close this window to abort) ...
powershell -NoProfile -Command "for($i=0;$i -lt 90;$i++){$s=$null;try{$s=Invoke-RestMethod -Uri ('http://127.0.0.1:%BRIDGE_PORT%/login/status') -TimeoutSec 5}catch{};if($s -and $s.authenticated -eq $true){Write-Host '';Write-Host ('[OK] Signed in' + $(if($s.nickname){' as ' + $s.nickname}else{''}));exit 0};if($s -and $s.running -eq $false -and $s.error){Write-Host '';Write-Host ('[FAIL] ' + $s.error);exit 1};Start-Sleep -Seconds 2};Write-Host '';Write-Host '[FAIL] Timed out. Run option [3] again.';exit 1"
echo.
pause
goto :menu

rem ================= [4] settings =================
:do_config
cls
if not exist "%CFG_REL%" goto :no_cfg
echo Opening bridge settings:
echo   %PROJECT_DIR%\%CFG_REL%
echo.
echo Fields:
echo   port          bridge listen port, keep it in sync with the app baseURL
echo   host          listen host, 127.0.0.1 means local only
echo   defaultModel  fallback CLI model id
echo   aliases       name to real model id map used by the app
echo   loginMethod   internal = WeChat QR, external = Google/GitHub
echo   runtimeMode   any / local / external  (local = never borrow other apps)
echo.
start "" notepad "%CFG_REL%"
echo Save the file, then use option [5] to restart the bridge.
pause
goto :menu

rem ================= [5] restart bridge =================
:do_restart
cls
echo Restarting WorkBuddy CLI bridge on port %BRIDGE_PORT% ...
powershell -NoProfile -Command "$p=Get-NetTCPConnection -LocalPort %BRIDGE_PORT% -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1;if($p){Write-Host ('[i] stopping pid ' + $p.OwningProcess);Stop-Process -Id $p.OwningProcess -Force -ErrorAction SilentlyContinue}else{Write-Host '[i] nothing was listening'}"
ping -n 3 127.0.0.1 >nul
call :spawn_bridge
ping -n 5 127.0.0.1 >nul
powershell -NoProfile -Command "try{$h=Invoke-RestMethod -Uri ('http://127.0.0.1:%BRIDGE_PORT%/health') -TimeoutSec 10;Write-Host ('[OK] bridge up, CLI ' + $h.cli.version + ', ' + $h.models.Count + ' models')}catch{Write-Host '[FAIL] bridge did not come up, check the bridge window'}"
echo.
pause
goto :menu

rem ================= subroutines =================
:probe_bridge
set "BRIDGE_STATE=DOWN"
powershell -NoProfile -Command "try{$c=New-Object Net.Sockets.TcpClient;$c.Connect('127.0.0.1',%BRIDGE_PORT%);$c.Close();exit 0}catch{exit 1}" >nul 2>&1
if errorlevel 1 exit /b 0
set "BRIDGE_STATE=UP"
exit /b 0

:ensure_bridge
powershell -NoProfile -Command "try{$c=New-Object Net.Sockets.TcpClient;$c.Connect('127.0.0.1',%BRIDGE_PORT%);$c.Close();exit 0}catch{exit 1}"
if errorlevel 1 goto :spawn_bridge
echo [i] CLI bridge already running on %BRIDGE_PORT%.
call :note "ensure_bridge: already UP on %BRIDGE_PORT%"
exit /b 0

:spawn_bridge
if not exist "%CFG_REL%" goto :no_bridge_files
if not exist ".workbuddy\wbcli\bridge.mjs" goto :no_bridge_files
if not exist ".workbuddy\wbcli\bridge-launch.vbs" goto :no_bridge_files
echo [i] Starting WorkBuddy CLI bridge on %BRIDGE_PORT% (background, no extra window) ...
call :note "spawn_bridge: starting on %BRIDGE_PORT%"

rem 首选 VBS：进程完全脱离启动器，面板关掉桥也不会死，且没有第二个控制台窗口
cscript //nologo ".workbuddy\wbcli\bridge-launch.vbs" %BRIDGE_PORT%
if errorlevel 1 call :note "spawn_bridge: vbs launcher returned error"
ping -n 5 127.0.0.1 >nul
call :probe_bridge
if not "!BRIDGE_STATE!"=="UP" goto :spawn_bridge_fallback
call :note "spawn_bridge: UP via vbs"
exit /b 0

:spawn_bridge_fallback
rem 回退：VBS 被安全软件挡住时用 PowerShell 起（同样隐藏窗口）
call :note "spawn_bridge: vbs did not come up, fallback to Start-Process"
if not exist ".logs" mkdir ".logs"
rem 绝对不能加 -RedirectStandardOutput：父进程 stdout 变成文件句柄后，桥拉起的子 CLI 会直接 exit code 5。
rem 日志由桥自己写进 .logs\bridge.log。
powershell -NoProfile -Command "Start-Process -FilePath '%NODE_DIR%\node.exe' -ArgumentList '.workbuddy\wbcli\bridge.mjs','--port','%BRIDGE_PORT%' -WorkingDirectory '%PROJECT_DIR%' -WindowStyle Hidden"
ping -n 5 127.0.0.1 >nul
call :probe_bridge
if "!BRIDGE_STATE!"=="UP" call :note "spawn_bridge: UP via Start-Process"
if "!BRIDGE_STATE!"=="DOWN" call :note "spawn_bridge: STILL DOWN - check .logs\bridge-*.err.log"
exit /b 0

:note
if not exist ".logs" mkdir ".logs"
>>".logs\launcher.log" echo [%date% %time%] %~1
exit /b 0

:web_up
powershell -NoProfile -Command "try{$c=New-Object Net.Sockets.TcpClient;$c.Connect('127.0.0.1',%WEB_PORT%);$c.Close();exit 0}catch{exit 1}"
if errorlevel 1 exit /b 1
exit /b 0

rem ================= errors =================
:install_failed
echo [X] pnpm install failed.
pause
goto :menu

:no_bridge_files
echo [X] Bridge files not found under %PROJECT_DIR%\.workbuddy\wbcli
pause
exit /b 1

:no_cfg
echo [X] config.json not found: %PROJECT_DIR%\%CFG_REL%
pause
goto :menu

:quit
echo.
echo Bye.
ping -n 2 127.0.0.1 >nul
exit /b 0

:no_input
echo.
echo [i] No keyboard input detected, closing the panel.
ping -n 2 127.0.0.1 >nul
exit /b 0

:no_node
echo [X] Node.js not found: %NODE_DIR%
echo     Install Node 24, or edit NODE_DIR in this file.
pause
exit /b 1

:old_node
echo [X] Node 24+ required, found:
node -v
echo     Point PATH to a Node 24 install, or fix NODE_DIR above.
pause
exit /b 1

:no_project
echo [X] Project not found: %PROJECT_DIR%
pause
exit /b 1
