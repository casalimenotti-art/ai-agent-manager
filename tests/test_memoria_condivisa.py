import pytest

from bridge import esecutore
from bridge.guardian_bridge import scrivi_nel_brain
from guardian.core.models import ValidazioneError


def _voce(**k):
    v = {"id": 7, "versione": 1, "kind": "correzione", "ambito": "ruolo", "ruoli": ["design"], "stato": "attiva",
         "riservata": False, "chiave": "Hero mobile", "source": "titolare", "created_at": "2026-12-01T10:00:00Z",
         "content": "Nei siti demo il titolo hero non supera 2 righe su mobile."}
    return {**v, **k}


def test_scrive_la_regola_permanente_e_blocca_le_versioni_vecchie(tmp_path):
    f = scrivi_nel_brain(_voce(), tmp_path)
    assert f == tmp_path / "agent-knowledge" / "design" / "hero-mobile.md"
    assert "versione: 1\n" in f.read_text(encoding="utf-8") and "2 righe" in f.read_text(encoding="utf-8")
    scrivi_nel_brain(_voce(id=8, versione=2, content="Massimo 3 righe."), tmp_path)
    with pytest.raises(ValidazioneError, match="conflitto"):
        scrivi_nel_brain(_voce(id=9, versione=2), tmp_path)  # un altro PC con la stessa versione: non sovrascrive


def test_mai_su_github_dati_di_clienti_o_voci_da_approvare(tmp_path):
    assert scrivi_nel_brain(_voce(riservata=True), tmp_path) is None
    assert scrivi_nel_brain(_voce(ambito="cliente"), tmp_path) is None
    assert scrivi_nel_brain(_voce(stato="proposta"), tmp_path) is None
    assert not any(tmp_path.iterdir())


def test_nel_prompt_solo_le_regole_pertinenti_e_corte():
    voci = [_voce(content="x " * 400), _voce(kind="regola", content="Niente segreti nei file.")]
    testo = esecutore.testo_memoria(voci)
    assert testo.startswith("Regole e correzioni condivise") and "[regola] Niente segreti" in testo
    assert len(testo) <= 1500 and esecutore.testo_memoria([]) == ""
    prompt = esecutore.compito({"id": 1, "titolo": "Sito pizzeria", "memoria": testo}, "design")
    assert prompt.startswith("Regole e correzioni condivise")


def test_senza_migrazione_il_lavoro_parte_lo_stesso():
    class Client:
        def call(self, *a, **k):
            raise RuntimeError("PGRST202")
    e = esecutore.Esecutore.__new__(esecutore.Esecutore)
    e.client = Client()
    assert e.memoria({"titolo": "x"}) == ""
