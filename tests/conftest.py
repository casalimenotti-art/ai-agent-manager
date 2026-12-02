import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
pytest_plugins = ["tests.test_providers"]  # fixture "server" (LLM finto) condivisa

import os
import pytest

# I test non devono dipendere da un Ollama acceso sul PC che li esegue (il cervello lo aggiungerebbe come motore).
os.environ.setdefault("GUARDIAN_OLLAMA_CERVELLO", "0")


@pytest.fixture(autouse=True)
def _senza_ollama_reale(monkeypatch):
    monkeypatch.setenv("GUARDIAN_OLLAMA_CERVELLO", "0")
