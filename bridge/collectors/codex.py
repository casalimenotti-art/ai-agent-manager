"""Collector Codex: legge gli eventi scritti da bridge/hooks/codex_notify.py, configurato come `notify`
in ~/.codex/config.toml. Codex chiama il programma notify a fine turno (tipo "agent-turn-complete"):
non esiste un evento di inizio, quindi lo stato può essere solo idle (dopo un turno) o unknown.
DA VERIFICARE sui PC degli amici con la loro versione di Codex.
"""
from __future__ import annotations

import json
import time
from pathlib import Path

from .base import CodaJsonl, Lettura, iso, redigi

EVENTI_FILE = "~/.guardian/codex-events.jsonl"
INATTIVO_MIN = 30
SESSIONI = "~/.codex/sessions"


def leggi_usage_codex(cartella: str | Path = SESSIONI) -> dict | None:
    """Ultimo `rate_limits` scritto da Codex nei file di sessione (verificato 28/11/2026 su Codex CLI, piano free).
    Finestra <= 5 ore -> five_hour, più lunga (settimana o mese del piano free) -> seven_day, come per Claude."""
    try:
        files = sorted(Path(cartella).expanduser().glob("*/*/*/rollout-*.jsonl"), key=lambda f: f.stat().st_mtime, reverse=True)[:20]
    except OSError:
        return None
    for f in files:
        try:
            righe = f.read_text(encoding="utf-8", errors="replace").splitlines()
        except OSError:
            continue
        for riga in reversed(righe):
            if '"rate_limits"' not in riga:
                continue
            try:
                rl = _trova(json.loads(riga), "rate_limits")
            except ValueError:
                continue
            out = {}
            for w in (rl or {}).get("primary"), (rl or {}).get("secondary"):
                if isinstance(w, dict) and isinstance(w.get("used_percent"), (int, float)):
                    chiave = "five_hour" if (w.get("window_minutes") or 0) <= 300 else "seven_day"
                    out[chiave] = {"pct": round(float(w["used_percent"]), 1), "resets_at": w.get("resets_at")}
            if out:
                return out
    return None


def _trova(d, chiave):
    if isinstance(d, dict):
        if chiave in d:
            return d[chiave]
        for v in d.values():
            if (r := _trova(v, chiave)) is not None:
                return r
    return None


class CodexCollector:
    tipo = "codex"

    def __init__(self, casa: Path, eventi=EVENTI_FILE, condividi_prompt: bool = True, sessioni=SESSIONI):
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
