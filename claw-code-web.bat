@echo off
setlocal

echo ========================================
echo   Claw Web Launcher
echo ========================================
echo.

echo [1/4] Checking API Key...
if not defined ANTHROPIC_API_KEY (
    if defined CLAUDE_API_KEY (
        echo [OK] Using CLAUDE_API_KEY
        set "ANTHROPIC_API_KEY=%CLAUDE_API_KEY%"
    ) else (
        echo [!] ANTHROPIC_API_KEY not set
        echo.
        set /p API_INPUT=Enter your Anthropic API Key: 
        if "%API_INPUT%"=="" (
            echo [X] API Key cannot be empty
            pause
            exit /b 1
        )
        set "ANTHROPIC_API_KEY=%API_INPUT%"
        echo [OK] API Key set for this session
    )
) else (
    echo [OK] ANTHROPIC_API_KEY found
)
echo.

echo [2/4] Checking Port...
if not defined CLAW_WEB_PORT (
    set "CLAW_WEB_PORT=8787"
    echo [INFO] Using default port: 8787
) else (
    echo [OK] Using custom port: %CLAW_WEB_PORT%
)
echo.

echo [3/4] Checking Executable...
set "SCRIPT_DIR=%~dp0"
set "EXE_PATH="

if exist "%SCRIPT_DIR%rust\target\release\claw-web.exe" (
    set "EXE_PATH=%SCRIPT_DIR%rust\target\release\claw-web.exe"
    echo [OK] Found Release build
) else if exist "%SCRIPT_DIR%rust\target\debug\claw-web.exe" (
    set "EXE_PATH=%SCRIPT_DIR%rust\target\debug\claw-web.exe"
    echo [WARN] Found Debug build
) else (
    echo [X] Executable not found
    echo.
    echo Please run building.bat first
    echo Or compile manually: cargo build -p claw-web --release
    echo.
    set /p BUILD_NOW=Compile now? (y/n): 
    if /i "%BUILD_NOW%"=="y" (
        echo [*] Compiling...
        cd /d "%SCRIPT_DIR%rust"
        call cargo build -p claw-web --release
        if errorlevel 1 (
            echo [X] Compilation failed
            pause
            exit /b 1
        )
        set "EXE_PATH=%SCRIPT_DIR%rust\target\release\claw-web.exe"
        echo [OK] Compilation done
    ) else (
        echo [X] Cancelled
        pause
        exit /b 1
    )
)

echo [INFO] Executable: %EXE_PATH%
echo.

echo [4/4] Starting Claw Web Server...
echo ========================================
echo.
echo [INFO] URL: http://127.0.0.1:%CLAW_WEB_PORT%
echo [INFO] Model: claude-sonnet-4-6
echo.
echo [TIP] Press Ctrl+C to stop
echo [TIP] Browser will open automatically
echo.
echo ========================================
echo   Starting...
echo ========================================
echo.

cd /d "%SCRIPT_DIR%rust"
set "ANTHROPIC_API_KEY=%ANTHROPIC_API_KEY%"
set "CLAW_WEB_PORT=%CLAW_WEB_PORT%"

"%EXE_PATH%"

echo.
echo ========================================
echo   Server Stopped
echo ========================================
pause
