"""Collector Codex: legge gli eventi scritti da bridge/hooks/codex_notify.py, configurato come `notify`
in ~/.codex/config.toml. Codex chiama il programma notify a fine turno (tipo "agent-turn-complete"):
non esiste un evento di inizio, quindi lo stato può essere solo idle (dopo un turno) o unknown.
DA VERIFICARE sui PC degli amici con la loro versione di Codex.
"""
from __future__ import annotations

import json
import math
import time
from pathlib import Path

from .base import CodaJsonl, Lettura, iso, redigi

EVENTI_FILE = "~/.guardian/codex-events.jsonl"
INATTIVO_MIN = 30
SESSIONI = "~/.codex/sessions"


def leggi_usage_codex(cartella: str | Path = SESSIONI) -> dict | None:
    """Ultimo `rate_limits` scritto da Codex nei file di sessione (verificato 28/11/2026 su Codex CLI, piano free).
    Mantiene le chiavi usate dal bridge e comunica anche la durata vera di ogni finestra."""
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
            if not isinstance(rl, dict):
                continue
            out = {}
            for w in rl.get("primary"), rl.get("secondary"):
                if not isinstance(w, dict):
                    continue
                pct = w.get("used_percent")
                minuti = w.get("window_minutes")
                if type(pct) not in (int, float) or not math.isfinite(pct) or pct < 0:
                    continue
                durata = minuti if type(minuti) is int and minuti > 0 else None
                chiave = "five_hour" if durata is None or durata <= 300 else "seven_day"
                if chiave in out and out[chiave]["pct"] >= pct:
                    continue
                finestra = {"pct": round(min(100.0, float(pct)), 1), "resets_at": w.get("resets_at")}
                if durata is not None:
                    finestra["window_minutes"] = durata
                out[chiave] = finestra
            if out:
                piano = rl.get("plan_type")
                if isinstance(piano, str) and piano:
                    out["plan_type"] = piano.lower()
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
