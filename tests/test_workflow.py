import pytest

from bridge.guardian_bridge import crea_workflow_dovuti


class Finto:
    def __init__(self, esito):
        self.esito, self.chiamate = esito, []

    def call(self, fn, **kw):
        self.chiamate.append(fn)
        if isinstance(self.esito, Exception):
            raise self.esito
        return self.esito


def test_chiama_la_rpc_e_restituisce_quanti():
    c = Finto(2)
    assert crea_workflow_dovuti(c) == 2 and c.chiamate == ["bridge_workflow_dovuti"]
    assert crea_workflow_dovuti(Finto(None)) == 0


def test_database_senza_migrazione_014_non_ferma_il_giro():
    assert crea_workflow_dovuti(Finto(RuntimeError("rifiutato bridge_workflow_dovuti (404): PGRST202"))) == 0
    assert crea_workflow_dovuti(Finto(AttributeError())) == 0


def test_altri_errori_salgono():
    with pytest.raises(RuntimeError):
        crea_workflow_dovuti(Finto(RuntimeError("rete giù")))
