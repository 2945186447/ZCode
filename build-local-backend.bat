@echo off
setlocal DisableDelayedExpansion
set "YZ_RUOYI_BASE_URL=http://localhost:8080"
set "ZCODE_DESKTOP_DIST_DIR=%LOCALAPPDATA%\Temp\YZCode-local-backend-%RANDOM%-%RANDOM%"
echo YZCode Windows x64 installer - local RuoYi backend
echo Backend: %YZ_RUOYI_BASE_URL%
echo Build mode: production
echo Output: "%ZCODE_DESKTOP_DIST_DIR%"
echo Close Cursor and YZCode before building to avoid app.asar file locks.
echo The RuoYi backend is NOT bundled. It must run on the application computer.
echo.
call "%~dp0build-windows-x64.bat" --non-interactive
set "RESULT=%ERRORLEVEL%"
echo.
if "%RESULT%"=="0" (
  echo SUCCESS: Installer build completed.
) else (
  echo FAILED: Build exited with code %RESULT%.
)
echo Output: "%ZCODE_DESKTOP_DIST_DIR%"
if exist "%ZCODE_DESKTOP_DIST_DIR%\build.log" echo Log: "%ZCODE_DESKTOP_DIST_DIR%\build.log"
echo.
pause
exit /b %RESULT%
