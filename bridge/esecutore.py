"""Esecutore: lancia sul PC i task "ready" che la dashboard ha assegnato a un agente di questo PC.

Attivo solo con GUARDIAN_ESEGUI=1 nel .env del PC (il proprietario sceglie). Un task alla volta per agente.
- Cartella di lavoro dedicata: ~/guardian-lavori/task-<id>/ (git init, così ogni modifica si può annullare).
  Con GUARDIAN_REPO=<clone del repo> è invece una copia del progetto sul branch guardian/task-<id>;
  a lavoro completato il bridge fa commit e push di quel branch (mai su main, il merge lo decide una persona).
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
import signal
import subprocess
import tempfile
import threading
import time
import unicodedata
from pathlib import Path

from bridge.codex_app_server import esegui_codex
from bridge.collectors.base import redigi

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
           "codex": {"leggero": ("gpt-5.6-luna", "low"), "medio": ("gpt-5.6-terra", "medium"), "forte": ("gpt-5.6-sol", "high")},
           # IA locale: un solo modello, scelto sul PC (GUARDIAN_OLLAMA_MODELLO); solo testo, nessun comando
           "ollama": {p: (os.environ.get("GUARDIAN_OLLAMA_MODELLO", "qwen3.5:4b"), "locale") for p in ("leggero", "medio", "forte")}}
ISTRUZIONI = {"design": "Niente fatti inventati sul cliente (orari, prezzi, foto: 'da inserire').",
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


WIP_OGNI = 600  # secondi tra un salvataggio automatico e l'altro del lavoro in corso


def classifica(testo: str) -> str:
    m = re.search(r"^\s*Categoria:\s*(\w+)", testo, re.M)  # le parti del pianificatore dichiarano la loro categoria
    if m and m.group(1).lower() in CATEGORIE:
        return m.group(1).lower()
    return next((t for t, re_ in PAROLE if re.search(re_, testo, re.I)), "semplice")


def cartella_lavoro(task_id: int) -> Path:
    c = Path(os.environ.get("GUARDIAN_LAVORI", Path.home() / "guardian-lavori")) / f"task-{int(task_id)}"
    repo = os.environ.get("GUARDIAN_REPO")
    if repo and not c.exists():  # copia del progetto su un branch del task (git worktree), non una cartella vuota
        subprocess.run(["git", "-C", repo, "worktree", "prune"], capture_output=True)  # cartelle di task cancellate a mano
        subprocess.run(["git", "-C", repo, "fetch", "-q", "origin"], capture_output=True, timeout=120)
        ramo = f"guardian/task-{int(task_id)}"
        base = os.environ.get("GUARDIAN_REPO_BASE", "origin/claude/gallant-sagan-fwncjr")
        r = subprocess.run(["git", "-C", repo, "worktree", "add", "-q", "-B", ramo, str(c), base],
                           capture_output=True, text=True)
        if r.returncode:
            raise OSError(f"git worktree: {r.stderr.strip()[:300]}")
        # task ripreso da un PC spento: i file salvati da salva_wip tornano come modifiche, così la consegna li vede tutti
        if subprocess.run(["git", "-C", str(c), "rev-parse", "--verify", "-q", f"origin/{ramo}-wip"], capture_output=True).returncode == 0:
            subprocess.run(["git", "-C", str(c), "checkout", f"origin/{ramo}-wip", "--", "."], capture_output=True)
        return c
    c.mkdir(parents=True, exist_ok=True)
    if not (c / ".git").exists():
        subprocess.run(["git", "init", "-q"], cwd=c, capture_output=True)
    return c


def salva_wip(cartella: Path, task_id: int) -> bool:
    """Durante il lavoro: fotografia dei file sul branch guardian/task-N-wip. Non tocca la cartella né il branch dell'agente;
    se il PC si spegne, chi riprende il task riparte da qui (vedi cartella_lavoro)."""
    fd, indice = tempfile.mkstemp(prefix="guardian-wip-"); os.close(fd); os.unlink(indice)  # git vuole un indice nuovo, non un file vuoto
    git = lambda *a: subprocess.run(["git", *a], cwd=cartella, capture_output=True, text=True, timeout=120,
                                    env={**os.environ, "GIT_INDEX_FILE": indice})
    try:
        git("read-tree", "HEAD"); git("add", "-A")
        albero = git("write-tree").stdout.strip()
        ultimo = f"refs/guardian-wip/task-{int(task_id)}"  # ultimo salvataggio riuscito, solo locale
        if not albero or albero in (git("rev-parse", "-q", "HEAD^{tree}").stdout.strip(), git("rev-parse", "-q", f"{ultimo}^{{tree}}").stdout.strip()):
            return False  # niente di nuovo
        sha = git("commit-tree", albero, "-p", "HEAD", "-m", f"Task #{int(task_id)}: lavoro in corso (salvataggio automatico)").stdout.strip()
        if not sha or git("push", "-q", "-f", "origin", f"{sha}:refs/heads/guardian/task-{int(task_id)}-wip").returncode:
            return False
        git("update-ref", ultimo, sha)
        return True
    except subprocess.TimeoutExpired:
        return False
    finally:
        Path(indice).unlink(missing_ok=True)


def consegna(cartella: Path, t: dict) -> str:
    """Modalità repo: il bridge (fuori dalla sandbox dell'agente) fa commit e push del branch del task."""
    git = lambda *a: subprocess.run(["git", *a], cwd=cartella, capture_output=True, text=True, timeout=120)
    try:
        git("add", "-A")
        c = git("commit", "-q", "-m", f"Task #{t['id']}: {t['titolo'][:70]}")
        if c.returncode:
            return f"Commit non riuscito: {(c.stderr or c.stdout).strip()[:200]}"
        p = git("push", "-q", "-u", "origin", "HEAD")
    except subprocess.TimeoutExpired:
        return "Consegna interrotta: git non ha risposto in 2 minuti (rete?). Le modifiche restano nella cartella del task."
    ramo = git("branch", "--show-current").stdout.strip()
    if p.returncode == 0:  # i salvataggi automatici non servono più
        git("push", "-q", "origin", "--delete", f"{ramo}-wip")
    return f"Consegnato sul branch {ramo}" if p.returncode == 0 else f"Commit fatto su {ramo}, push non riuscito: {p.stderr.strip()[:200]}"


SBLOCCA = re.compile(r"Sblocca:\s*((?:#\d+[,\s]*)+)")


def sblocca(next_step: str | None) -> list[int]:
    m = SBLOCCA.search(next_step or "")
    return [int(n) for n in re.findall(r"#(\d+)", m.group(1))] if m else []


def contesto_precedente(next_step: str | None) -> str:
    """Il rapporto della parte precedente, lasciato da chi l'ha finita (senza la riga Sblocca)."""
    testo = SBLOCCA.sub("", next_step or "").strip()
    return testo if testo.startswith("Rapporto di #") else ""


def catalogo_skill(motore: str, casa: Path | None = None) -> dict[str, str]:
    """Legge solo i metadati dei file SKILL.md presenti sul PC che esegue il lavoro."""
    casa = casa or Path.home()
    base = Path(os.environ.get("CODEX_HOME", casa / ".codex")) if motore == "codex" else casa / ".claude"
    percorsi = [*sorted((base / "skills").glob("*/SKILL.md")),
                *sorted((base / "skills" / ".system").glob("*/SKILL.md")),
                *sorted((base / "plugins" / "cache").glob("*/*/*/skills/*/SKILL.md"))]
    elenco = {}
    for percorso in percorsi:
        try:
            with percorso.open(encoding="utf-8", errors="replace") as f:
                metadati = f.read(8192).split("---", 2)
        except OSError:
            continue
        if len(metadati) != 3 or metadati[0].strip():
            continue
        nome = re.search(r"^name:[ \t]*['\"]?([a-z0-9][a-z0-9-]{0,80})['\"]?[ \t]*$", metadati[1], re.M)
        descrizione = re.search(r"^description:[ \t]*(.*(?:\n[ \t]+[^\n]+)*)", metadati[1], re.M)
        if nome and descrizione:
            elenco.setdefault(nome[1], descrizione[1])
    return elenco


def scegli_skill(testo: str, categoria: str, catalogo: dict[str, str]) -> list[str]:
    def termini(testo: str) -> set[str]:
        base = unicodedata.normalize("NFKD", testo.lower())
        return set(re.findall(r"[a-z]{4,}", "".join(c for c in base if not unicodedata.combining(c))))

    termini_lavoro = termini(testo + " " + categoria)
    preferite = ("frontend-design", "web-design-guidelines", "ui-ux-pro-max") if categoria == "design" else ()
    scelte = [nome for nome in preferite if nome in catalogo]
    punteggi = []
    for nome, descrizione in catalogo.items():
        if nome in scelte:
            continue
        peso = 3 * len(termini(nome) & termini_lavoro) + len(termini(descrizione) & termini_lavoro)
        if peso >= 2:
            punteggi.append((-peso, nome))
    return (scelte + [nome for _, nome in sorted(punteggi)])[:3]


def testo_memoria(voci: list[dict], massimo: int = 1500) -> str:
    """Le correzioni e regole condivise che valgono per questo lavoro, corte: mai tutto il cervello nel prompt."""
    righe = [f"- [{v['kind']}] {' '.join(str(v['content']).split())[:300]}" for v in voci]
    testo = "Regole e correzioni condivise da rispettare:\n" + "\n".join(righe)
    return testo[:massimo] if righe else ""


def compito(t: dict, tipo: str, skill: tuple[str, ...] | list[str] = ()) -> str:
    parti = [t.get("memoria") or "", contesto_precedente(t.get("next_step")), f"Compito #{t['id']}: {t['titolo']}", t.get("descrizione") or "", f"Risultato atteso: {t['expected_result']}" if t.get("expected_result") else "",
             f"Criteri di completamento: {t['completion_criteria']}" if t.get("completion_criteria") else "", ISTRUZIONI[tipo],
             "Usa le skill installate: " + ", ".join(skill) if skill else "",
             "Regole: lavora SOLO in questa cartella. Nessun invio esterno (email, messaggi, post, pagamenti), nessun segreto nei file.",
             "Alla fine scrivi un rapporto di massimo 5 righe: cosa hai fatto, file creati, cosa resta."]
    return "\n\n".join(p for p in parti if p)


COMANDO_ESATTO = re.compile(r"[A-Za-z0-9_./:=@,+-]+(?: [A-Za-z0-9_./:=@,+-]+)*")


def ammissibile(comando: str) -> bool:
    return (len(comando) <= 300 and bool(COMANDO_ESATTO.fullmatch(comando))
            and redigi(comando, 300) == comando and not giudizio(comando).startswith("PERICOLOSO"))


def comando(motore: str, binario: str, tipo: str, cartella: Path, extra: list[str] = ()) -> list[str]:
    modello, effort = modello_per(motore, tipo)
    if motore == "claude-code":
        cmd = [binario, "-p", "--permission-mode", "acceptEdits", "--model", modello, "--effort", effort, "--output-format", "json",
               "--allowedTools", *SICURI, *(f"Bash({c})" for c in extra if ammissibile(c))]
    else:
        cmd = [binario, "-a", "never", "exec", "--skip-git-repo-check", "-s", "workspace-write", "-m", modello,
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


def termina_processo(processo: subprocess.Popen, raccogli_output: bool = True) -> None:
    if os.name == "nt":
        subprocess.run(["taskkill", "/PID", str(processo.pid), "/T", "/F"], capture_output=True, timeout=10)
        if processo.poll() is None:
            processo.kill()
    else:
        try:
            os.killpg(processo.pid, signal.SIGKILL)
        except ProcessLookupError:
            pass
    if raccogli_output:
        processo.communicate()
    else:
        processo.wait(timeout=10)


def esegui(t: dict, motore: str, binario: str, comandi=(), stato_remoto=None) -> tuple[str, str, list[str], list[str], Path]:
    """Esegue il lavoro e restituisce esito, rapporto, file, richieste e cartella."""
    titolo = t["titolo"] + "\n" + (t.get("descrizione") or "")
    tipo = classifica(titolo)
    try:
        cartella = cartella_lavoro(t["id"])
    except (OSError, subprocess.SubprocessError) as e:  # senza questo il task resterebbe "in corso" per sempre
        return "blocked", f"Cartella di lavoro non pronta: {e}", [], [], Path()
    skill = [] if motore == "ollama" else scegli_skill(titolo, tipo, catalogo_skill(motore))
    testo = compito(t, tipo, skill)
    if comandi:
        testo += "\n\nComandi approvati dal proprietario del PC: " + "; ".join(comandi)
    negati = []
    try:
        modello, effort = modello_per(motore, tipo)
        if motore == "ollama":  # solo testo: la risposta va in RISULTATO.md, poi la rivede Claude o Codex
            from bridge.ia_locale import chiedi
            uscita = chiedi(testo, parole=250)  # breve: il revisore la riceve intera nel contesto (max ~900 caratteri)
            (cartella / "RISULTATO.md").write_text(uscita + "\n", encoding="utf-8")
            ok = bool(uscita)
        elif motore == "codex" and stato_remoto:
            esito, uscita, negati = esegui_codex(binario, modello, effort, cartella, testo, comandi,
                                                ammissibile, stato_remoto, lambda p: termina_processo(p, False), TIMEOUT)
            if esito == "cancelled":
                return esito, uscita, [], [], cartella
            ok = esito == "completed"
        else:
            with subprocess.Popen(comando(motore, binario, tipo, cartella, comandi), cwd=cartella,
                                  stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                                  text=True, encoding="utf-8", errors="replace", start_new_session=os.name != "nt") as p:
                scadenza, dati = time.monotonic() + TIMEOUT, testo
                try:
                    while True:
                        attesa = scadenza - time.monotonic()
                        if attesa <= 0:
                            raise TimeoutError("Tempo massimo del task superato")
                        try:
                            stdout, stderr = p.communicate(dati, timeout=min(attesa, 3) if stato_remoto else attesa)
                            break
                        except subprocess.TimeoutExpired:
                            dati = None  # communicate() ha già acquisito lo stdin
                            if stato_remoto and stato_remoto() != "running":
                                return "cancelled", "Esecuzione interrotta", [], [], cartella
                finally:
                    if p.poll() is None:
                        termina_processo(p)
            ok, uscita = p.returncode == 0, (stdout or stderr or "").strip()
            if motore == "claude-code" and stdout:
                uscita, negati = leggi_json_claude(stdout)
    except (OSError, TimeoutError) as e:
        ok, uscita = False, f"{type(e).__name__}: {e}"
    st = subprocess.run(["git", "status", "--porcelain"], cwd=cartella, capture_output=True, text=True)
    files = [r[3:] for r in st.stdout.splitlines() if r.strip()][:50]
    uscita = redigi(uscita, len(uscita))
    uscita = uscita[:900] if motore == "ollama" else uscita[-700:]  # Ollama: conta l'inizio, va intero al revisore
    rapporto = f"[{motore} {modello_per(motore, tipo)[0]}] {uscita}"
    if ok and files and not negati and os.environ.get("GUARDIAN_REPO"):
        rapporto += "\n" + consegna(cartella, t)
    if negati:
        richieste = [c for c in dict.fromkeys(negati) if ammissibile(c)][:10]
        if richieste:
            return "needs_approval", rapporto, files, richieste, cartella
        return "blocked", "L'agente ha richiesto comandi che il bridge non può autorizzare. " + rapporto, files, [], cartella
    return ("completed" if ok else "blocked"), rapporto, files, [], cartella


RIPROVA_PAUSA = 5


def riprova(f, volte=3):
    """Scrittura finale del task: un errore di rete passeggero non deve lasciarlo appeso in «running»."""
    for i in range(volte):
        try:
            return f()
        except OSError as e:  # URLError, timeout, connessione chiusa
            if i == volte - 1:
                raise
            print(f"[guardian] rete instabile, riprovo tra {RIPROVA_PAUSA} s: {e}")
            time.sleep(RIPROVA_PAUSA)


class Esecutore:
    """Da chiamare a ogni giro del bridge: prende al massimo un task per agente libero e lo lancia in un thread."""

    def __init__(self, client, agenti: list[tuple[str, str, object]]):
        self.client, self.in_corso = client, {}
        self.collector = {agent_id: coll for agent_id, _n, coll in agenti}
        self.motori = {}
        for agent_id, _nome, coll in agenti:
            motore = getattr(coll, "tipo", "")
            if motore == "api":  # IA locale Ollama (tipo "api" nel database)
                from bridge.collectors.ollama import url_ollama
                self.motori[agent_id] = ("ollama", url_ollama())
                continue
            binario = os.environ.get("GUARDIAN_CLAUDE_BIN" if motore == "claude-code" else "GUARDIAN_CODEX_BIN") or shutil.which("claude" if motore == "claude-code" else "codex")
            if motore in MODELLI and binario:
                self.motori[agent_id] = (motore, binario)

    def giro(self) -> None:
        # Freni presi da Paperclip: pausa (file ~/guardian-pausa) e tetto di task al giorno per agente (GUARDIAN_MAX_TASK_GIORNO, 0 = nessuno).
        if Path(os.environ.get("GUARDIAN_PAUSA", Path.home() / "guardian-pausa")).exists():
            return
        oggi = time.strftime("%Y-%m-%d")
        if getattr(self, "giorno", None) != oggi:
            self.giorno, self.fatti_oggi = oggi, {}
        tetto = int(os.environ.get("GUARDIAN_MAX_TASK_GIORNO", "0") or 0)
        liberi = [a for a in self.motori if not (a in self.in_corso and self.in_corso[a].is_alive())
                  and not (tetto and self.fatti_oggi.get(a, 0) >= tetto)]
        if not liberi:
            return
        for t in self.client.call("bridge_pull_tasks") or []:
            a = t.get("assigned_agent_id")
            if t.get("stato") == "ready" and a in liberi:
                try:
                    preso = self.client.call("bridge_claim_task", agent_id=a, task_id=t["id"])
                except RuntimeError as e:
                    # Un altro bridge può aver preso o fermato lo stesso task.
                    print(f"[guardian] task #{t['id']} non preso: {e}")
                    continue
                t = {**t, **(preso or {})}
                th = threading.Thread(target=self._lavora, args=(t, a), daemon=True)
                self.in_corso[a] = th; th.start(); liberi.remove(a)
                self.fatti_oggi[a] = self.fatti_oggi.get(a, 0) + 1

    def memoria(self, t: dict) -> str:
        try:
            voci = self.client.call("bridge_memoria_pertinente", ruolo=classifica(t["titolo"] + "\n" + (t.get("descrizione") or "")),
                                    q=t["titolo"], project_id=t.get("project_id")) or []
        except Exception:  # database senza migrazione 010 o rete giù: il lavoro parte lo stesso
            return ""
        return testo_memoria(voci)

    def _lavora(self, t: dict, agent_id: str) -> None:
        motore, binario = self.motori[agent_id]
        coll = self.collector.get(agent_id)
        if coll is not None and hasattr(coll, "occupato"):
            coll.occupato = True  # Ollama non ha hook: il suo stato "al lavoro" lo dice l'esecutore
        controllo = {"agent_id": agent_id, "task_id": t["id"]}

        def aggiorna():
            return self.client.call("bridge_stato_esecuzione", **controllo) or {}

        def stato_remoto():  # un singhiozzo di rete (timeout SSL) non blocca il task: si ricontrolla dopo 3 s
            try:
                return aggiorna().get("stato")
            except OSError as e:  # URLError e timeout sono OSError
                print(f"[guardian] stato del task #{t['id']} non letto, riprovo: {e}")
                return "running"

        try:
            try:
                fresco = aggiorna()
            except (RuntimeError, AttributeError) as e:
                if not isinstance(e, AttributeError) and "PGRST202" not in str(e):
                    raise
                fresco = {}  # compatibilità con database precedenti alla migrazione 009
            v2 = "stato" in fresco
            if v2 and fresco["stato"] != "running":
                self.client.call("bridge_termina_esecuzione", **controllo, stato="blocked", rapporto="", prossimo="", files=[])
                return
            comandi = []
            if v2:
                comandi = [c for c in self.client.call("bridge_prendi_comandi", **controllo) or [] if ammissibile(c)]
            t = {**t, "memoria": self.memoria(t)}
            fine = threading.Event()
            if os.environ.get("GUARDIAN_REPO") and motore != "ollama":
                def wip():  # salvataggio ogni 10 minuti finché il task gira
                    while not fine.wait(WIP_OGNI):
                        c = Path(os.environ.get("GUARDIAN_LAVORI", Path.home() / "guardian-lavori")) / f"task-{int(t['id'])}"
                        if c.exists():
                            salva_wip(c, t["id"])
                threading.Thread(target=wip, daemon=True).start()
            try:
                stato, rapporto, files, negati, cartella = esegui(
                    t, motore, binario, comandi, stato_remoto if v2 else None,
                )
            finally:
                fine.set()
            if negati:
                if v2 and self.client.call("bridge_richiedi_comandi", **controllo, cartella=redigi(str(cartella), 500),
                                           richieste=[{"comando": c, "giudizio": giudizio(c)} for c in negati]):
                    return
                stato, rapporto = "blocked", "Comandi sospesi. Il centro approvazioni del bridge non è disponibile. " + rapporto
            fresco = riprova(aggiorna) if v2 else self.client.call("bridge_task_update", task_id=t["id"]) or {}
            t = {**t, "next_step": fresco.get("next_step") or t.get("next_step")}
            sb_mio = SBLOCCA.search(t.get("next_step") or "")
            prossimo = (rapporto[:900] + (f"\n{sb_mio.group(0).strip()}" if sb_mio else ""))[:1000]
            if v2:
                scritto = riprova(lambda: self.client.call("bridge_termina_esecuzione", **controllo,
                                                           stato="blocked" if stato == "cancelled" else stato,
                                                           rapporto=rapporto, files=files, prossimo=prossimo))
                if not scritto:
                    return
            else:
                self.client.call("bridge_task_update", task_id=t["id"], stato=stato, files=files, next_step=prossimo)
            if stato == "completed" and (ramo := re.search(r"^Consegnato sul branch (\S+)", rapporto, re.M)):
                try:  # per il pianeta GitHub della dashboard; se non riesce il lavoro è comunque consegnato
                    self.client.call("bridge_event", event_type="repo_push", message=f"Push del task #{t['id']} sul branch {ramo[1]}",
                                     task_id=t["id"], files=files, external_key=None)
                except Exception as e:
                    print(f"[guardian] evento repo_push non scritto: {e}")
            if stato == "completed":
                for figlio in sblocca(t.get("next_step")):  # la parte successiva parte, con questo rapporto come contesto
                    prima = self.client.call("bridge_task_update", task_id=figlio) or {}  # sola lettura: tiene il suo Sblocca
                    sb = SBLOCCA.search(prima.get("next_step") or "")
                    nota = f"Rapporto di #{t['id']}: {rapporto[:900]}" + (f"\n{sb.group(0).strip()}" if sb else "")
                    try:
                        self.client.call("bridge_task_update", task_id=figlio, stato="ready", next_step=nota[:1000])
                    except RuntimeError as e:  # "unisci e rivedi" aspetta anche altre parti: la sblocca l'ultima che finisce
                        print(f"[guardian] #{figlio} non ancora sbloccato: {e}")
        except Exception as e:  # il risultato resta comunque nella cartella del task
            print(f"[guardian] aggiornamento task #{t['id']} non riuscito: {e}")
        finally:
            if coll is not None and hasattr(coll, "occupato"):
                coll.occupato = False
