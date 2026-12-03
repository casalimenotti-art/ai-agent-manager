"""Collector Codex: legge gli eventi scritti da bridge/hooks/codex_notify.py, configurato come `notify`
in ~/.codex/config.toml. Codex chiama il programma notify a fine turno (tipo "agent-turn-complete"):
non esiste un evento di inizio, quindi lo stato può essere solo idle (dopo un turno) o unknown.
DA VERIFICARE sui PC degli amici con la loro versione di Codex.
"""
from __future__ import annotations

import json
import math
import os
import time
from datetime import datetime
from pathlib import Path

from .base import CodaJsonl, Lettura, iso, redigi

EVENTI_FILE = "~/.guardian/codex-events.jsonl"
INATTIVO_MIN = 30
SESSIONI = "~/.codex/sessions"


def _quote(limiti: dict) -> dict:
    risultato = {}
    if limiti.get("limit_id") not in (None, "", "codex"):
        return risultato
    for finestra in limiti.get("primary"), limiti.get("secondary"):
        if not isinstance(finestra, dict):
            continue
        pct = finestra.get("used_percent")
        if type(pct) not in (int, float) or not math.isfinite(pct) or pct < 0:
            continue
        minuti = finestra.get("window_minutes")
        durata = minuti if type(minuti) is int and minuti > 0 else None
        chiave = "five_hour" if durata is None or durata <= 300 else "seven_day"
        if chiave in risultato and risultato[chiave]["pct"] >= pct:
            continue
        valore = {"pct": round(min(100.0, float(pct)), 1)}
        reset = finestra.get("resets_at")
        if type(reset) in (int, float) and math.isfinite(reset):
            valore["resets_at"] = reset
        if durata is not None:
            valore["window_minutes"] = durata
        risultato[chiave] = valore
    piano = limiti.get("plan_type")
    if isinstance(piano, str) and piano.replace("_", "").isalnum() and len(piano) <= 24:
        risultato["plan_type"] = piano.lower()
    return risultato


def leggi_usage_codex(cartella: str | Path | None = None) -> dict | None:
    """Legge solo aggregati e limiti dai token_count, senza inviare testo o identificativi di sessione."""
    radice = Path(cartella or (Path(os.environ["CODEX_HOME"]) / "sessions" if os.environ.get("CODEX_HOME") else SESSIONI))
    try:
        file = sorted(radice.expanduser().glob("*/*/*/rollout-*.jsonl"), key=lambda f: f.stat().st_mtime, reverse=True)[:12]
    except OSError:
        return None
    for percorso in file:
        try:
            with percorso.open("rb") as ingresso:
                fine = ingresso.seek(0, os.SEEK_END)
                inizio = max(0, fine - 1024 * 1024)
                ingresso.seek(inizio)
                if inizio:
                    ingresso.readline()
                righe = ingresso.read(1024 * 1024).splitlines()
            fallback = percorso.stat().st_mtime
        except OSError:
            continue
        dati: dict = {}
        for riga in reversed(righe):
            if b'"token_count"' not in riga:
                continue
            try:
                evento = json.loads(riga)
            except (ValueError, UnicodeError):
                continue
            if not isinstance(evento, dict):
                continue
            misura = evento.get("payload") if evento.get("type") == "event_msg" else evento
            if not isinstance(misura, dict) or misura.get("type") != "token_count":
                continue
            try:
                ts = datetime.fromisoformat(evento.get("timestamp", "").replace("Z", "+00:00")).timestamp()
            except (AttributeError, ValueError, OSError, OverflowError):
                ts = fallback
            info = misura.get("info")
            totale = info.get("total_token_usage") if isinstance(info, dict) else None
            token = totale.get("total_tokens") if isinstance(totale, dict) else None
            if "tokens_sessione" not in dati and type(token) is int and 0 <= token <= 10**12:
                dati["tokens_sessione"], dati["tokens_al"] = token, ts
            limiti = misura.get("rate_limits")
            if "quote_al" not in dati and isinstance(limiti, dict):
                quote = _quote(limiti)
                if any(k in quote for k in ("five_hour", "seven_day")):
                    dati.update(quote, quote_al=ts)
                elif quote.get("plan_type"):
                    dati.setdefault("plan_type", quote["plan_type"])
            if "tokens_sessione" in dati and "quote_al" in dati:
                break
        if dati:
            return dati
    return None


class CodexCollector:
    tipo = "codex"

    def __init__(self, casa: Path, eventi=EVENTI_FILE, condividi_prompt: bool = True, sessioni=None):
        self.sessioni = sessioni
        self.coda = CodaJsonl(eventi, casa / "offset-codex")
        self.condividi = condividi_prompt
        self.ultimo_evento: float | None = None

    def leggi(self, ora: float | None = None) -> Lettura:
        ora = ora or time.time()
        eventi = [e for e in self.coda.nuove() if e.get("type") == "agent-turn-complete"]
        r = Lettura(usage=leggi_usage_codex(self.sessioni))
        if eventi:
            self.ultimo_evento = ora
            r.stato = "idle"
            for e in eventi:
                testo = redigi(e.get("prompt", "")) if self.condividi and e.get("prompt") else ""
                r.logs.append({"level": "info", "source": "notify", "ts": iso(e.get("ts")),
                               "message": "Turno Codex completato" + (f": {testo}" if testo else "")})
        elif self.ultimo_evento is None or ora - self.ultimo_evento > INATTIVO_MIN * 60:
            r.stato = "unknown"
        return r
