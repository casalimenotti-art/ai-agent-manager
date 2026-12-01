"""Esecutore: lancia sul PC i task "ready" che la dashboard ha assegnato a un agente di questo PC.

Attivo solo con GUARDIAN_ESEGUI=1 nel .env del PC (il proprietario sceglie). Un task alla volta per agente.
- Cartella di lavoro dedicata: ~/guardian-lavori/task-<id>/ (git init, così ogni modifica si può annullare).
- Claude Code: `claude -p --permission-mode acceptEdits`: modifica file nella cartella; i comandi di shell, che
  in modalità -p non possono chiedere il permesso, vengono negati.
- Codex: `codex exec -s workspace-write`: comandi solo nella sandbox, scrittura solo nella cartella.
- MAI bypass dei permessi (dangerously-*, bypassPermissions, danger-full-access).
Modello ed effort: stessa tabella di guardian-web/src/logic/smistatore.ts (tenerle allineate).
"""
from __future__ import annotations

import os
import re
import shutil
import subprocess
import threading
from pathlib import Path

PAROLE = [("design", r"\b(sito|landing|design|grafica|demo|animazion|3d|interfaccia|ui|ux|logo|pagina)"),
          ("codice", r"\b(codice|software|app|bug|test|api|script|database|dashboard|deploy|bridge)"),
          ("ricerca", r"\b(cerca|ricerca|trova|analizza|confronta|studia|lead|clienti|concorren)")]
MODELLI = {"claude-code": {"semplice": ("sonnet", "low"), "ricerca": ("sonnet", "medium"), "codice": ("opus", "high"), "design": ("opus", "high")},
           "codex": {"semplice": ("gpt-5.6-luna", "low"), "ricerca": ("gpt-5.6-terra", "medium"), "codice": ("gpt-5.6-sol", "high"), "design": ("gpt-5.6-sol", "high")}}
SKILL = {"design": "Usa le skill ui-ux-pro-max e frontend-design, poi controlla con web-design-guidelines. Niente fatti inventati sul cliente (orari, prezzi, foto: 'da inserire').",
         "codice": "Scrivi il codice più semplice che funziona, con un test per la logica nuova.",
         "ricerca": "Solo fonti pubbliche, cita ogni fonte, nessun contatto con nessuno.", "semplice": ""}
TIMEOUT = 45 * 60
VIETATI = ("dangerously", "bypassPermissions", "danger-full-access")


def classifica(testo: str) -> str:
    return next((t for t, re_ in PAROLE if re.search(re_, testo, re.I)), "semplice")


def cartella_lavoro(task_id: int) -> Path:
    c = Path(os.environ.get("GUARDIAN_LAVORI", Path.home() / "guardian-lavori")) / f"task-{int(task_id)}"
    c.mkdir(parents=True, exist_ok=True)
    if not (c / ".git").exists():
        subprocess.run(["git", "init", "-q"], cwd=c, capture_output=True)
    return c


def compito(t: dict, tipo: str) -> str:
    parti = [f"Compito #{t['id']}: {t['titolo']}", t.get("descrizione") or "", f"Risultato atteso: {t['expected_result']}" if t.get("expected_result") else "",
             f"Criteri di completamento: {t['completion_criteria']}" if t.get("completion_criteria") else "", SKILL[tipo],
             "Regole: lavora SOLO in questa cartella. Nessun invio esterno (email, messaggi, post, pagamenti), nessun segreto nei file.",
             "Alla fine scrivi un rapporto di massimo 5 righe: cosa hai fatto, file creati, cosa resta."]
    return "\n\n".join(p for p in parti if p)


def comando(motore: str, binario: str, tipo: str, cartella: Path) -> list[str]:
    modello, effort = MODELLI[motore][tipo]
    if motore == "claude-code":
        cmd = [binario, "-p", "--permission-mode", "acceptEdits", "--model", modello, "--effort", effort, "--output-format", "text"]
    else:
        cmd = [binario, "exec", "--skip-git-repo-check", "-s", "workspace-write", "-m", modello,
               "-c", f'model_reasoning_effort="{effort}"', "-C", str(cartella), "-"]
    assert not any(v in a for a in cmd for v in VIETATI)  # nessun bypass dei permessi, mai
    return cmd


def esegui(t: dict, motore: str, binario: str) -> tuple[bool, str, list[str]]:
    tipo = classifica(f"{t['titolo']} {t.get('descrizione') or ''}")
    cartella = cartella_lavoro(t["id"])
    try:
        p = subprocess.run(comando(motore, binario, tipo, cartella), cwd=cartella, input=compito(t, tipo), capture_output=True,
                           text=True, encoding="utf-8", errors="replace", timeout=TIMEOUT)
        ok, uscita = p.returncode == 0, (p.stdout or p.stderr or "").strip()
    except (OSError, subprocess.TimeoutExpired) as e:
        ok, uscita = False, f"{type(e).__name__}: {e}"
    st = subprocess.run(["git", "status", "--porcelain"], cwd=cartella, capture_output=True, text=True)
    files = [r[3:] for r in st.stdout.splitlines() if r.strip()][:50]
    return ok, f"[{motore} {MODELLI[motore][tipo][0]}] {uscita[-900:]}", files


class Esecutore:
    """Da chiamare a ogni giro del bridge: prende al massimo un task per agente libero e lo lancia in un thread."""

    def __init__(self, client, agenti: list[tuple[str, str, object]]):
        self.client, self.in_corso = client, {}
        self.motori = {}
        for agent_id, _nome, coll in agenti:
            motore = getattr(coll, "tipo", "")
            binario = os.environ.get("GUARDIAN_CLAUDE_BIN" if motore == "claude-code" else "GUARDIAN_CODEX_BIN") or shutil.which("claude" if motore == "claude-code" else "codex")
            if motore in MODELLI and binario:
                self.motori[agent_id] = (motore, binario)

    def giro(self) -> None:
        liberi = [a for a in self.motori if not (a in self.in_corso and self.in_corso[a].is_alive())]
        if not liberi:
            return
        for t in self.client.call("bridge_pull_tasks") or []:
            a = t.get("assigned_agent_id")
            if t.get("stato") == "ready" and a in liberi:
                self.client.call("bridge_claim_task", agent_id=a, task_id=t["id"])  # running + evento task_started
                th = threading.Thread(target=self._lavora, args=(t, a), daemon=True)
                self.in_corso[a] = th; th.start(); liberi.remove(a)

    def _lavora(self, t: dict, agent_id: str) -> None:
        motore, binario = self.motori[agent_id]
        ok, rapporto, files = esegui(t, motore, binario)
        try:
            self.client.call("bridge_task_update", task_id=t["id"], stato="completed" if ok else "blocked", next_step=rapporto[:1000], files=files)
        except Exception as e:  # il risultato resta comunque nella cartella del task
            print(f"[guardian] aggiornamento task #{t['id']} non riuscito: {e}")
