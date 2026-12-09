@echo off
REM Avvia il Guardian Bridge (PC + agenti) e il cervello (risponde alle domande dell'HQ quando questo PC e' libero).
REM Se uno dei due si ferma o va in errore riparte da solo dopo 10 s: Guardian resta online finche' almeno un PC e' acceso.
REM Configurazione in bridge\.env (vedi bridge\.env.example).
cd /d "%~dp0.."
REM Voce locale per l'HQ (parola "Guardian", conversazione): solo su 127.0.0.1, parte solo se sherpa-onnx e' installato.
python -c "import sherpa_onnx" 2>nul && start "Guardian voce" /min cmd /c "for /l %%i in (0,0,1) do (python bridge\guardian_bridge.py voce & timeout /t 10 /nobreak >nul)"
start "Guardian cervello" /min cmd /c "for /l %%i in (0,0,1) do (python bridge\guardian_bridge.py cervello & timeout /t 10 /nobreak >nul)"
:giro
python bridge\guardian_bridge.py run %*
timeout /t 10 /nobreak >nul
goto giro
