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

import json
import os
import re
import shutil
import subprocess
import threading
from pathlib import Path

PAROLE = [("sicurezza", r"\b(sicurezz|vulnerabil|cyber|password|attacc|penetration|owasp|permess)"),
          ("revisione", r"\b(revision|rivedi|controlla il codice|review|audit)"),
          ("design", r"\b(sito|landing|design|grafica|demo|animazion|3d|interfaccia|ui|ux|logo|pagina)"),
          ("codice", r"\b(codice|software|app|bug|test|api|script|database|dashboard|deploy|bridge)"),
          ("clienti", r"\b(lead|clienti|client[ei]|aziende da contattare|prospect)"),
          ("vendite", r"\b(vend|preventiv|offerta|prezz|commercial|pitch)"),
          ("idee", r"\b(idee|idea|brainstorm|proposte|strategi|nome per)"),
          ("ricerca", r"\b(cerca|ricerca|trova|analizza|confronta|studia|concorren)")]
CATEGORIE = {c for c, _ in PAROLE} | {"semplice"}
POTENZA = {"codice": "forte", "sicurezza": "forte", "revisione": "forte", "design": "forte",
           "ricerca": "medio", "idee": "medio", "clienti": "medio", "vendite": "medio", "semplice": "leggero"}
MODELLI = {"claude-code": {"leggero": ("sonnet", "low"), "medio": ("sonnet", "medium"), "forte": ("opus", "high")},
           "codex": {"leggero": ("gpt-5.6-luna", "low"), "medio": ("gpt-5.6-terra", "medium"), "forte": ("gpt-5.6-sol", "high")}}
SKILL = {"design": "Usa le skill ui-ux-pro-max e frontend-design, poi controlla con web-design-guidelines. Niente fatti inventati sul cliente (orari, prezzi, foto: 'da inserire').",
         "codice": "Scrivi il codice più semplice che funziona, con un test per la logica nuova.",
         "sicurezza": "Controlla OWASP top 10, segreti nel codice, permessi e input non validati; elenca i problemi con gravità e correzione.",
         "revisione": "Rivedi il codice: bug, casi limite, sicurezza, codice inutile; ogni problema con file:riga e correzione minima.",
         "ricerca": "Solo fonti pubbliche, cita ogni fonte, nessun contatto con nessuno.",
         "clienti": "Solo fonti pubbliche, una riga per azienda con fonte; nessun contatto con nessuno.",
         "vendite": "Solo bozze: niente invii. Nessuna cifra promessa senza verifica.",
         "idee": "Proposte concrete e numerate, ognuna con il perché in una riga.", "semplice": ""}


def modello_per(motore: str, categoria: str) -> tuple[str, str]:
    return MODELLI[motore][POTENZA.get(categoria, "medio")]
TIMEOUT = 45 * 60
# comandi che partono senza chiedere (build, test, git locale); tutto il resto viene negato e finisce in "Da approvare"
SICURI = ["Bash(npm run build*)", "Bash(npm run test*)", "Bash(npm test*)", "Bash(npx vitest*)", "Bash(npx tsc*)",
          "Bash(python -m pytest*)", "Bash(git status*)", "Bash(git diff*)", "Bash(git add*)", "Bash(git commit*)", "Bash(git log*)", "Bash(ls*)",
          # approvati dal titolare il 01/12/2026 dopo il task #3: leggere le skill installate (solo lettura) e controlli di sintassi
          "Read(~/.claude/skills/**)", "Bash(node --check*)", "Bash(node --version*)", "Bash(python *ui-ux-pro-max/scripts/search.py*)"]
PERICOLOSI = [(r"\b(rm|del|rmdir|rd|format|mkfs|shred)\b|Remove-Item", "cancella file o dischi"),
              (r"(curl|wget|iwr|Invoke-WebRequest)[^|]*\|\s*(sh|bash|iex|powershell)", "scarica ed esegue codice"),
              (r"-enc(odedcommand)?\b|\breg(\.exe)?\s+(add|delete)|\bnet\s+user|schtasks|Set-ExecutionPolicy", "tocca il sistema o la sicurezza"),
              (r"\b(ssh|scp|ftp|git\s+push|npm\s+publish)\b", "manda dati fuori dal PC")]


