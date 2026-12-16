@echo off
setlocal EnableExtensions DisableDelayedExpansion

:: ============================================================
:: J & JK Dialogue Animation - One-Click Startup Script (Windows)
:: ============================================================

set "ROOT_DIR=%~dp0"
if "%ROOT_DIR:~-1%"=="\" set "ROOT_DIR=%ROOT_DIR:~0,-1%"

set "BACKEND_DIR=%ROOT_DIR%\backend"
if exist "%ROOT_DIR%\frontend\package.json" (
    set "FRONTEND_DIR=%ROOT_DIR%\frontend"
) else (
    set "FRONTEND_DIR=%ROOT_DIR%"
)
set "RUN_DIR=%ROOT_DIR%\.run"
set "BACKEND_PID_FILE=%RUN_DIR%\backend.pid"
set "FRONTEND_PID_FILE=%RUN_DIR%\frontend.pid"

set "BACKEND_HOST=127.0.0.1"
set "BACKEND_PORT=8000"
set "FRONTEND_PORT=3000"
set "BACKEND_URL=http://%BACKEND_HOST%:%BACKEND_PORT%"
set "FRONTEND_URL=http://localhost:%FRONTEND_PORT%"

echo.
echo ============================================================
echo   J ^& JK Dialogue Animation - Starting Application
echo ============================================================
echo Project root: "%ROOT_DIR%"
echo.

:: ------------------------------------------------------------
:: 1. Verify project folders and Node.js / npm
:: ------------------------------------------------------------
if not exist "%BACKEND_DIR%\app\main.py" (
    echo [ERROR] Backend entry point not found:
    echo         "%BACKEND_DIR%\app\main.py"
    echo.
    echo Please make sure START_APP.bat is placed in the main project folder.
    pause
    exit /b 1
)

if not exist "%FRONTEND_DIR%\package.json" (
    echo [ERROR] Frontend package.json not found:
    echo         "%FRONTEND_DIR%\package.json"
    echo.
    echo Please make sure START_APP.bat is placed in the main project folder.
    pause
    exit /b 1
)

where node >nul 2>nul
if errorlevel 1 (
    echo [ERROR] Node.js is not installed or not in PATH.
    echo         Install Node.js 20+ from https://nodejs.org/ and restart Windows/terminal.
    pause
    exit /b 1
)

where npm >nul 2>nul
if errorlevel 1 (
    echo [ERROR] npm is not installed or not in PATH.
    echo         Reinstall Node.js 20+ from https://nodejs.org/ ^(includes npm^).
    pause
    exit /b 1
)

:: ------------------------------------------------------------
:: 2. Locate and activate existing backend virtual environment
::    (Never recreate an existing virtual environment)
:: ------------------------------------------------------------
set "VENV_DIR="
set "VENV_REL="
if exist "%BACKEND_DIR%\venv\Scripts\python.exe" (
    set "VENV_DIR=%BACKEND_DIR%\venv"
    set "VENV_REL=venv"
) else if exist "%BACKEND_DIR%\.venv\Scripts\python.exe" (
    set "VENV_DIR=%BACKEND_DIR%\.venv"
    set "VENV_REL=.venv"
)

if not defined VENV_DIR (
    echo [ERROR] Backend Python virtual environment was not found.
    echo         Expected "%BACKEND_DIR%\venv" or "%BACKEND_DIR%\.venv".
    echo.
    echo First-time backend setup:
    echo   1. Open a terminal in: "%BACKEND_DIR%"
    echo   2. Create the virtual environment:
    echo        python -m venv venv
    echo   3. Activate it:
    echo        venv\Scripts\activate
    echo   4. Install dependencies:
    echo        pip install -r requirements.txt
    echo.
    echo After setup finishes, double-click START_APP.bat again.
    pause
    exit /b 1
)

set "VENV_ACTIVATE=%VENV_DIR%\Scripts\activate.bat"
if not exist "%VENV_ACTIVATE%" (
    echo [ERROR] Virtual environment activation script not found:
    echo         "%VENV_ACTIVATE%"
    pause
    exit /b 1
)

