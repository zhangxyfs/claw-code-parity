@echo off
chcp 65001 >nul 2>&1
setlocal enabledelayedexpansion

echo ========================================
echo   Claw Web Build Script
echo ========================================
echo.

:: ========================================
:: 1. Check Rust toolchain
:: ========================================
echo [1/5] Checking Rust toolchain...
where rustc >nul 2>&1
if %errorlevel% neq 0 (
    echo [!] Rust not found
    echo [*] Installing Rust...
    winget install Rustlang.Rustup --accept-package-agreements >nul 2>&1
    if %errorlevel% neq 0 (
        echo [X] Rust installation failed
        pause
        exit /b 1
    )
    echo [OK] Rust installed
)

:: Refresh environment variables
for /f "tokens=2*" %%a in ('reg query "HKLM\SYSTEM\CurrentControlSet\Control\Session Manager\Environment" /v Path 2^>nul') do set "SYS_PATH=%%b"
for /f "tokens=2*" %%a in ('reg query "HKCU\Environment" /v Path 2^>nul') do set "USER_PATH=%%b"
set "PATH=%SYS_PATH%;%USER_PATH%;%USERPROFILE%\.cargo\bin"

rustc --version >nul 2>&1
if %errorlevel% neq 0 (
    echo [X] Rust still not available, please restart terminal
    pause
    exit /b 1
)

echo [OK] Rust ready:
rustc --version
cargo --version
echo.

:: ========================================
:: 2. Check C compiler
:: ========================================
echo [2/5] Checking C compiler...

:: Check MSVC first
where link.exe >nul 2>&1
if %errorlevel% equ 0 (
    echo [OK] Found MSVC link.exe in PATH
    set "COMPILER=msvc"
    goto :check_toolchain
)

:: Search for VS Build Tools link.exe in common paths
echo [*] Searching for Visual Studio Build Tools...
set "VS_PATH="

for /d %%i in (
    "C:\Program Files\Microsoft Visual Studio\2022\*\VC\Tools\MSVC\*\bin\Hostx64\x64"
    "C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools\VC\Tools\MSVC\*\bin\Hostx64\x64"
    "C:\Program Files\Microsoft Visual Studio\2019\*\VC\Tools\MSVC\*\bin\Hostx64\x64"
    "C:\Program Files (x86)\Microsoft Visual Studio\2019\BuildTools\VC\Tools\MSVC\*\bin\Hostx64\x64"
) do (
    if exist "%%i\link.exe" (
        set "VS_PATH=%%i"
        goto :found_vs
    )
)

