import json
import os

from bridge.collectors.codex import leggi_usage_codex


def _sessione(cartella, nome, righe, mtime):
    f = cartella / "2026" / "12" / "01" / nome
    f.parent.mkdir(parents=True, exist_ok=True)
    f.write_text("\n".join(json.dumps(r) for r in righe), encoding="utf-8")
    os.utime(f, (mtime, mtime))


def test_usage_codex_dal_file_di_sessione(tmp_path):
    # piano free: finestra mensile (43200 min) -> seven_day; il file più nuovo ha rate_limits null e va saltato
    vecchio = {"payload": {"rate_limits": {"primary": {"used_percent": 31.0, "window_minutes": 43200, "resets_at": 1}, "secondary": None, "plan_type": "free"}}}
    _sessione(tmp_path, "rollout-a.jsonl", [vecchio], 1000)
    _sessione(tmp_path, "rollout-b.jsonl", [{"payload": {"rate_limits": None}}], 2000)
    assert leggi_usage_codex(tmp_path) == {"seven_day": {"pct": 31.0, "resets_at": 1, "window_minutes": 43200}, "plan_type": "free"}


def test_usage_codex_piano_a_pagamento_e_assente(tmp_path):
    rl = {"rate_limits": {"primary": {"used_percent": 12, "window_minutes": 300}, "secondary": {"used_percent": 40, "window_minutes": 10080}}}
    _sessione(tmp_path, "rollout-c.jsonl", [{"payload": rl}], 1000)
    u = leggi_usage_codex(tmp_path)
    assert u["five_hour"]["pct"] == 12 and u["seven_day"]["pct"] == 40
    assert leggi_usage_codex(tmp_path / "non-esiste") is None
