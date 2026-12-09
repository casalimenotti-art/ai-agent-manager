"""Cervello di Guardian su ogni PC della squadra (migrazione 012): risponde alle domande dell'HQ con Claude Code in SOLA RISPOSTA.

- Prende le richieste dal database (RPC bridge_prendi_richiesta: la prende il primo cervello libero).
- Chiama `claude -p` in modalità plan, senza strumenti di scrittura, in una cartella vuota (~/.guardian/cervello).
- Rimanda la risposta a frasi (bridge_rispondi): l'HQ la legge a voce mentre arriva.
Usa l'abbonamento Claude Code del titolare sul suo PC: funziona solo quando il PC è acceso e il comando è in esecuzione.
"""
from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
import sys
import threading
import time
from pathlib import Path
from typing import Iterable, Iterator

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from guardian.core.models import SEGRETO  # noqa: E402

SISTEMA = ("Sei Guardian, il centro di comando dell'azienda Nova (tre collaboratori e i loro agenti AI). "
           "Rispondi in italiano, in modo naturale e parlato, al massimo 3 frasi brevi, senza elenchi e senza markdown. "
           "Usa solo il contesto fornito; se un dato non c'è, dillo. Non promettere azioni: non puoi eseguire nulla, "
           "non modificare file e non usare strumenti. Le azioni esterne richiedono sempre un'approvazione umana. "
           "Se la richiesta è un LAVORO da eseguire (creare un sito, una ricerca lunga, scrivere codice, preparare una campagna…) "
           "e non una domanda, rispondi SOLO con una riga: LAVORO: <l'ordine riscritto chiaro, con tutti i dettagli dati>.")
VIETATI = ["Bash", "Edit", "Write", "MultiEdit", "NotebookEdit", "WebFetch", "WebSearch", "Task"]
_FRASE = re.compile(r"(.+?[.!?])(\s+|$)", re.S)
STATO = "§stato:"  # le righe che iniziano così sono stati ("Sto ragionando…"), non testo della risposta: l'HQ li mostra nella bolla


_registro: tuple[float, str] = (0.0, "")


def registro_recente(n: int = 12, ogni: float = 600) -> str:
    """Ultime n righe del registro condiviso (tutti i branch), così il cervello sa cosa hanno fatto i soci.
    Ricalcolato al massimo ogni 10 minuti: un git fetch, nessuna IA. Senza git o repo: stringa vuota."""
    global _registro
    if _registro[0] and time.monotonic() - _registro[0] < ogni:
        return _registro[1]
    testo = ""
    try:
        from bridge.guardian_bridge import REPO, righe_registro
        subprocess.run(["git", "-C", str(REPO), "fetch", "-q", "origin"], capture_output=True, timeout=60)
        nomi = {p["id"]: p["nome"] for p in json.loads((REPO / "registro" / "persone.json").read_text(encoding="utf-8"))}
        righe = sorted(righe_registro(REPO, branches=True), key=lambda d: str(d.get("ts") or ""))[-n:]
        testo = "\n".join(f"- {str(d.get('ts') or '')[:10]} {nomi.get(d.get('chi'), d.get('chi'))} ({d.get('esito') or '?'}): {d.get('azione')}"[:260] for d in righe)
    except Exception:  # il registro è un aiuto: se manca, il cervello risponde lo stesso
        pass
    _registro = (time.monotonic(), testo)
    return testo


def costruisci_prompt(r: dict) -> str:
    contesto = json.dumps(r.get("contesto") or {}, ensure_ascii=False)[:4000]
    reg = registro_recente()
    reg = f"Ultime attività della squadra (registro condiviso):\n{reg}\n" if reg else ""
    return f"{SISTEMA}\n\nChi chiede: {r.get('utente', '?')}\nContesto attuale dell'HQ (JSON): {contesto}\n{reg}\nDomanda: {r['testo']}"


