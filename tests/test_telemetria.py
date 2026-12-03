from bridge import telemetria


def test_ram_mac_non_conta_la_cache_condivisa(monkeypatch):
    def comando(args, **opzioni):
        assert opzioni["timeout"] == 2
        if args[0].endswith("sysctl"):
            return str(16 * 1024**3)
        return """Mach Virtual Memory Statistics: (page size of 16384 bytes)
Anonymous pages: 400000.
Pages wired down: 100000.
Pages occupied by compressor: 60000.
Pages purgeable: 10000.
File-backed pages: 700000.
"""
    monkeypatch.setattr(telemetria.subprocess, "check_output", comando)
    monkeypatch.setattr(telemetria.ctypes, "CDLL", lambda _: None)
    assert telemetria._ram_cpu_mac() == (16 * 1024**3, 550000 * 16384, None)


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
