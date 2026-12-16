@echo off
setlocal EnableExtensions DisableDelayedExpansion

:: ============================================================
:: J & JK Dialogue Animation - Safe Shutdown Script (Windows)
:: ============================================================

set "ROOT_DIR=%~dp0"
if "%ROOT_DIR:~-1%"=="\" set "ROOT_DIR=%ROOT_DIR:~0,-1%"

set "RUN_DIR=%ROOT_DIR%\.run"
set "BACKEND_PID_FILE=%RUN_DIR%\backend.pid"
set "FRONTEND_PID_FILE=%RUN_DIR%\frontend.pid"

echo.
echo ============================================================
echo   J ^& JK Dialogue Animation - Stopping Application
echo ============================================================
echo.

set "STOPPED_ANY=0"

call :StopTrackedProcess "FastAPI backend" "%BACKEND_PID_FILE%"
call :StopTrackedProcess "Frontend server" "%FRONTEND_PID_FILE%"

if exist "%RUN_DIR%" (
    rmdir "%RUN_DIR%" >nul 2>nul
)

echo.
if "%STOPPED_ANY%"=="1" (
    echo [OK] J ^& JK Dialogue Animation servers have been stopped.
    echo      No unrelated Python or Node.js processes were touched.
) else (
    echo [INFO] No running tracked server processes were found.
    echo        If a server window is still open, close it manually.
)

echo.
echo ============================================================
echo   Shutdown complete.
echo ============================================================
echo.
pause
endlocal
exit /b 0

:StopTrackedProcess
set "LABEL=%~1"
set "PID_FILE=%~2"

if not exist "%PID_FILE%" (
    echo [INFO] %LABEL%: no tracked PID file found.
    goto :eof
)

set "TARGET_PID="
set /p TARGET_PID=<"%PID_FILE%"
set "TARGET_PID=%TARGET_PID: =%"

if not defined TARGET_PID (
    echo [INFO] %LABEL%: PID file was empty. Removing it.
    del /Q "%PID_FILE%" >nul 2>nul
    goto :eof
)

tasklist /FI "PID eq %TARGET_PID%" /NH 2>nul | findstr /R /C:" %TARGET_PID% " >nul 2>nul
if errorlevel 1 (
    echo [INFO] %LABEL% ^(PID %TARGET_PID%^) is already stopped.
    del /Q "%PID_FILE%" >nul 2>nul
    goto :eof
)

echo Stopping %LABEL% ^(PID %TARGET_PID% and its child processes^)...
taskkill /PID %TARGET_PID% /T /F >nul 2>nul
if errorlevel 1 (
    echo [WARNING] Could not stop %LABEL% ^(PID %TARGET_PID%^). You may need to close its window manually.
) else (
    echo [OK] Stopped %LABEL% ^(PID %TARGET_PID%^).
    set "STOPPED_ANY=1"
)

del /Q "%PID_FILE%" >nul 2>nul
goto :eof