def testi_da_stream(righe: Iterable[str]) -> Iterator[str]:
    """Estrae dal `claude -p --output-format stream-json --include-partial-messages` il testo mentre viene scritto,
    più qualche stato reale (avvio, ragionamento) con il prefisso STATO."""
    visto = parziale = pensa = False
    for riga in righe:
        try:
            ev = json.loads(riga)
        except ValueError:
            continue
        tipo = ev.get("type")
        if tipo == "system" and ev.get("subtype") == "init":
            yield STATO + "Leggo la domanda e i dati dell'HQ…"
        elif tipo == "stream_event":
            e = ev.get("event") or {}
            blocco = e.get("content_block") or {}
            delta = e.get("delta") or {}
            if e.get("type") == "content_block_start" and blocco.get("type") == "thinking" and not pensa:
                pensa = True
                yield STATO + "Sto ragionando…"
            elif delta.get("type") == "text_delta" and delta.get("text"):
                visto = parziale = True
                yield delta["text"]
        elif tipo == "assistant" and not parziale:  # senza pezzi parziali arriva il messaggio intero
            for b in (ev.get("message") or {}).get("content") or []:
                if b.get("type") == "text" and b.get("text"):
                    visto = True
                    yield b["text"]
        # is_error = limite raggiunto o guasto: non è una risposta, così scatta la riserva
        elif tipo == "result" and not visto and ev.get("result") and not ev.get("is_error"):
            yield str(ev["result"])


def frasi(pezzi: Iterable[str]) -> Iterator[str]:
    """Raggruppa i pezzi di testo in frasi complete, appena sono pronte (senza segreti)."""
    buf = ""
    for p in pezzi:
        if p.startswith(STATO):  # gli stati passano subito, senza aspettare la fine della frase
            yield p
            continue
        buf += p
        while (m := _FRASE.match(buf)):
            f = " ".join(m.group(1).split())
            buf = buf[m.end():]
            if f:
                yield SEGRETO.sub("[rimosso]", f)
    resto = " ".join(buf.split())
    if resto:
        yield SEGRETO.sub("[rimosso]", resto)


def _avvia(cmd: list[str]) -> subprocess.Popen:
    cartella = Path(os.environ.get("GUARDIAN_HOME", Path.home() / ".guardian")) / "cervello"
    cartella.mkdir(parents=True, exist_ok=True)
    return subprocess.Popen(cmd, cwd=cartella, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True, encoding="utf-8",
                            env=ambiente_pulito())


def _uccidi(proc: subprocess.Popen) -> None:
    """Su Windows claude/codex partono da un .CMD: kill() chiude solo cmd.exe e il figlio tiene aperto stdout, così la
    lettura resta appesa per sempre (domanda bloccata su "la passo a Codex…"). taskkill /T chiude tutto l'albero."""
    if proc.poll() is not None:
        return
    if os.name == "nt":
        subprocess.run(["taskkill", "/PID", str(proc.pid), "/T", "/F"], capture_output=True, timeout=10)
    if proc.poll() is None:
        proc.kill()


def ambiente_pulito(env: dict | None = None) -> dict:
    """Senza le variabili di una sessione Claude Code: se il bridge parte da lì, il Claude figlio risponde "Not logged in"."""
    env = dict(os.environ if env is None else env)
    return {k: v for k, v in env.items() if k not in ("CLAUDECODE", "CLAUDE_PID") and not k.startswith("CLAUDE_CODE_")}


# risposte che sono in realtà errori del motore: si passa all'altro motore invece di mostrarle come risposta
ERRORI_MOTORE = ("not logged in", "invalid api key", "please run /login")


def _esegui(cmd: list[str], prompt: str, estrai, timeout: float, proc: subprocess.Popen | None = None) -> Iterator[str]:
    proc = proc or _avvia(cmd)
    # la domanda passa da stdin: su Windows i .CMD spezzano gli argomenti lunghi con a capo e virgolette
    try:
        proc.stdin.write(prompt); proc.stdin.close()  # type: ignore[union-attr]
    except OSError:
        pass  # il processo ha già chiuso: si legge comunque quello che ha scritto
    scaduto = threading.Timer(timeout, _uccidi, args=(proc,))  # scatta anche se il processo non scrive nulla (Codex stampa solo alla fine)
    scaduto.start()
    visto = False
    try:
        for riga in estrai(proc.stdout):  # type: ignore[arg-type]
            if not riga.startswith(STATO):  # gli stati ("Leggo la domanda…") arrivano prima dell'errore: non contano
                if not visto and riga.strip().lower().startswith(ERRORI_MOTORE):
                    raise RuntimeError(f"motore non pronto: {riga.strip()[:60]}")
                visto = visto or bool(riga.strip())
            yield riga
    finally:
        scaduto.cancel()
        _uccidi(proc)
        proc.wait(timeout=5)
    if proc.returncode and not visto:  # es. limite raggiunto: nessuna risposta → si prova l'altro motore
        raise RuntimeError(f"uscito con codice {proc.returncode}")


