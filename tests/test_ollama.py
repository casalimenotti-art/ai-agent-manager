from bridge import esecutore, ia_locale
from bridge.collectors import ollama


def test_collector_ollama_spento(monkeypatch):
    monkeypatch.setenv("GUARDIAN_OLLAMA_URL", "http://127.0.0.1:9")
    assert ollama.OllamaCollector.tipo == "api"
    assert ollama.OllamaCollector().leggi().stato == "offline"


def test_esecutore_ollama_scrive_risultato_senza_comandi(tmp_path, monkeypatch):
    monkeypatch.setenv("GUARDIAN_LAVORI", str(tmp_path))
    monkeypatch.delenv("GUARDIAN_REPO", raising=False)
    visto = {}
    monkeypatch.setattr(ia_locale, "chiedi", lambda testo, parole=300: visto.setdefault("testo", testo) and "Riassunto: tutto ok")
    stato, rapporto, files, richieste, cartella = esecutore.esegui({"id": 5, "titolo": "Riassumi le note"}, "ollama", "http://x")
    assert stato == "completed" and richieste == []
    assert (cartella / "RISULTATO.md").read_text(encoding="utf-8").startswith("Riassunto: tutto ok")
    assert "RISULTATO.md" in files and "Compito #5" in visto["testo"]


def test_esecutore_ollama_spento_blocca(tmp_path, monkeypatch):
    monkeypatch.setenv("GUARDIAN_LAVORI", str(tmp_path))
    monkeypatch.delenv("GUARDIAN_REPO", raising=False)
    def giu(*a, **k):
        raise OSError("connection refused")
    monkeypatch.setattr(ia_locale, "chiedi", giu)
    stato, rapporto, *_ = esecutore.esegui({"id": 6, "titolo": "Riassumi"}, "ollama", "http://x")
    assert stato == "blocked" and "connection refused" in rapporto


def test_esecutore_riconosce_agente_api_come_ollama():
    class Coll:
        tipo = "api"
    e = esecutore.Esecutore(client=None, agenti=[("menotti-ollama", "IA locale", Coll())])
    assert e.motori["menotti-ollama"][0] == "ollama"


def test_collector_al_lavoro_mentre_esegue(monkeypatch):
    monkeypatch.setattr(ollama, "ollama_acceso", lambda url=None: True)
    c = ollama.OllamaCollector()
    assert c.leggi().stato == "idle"
    c.occupato = True
    assert c.leggi().stato == "working"


def test_rapporto_ollama_tiene_l_inizio_per_il_revisore(tmp_path, monkeypatch):
    monkeypatch.setenv("GUARDIAN_LAVORI", str(tmp_path))
    monkeypatch.delenv("GUARDIAN_REPO", raising=False)
    monkeypatch.setattr(ia_locale, "chiedi", lambda testo, parole=300: "INIZIO " + "x" * 2000)
    _stato, rapporto, *_ = esecutore.esegui({"id": 7, "titolo": "Riassumi"}, "ollama", "http://x")
    assert "INIZIO" in rapporto and len(rapporto) < 1000


def test_log_web_solo_se_condiviso():
    from bridge.collectors.claude_code import log_da_evento
    e = {"event": "PreToolUse", "tool": "WebFetch", "web": "https://pizzeria-esempio.it/menu", "ts": 1}
    assert log_da_evento(e, True)["message"] == "Strumento: WebFetch · https://pizzeria-esempio.it/menu"
    assert log_da_evento(e, False)["message"] == "Strumento: WebFetch"
