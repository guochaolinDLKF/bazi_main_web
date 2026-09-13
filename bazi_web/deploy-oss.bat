@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"

rem ============== deploy target ==============
rem default = production. pass "dev" as first arg to target dev (deploy-oss-dev.bat does this)
set OSS_BUCKET=ydzz-main-web
set SITE_DOMAIN=www.ydzz.cc
set ENV_NAME=PROD
rem runtime config injected into dist/config/config.json
set OSS_MODE=Release
set OSS_OPTION_URL=https://www.ydzz.cc
if /i "%~1"=="dev" goto dev
goto target_ready

:dev
set OSS_BUCKET=ydzz-dev-web
set SITE_DOMAIN=dev.ydzz.cc
set ENV_NAME=DEV
set OSS_MODE=Debug
set OSS_OPTION_URL=https://dev.ydzz.cc

:target_ready
rem OSS_ENDPOINT: same account as Unity AssetBuildWindow / AliyunOSSTools.cs
set OSS_ENDPOINT=oss-cn-shanghai.aliyuncs.com
rem AK/SK are NOT stored here. upload-oss.js reads them from
rem oss-credentials.local.json (gitignored), or from OSS_ACCESS_KEY_ID /
rem OSS_ACCESS_KEY_SECRET if already set in the environment.
rem upload prefix inside the bucket. empty = bucket root
set OSS_PREFIX=
rem site domain, used for the CDN cache refresh after upload
set OSS_SITE_DOMAIN=%SITE_DOMAIN%
rem ==========================================

echo.
echo === target: %ENV_NAME%   oss://%OSS_BUCKET%  -^>  https://%SITE_DOMAIN%/ ===
echo === public\config\config.json ===
type public\config\config.json
echo.


:build
echo [1/2] npm run build ...
call npm run build
if errorlevel 1 goto fail

echo.
echo [2/2] upload dist to OSS bucket %OSS_BUCKET% ...
call node scripts\upload-oss.js
if errorlevel 1 goto fail

echo.
echo DONE: https://%SITE_DOMAIN%/
echo (CDN directory refresh submitted - takes about 5-6 minutes to take effect)
pause
exit /b 0

:fail
echo.
echo BUILD OR UPLOAD FAILED. ABORTED.
pause
exit /b 1