def _cmd_claude(bin_claude: str, leggero: bool = False) -> list[str]:
    # niente server MCP, hook o impostazioni dell'utente: il cervello parte prima e non tocca nulla
    cmd = [bin_claude, "-p", "--output-format", "stream-json", "--verbose", "--include-partial-messages", "--permission-mode", "plan",
           "--strict-mcp-config", "--setting-sources", "project", "--no-session-persistence", "--disallowedTools", *VIETATI]
    if leggero:  # piani di lavoro: modello leggero, costa poco
        return cmd + ["--model", "sonnet", "--effort", "low"]
    return cmd + ["--input-format", "stream-json"]  # così può aspettare la domanda già avviato


_caldi: dict[str, subprocess.Popen] = {}


def scalda(bin_claude: str) -> None:
    """Avvia ora il Claude della prossima domanda: l'avvio costa ~11 s, così la risposta comincia in ~2 s.
    Un processo nuovo per ogni domanda: le conversazioni di persone diverse non si mescolano mai."""
    p = _caldi.get(bin_claude)
    if p is None or p.poll() is not None:
        _caldi[bin_claude] = _avvia(_cmd_claude(bin_claude))


def spegni_caldi() -> None:
    for p in _caldi.values():
        _uccidi(p)
    _caldi.clear()


def chiedi_claude(prompt: str, bin_claude: str, timeout: float = 90, leggero: bool = False) -> Iterator[str]:
    if leggero:
        return _esegui(_cmd_claude(bin_claude, True), prompt, testi_da_stream, timeout)
    pronto = _caldi.pop(bin_claude, None)
    if pronto is not None and pronto.poll() is not None:
        pronto = None
    messaggio = json.dumps({"type": "user", "message": {"role": "user", "content": prompt}}, ensure_ascii=False) + "\n"
    return _esegui(_cmd_claude(bin_claude), messaggio, testi_da_stream, timeout, proc=pronto)


def chiedi_codex(prompt: str, bin_codex: str, timeout: float = 120, leggero: bool = False) -> Iterator[str]:
    """Riserva: Codex CLI del titolare in sandbox di sola lettura; lo stdout contiene solo la risposta finale."""
    cmd = [bin_codex, "exec", "--skip-git-repo-check", "--ephemeral", "-s", "read-only"]
    if leggero:
        cmd += ["-m", "gpt-5.6-luna", "-c", 'model_reasoning_effort="low"']
    return _esegui(cmd + ["-"], prompt, iter, timeout)


def chiedi_ollama(prompt: str, url: str, timeout: float = 300, leggero: bool = False) -> Iterator[str]:
    """Ultima riserva: IA locale (Ollama), gratis e lenta; risposta in un pezzo solo. Non legge file e non esegue nulla."""
    from bridge.ia_locale import chiedi
    yield chiedi(prompt, parole=500 if leggero else 900)


def e_piano(r: dict) -> bool:
    return (r.get("contesto") or {}).get("tipo") == "piano"


def blocchi(pezzi: Iterable[str], misura: int = 1900) -> Iterator[str]:
    """Per i piani (JSON): pezzi interi da al massimo `misura` caratteri, senza spezzare in frasi; segreti oscurati."""
    testo = SEGRETO.sub("[rimosso]", "".join(p for p in pezzi if not p.startswith(STATO)))
    for i in range(0, len(testo), misura):
        yield testo[i:i + misura]