call "%VENV_ACTIVATE%"
if errorlevel 1 (
    echo [ERROR] Failed to activate backend virtual environment:
    echo         "%VENV_ACTIVATE%"
    pause
    exit /b 1
)
echo [OK] Activated backend virtual environment: "%VENV_DIR%"

:: ------------------------------------------------------------
:: 3. Check core backend dependencies (do not reinstall unnecessarily)
:: ------------------------------------------------------------
python -c "import fastapi, uvicorn, pydantic, dotenv, multipart" >nul 2>nul
if errorlevel 1 (
    call :PromptInstallCoreDeps
    if errorlevel 1 (
        pause
        exit /b 1
    )
)
echo [OK] Core backend Python dependencies are installed.

:: ------------------------------------------------------------
:: 4. Check faster-whisper installation (offer install only if missing)
:: ------------------------------------------------------------
python -c "import faster_whisper" >nul 2>nul
if errorlevel 1 (
    call :PromptInstallFasterWhisper
    if errorlevel 1 (
        pause
        exit /b 1
    )
)
echo [OK] faster-whisper is installed in backend virtual environment.

:: ------------------------------------------------------------
:: 5. Check frontend dependencies (do not reinstall automatically)
:: ------------------------------------------------------------
if not exist "%FRONTEND_DIR%\node_modules" (
    echo [ERROR] Frontend dependencies are missing ^(node_modules folder not found^).
    echo.
    echo To install frontend dependencies:
    echo   1. Open a terminal in: "%FRONTEND_DIR%"
    echo   2. Run:
    echo        npm install
    echo.
    echo After installation finishes, double-click START_APP.bat again.
    pause
    exit /b 1
)
echo [OK] Frontend node_modules folder found.

:: ------------------------------------------------------------
:: 6. Check required ports before starting servers
:: ------------------------------------------------------------
set "PORT_CONFLICT=0"
netstat -ano | findstr /R /C:":%BACKEND_PORT% .*LISTENING" >nul 2>nul
if not errorlevel 1 (
    echo [ERROR] Port %BACKEND_PORT% ^(FastAPI backend^) is already in use.
    set "PORT_CONFLICT=1"
)

netstat -ano | findstr /R /C:":%FRONTEND_PORT% .*LISTENING" >nul 2>nul
if not errorlevel 1 (
    echo [ERROR] Port %FRONTEND_PORT% ^(Frontend server^) is already in use.
    set "PORT_CONFLICT=1"
)

if "%PORT_CONFLICT%"=="1" (
    echo.
    echo If J ^& JK Dialogue Animation is already running, double-click STOP_APP.bat first.
    echo Otherwise, close the application using the occupied port and try again.
    pause
    exit /b 1
)
echo [OK] Ports %BACKEND_PORT% and %FRONTEND_PORT% are available.
echo.

:: ------------------------------------------------------------
:: 7. Prepare PID tracking folder
:: ------------------------------------------------------------
if not exist "%RUN_DIR%" mkdir "%RUN_DIR%"
if exist "%BACKEND_PID_FILE%" del /Q "%BACKEND_PID_FILE%" >nul 2>nul
if exist "%FRONTEND_PID_FILE%" del /Q "%FRONTEND_PID_FILE%" >nul 2>nul

:: ------------------------------------------------------------
:: 8. Start FastAPI backend in its own terminal window
:: ------------------------------------------------------------
echo Starting FastAPI backend on %BACKEND_URL% ...
powershell -NoProfile -ExecutionPolicy Bypass -Command "$cmdLine = '/k title J and JK Backend - Port ' + $env:BACKEND_PORT + ' && call ' + $env:VENV_REL + '\Scripts\activate.bat && uvicorn app.main:app --reload --host ' + $env:BACKEND_HOST + ' --port ' + $env:BACKEND_PORT; $p = Start-Process -FilePath 'cmd.exe' -ArgumentList $cmdLine -WorkingDirectory $env:BACKEND_DIR -PassThru; Set-Content -Path $env:BACKEND_PID_FILE -Value $p.Id -Encoding ASCII"
if errorlevel 1 (
    echo [ERROR] Failed to launch the FastAPI backend window.
    pause
    exit /b 1
)

