@echo off
setlocal
cd /d "%~dp0" || exit /b 1

set "VENV_PYTHON=%CD%\.venv\Scripts\python.exe"
if exist "%VENV_PYTHON%" (
    "%VENV_PYTHON%" -c "import sys; sys.exit(sys.version_info < (3, 10))" >nul 2>&1
    if not errorlevel 1 goto dependencies
)

call :findPython
if not defined COMPILER_PYTHON (
    where winget.exe >nul 2>&1
    if errorlevel 1 (
        echo WinGet is unavailable. Install Python 3.10 or newer, then run setup-compiler.bat again.
        exit /b 1
    )
    winget install --id Python.Python.3.13 --exact --source winget --scope user --accept-package-agreements --accept-source-agreements
    if errorlevel 1 exit /b 1
    call :findPython
)
if not defined COMPILER_PYTHON (
    echo Python could not be found. Open a new terminal and run setup-compiler.bat again.
    exit /b 1
)
%COMPILER_PYTHON% -m venv ".venv"
if errorlevel 1 exit /b 1

:dependencies
"%VENV_PYTHON%" -m pip install --disable-pip-version-check "Pillow>=10.1" "openpyxl>=3.1"
if errorlevel 1 exit /b 1
"%VENV_PYTHON%" -c "import openpyxl, PIL; print('Compiler ready. Run compile-assets.bat.')"
exit /b %errorlevel%

:findPython
set "COMPILER_PYTHON="
where py.exe >nul 2>&1
if not errorlevel 1 (
    py -3 -c "import sys; sys.exit(sys.version_info < (3, 10))" >nul 2>&1
    if not errorlevel 1 set "COMPILER_PYTHON=py -3"
)
for /f "delims=" %%P in ('where python.exe 2^>nul') do call :tryPython "%%P"
call :tryPython "%LOCALAPPDATA%\Programs\Python\Python313\python.exe"
call :tryPython "%ProgramFiles%\Python313\python.exe"
exit /b 0

:tryPython
if defined COMPILER_PYTHON exit /b 0
if /i "%~1"=="%LOCALAPPDATA%\Microsoft\WindowsApps\python.exe" exit /b 0
if not exist "%~1" exit /b 0
"%~1" -c "import sys; sys.exit(sys.version_info < (3, 10))" >nul 2>&1
if not errorlevel 1 set COMPILER_PYTHON="%~1"
exit /b 0
