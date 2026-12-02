# Prompt per Claude Code: Ollama terzo motore di Guardian

<contesto>
- Repo: worktree `C:\Users\casal\hq-worktree`, push su `claude/gallant-sagan-fwncjr` = deploy della dashboard.
- Ollama gira sul PC (API `http://127.0.0.1:11434`, modello `GUARDIAN_OLLAMA_MODELLO`, default `qwen3.5:4b`): è gratis, solo CPU, circa 4 parole/s. `bridge/ia_locale.py` → `chiedi()` lo chiama già (think=false).
- I motori di oggi sono `claude-code` e `codex`, in `bridge/esecutore.py` (MODELLI, comando(), esegui()), `bridge/cervello.py` (servi(), motori) e `guardian-web/src/logic/smistatore.ts` (Motore, AFFINITA, MODELLI, scegliAgente).
</contesto>

<compito>
1. Esecutore: motore `ollama` che fa SOLO lavori di testo: riassunti, bozze, classificazioni, controlli di testo. Usa `chiedi()` e scrive il risultato in `RISULTATO.md` nella cartella del task. Niente comandi e niente file oltre a quello.
2. Agente `<id>-ollama` registrato dal bridge se `GUARDIAN_OLLAMA_AGENT_ID` è impostato e Ollama risponde (tipo `api` nel database: ammette solo claude-code, codex, api, manuale).
3. Smistatore: `ollama` prende la categoria `semplice`, e qualsiasi categoria solo se tutti gli altri motori sono al limite o spenti. Un lavoro fatto da Ollama crea un task figlio "Revisione di #N" per Claude o Codex (categoria `revisione`).
4. Cervello: Ollama come ultima riserva dopo Claude e Codex.
5. UI: badge "IA locale" sugli agenti ollama e nelle squadre.
</compito>

<vincoli>
- Solo libreria standard nel bridge, nessuna dipendenza nuova. Ollama non esegue comandi e non legge file fuori dal testo che gli passiamo.
- Test pytest e vitest per: scelta del motore, task di revisione, risposta di Ollama finta (monkeypatch di `chiedi`).
</vincoli>

<stop>
Fermati e chiedi prima di cambiare lo schema del database o aggiungere dipendenze.
</stop>

<fine>
Test e build verdi, revisione `/ponytail:ponytail-review`, commit e push, riga di registro. Rapporto in 5 righe.
</fine>