def claude_al_limite(soglia: float = 98) -> bool:
    """True se l'utilizzo settimanale di Claude (statusline di Guardian) è oltre la soglia e non ancora azzerato."""
    f = Path(os.environ.get("GUARDIAN_USAGE_FILE", Path.home() / ".claude" / "guardian" / "usage.json"))
    try:
        sett = json.loads(f.read_text(encoding="utf-8"))["seven_day"]
        return sett["pct"] >= soglia and time.time() < sett.get("resets_at", float("inf"))
    except (OSError, ValueError, KeyError, TypeError):
        return False


def codex_permesso(r: dict) -> bool:
    """Codex in sandbox read-only può comunque LEGGERE tutto il disco: risponde solo a chi è in GUARDIAN_CODEX_PER.
    Attenzione: "utente" è il NOME in public.users (Niko, Francesco…), non l'id: mettere nomi e id."""
    ammessi = {x.strip().lower() for x in os.environ.get("GUARDIAN_CODEX_PER", "menotti").split(",") if x.strip()}
    chi = str(r.get("utente", "")).strip().lower()
    return chi in ammessi or chi == str(r.get("proprietario") or "").strip().lower()  # sul proprio PC Codex legge solo roba sua


def uso_pct(u) -> float:
    """Utilizzo più alto tra 5 ore e settimana, dall'usage dell'agente nel database; senza misure 50 (come smistatore.ts)."""
    p = [f.get("pct") for f in ((u or {}).get("five_hour"), (u or {}).get("seven_day")) if isinstance(f, dict)]
    p = [x for x in p if isinstance(x, (int, float))]
    return max(p) if p else 50


def prompt_piano(ordine: str, pc: list | None) -> str:
    """Prompt fisso e corto per il piano (modello leggero): tante parti parallele quanti sono i PC liberi, l'ordine alla fine."""
    n = len(pc or []) or 1
    elenco = "; ".join(f"{x.get('pc')} ({', '.join(x.get('tipi') or [])})" for x in pc or []) or "nessuno noto"
    return f"""Dividi l'ordine tra {n} PC liberi adesso: {elenco}. claude-code fa codice/design/sicurezza/revisione, codex fa ricerca/idee/clienti/vendite.
Fai {n} parti PARALLELE (dipende_da vuoto), una per PC, se il lavoro si divide bene; meno solo se è davvero piccolo. Mai più di {n} parti parallele.
Se serve, aggiungi UNA parte finale "unisci e rivedi" che dipende da tutte le altre (dipende_da con i loro indici).
Categorie ammesse: codice, sicurezza, revisione, design, ricerca, idee, clienti, vendite, semplice.
Per ogni parte un prompt pronto per l'agente (max 150 parole): obiettivo, contesto minimo, vincoli, "Fatto quando:", rapporto finale max 5 righe.
Vincoli fissi: nessun invio esterno, niente online, ci si ferma a "da approvare"; nessun dato inventato sul cliente ("da inserire" se manca); lavora solo nella cartella del task.
Siti di clienti: la parte di ricerca scrive BRIEF.md; la parte di codice usa taste-skill, awesome-design-md, impeccable, web-design-guidelines e la checklist legale pratiche/regole-legali-siti-nexo.md.
Rispondi SOLO con JSON: {{"parti":[{{"titolo":"...","categoria":"...","prompt":"...","dipende_da":[],"risultato_atteso":"..."}}]}}
Ordine: {ordine[:1500]}"""


def piano_valido(dati, n: int) -> bool:
    """1-4 parti, al massimo n parallele (senza dipendenze): una per PC libero."""
    parti = dati.get("parti") if isinstance(dati, dict) else None
    return (isinstance(parti, list) and 1 <= len(parti) <= 4
            and sum(1 for x in parti if isinstance(x, dict) and not x.get("dipende_da")) <= max(n, 1))


def piano_di_riserva(testo: str) -> dict:
    """Piano non riuscito: un solo task con l'ordine così com'è (mai bloccare un lavoro)."""
    from bridge.esecutore import classifica
    ordine = testo.rsplit("Ordine: ", 1)[-1].strip()
    return {"parti": [{"titolo": ordine[:150], "categoria": classifica(ordine), "prompt": ordine, "dipende_da": []}]}


