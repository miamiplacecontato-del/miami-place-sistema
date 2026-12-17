@echo off
cd /d C:\Users\cpaul\Downloads\gerencia-app
"C:\Program Files\nodejs\node.exe" scripts\backup-vault.js diario "Backup diario automatico (tarefa do Windows 23h30)" >> "%TEMP%\backup-diario.log" 2>&1
