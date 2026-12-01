"""Sessione Codex locale su stdio per applicare le decisioni dei proprietari del PC."""
from __future__ import annotations

import json
import os
import queue
import subprocess
import threading
import time
from pathlib import Path


def esegui_codex(binario, modello, effort, cartella, testo, approvati, ammissibile, stato_remoto, termina, timeout):
    negati = []
    errori = []
    risposte = []
    approvati = set(approvati)
    cartella = cartella.resolve()
    eventi = queue.Queue(maxsize=256)
    fine = threading.Event()

    with subprocess.Popen([binario, "app-server", "--listen", "stdio://"], cwd=cartella,
                          stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
                          text=True, encoding="utf-8", errors="replace", start_new_session=os.name != "nt") as p:
        def accoda(evento):
            while not fine.is_set():
                try:
                    eventi.put(evento, timeout=0.25)
                    return
                except queue.Full:
                    continue

        def leggi():
            for riga in p.stdout:
                if fine.is_set():
                    break
                try:
                    evento = json.loads(riga)
                except ValueError:
                    continue
                if isinstance(evento, dict):
                    accoda(evento)
            accoda(None)

        def invia(messaggio):
            p.stdin.write(json.dumps(messaggio, ensure_ascii=False) + "\n")
            p.stdin.flush()

        lettore = threading.Thread(target=leggi, daemon=True)
        lettore.start()
        scadenza = time.monotonic() + timeout
        controllo = time.monotonic()
        thread_id = None
        try:
            invia({"id": 1, "method": "initialize",
                   "params": {"clientInfo": {"name": "guardian_bridge", "version": "1"}}})
            while time.monotonic() < scadenza:
                if time.monotonic() >= controllo:
                    if stato_remoto() != "running":
                        return "cancelled", "Esecuzione interrotta", []
                    controllo = time.monotonic() + 3
                try:
                    msg = eventi.get(timeout=0.5)
                except queue.Empty:
                    continue
                if msg is None:
                    return "blocked", "La sessione Codex si è chiusa prima del rapporto.", negati
                metodo, ident = msg.get("method"), msg.get("id")
                dati = msg.get("params") or {}
                if metodo and ident is not None:
                    if metodo == "item/commandExecution/requestApproval":
                        comando, cwd = dati.get("command"), dati.get("cwd")
                        stesso_contesto = (dati.get("threadId") == thread_id and isinstance(cwd, str)
                                           and Path(cwd).resolve() == cartella)
                        valido = stesso_contesto and isinstance(comando, str) and ammissibile(comando)
                        decisione = "decline"
                        if valido and comando in approvati:
                            approvati.remove(comando)
                            decisione = "accept"
                        elif valido:
                            negati.append(comando)
                        invia({"id": ident, "result": {"decision": decisione}})
                    else:
                        # Nessuna approvazione persistente, di scrittura fuori cartella o di permessi generali.
                        invia({"id": ident, "error": {"code": -32601, "message": "Richiesta non supportata da Guardian"}})
                    continue
                if not metodo and msg.get("error"):
                    return "blocked", str(msg["error"].get("message", "Errore Codex")), negati
                risultato = msg.get("result") or {}
                if ident == 1:
                    invia({"method": "initialized"})
                    invia({"id": 2, "method": "thread/start", "params": {
                        "cwd": str(cartella), "model": modello, "sandbox": "workspace-write",
                        "approvalPolicy": "untrusted", "approvalsReviewer": "user",
                    }})
                elif ident == 2:
                    if (risultato.get("sandbox", {}).get("type") != "workspaceWrite"
                            or risultato.get("approvalPolicy") != "untrusted"
                            or risultato.get("approvalsReviewer") != "user"):
                        return "blocked", "Il profilo Codex richiesto non è disponibile.", negati
                    thread_id = risultato["thread"]["id"]
                    invia({"id": 3, "method": "turn/start", "params": {
                        "threadId": thread_id, "effort": effort,
                        "sandboxPolicy": {"type": "workspaceWrite", "writableRoots": [str(cartella)],
                                          "networkAccess": False, "excludeTmpdirEnvVar": True, "excludeSlashTmp": True},
                        "input": [{"type": "text", "text": testo, "text_elements": []}],
                    }})
                elif metodo == "item/completed" and dati.get("threadId") == thread_id:
                    item = dati.get("item") or {}
                    if item.get("type") == "agentMessage" and isinstance(item.get("text"), str):
                        risposte.append(item["text"])
                elif metodo == "error" and dati.get("threadId") == thread_id:
                    errori.append(str((dati.get("error") or {}).get("message", "Errore Codex")))
                elif metodo == "turn/completed" and dati.get("threadId") == thread_id:
                    turno = dati.get("turn") or {}
                    stato = "completed" if turno.get("status") == "completed" else "blocked"
                    testo_finale = "\n".join(risposte or errori)
                    return stato, testo_finale or turno.get("status", "Risposta vuota"), negati
            return "blocked", "Tempo massimo del task superato.", negati
        finally:
            fine.set()
            termina(p)
            lettore.join(timeout=1)