:: ------------------------------------------------------------
:: 9. Wait for /api/health and verify whisperAvailable: true
::    (Do NOT start frontend until backend passes health check)
:: ------------------------------------------------------------
echo Waiting for FastAPI backend health check ^(%BACKEND_URL%/api/health^)...
powershell -NoProfile -ExecutionPolicy Bypass -Command "$healthUrl = $env:BACKEND_URL + '/api/health'; $backendPid = (Get-Content -Path $env:BACKEND_PID_FILE -Raw).Trim(); $responded = $false; $whisperOk = $false; for ($i = 0; $i -lt 30; $i++) { if (-not (Get-Process -Id $backendPid -ErrorAction SilentlyContinue)) { exit 3 }; try { $data = Invoke-RestMethod -Uri $healthUrl -Method Get -TimeoutSec 2; $responded = $true; if ($data.whisperAvailable -eq $true) { $whisperOk = $true; break } else { exit 2 } } catch {} Start-Sleep -Seconds 1 }; if (-not $responded) { exit 1 }; if (-not $whisperOk) { exit 2 }"
set "BACKEND_WAIT_EXIT=%ERRORLEVEL%"

if "%BACKEND_WAIT_EXIT%"=="3" (
    echo [ERROR] The FastAPI backend terminal closed unexpectedly during startup.
    echo         Start it manually to inspect any error:
    echo           cd /d "%BACKEND_DIR%" ^&^& %VENV_REL%\Scripts\activate ^&^& uvicorn app.main:app --reload --host %BACKEND_HOST% --port %BACKEND_PORT%
    pause
    exit /b 1
)

if "%BACKEND_WAIT_EXIT%"=="2" (
    echo [ERROR] FastAPI responded on %BACKEND_URL%/api/health,
    echo         but reported whisperAvailable: false.
    echo         Frontend startup was skipped so Phase 3 transcription is not broken.
    echo.
    echo         Verify faster-whisper in "%VENV_DIR%" and run STOP_APP.bat before retrying.
    pause
    exit /b 1
)

if not "%BACKEND_WAIT_EXIT%"=="0" (
    echo [ERROR] FastAPI backend did not respond on %BACKEND_URL%/api/health within 30 seconds.
    echo         Check the "J and JK Backend - Port %BACKEND_PORT%" window for errors.
    echo         Run STOP_APP.bat before trying again.
    pause
    exit /b 1
)

echo [OK] FastAPI backend is ready and confirmed whisperAvailable: true.
echo.

:: ------------------------------------------------------------
:: 10. Start React + Vite frontend ONLY after backend is ready
:: ------------------------------------------------------------
echo Starting frontend server on %FRONTEND_URL% ...
powershell -NoProfile -ExecutionPolicy Bypass -Command "$cmdLine = '/k title J and JK Frontend - Port ' + $env:FRONTEND_PORT + ' && npm run dev'; $p = Start-Process -FilePath 'cmd.exe' -ArgumentList $cmdLine -WorkingDirectory $env:FRONTEND_DIR -PassThru; Set-Content -Path $env:FRONTEND_PID_FILE -Value $p.Id -Encoding ASCII"
if errorlevel 1 (
    echo [ERROR] Failed to launch the frontend window.
    echo         Run STOP_APP.bat to stop the backend window that was started.
    pause
    exit /b 1
)

echo Waiting for frontend server ^(%FRONTEND_URL%^)...
powershell -NoProfile -ExecutionPolicy Bypass -Command "$frontendPid = (Get-Content -Path $env:FRONTEND_PID_FILE -Raw).Trim(); $ok = $false; for ($i = 0; $i -lt 25; $i++) { if (-not (Get-Process -Id $frontendPid -ErrorAction SilentlyContinue)) { exit 3 }; try { $r = Invoke-WebRequest -Uri $env:FRONTEND_URL -UseBasicParsing -TimeoutSec 2; if ($r.StatusCode -eq 200) { $ok = $true; break } } catch {} Start-Sleep -Seconds 1 }; if (-not $ok) { exit 1 }"
set "FRONTEND_WAIT_EXIT=%ERRORLEVEL%"

