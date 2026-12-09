@echo off
setlocal
cd /d "%~dp0" || exit /b 1

set "VENV_PYTHON=%CD%\.venv\Scripts\python.exe"
if not exist "%VENV_PYTHON%" goto missingSetup
"%VENV_PYTHON%" -c "import openpyxl, PIL" >nul 2>&1
if errorlevel 1 goto missingSetup

if /i "%~1"=="menu" goto menu
if /i "%~1"=="gimp" goto importGimp
if not "%~1"=="" (
    echo Usage: compile-assets.bat [menu ^| gimp ["GIMP source folder"]]
    exit /b 1
)
goto catalog

:importGimp
set "GIMP_SOURCE=%~2"
if not defined GIMP_SOURCE set "GIMP_SOURCE=gimp"
"%VENV_PYTHON%" export_gimp_assets.py "%GIMP_SOURCE%"
if errorlevel 1 exit /b 1

:catalog
if not exist "assets\pokemon\pokemon.csv" goto fetchCatalog
if not exist "assets\pokemon\pokemon_types.csv" goto fetchCatalog
if not exist "assets\pokemon\types.csv" goto fetchCatalog
goto compile

:fetchCatalog
echo Fetching the missing Pokemon catalog CSVs...
"%VENV_PYTHON%" -c "from pathlib import Path; from download_pokemon_art import Fetcher, read_catalog; folder = Path('assets/pokemon'); folder.mkdir(parents=True, exist_ok=True); read_catalog(folder, Fetcher(0.5))"
if errorlevel 1 exit /b 1

:compile
"%VENV_PYTHON%" download_pokemon_art.py --compile "Pokemon & Move Database.xlsx"
if errorlevel 1 exit /b 1
"%VENV_PYTHON%" download_pokemon_art.py --compile "Pokemon & Move Database.xlsx" --trainers "Special Trainer.xlsx"
if errorlevel 1 exit /b 1
echo Compilation complete. Game assets are under assets.
exit /b 0

:menu
"%VENV_PYTHON%" download_pokemon_art.py --menu
exit /b %errorlevel%

:missingSetup
echo Compiler setup is missing or incomplete. Run setup-compiler.bat first.
exit /b 1