def giudizio(cmd: str) -> str:
    """Giudizio di sicurezza a regole (gratuito e prevedibile): pericoloso / dubbio / probabilmente sicuro, con motivo."""
    for re_, motivo in PERICOLOSI:
        if re.search(re_, cmd, re.I):
            return f"PERICOLOSO: {motivo}"
    if re.search(r"\b(install|add|curl|wget|pip|npx|powershell|cmd)\b", cmd, re.I):
        return "DUBBIO: installa o scarica qualcosa, controlla il nome"
    return "PROBABILMENTE SICURO: non cancella, non scarica, non esce dal PC"


VIETATI = ("dangerously", "bypassPermissions", "danger-full-access")


def classifica(testo: str) -> str:
    m = re.search(r"^\s*Categoria:\s*(\w+)", testo, re.M)  # le parti del pianificatore dichiarano la loro categoria
    if m and m.group(1).lower() in CATEGORIE:
        return m.group(1).lower()
    return next((t for t, re_ in PAROLE if re.search(re_, testo, re.I)), "semplice")


def cartella_lavoro(task_id: int) -> Path:
    c = Path(os.environ.get("GUARDIAN_LAVORI", Path.home() / "guardian-lavori")) / f"task-{int(task_id)}"
    c.mkdir(parents=True, exist_ok=True)
    if not (c / ".git").exists():
        subprocess.run(["git", "init", "-q"], cwd=c, capture_output=True)
    return c


SBLOCCA = re.compile(r"Sblocca:\s*((?:#\d+[,\s]*)+)")


def sblocca(next_step: str | None) -> list[int]:
    m = SBLOCCA.search(next_step or "")
    return [int(n) for n in re.findall(r"#(\d+)", m.group(1))] if m else []


def contesto_precedente(next_step: str | None) -> str:
    """Il rapporto della parte precedente, lasciato da chi l'ha finita (senza la riga Sblocca)."""
    testo = SBLOCCA.sub("", next_step or "").strip()
    return testo if testo.startswith("Rapporto di #") else ""


def compito(t: dict, tipo: str) -> str:
    parti = [contesto_precedente(t.get("next_step")), f"Compito #{t['id']}: {t['titolo']}", t.get("descrizione") or "", f"Risultato atteso: {t['expected_result']}" if t.get("expected_result") else "",
             f"Criteri di completamento: {t['completion_criteria']}" if t.get("completion_criteria") else "", SKILL[tipo],
             "Regole: lavora SOLO in questa cartella. Nessun invio esterno (email, messaggi, post, pagamenti), nessun segreto nei file.",
             "Alla fine scrivi un rapporto di massimo 5 righe: cosa hai fatto, file creati, cosa resta."]
    return "\n\n".join(p for p in parti if p)


MARCA = "COMANDI DA APPROVARE: "


def approvati(t: dict) -> list[str]:
    """Comandi elencati dall'esecutore nel prossimo passo: rimettere il task su "Pronto" li approva (solo quelli, esatti)."""
    testo = t.get("next_step") or ""
    return re.findall(r"`([^`]+)`", testo.split("\n", 1)[0]) if testo.startswith(MARCA) else []


def comando(motore: str, binario: str, tipo: str, cartella: Path, extra: list[str] = ()) -> list[str]:
    modello, effort = modello_per(motore, tipo)
    if motore == "claude-code":
        cmd = [binario, "-p", "--permission-mode", "acceptEdits", "--model", modello, "--effort", effort, "--output-format", "json",
               "--allowedTools", *SICURI, *(f"Bash({c})" for c in extra)]
    else:
        cmd = [binario, "exec", "--skip-git-repo-check", "-s", "workspace-write", "-m", modello,
               "-c", f'model_reasoning_effort="{effort}"', "-C", str(cartella), "-"]
    assert not any(v in a for a in cmd for v in VIETATI)  # nessun bypass dei permessi, mai
    return cmd


