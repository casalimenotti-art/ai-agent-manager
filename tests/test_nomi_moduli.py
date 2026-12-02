import sys
from pathlib import Path

RADICE = Path(__file__).resolve().parents[1]


def test_nessun_file_del_bridge_ha_il_nome_di_un_modulo_standard():
    # il bridge parte da bridge/ (python bridge/guardian_bridge.py): un bridge/locale.py nascondeva il vero "locale" e il bridge non partiva
    nomi = {p.stem for cartella in ("bridge", "bridge/collectors", "bridge/hooks") for p in (RADICE / cartella).glob("*.py")}
    assert not (nomi & set(sys.stdlib_module_names)), sorted(nomi & set(sys.stdlib_module_names))
