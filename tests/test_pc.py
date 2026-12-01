import sys

import pytest

pytestmark = pytest.mark.skipif(sys.platform != "win32", reason="pc.py comanda solo Windows")


def test_comandi_sconosciuti_e_tasti_sbagliati_non_fanno_niente(monkeypatch, tmp_path):
    from strumenti import pc
    monkeypatch.setattr(pc, "CARTELLA", tmp_path)
    inviati = []
    monkeypatch.setattr(pc, "_invia", lambda *v: inviati.append(v))
    assert pc.main(["volaa"]) == 2
    with pytest.raises(SystemExit):
        pc.tasto("ctrl+tastoinventato")
    assert inviati == []  # nessun input mandato al PC


def test_scrivi_non_registra_il_testo_nel_log(monkeypatch, tmp_path):
    from strumenti import pc
    monkeypatch.setattr(pc, "CARTELLA", tmp_path)
    monkeypatch.setattr(pc, "_invia", lambda *v: None)
    monkeypatch.setattr(pc, "dove", lambda: (500, 500))
    pc.main(["scrivi", "password segreta"])
    log = (tmp_path / "azioni.log").read_text(encoding="utf-8")
    assert "segreta" not in log and "16 caratteri" in log


def test_blocco_nell_angolo(monkeypatch, tmp_path):
    from strumenti import pc
    monkeypatch.setattr(pc, "CARTELLA", tmp_path)
    monkeypatch.setattr(pc, "dove", lambda: (0, 0))
    with pytest.raises(SystemExit):
        pc.clic(10, 10)
