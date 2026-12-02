from bridge import telemetria


def test_cpu_pct_tra_due_letture():
    assert telemetria.cpu_pct(None, (50, 100)) is None  # prima lettura: niente percentuale
    assert telemetria.cpu_pct((50, 100), (75, 200)) == 75.0  # 25 inattivo su 100 => 75% occupata
    assert telemetria.cpu_pct((50, 100), (50, 100)) is None  # nessun tempo passato


def test_leggi_dati_veri_del_pc(monkeypatch):
    monkeypatch.setattr(telemetria, "ollama_mb", lambda: None)  # il test non dipende da Ollama acceso
    d = telemetria.leggi()
    assert d["ram_tot_mb"] > 0 and 0 < d["ram_usata_mb"] <= d["ram_tot_mb"]
    assert "ollama_mb" not in d
    assert 0 <= telemetria.leggi().get("cpu_pct", 0) <= 100  # dalla seconda lettura c'è la CPU


def test_ollama_spento():
    assert telemetria.ollama_mb("http://127.0.0.1:9/api/ps") is None
