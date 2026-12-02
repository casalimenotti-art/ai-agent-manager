"""Chiede all'IA locale (Ollama) senza spendere token dei modelli a pagamento.

Uso:  python bridge/ia_locale.py "Riassumi in 5 righe gli errori" percorso/del/file.log
      echo testo | python bridge/ia_locale.py "Riassumi"
Variabili: GUARDIAN_OLLAMA_MODELLO (default qwen3.5:4b), GUARDIAN_OLLAMA_URL (default http://127.0.0.1:11434).
"""
from __future__ import annotations

import json
import os
import sys
import urllib.request

MASSIMO = 24_000  # caratteri di testo mandati al modello: oltre, il modello piccolo perde il filo


def chiedi(domanda: str, testo: str = "", parole: int = 300) -> str:
    """Risposta breve dal modello locale, senza ragionamento visibile (più veloce)."""
    corpo = {"model": os.environ.get("GUARDIAN_OLLAMA_MODELLO", "qwen3.5:4b"), "stream": False, "think": False,
             "prompt": f"{domanda}\nRispondi in italiano, breve e solo con fatti presenti nel testo.\n\n<testo>\n{testo[:MASSIMO]}\n</testo>",
             "options": {"num_predict": parole, "temperature": 0.1}}
    url = os.environ.get("GUARDIAN_OLLAMA_URL", "http://127.0.0.1:11434") + "/api/generate"
    req = urllib.request.Request(url, json.dumps(corpo).encode(), {"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=600) as r:
        return json.load(r).get("response", "").strip()


if __name__ == "__main__":
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    testo = open(sys.argv[2], encoding="utf-8", errors="replace").read() if len(sys.argv) > 2 else ("" if sys.stdin.isatty() else sys.stdin.read())
    try:
        print(chiedi(sys.argv[1], testo))
    except OSError as e:
        sys.exit(f"Ollama non risponde ({e}): avvialo dall'icona o con 'ollama serve'.")