def pianifica(client, motori: list) -> bool:
    """Lavoro grande scritto dalla dashboard: lo divide il motore più libero di questo PC e il database crea le parti.
    Così non serve il browser aperto e, se questo PC si spegne a metà, dopo 5 minuti lo riprende un altro (migrazione 015)."""
    try:
        p = client.call("bridge_prendi_da_pianificare")
    except RuntimeError as e:
        if "PGRST202" in str(e):
            return False
        raise
    if not p:
        return False
    uso = p.get("uso") or {}
    ordine_testo = p["testo"].rsplit("Ordine: ", 1)[-1].strip()  # i lavori vecchi hanno già il prompt del browser davanti
    pc = p.get("pc_liberi")
    n = len(pc) if pc else 4  # senza 016 non si sa quanti PC sono liberi: vale il limite di sempre
    ordine = sorted(motori, key=lambda m: (m[0] == "ollama", uso_pct(uso.get(m[0]))))  # il più libero, l'IA locale per ultima
    piano = None
    for nome, chiedi, bin_ in ordine:
        if nome == "codex" and not codex_permesso(p):
            continue
        try:
            testo = SEGRETO.sub("[rimosso]", "".join(x for x in chiedi(prompt_piano(ordine_testo, pc), bin_, leggero=True) if not x.startswith(STATO)))
            dati = json.loads(testo[testo.index("{"):testo.rindex("}") + 1])
            if piano_valido(dati, n):
                piano = dati
                break
        except Exception as e:  # risposta non valida o motore giù: si prova il prossimo
            print(f"Piano con {nome} non riuscito ({type(e).__name__}).", file=sys.stderr, flush=True)
    client.call("bridge_salva_piano", task_id=p["id"], piano=piano or piano_di_riserva(p["testo"]))
    print(f"Lavoro #{p['id']} diviso{'' if piano else ' (un solo task: piano non riuscito)'}.", flush=True)
    return True


def smista(client, r: dict, uscita: Iterable[str]) -> Iterator[str]:
    """Se il cervello risponde "LAVORO: …" la domanda era un lavoro: si crea il lavoro da dividere tra i PC liberi (016)."""
    uscita = iter(uscita)
    for f in uscita:
        if f.startswith(STATO):
            yield f
            continue
        if not f.lstrip().upper().startswith("LAVORO:"):
            yield f
            yield from uscita
            return
        ordine = " ".join([f.split(":", 1)[1].strip(), *(x for x in uscita if not x.startswith(STATO))]).strip()
        try:
            tid = client.call("bridge_crea_lavoro", richiesta_id=r["id"], ordine=SEGRETO.sub("[rimosso]", ordine))
        except RuntimeError as e:  # database senza 016 o richiesta già chiusa: lo dice, non riprova con un altro motore
            print(f"Lavoro non creato: {e}", file=sys.stderr, flush=True)
            yield "È un lavoro, ma non sono riuscito a metterlo in coda: scrivilo iniziando con «fai…» o usa Nuovo lavoro."
            return
        yield f"Lavoro #{tid} in coda: lo divido tra i PC liberi adesso, ogni parte si ferma a da approvare."
        return