if "%FRONTEND_WAIT_EXIT%"=="3" (
    echo [ERROR] The frontend terminal closed unexpectedly during startup.
    echo         Run STOP_APP.bat to stop the backend window, then check npm run dev in "%FRONTEND_DIR%".
    pause
    exit /b 1
)

if not "%FRONTEND_WAIT_EXIT%"=="0" (
    echo [WARNING] Frontend did not respond on %FRONTEND_URL% within 25 seconds.
    echo           Check the "J and JK Frontend - Port %FRONTEND_PORT%" terminal window for details.
) else (
    echo [OK] Frontend is ready: %FRONTEND_URL%
    echo.
    echo Opening %FRONTEND_URL% in your default browser...
    start "" "%FRONTEND_URL%"
)

echo.
echo ============================================================
echo   Startup complete!
echo   - Frontend URL : %FRONTEND_URL%
echo   - Backend API  : %BACKEND_URL%
echo   - Health Check : %BACKEND_URL%/api/health ^(whisperAvailable: true^)
echo.
echo   Keep both terminal windows open while using the app.
echo   To stop both servers cleanly, double-click: STOP_APP.bat
echo ============================================================
echo.
pause
endlocal
exit /b 0

:: ============================================================
:: Subroutines
:: ============================================================
:PromptInstallCoreDeps
echo.
echo [WARNING] Core backend Python dependencies ^(FastAPI/Uvicorn^) are missing.
echo           Manual install command inside "%BACKEND_DIR%":
echo             %VENV_REL%\Scripts\activate ^&^& pip install -r requirements.txt
echo.
choice /C YN /N /M "Install missing backend dependencies from requirements.txt now? [Y/N]: "
if errorlevel 2 (
    echo.
    echo Startup cancelled. Install dependencies manually, then run START_APP.bat again.
    exit /b 1
)
echo.
echo Installing backend dependencies from requirements.txt...
pushd "%BACKEND_DIR%"
python -m pip install -r requirements.txt
set "INSTALL_RC=%ERRORLEVEL%"
popd
if not "%INSTALL_RC%"=="0" (
    echo [ERROR] Failed to install backend dependencies.
    exit /b 1
)
python -c "import fastapi, uvicorn, pydantic, dotenv, multipart" >nul 2>nul
if errorlevel 1 (
    echo [ERROR] Backend dependencies still could not be imported after installation.
    exit /b 1
)
exit /b 0

:PromptInstallFasterWhisper
echo.
echo [WARNING] faster-whisper is NOT installed in the backend virtual environment.
echo           Phase 3 speech-to-text transcription requires faster-whisper.
echo.
echo           To install it manually:
echo             cd /d "%BACKEND_DIR%"
echo             %VENV_REL%\Scripts\activate
echo             python -m pip install faster-whisper
echo.
choice /C YN /N /M "Would you like to install faster-whisper now? [Y/N]: "
if errorlevel 2 (
    echo.
    echo Startup cancelled. Install faster-whisper first, then run START_APP.bat again.
    exit /b 1
)
echo.
echo Installing faster-whisper ^(CPU-compatible^)...
pushd "%BACKEND_DIR%"
python -m pip install faster-whisper
set "WHISPER_RC=%ERRORLEVEL%"
popd
if not "%WHISPER_RC%"=="0" (
    echo [ERROR] faster-whisper installation failed.
    echo         Try manually: cd /d "%BACKEND_DIR%" ^&^& %VENV_REL%\Scripts\activate ^&^& python -m pip install faster-whisper
    exit /b 1
)
python -c "from faster_whisper import WhisperModel" >nul 2>nul
if errorlevel 1 (
    echo [ERROR] faster-whisper still could not be imported after installation.
    exit /b 1
)
exit /b 0
