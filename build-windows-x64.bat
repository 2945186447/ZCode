@echo off
setlocal DisableDelayedExpansion
pushd "%~dp0" || exit /b 1
set "YZ_BRAND_BUILD=1"
set "ZCODE_ENV=production"
set "NODE_ENV=production"
set "ZCODE_PREVIEW_IDENTITY=0"
set "ZCODE_SKIP_PREPARE="
set "ZCODE_SKIP_BUILD="
set "ZCODE_DESKTOP_AGENT_BUILD_MODE="
if not defined YZ_RUOYI_BASE_URL set "YZ_RUOYI_BASE_URL=http://localhost:8080"
if /i not "%~1"=="--non-interactive" set /p "YZ_RUOYI_BASE_URL=RuoYi HTTP(S) URL (Enter keeps the default): "
where mise >nul 2>nul || goto tools_error
mise exec node@24.14.0 pnpm@10.33.2 -- node -e "if(process.version!=='v24.14.0')process.exit(1);const u=new URL(process.env.YZ_RUOYI_BASE_URL.trim());if(!['http:','https:'].includes(u.protocol)||u.username||u.password)process.exit(1)" || goto tools_error
for /f "delims=" %%V in ('mise exec node@24.14.0 pnpm@10.33.2 -- pnpm --version') do set "YZ_PNPM_VERSION=%%V"
if not "%YZ_PNPM_VERSION%"=="10.33.2" goto tools_error
if not defined ZCODE_DESKTOP_DIST_DIR set "ZCODE_DESKTOP_DIST_DIR=%LOCALAPPDATA%\Temp\YZCode-build-%RANDOM%-%RANDOM%"
for %%D in ("%ZCODE_DESKTOP_DIST_DIR%") do set "ZCODE_DESKTOP_DIST_DIR=%%~fD"
if exist "%ZCODE_DESKTOP_DIST_DIR%" goto output_error
mkdir "%ZCODE_DESKTOP_DIST_DIR%" || goto output_error
set "YZ_BUILD_LOG=%ZCODE_DESKTOP_DIST_DIR%\build.log"
echo Output: "%ZCODE_DESKTOP_DIST_DIR%"
echo Build log: "%YZ_BUILD_LOG%"
mise exec node@24.14.0 pnpm@10.33.2 -- pnpm --filter @zcode/desktop run bundle --os win --arch x64 >"%YZ_BUILD_LOG%" 2>&1
set "RESULT=%ERRORLEVEL%"
if "%RESULT%"=="0" echo Build completed.
if not "%RESULT%"=="0" echo Build failed with exit code %RESULT%. See the build log.
goto finish
:tools_error
echo ERROR: Check the HTTP(S) URL and mise tools Node 24.14.0 and pnpm 10.33.2.
set "RESULT=1"
goto finish
:output_error
echo ERROR: Choose a new output directory with ZCODE_DESKTOP_DIST_DIR.
set "RESULT=1"
:finish
popd
exit /b %RESULT%