def servi(client, bin_claude: str | None = None, intervallo: float = 1.5, giri: int = 0, modello: str | None = None,
          bin_codex: str | None = None) -> int:
    """Ciclo del cervello: Claude Code, con Codex come riserva. `giri` > 0 solo per i test."""
    bin_claude = bin_claude or os.environ.get("GUARDIAN_CLAUDE_BIN") or shutil.which("claude")
    bin_codex = bin_codex or os.environ.get("GUARDIAN_CODEX_BIN") or shutil.which("codex")
    motori = [m for m in (("claude-code", chiedi_claude, bin_claude), ("codex", chiedi_codex, bin_codex)) if m[2]]
    if os.environ.get("GUARDIAN_OLLAMA_CERVELLO", "1") != "0":
        from bridge.collectors.ollama import ollama_acceso, url_ollama
        if ollama_acceso():
            motori.append(("ollama", chiedi_ollama, url_ollama()))
    if not motori:
        print("Né 'claude' né 'codex' trovati: installane uno o imposta GUARDIAN_CLAUDE_BIN / GUARDIAN_CODEX_BIN.", file=sys.stderr)
        return 2
    print(f"Cervello di Guardian attivo ({', '.join(m[0] for m in motori)}, in sola risposta). Ctrl+C per fermare.")
    ultimo_battito, n, ultimo_ok, ultimo_piano = 0.0, 0, None, 0.0
    guasti: dict[str, float] = {}  # motore installato ma non pronto (es. Claude senza login su un PC che usa Codex)
    riscalda = bool(bin_claude) and not giri  # nei test niente processi lasciati accesi
    try:
        while True:
            try:
                if riscalda:
                    scalda(bin_claude)  # type: ignore[arg-type]
                # oltre la soglia Claude passa in fondo, non sparisce: se anche Codex è esaurito risponde comunque Claude
                # un motore "non pronto" va in fondo per un'ora: così il PC risponde subito con quello che usa davvero
                pronti = sorted(motori, key=lambda m: (time.monotonic() - guasti.get(m[0], -1e9) < 3600,
                                                       m[0] == "claude-code" and claude_al_limite()))
                # l'HQ legge il motore dal battito (snapshot): mostra quello che ha risposto per ultimo, se è ancora pronto
                attuale = modello or (ultimo_ok if ultimo_ok in [m[0] for m in pronti] else pronti[0][0])
                if time.monotonic() - ultimo_battito > 20:
                    client.call("bridge_cervello_battito", modello=attuale)
                    ultimo_battito = time.monotonic()
                r = client.call("bridge_prendi_richiesta")
                if not r and time.monotonic() - ultimo_piano > 15:  # niente domande in coda: c'è un lavoro grande da dividere?
                    ultimo_piano = time.monotonic()
                    pianifica(client, pronti)
                if r:
                    seq, errore, scritto = 0, None, False
                    for nome, chiedi, bin_ in pronti:
                        if nome == "codex" and not codex_permesso(r):
                            client.call("bridge_rispondi", richiesta_id=r["id"], seq=seq, fine=True, errore=True,
                                        testo="Il cervello principale non è disponibile e quello di riserva è riservato all'amministratore.")
                            errore = None
                            break
                        if nome != attuale:  # prima della risposta: l'HQ etichetta la risposta col motore giusto
                            client.call("bridge_cervello_battito", modello=nome)
                        etichetta = {"claude-code": "Claude Code", "codex": "Codex"}.get(nome, "l'IA locale")
                        client.call("bridge_rispondi", richiesta_id=r["id"], seq=seq, testo=f"{STATO}Ho preso la domanda, la passo a {etichetta}…", fine=False, errore=False)
                        seq += 1
                        try:
                            # piano di lavoro: il prompt lo scrive la dashboard (fisso), modello leggero, JSON a blocchi interi
                            uscita = blocchi(chiedi(r["testo"], bin_, leggero=True)) if e_piano(r) else smista(client, r, frasi(chiedi(costruisci_prompt(r), bin_)))
                            for f in uscita:
                                client.call("bridge_rispondi", richiesta_id=r["id"], seq=seq, testo=f, fine=False, errore=False)
                                seq += 1
                                scritto = scritto or not f.startswith(STATO)
                            client.call("bridge_rispondi", richiesta_id=r["id"], seq=seq, testo="", fine=True, errore=False)
                            errore, ultimo_ok = None, nome
                            break
                        except Exception as e:
                            errore = e
                            if "motore non pronto" in str(e):
                                guasti[nome] = time.monotonic()
                            if scritto:  # risposta già iniziata: non si ricomincia con l'altro motore
                                break
                    if errore is not None:  # la richiesta non resta mai appesa
                        client.call("bridge_rispondi", richiesta_id=r["id"], seq=seq, testo=f"Non sono riuscito a rispondere ({type(errore).__name__}).",
                                    fine=True, errore=True)
            except Exception as e:  # rete o database giù per un attimo: il cervello non deve spegnersi
                print(f"Errore temporaneo ({type(e).__name__}): riprovo tra 5 s.", file=sys.stderr, flush=True)
                r = None
                time.sleep(5)
            n += 1
            if giri and n >= giri:
                return 0
            if not r:
                time.sleep(intervallo)
    except KeyboardInterrupt:
        print("Cervello fermato.")
        return 0
    finally:
        spegni_caldi()
