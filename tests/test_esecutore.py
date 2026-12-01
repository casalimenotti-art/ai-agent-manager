import json
import os
import sys
import time

from bridge import esecutore


def finto_agente(tmp_path, codice=0):
    """Agente finto: salva argomenti e compito, crea un file nella cartella di lavoro, stampa un rapporto."""
    f = tmp_path / "agente.py"
    f.write_text("import sys, json, pathlib\n"
                 "pathlib.Path('index.html').write_text('<h1>ciao</h1>')\n"
                 f"open({str(tmp_path / 'args.json')!r}, 'w').write(json.dumps(sys.argv[1:] + [sys.stdin.read()]))\n"
                 f"print('Fatto: creato index.html'); sys.exit({codice})\n")
    if os.name == "nt":
        c = tmp_path / "agente.cmd"; c.write_text(f'@"{sys.executable}" "{f}" %*\n'); return str(c)
    sh = tmp_path / "agente.sh"; sh.write_text(f'#!/bin/sh\nexec "{sys.executable}" "{f}" "$@"\n'); sh.chmod(0o755); return str(sh)


class Client:
    def __init__(self, tasks): self.tasks, self.chiamate = tasks, []
    def call(self, nome, **kw):
        self.chiamate.append((nome, kw))
        return self.tasks if nome == "bridge_pull_tasks" else {}


class Coll:
    def __init__(self, tipo): self.tipo = tipo


def test_classifica_e_comandi_senza_bypass(tmp_path):
    assert esecutore.classifica("Realizza una demo del sito per Ottica Rossi") == "design"
    c = esecutore.comando("claude-code", "claude", "design", tmp_path)
    assert c[c.index("--permission-mode") + 1] == "acceptEdits" and c[c.index("--model") + 1] == "opus"
    x = esecutore.comando("codex", "codex", "semplice", tmp_path)
    assert x[x.index("-s") + 1] == "workspace-write" and not any("dangerously" in a or "full-access" in a for a in c + x)


def test_task_ready_assegnato_parte_e_si_chiude(tmp_path, monkeypatch):
    monkeypatch.setenv("GUARDIAN_LAVORI", str(tmp_path / "lavori"))
    monkeypatch.setenv("GUARDIAN_CLAUDE_BIN", finto_agente(tmp_path))
    tasks = [{"id": 7, "titolo": "Sito demo per Bar Sole", "descrizione": "landing moderna", "stato": "ready", "assigned_agent_id": "menotti-claude"},
             {"id": 8, "titolo": "altro", "stato": "ready", "assigned_agent_id": "amico1-codex"},  # non di questo PC
             {"id": 9, "titolo": "pianificato", "stato": "planned", "assigned_agent_id": "menotti-claude"}]
    cl = Client(tasks)
    e = esecutore.Esecutore(cl, [("menotti-claude", "Claude", Coll("claude-code"))])
    e.giro()
    e.in_corso["menotti-claude"].join(30)
    nomi = [n for n, _ in cl.chiamate]
    assert ("bridge_claim_task", {"agent_id": "menotti-claude", "task_id": 7}) in cl.chiamate and nomi.count("bridge_claim_task") == 1
    upd = [kw for n, kw in cl.chiamate if n == "bridge_task_update"][0]
    assert upd["task_id"] == 7 and upd["stato"] == "completed" and "index.html" in upd["files"] and "Fatto" in upd["next_step"]
    args = json.loads((tmp_path / "args.json").read_text())
    assert "Bar Sole" in args[-1] and "ui-ux-pro-max" in args[-1]  # compito via stdin con le skill giuste
    assert (tmp_path / "lavori" / "task-7" / ".git").exists()


def test_agente_che_fallisce_blocca_il_task(tmp_path, monkeypatch):
    monkeypatch.setenv("GUARDIAN_LAVORI", str(tmp_path / "lavori"))
    monkeypatch.setenv("GUARDIAN_CODEX_BIN", finto_agente(tmp_path, codice=1))
    cl = Client([{"id": 3, "titolo": "cerca clienti", "stato": "ready", "assigned_agent_id": "amico1-codex"}])
    e = esecutore.Esecutore(cl, [("amico1-codex", "Codex", Coll("codex"))])
    e.giro(); e.in_corso["amico1-codex"].join(30)
    e.giro()  # il task non è più "nuovo" per questo client finto, ma l'agente è libero: nessun crash
    upd = [kw for n, kw in cl.chiamate if n == "bridge_task_update"][0]
    assert upd["stato"] == "blocked"
