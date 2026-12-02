"""Collector dell'IA locale (Ollama): online se l'API risponde. Tipo 'api' perché il database ammette claude-code, codex, api, manuale."""
from __future__ import annotations

import json
import os
import urllib.request

from .base import Lettura


def url_ollama() -> str:
    return os.environ.get("GUARDIAN_OLLAMA_URL", "http://127.0.0.1:11434")


def ollama_acceso(url: str | None = None) -> bool:
    try:
        with urllib.request.urlopen((url or url_ollama()) + "/api/tags", timeout=2) as r:
            json.load(r)
        return True
    except (OSError, ValueError):
        return False


class OllamaCollector:
    tipo = "api"
    occupato = False  # lo accende l'esecutore mentre Ollama lavora a un task

    def leggi(self, ora: float | None = None) -> Lettura:
        if not ollama_acceso():
            return Lettura(stato="offline")
        return Lettura(stato="working" if self.occupato else "idle")