def leggi_json_claude(testo: str) -> tuple[str, list[str]]:
    """Dal json di `claude -p` (oggetto o lista di eventi): testo finale e comandi negati."""
    try:
        d = json.loads(testo)
    except ValueError:
        return testo, []
    r = next((e for e in reversed(d) if isinstance(e, dict) and e.get("type") == "result"), {}) if isinstance(d, list) else d
    negati = [str((x.get("tool_input") or {}).get("command") or x.get("tool_name")) for x in r.get("permission_denials") or []]
    return str(r.get("result") or ""), negati


def esegui(t: dict, motore: str, binario: str) -> tuple[str, str, list[str]]:
    """Ritorna (stato del task, rapporto, file cambiati)."""
    tipo = classifica(t["titolo"] + "\n" + (t.get("descrizione") or ""))
    cartella = cartella_lavoro(t["id"])
    ok_cmd = approvati(t)
    testo = compito(t, tipo) + (("\n\nComandi approvati dal proprietario del PC (puoi lanciarli): " + "; ".join(ok_cmd)) if ok_cmd else "")
    try:
        p = subprocess.run(comando(motore, binario, tipo, cartella, ok_cmd), cwd=cartella, input=testo, capture_output=True,
                           text=True, encoding="utf-8", errors="replace", timeout=TIMEOUT)
        ok, uscita, negati = p.returncode == 0, (p.stdout or p.stderr or "").strip(), []
        if motore == "claude-code" and p.stdout:
            uscita, negati = leggi_json_claude(p.stdout)
    except (OSError, subprocess.TimeoutExpired) as e:
        ok, uscita, negati = False, f"{type(e).__name__}: {e}", []
    st = subprocess.run(["git", "status", "--porcelain"], cwd=cartella, capture_output=True, text=True)
    files = [r[3:] for r in st.stdout.splitlines() if r.strip()][:50]
    rapporto = f"[{motore} {modello_per(motore, tipo)[0]}] {uscita[-700:]}"
    if negati:  # l'agente voleva lanciare comandi fuori dalla lista sicura: decide il proprietario del PC
        rapporto = MARCA + "; ".join(f"`{c}` → {giudizio(c)}" for c in dict.fromkeys(negati) if "`" not in c and len(c) <= 300) + "\n" + rapporto
        return "needs_approval", rapporto, files
    return ("completed" if ok else "blocked"), rapporto, files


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
        stato, rapporto, files = esegui(t, motore, binario)
        try:
            # riletto ADESSO: la dashboard può aver scritto "Sblocca" dopo che il task è partito
            fresco = self.client.call("bridge_task_update", task_id=t["id"]) or {}
            t = {**t, "next_step": fresco.get("next_step") or t.get("next_step")}
            sb_mio = SBLOCCA.search(t.get("next_step") or "")  # va conservato anche se il task passa da "Da approvare"
            self.client.call("bridge_task_update", task_id=t["id"], stato=stato, files=files,
                             next_step=(rapporto[:900] + (f"\n{sb_mio.group(0).strip()}" if sb_mio else ""))[:1000])
            if stato == "completed":
                for figlio in sblocca(t.get("next_step")):  # la parte successiva parte, con questo rapporto come contesto
                    prima = self.client.call("bridge_task_update", task_id=figlio) or {}  # sola lettura: tiene il suo Sblocca
                    sb = SBLOCCA.search(prima.get("next_step") or "")
                    nota = f"Rapporto di #{t['id']}: {rapporto[:600]}" + (f"\n{sb.group(0).strip()}" if sb else "")
                    self.client.call("bridge_task_update", task_id=figlio, stato="ready", next_step=nota[:1000])
        except Exception as e:  # il risultato resta comunque nella cartella del task
            print(f"[guardian] aggiornamento task #{t['id']} non riuscito: {e}")
