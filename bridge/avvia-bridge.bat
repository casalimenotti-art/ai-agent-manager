@echo off
REM Avvia il Guardian Bridge (PC + agenti) e il cervello (risponde alle domande dell'HQ quando questo PC e' libero).
REM Configurazione in bridge\.env (vedi bridge\.env.example).
cd /d "%~dp0.."
start "Guardian cervello" /min python bridge\guardian_bridge.py cervello
python bridge\guardian_bridge.py run %*
