@echo off
rem Doble clic para usar la aplicacion en este equipo. Cerrar esta ventana la apaga.
cd /d "%~dp0"
start "" /min cmd /c "timeout /t 8 >nul & start http://localhost:3000"
npm run dev
