@echo off
setlocal
cd /d "%~dp0" || exit /b 1

if not exist "playtest_server.py" (
    echo Put this launcher in the same folder as playtest_server.py.
    pause
    exit /b 1
)

set "players=%~1"
if not defined players set "players=2"
set "port=%~2"
if not defined port set "port=8000"

echo Once the room code appears, open http://127.0.0.1:%port%/
echo Keep this window open while playing.
echo.
py -3 ".\playtest_server.py" --bind 127.0.0.1 --port "%port%" --players "%players%"
set "result=%errorlevel%"
if not "%result%"=="0" pause
exit /b %result%