:found_vs
if defined VS_PATH (
    echo [OK] Found VS Build Tools at: !VS_PATH!
    set "PATH=!VS_PATH!;%PATH%"
    set "COMPILER=msvc"
    echo [*] Added MSVC to PATH
) else (
    :: Check if VS Build Tools is installed but missing C++ workload
    echo [*] Checking Visual Studio installation status...
    set "VS_INSTALLED=0"
    
    :: Check registry for VS 2022 Build Tools
    reg query "HKLM\SOFTWARE\Microsoft\VisualStudio\Setup" /v InstallationPath >nul 2>&1
    if %errorlevel% equ 0 set "VS_INSTALLED=1"
    reg query "HKLM\SOFTWARE\WOW6432Node\Microsoft\VisualStudio\Setup" /v InstallationPath >nul 2>&1
    if %errorlevel% equ 0 set "VS_INSTALLED=1"
    reg query "HKCU\SOFTWARE\Microsoft\VisualStudio\Setup" /v InstallationPath >nul 2>&1
    if %errorlevel% equ 0 set "VS_INSTALLED=1"

    if "%VS_INSTALLED%"=="1" (
        echo [!] Visual Studio Build Tools is installed but C++ workload is missing
        echo.
        echo Please install the C++ workload:
        echo   1. Open Visual Studio Installer
        echo   2. Find "Visual Studio Build Tools 2022"
        echo   3. Click "Modify"
        echo   4. Check "Desktop development with C++"
        echo   5. Click "Modify" to install
        echo.
        echo After installation, reopen this script.
        echo.
        set /p OPEN_VS="Open Visual Studio Installer now? (y/n): "
        if /i "!OPEN_VS!"=="y" (
            start "" "C:\Program Files (x86)\Microsoft Visual Studio\Installer\vs_installer.exe"
        )
        pause
        exit /b 1
    )

    :: Check gcc
    where gcc.exe >nul 2>&1
    if %errorlevel% equ 0 (
        echo [OK] Found gcc.exe
        set "COMPILER=gcc"
        goto :check_toolchain
    )

    :: Check common MinGW paths
    if exist "C:\mingw64\bin\gcc.exe" (
        echo [OK] Found C:\mingw64\bin\gcc.exe
        set "PATH=C:\mingw64\bin;%PATH%"
        set "COMPILER=gcc"
        goto :check_toolchain
    )

    if exist "C:\Program Files\WinLibs\bin\gcc.exe" (
        echo [OK] Found C:\Program Files\WinLibs\bin\gcc.exe
        set "PATH=C:\Program Files\WinLibs\bin;%PATH%"
        set "COMPILER=gcc"
        goto :check_toolchain
    )

    echo [!] No C compiler found
    echo.
    echo Please choose installation method:
    echo   1. Install Visual Studio Build Tools (Recommended, MSVC)
    echo   2. Install MinGW-w64 (gcc)
    echo   3. Skip, install manually later
    echo.
    set /p COMPILER_CHOICE="Enter choice (1/2/3): "

    if "%COMPILER_CHOICE%"=="1" (
        echo [*] Downloading Visual Studio Build Tools...
        echo [!] This may take 10-30 minutes, please wait...
        winget install Microsoft.VisualStudio.2022.BuildTools --override "--wait --quiet --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended" --accept-package-agreements
        if %errorlevel% equ 0 (
            echo [OK] MSVC installed
            set "COMPILER=msvc"
        ) else (
            echo [X] MSVC installation failed
            echo [*] Please install manually from:
            echo     https://visualstudio.microsoft.com/visual-cpp-build-tools/
            pause
            exit /b 1
        )
    ) else if "%COMPILER_CHOICE%"=="2" (
        echo [*] Please download and extract MinGW-w64 to C:\mingw64
        echo     Download: https://github.com/brechtsanders/winlibs_mingw/releases
        echo.
        echo After extraction, ensure C:\mingw64\bin\gcc.exe exists
        pause
        
        if exist "C:\mingw64\bin\gcc.exe" (
            set "PATH=C:\mingw64\bin;%PATH%"
            set "COMPILER=gcc"
            echo [OK] Found gcc.exe
        ) else (
            echo [X] C:\mingw64\bin\gcc.exe not found
            pause
            exit /b 1
        )
    ) else (
        echo [*] Skipped compiler installation
        pause
        exit /b 1
    )
)
echo.

:: ========================================
:: 3. Configure Rust toolchain
:: ========================================
:check_toolchain
echo [3/5] Configuring Rust toolchain...

if "%COMPILER%"=="msvc" (
    rustup toolchain list | findstr "msvc" >nul 2>&1
    if %errorlevel% neq 0 (
        echo [*] Installing MSVC toolchain...
        rustup toolchain install stable-x86_64-pc-windows-msvc
    )
    rustup default stable-x86_64-pc-windows-msvc
) else (
    rustup toolchain list | findstr "gnu" >nul 2>&1
    if %errorlevel% neq 0 (
        echo [*] Installing GNU toolchain...
        rustup toolchain install stable-x86_64-pc-windows-gnu
    )
    rustup default stable-x86_64-pc-windows-gnu
)

echo [OK] Toolchain configured
echo.

:: ========================================
:: 4. Build project
:: ========================================
echo [4/5] Building claw-web...
echo.

:: Switch to rust directory
cd /d "%~dp0rust" 2>nul
if %errorlevel% neq 0 (
    echo [X] rust directory not found
    pause
    exit /b 1
)

echo [*] Starting build (first build may take 5-15 minutes)...
echo.

cargo build -p claw-web --release

if %errorlevel% neq 0 (
    echo.
    echo [X] Build failed
    echo [*] Common issues:
    echo     - Network: configure cargo mirror
    echo     - Dependencies: run cargo update
    echo     - Compiler: verify C compiler installed correctly
    pause
    exit /b 1
)

echo.
echo [OK] Build successful!
echo.

:: ========================================
:: 5. Show instructions
:: ========================================
echo [5/5] Instructions
echo ========================================
echo.
echo [*] Executable location:
echo     rust\target\release\claw-web.exe
echo.
echo [*] How to run:
echo     1. Set API key:
echo        set ANTHROPIC_API_KEY=sk-ant-your-key
echo.
echo     2. Start server:
echo        .\rust\target\release\claw-web.exe
echo.
echo     3. Or custom port:
echo        set CLAW_WEB_PORT=3000
echo        .\rust\target\release\claw-web.exe
echo.
echo [*] Browser will open http://127.0.0.1:8787
echo.
echo ========================================
echo   Build Complete!
echo ========================================

pause
