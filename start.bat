@echo off
title Scrapify - Dev Server
color 0A

echo.
echo  ============================================
echo   Scrapify - AI Web Scraper
echo   Starting development environment...
echo  ============================================
echo.

:: ── Check Node.js ────────────────────────────
where node >nul 2>&1
if %ERRORLEVEL% NEQ 0 (
    color 0C
    echo  [ERROR] Node.js is not installed or not in PATH.
    echo  Download it from: https://nodejs.org
    echo.
    pause
    exit /b 1
)

for /f "tokens=*" %%v in ('node -v') do set NODE_VERSION=%%v
echo  [OK] Node.js %NODE_VERSION% detected

:: ── Check npm ────────────────────────────────
where npm >nul 2>&1
if %ERRORLEVEL% NEQ 0 (
    color 0C
    echo  [ERROR] npm is not available.
    pause
    exit /b 1
)

for /f "tokens=*" %%v in ('npm -v') do set NPM_VERSION=%%v
echo  [OK] npm v%NPM_VERSION% detected
echo.

:: ── Check .env file ──────────────────────────
if not exist ".env" (
    color 0E
    echo  [WARN] No .env file found.
    echo  Copying .env.example to .env ...
    if exist ".env.example" (
        copy ".env.example" ".env" >nul
        echo  [OK] .env created from .env.example
        echo.
        echo  !! ACTION REQUIRED: Open .env and fill in your API keys:
        echo       GOOGLE_GENAI_API_KEY
        echo       UPSTASH_REDIS_REST_URL
        echo       UPSTASH_REDIS_REST_TOKEN
        echo.
    ) else (
        echo  [WARN] .env.example not found either. Skipping.
        echo.
    )
    color 0A
)

:: ── Install with allow-scripts so native deps (esbuild/sharp) build ──
set "NPM_INSTALL=npm install --no-audit --no-fund --dangerously-allow-all-scripts --no-update-notifier"

:: ── Install/repair dependencies ──────────────
if not exist "node_modules" (
    echo  [INFO] node_modules not found. Installing dependencies...
    echo.
    call %NPM_INSTALL%
    if %ERRORLEVEL% NEQ 0 (
        color 0C
        echo.
        echo  [ERROR] npm install failed. Check the output above.
        pause
        exit /b 1
    )
    echo.
    echo  [OK] Dependencies installed.
    echo.
) else (
    echo  [OK] node_modules found. Skipping full install.
    echo.
)

:: ── Verify critical dependency files (guard against corrupted installs) ──
if not exist "node_modules\@esbuild\win32-x64\esbuild.exe" goto verify-reinstall
if not exist "node_modules\next\dist\next-devtools\userspace\app\app-dev-overlay-setup.js" goto verify-reinstall
if not exist "node_modules\motion-utils\dist\es\time-conversion.mjs" goto verify-reinstall
if not exist "node_modules\react-hook-form\dist\index.esm.mjs" goto verify-reinstall
goto verify-ok

:verify-reinstall
echo  [WARN] Missing/corrupted dependency files detected. Reinstalling node_modules...
echo.
call npm ci --no-audit --no-fund --dangerously-allow-all-scripts --no-update-notifier
if %ERRORLEVEL% NEQ 0 (
    echo  [WARN] npm ci failed, retrying with npm install...
    call %NPM_INSTALL%
)
if %ERRORLEVEL% NEQ 0 (
    color 0C
    echo.
    echo  [ERROR] Dependency reinstall failed. Check the output above.
    pause
    exit /b 1
)
echo  [OK] Dependencies reinstalled.
echo.

:verify-ok

:: ── Clear stale build cache (prevents dev-server 500s) ──
if exist ".next" (
    echo  [INFO] Clearing stale .next cache...
    rmdir /s /q ".next"
)

:: ── Start dev server ─────────────────────────
echo  ============================================
echo   Starting Next.js on http://localhost:9002
echo   Press Ctrl+C to stop the server
echo  ============================================
echo.

call npm run dev

:: ── If server exits ──────────────────────────
echo.
echo  [INFO] Dev server stopped.
pause
