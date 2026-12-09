import json
import os
import stat
import sys

import pytest

from bridge import cervello
from bridge.guardian_bridge import LocalClient
from guardian.core.store import seed_users_da_registro
from guardian.core.store_sqlite import SqliteStore


def finto_claude(tmp_path, testo):
    f = tmp_path / "claude_finto.py"
    righe = [{"type": "system", "subtype": "init"},
             {"type": "assistant", "message": {"content": [{"type": "text", "text": testo[:20]}]}},
             {"type": "assistant", "message": {"content": [{"type": "text", "text": testo[20:]}]}},
             {"type": "result", "result": testo}]
    f.write_text("#!" + sys.executable + "\nimport sys, json\n"
                 "open(sys.argv[0][:-3] + ('.cmd' if sys.platform == 'win32' else '.py') + '.args', 'w').write(json.dumps(sys.argv[1:] + [sys.stdin.read()]))\n"
                 + "".join(f"print({json.dumps(json.dumps(r))})\n" for r in righe))
    f.chmod(f.stat().st_mode | stat.S_IEXEC)
    if os.name == "nt":  # Windows non lancia i .py con lo shebang: serve un .cmd
        c = tmp_path / "claude_finto.cmd"
        c.write_text(f'@"{sys.executable}" "{f}" %*' + chr(10))
        return str(c)
    return str(f)


def test_frasi_e_stream():
    assert list(cervello.frasi(["Ciao, tut", "to bene. Secon", "da frase! E poi"])) == ["Ciao, tutto bene.", "Seconda frase!", "E poi"]
    assert list(cervello.frasi(["La chiave è password=abc123 ok."])) == ["La chiave è [rimosso] ok."]
    righe = [json.dumps({"type": "result", "result": "Solo risultato."})]
    assert list(cervello.testi_da_stream(righe)) == ["Solo risultato."]


def risposte(s, rid):
    """Solo il testo della risposta: gli stati ("Sto ragionando…") sono righe a parte, mostrate nella bolla."""
    return [x for x in s.risposte(rid) if not x["testo"].startswith(cervello.STATO)]


def test_testo_in_tempo_reale_e_stati():
    righe = [json.dumps(x) for x in [
        {"type": "system", "subtype": "init"},
        {"type": "stream_event", "event": {"type": "content_block_start", "content_block": {"type": "thinking"}}},
        {"type": "stream_event", "event": {"type": "content_block_delta", "delta": {"type": "text_delta", "text": "Ciao, "}}},
        {"type": "stream_event", "event": {"type": "content_block_delta", "delta": {"type": "text_delta", "text": "tutto ok. Poi"}}},
        {"type": "assistant", "message": {"content": [{"type": "text", "text": "Ciao, tutto ok. Poi"}]}},  # già arrivato a pezzi: non si ripete
        {"type": "result", "result": "Ciao, tutto ok. Poi"}]]
    uscita = list(cervello.frasi(cervello.testi_da_stream(righe)))
    assert uscita == [cervello.STATO + "Leggo la domanda e i dati dell'HQ…", cervello.STATO + "Sto ragionando…", "Ciao, tutto ok.", "Poi"]
    assert list(cervello.blocchi(iter([cervello.STATO + "x", '{"a":', "1}"]))) == ['{"a":1}']  # i piani restano JSON puro


@pytest.fixture(autouse=True)
def senza_motori_veri(tmp_path, monkeypatch):
    # i test non devono mai chiamare il claude/codex installati né leggere l'utilizzo vero
    monkeypatch.setenv("GUARDIAN_USAGE_FILE", str(tmp_path / "usage.json"))
    monkeypatch.delenv("GUARDIAN_CODEX_BIN", raising=False)
    monkeypatch.setattr(cervello.shutil, "which", lambda _: None)


def finto_codex(tmp_path, testo, codice=0):
    f = tmp_path / "codex_finto.py"
    f.write_text("import sys, json\n"
                 "open(sys.argv[0] + '.args', 'w').write(json.dumps(sys.argv[1:] + [sys.stdin.read()]))\n"
                 f"print({testo!r})\nsys.exit({codice})\n")
    if os.name == "nt":
        c = tmp_path / "codex_finto.cmd"
        c.write_text(f'@"{sys.executable}" "{f}" %*' + chr(10))
        return str(c), str(f) + ".args"
    sh = tmp_path / "codex_finto.sh"
    sh.write_text(f'#!/bin/sh\nexec "{sys.executable}" "{f}" "$@"\n'); sh.chmod(0o755)
    return str(sh), str(f) + ".args"


@pytest.fixture
def s():
    st = SqliteStore(":memory:")
    seed_users_da_registro(st)
    st.upsert_user("menotti", "Menotti", accesso="admin")
    return st


def test_cervello_risponde_a_frasi_in_sola_risposta(s, tmp_path, monkeypatch):
    monkeypatch.setenv("GUARDIAN_HOME", str(tmp_path / "casa"))
    _, tok = s.register_device("menotti", "PC")
    rid = s.crea_richiesta("amico1", "Come va la stanza vendite?", {"stanza": "vendite"})
    bin_ = finto_claude(tmp_path, "Vendite ha due task attivi. Uno aspetta un'approvazione.")
    assert cervello.servi(LocalClient(s, tok), bin_claude=bin_, giri=1) == 0
    r = risposte(s, rid)
    assert [x["testo"] for x in r] == ["Vendite ha due task attivi.", "Uno aspetta un'approvazione.", ""] and r[-1]["fine"] == 1
    assert s.richiesta(rid)["stato"] == "completata"
    args = json.loads(open(bin_ + ".args").read())
    assert "--permission-mode" in args and args[args.index("--permission-mode") + 1] == "plan"
    assert "Bash" in args and "Edit" in args and "Write" in args  # strumenti di scrittura vietati
    assert "stanza" in args[-1] and "Come va la stanza vendite?" in args[-1]  # la domanda arriva da stdin
    assert s._q("SELECT modello FROM guardian_cervello")[0]["modello"] == "claude-code"


def test_solo_pc_admin_e_errori_chiudono_la_richiesta(s, tmp_path):
    _, tok_n = s.register_device("amico1", "PC-N")
    with pytest.raises(PermissionError):
        s.bridge_prendi_richiesta(tok_n)
    _, tok = s.register_device("menotti", "PC")
    rid = s.crea_richiesta("menotti", "ciao")
    assert cervello.servi(LocalClient(s, tok), bin_claude=str(tmp_path / "inesistente"), giri=1) == 0
    assert s.richiesta(rid)["stato"] == "errore" and "Non sono riuscito" in risposte(s, rid)[0]["testo"]


def test_comando_cervello_senza_claude(s, monkeypatch):
    monkeypatch.delenv("GUARDIAN_CLAUDE_BIN", raising=False)
    monkeypatch.setattr(cervello.shutil, "which", lambda _: None)
    _, tok = s.register_device("menotti", "PC")
    assert cervello.servi(LocalClient(s, tok), giri=1) == 2
    assert os.environ.get("GUARDIAN_CLAUDE_BIN") is None


def test_claude_fallisce_risponde_codex_in_sola_lettura(s, tmp_path, monkeypatch):
    monkeypatch.setenv("GUARDIAN_HOME", str(tmp_path / "casa"))
    _, tok = s.register_device("menotti", "PC")
    rid = s.crea_richiesta("menotti", "Chi lavora adesso?")
    bin_codex, args_f = finto_codex(tmp_path, "Lavora solo Codex. Claude è al limite.")
    assert cervello.servi(LocalClient(s, tok), bin_claude=str(tmp_path / "inesistente"), bin_codex=bin_codex, giri=1) == 0
    assert [x["testo"] for x in risposte(s, rid)] == ["Lavora solo Codex.", "Claude è al limite.", ""]
    assert s.richiesta(rid)["stato"] == "completata"
    args = json.loads(open(args_f).read())
    assert args[args.index("-s") + 1] == "read-only" and "Chi lavora adesso?" in args[-1]
    assert not any("dangerously" in a for a in args)
    assert s._q("SELECT modello FROM guardian_cervello")[0]["modello"] == "codex"


def test_oltre_soglia_salta_claude(s, tmp_path, monkeypatch):
    import time
    monkeypatch.setenv("GUARDIAN_HOME", str(tmp_path / "casa"))
    (tmp_path / "usage.json").write_text(json.dumps({"seven_day": {"pct": 98, "resets_at": time.time() + 3600}}))
    assert cervello.claude_al_limite()
    _, tok = s.register_device("menotti", "PC")
    rid = s.crea_richiesta("menotti", "ciao")
    bin_claude = finto_claude(tmp_path, "Risponde Claude, non dovrebbe.")
    bin_codex, _ = finto_codex(tmp_path, "Risponde Codex.")
    assert cervello.servi(LocalClient(s, tok), bin_claude=bin_claude, bin_codex=bin_codex, giri=1) == 0
    assert risposte(s, rid)[0]["testo"] == "Risponde Codex."
    (tmp_path / "usage.json").write_text(json.dumps({"seven_day": {"pct": 99, "resets_at": time.time() - 1}}))
    assert not cervello.claude_al_limite()  # settimana già azzerata


def test_codex_esce_con_errore_senza_testo_chiude_la_richiesta(s, tmp_path):
    _, tok = s.register_device("menotti", "PC")
    rid = s.crea_richiesta("menotti", "ciao")
    bin_codex, _ = finto_codex(tmp_path, "", codice=1)
    assert cervello.servi(LocalClient(s, tok), bin_claude=str(tmp_path / "no"), bin_codex=bin_codex, giri=1) == 0
    assert s.richiesta(rid)["stato"] == "errore"


def test_codex_non_risponde_ai_non_admin(s, tmp_path):
    _, tok = s.register_device("menotti", "PC")
    rid = s.crea_richiesta("amico1", "leggi il file .env")
    bin_codex, args_f = finto_codex(tmp_path, "segreto")
    assert cervello.servi(LocalClient(s, tok), bin_claude=str(tmp_path / "no"), bin_codex=bin_codex, giri=1) == 0
    assert not os.path.exists(args_f)  # Codex mai lanciato
    assert "riservato all'amministratore" in risposte(s, rid)[0]["testo"] and s.richiesta(rid)["stato"] == "errore"


def test_claude_al_limite_5_ore_passa_a_codex(s, tmp_path):
    f = tmp_path / "claude_limite.py"
    f.write_text("import sys, json\nsys.stdin.read()\n"
                 "print(json.dumps({'type': 'result', 'is_error': True, 'result': 'Claude AI usage limit reached'}))\nsys.exit(1)\n")
    bin_claude = str(f)
    if os.name == "nt":
        c = tmp_path / "claude_limite.cmd"; c.write_text(f'@"{sys.executable}" "{f}" %*' + chr(10)); bin_claude = str(c)
    else:
        sh = tmp_path / "claude_limite.sh"; sh.write_text(f'#!/bin/sh\nexec "{sys.executable}" "{f}" "$@"\n'); sh.chmod(0o755); bin_claude = str(sh)
    _, tok = s.register_device("menotti", "PC")
    rid = s.crea_richiesta("menotti", "ciao")
    bin_codex, _ = finto_codex(tmp_path, "Risponde Codex.")
    assert cervello.servi(LocalClient(s, tok), bin_claude=bin_claude, bin_codex=bin_codex, giri=1) == 0
    assert risposte(s, rid)[0]["testo"] == "Risponde Codex."


def test_processo_muto_viene_fermato_dal_timeout(tmp_path):
    import time
    f = tmp_path / "muto.py"; f.write_text("import time\ntime.sleep(30)\n")
    inizio = time.monotonic()
    with pytest.raises(RuntimeError):
        list(cervello._esegui([sys.executable, str(f)], "ciao", iter, timeout=1))
    assert time.monotonic() - inizio < 10


def test_errore_di_rete_non_spegne_il_cervello(s, tmp_path, monkeypatch):
    _, tok = s.register_device("menotti", "PC")
    vero = LocalClient(s, tok); chiamate = []
    class Instabile:
        def call(self, nome, **kw):
            chiamate.append(nome)
            if len(chiamate) == 1:
                raise ConnectionError("rete giù")
            return vero.call(nome, **kw)
    monkeypatch.setattr(cervello.time, "sleep", lambda _: None)
    bin_ = finto_claude(tmp_path, "Tutto ok.")
    assert cervello.servi(Instabile(), bin_claude=bin_, giri=2) == 0  # non solleva: riprova al giro dopo
    assert len(chiamate) > 1


def test_oltre_soglia_con_codex_esaurito_risponde_claude(s, tmp_path, monkeypatch):
    import time
    monkeypatch.setenv("GUARDIAN_HOME", str(tmp_path / "casa"))
    (tmp_path / "usage.json").write_text(json.dumps({"seven_day": {"pct": 99, "resets_at": time.time() + 3600}}))
    _, tok = s.register_device("menotti", "PC")
    rid = s.crea_richiesta("menotti", "ciao")
    bin_codex, _ = finto_codex(tmp_path, "", codice=1)  # limite Codex finito: nessun testo, uscita 1
    bin_claude = finto_claude(tmp_path, "Risponde Claude come ultima risorsa.")
    assert cervello.servi(LocalClient(s, tok), bin_claude=bin_claude, bin_codex=bin_codex, giri=1) == 0
    assert risposte(s, rid)[0]["testo"] == "Risponde Claude come ultima risorsa."


def test_piano_usa_modello_leggero_e_risponde_a_blocchi(s, tmp_path, monkeypatch):
    monkeypatch.setenv("GUARDIAN_HOME", str(tmp_path / "casa"))
    _, tok = s.register_device("menotti", "PC")
    piano = json.dumps({"parti": [{"titolo": "Ricerca. Menu.", "categoria": "ricerca", "prompt": "x " * 600, "dipende_da": []}]})
    rid = s.crea_richiesta("menotti", "PROMPT DEL PIANO", {"tipo": "piano"})
    bin_ = finto_claude(tmp_path, piano)
    assert cervello.servi(LocalClient(s, tok), bin_claude=bin_, giri=1) == 0
    pezzi = [x["testo"] for x in risposte(s, rid)]
    assert "".join(pezzi) == piano and len(pezzi) >= 2  # JSON intatto, in più blocchi (non spezzato in frasi)
    args = json.loads(open(bin_ + ".args").read())
    assert args[args.index("--model") + 1] == "sonnet" and args[args.index("--effort") + 1] == "low"
    assert args[-1] == "PROMPT DEL PIANO"  # niente prompt di sistema della chat


def test_claude_gia_pronto_risponde_e_non_si_riusa(tmp_path, monkeypatch):
    monkeypatch.setenv("GUARDIAN_HOME", str(tmp_path / "casa"))
    bin_ = finto_claude(tmp_path, "Risposta veloce dal processo pronto.")
    cervello.scalda(bin_)
    pronto = cervello._caldi[bin_]
    try:
        testo = [x for x in cervello.chiedi_claude("Domanda?", bin_) if not x.startswith(cervello.STATO)]
        assert "".join(testo) == "Risposta veloce dal processo pronto."
        assert bin_ not in cervello._caldi and pronto.poll() is not None  # usato una volta sola, poi chiuso
        args = json.loads(open(bin_ + ".args").read())
        assert "--input-format" in args and json.loads(args[-1])["message"]["content"] == "Domanda?"
    finally:
        cervello.spegni_caldi()


def test_ambiente_pulito_toglie_le_variabili_della_sessione_claude():
    from bridge.cervello import ambiente_pulito
    env = ambiente_pulito({"PATH": "x", "CLAUDECODE": "1", "CLAUDE_PID": "9", "CLAUDE_CODE_SESSION_ID": "s", "ANTHROPIC_X": "y"})
    assert env == {"PATH": "x", "ANTHROPIC_X": "y"}


def test_not_logged_in_e_un_errore_non_una_risposta():
    import sys
    from bridge.cervello import _esegui
    cmd = [sys.executable, "-c", "print('Not logged in · Please run /login')"]
    try:
        list(_esegui(cmd, "", lambda out: (r for r in out), 10))
        assert False, "doveva alzare un errore"
    except RuntimeError as e:
        assert "motore non pronto" in str(e)


class ClientPiano:
    """Database finto per la pianificazione (migrazione 015): un lavoro grande in coda, poi il piano salvato."""
    def __init__(self, uso):
        self.lavoro = {"id": 5, "testo": "Dividi l'ordine...\nOrdine: fai il sito per Bar Sole", "utente": "menotti", "uso": uso}
        self.salvato = None

    def call(self, fn, **p):
        if fn == "bridge_prendi_da_pianificare":
            l, self.lavoro = self.lavoro, None
            return l
        assert fn == "bridge_salva_piano"
        self.salvato = p


def test_pianifica_usa_il_motore_piu_libero():
    usati = []
    def motore(nome, risposta):
        def chiedi(testo, bin_, leggero=False):
            usati.append(nome); assert leggero
            yield risposta
        return (nome, chiedi, "bin")
    piano = '{"parti":[{"titolo":"Ricerca","categoria":"ricerca","prompt":"x","dipende_da":[]},{"titolo":"Sito","categoria":"design","prompt":"y","dipende_da":[0]}]}'
    c = ClientPiano({"claude-code": {"five_hour": {"pct": 80}}, "codex": {"five_hour": {"pct": 10}}})
    assert cervello.pianifica(c, [motore("claude-code", piano), motore("codex", "Ecco: " + piano)])
    assert usati == ["codex"] and c.salvato["task_id"] == 5 and len(c.salvato["piano"]["parti"]) == 2
    assert not cervello.pianifica(c, [])  # niente in coda


def test_pianifica_senza_risposta_valida_crea_un_task_solo():
    c = ClientPiano({})
    def rotto(testo, bin_, leggero=False):
        yield "non è json"
    assert cervello.pianifica(c, [("claude-code", rotto, "bin")])
    assert c.salvato["piano"]["parti"][0]["prompt"] == "fai il sito per Bar Sole"


def test_quattro_pc_due_occupati_il_lavoro_diventa_due_parti_parallele():
    """016: il database dice quali PC sono liberi (2 su 4); il piano con 4 parti parallele viene scartato, quello con 2 no."""
    prompt_visti = []
    c = ClientPiano({})
    c.lavoro = {"id": 9, "testo": "fai il sito per Smash Tag", "utente": "menotti", "uso": {},
                "pc_liberi": [{"pc": "PC-Niko", "tipi": ["codex"]}, {"pc": "PC-Francesco", "tipi": ["claude-code"]}]}
    quattro = '{"parti":[' + ",".join('{"titolo":"P%d","categoria":"codice","prompt":"x","dipende_da":[]}' % i for i in range(4)) + "]}"
    due = ('{"parti":[{"titolo":"Ricerca Smash Tag","categoria":"ricerca","prompt":"BRIEF.md","dipende_da":[]},'
           '{"titolo":"Codice del sito","categoria":"codice","prompt":"struttura","dipende_da":[]},'
           '{"titolo":"Unisci e rivedi","categoria":"revisione","prompt":"unisci","dipende_da":[0,1]}]}')
    def motore(nome, risposta):
        def chiedi(testo, bin_, leggero=False):
            prompt_visti.append(testo)
            yield risposta
        return (nome, chiedi, "bin")
    assert cervello.pianifica(c, [motore("claude-code", quattro), motore("codex", due)])
    parti = c.salvato["piano"]["parti"]
    assert [p["dipende_da"] for p in parti] == [[], [], [0, 1]]  # 2 in parallelo, poi l'unione
    assert "tra 2 PC liberi" in prompt_visti[0] and "PC-Niko (codex)" in prompt_visti[0] and prompt_visti[0].endswith("fai il sito per Smash Tag")


class ClientDomanda:
    def __init__(self):
        self.creati = []

    def call(self, fn, **p):
        assert fn == "bridge_crea_lavoro"
        self.creati.append(p)
        return 21


def test_domanda_semplice_risposta_diretta_senza_task():
    c = ClientDomanda()
    uscita = list(cervello.smista(c, {"id": 3}, iter([cervello.STATO + "Penso…", "Ci sono 4 task aperti.", "Due sono pronti."])))
    assert uscita == [cervello.STATO + "Penso…", "Ci sono 4 task aperti.", "Due sono pronti."] and c.creati == []


def test_lavoro_capito_dal_cervello_crea_il_lavoro_da_dividere():
    c = ClientDomanda()
    uscita = list(cervello.smista(c, {"id": 3}, iter(["LAVORO: fai il sito per Smash Tag.", "Con menu e orari."])))
    assert c.creati == [{"richiesta_id": 3, "ordine": "fai il sito per Smash Tag. Con menu e orari."}]
    assert uscita[0].startswith("Lavoro #21 in coda")


def test_not_logged_in_dopo_uno_stato_fa_scattare_la_riserva():
    """Sul PC di Francesco: prima lo stato "Leggo la domanda…", poi "Not logged in": non è una risposta."""
    from bridge.cervello import _esegui
    cmd = [sys.executable, "-c", "print('x')"]
    righe = lambda out: iter([cervello.STATO + "Leggo la domanda e i dati dell'HQ…", "Not logged in · Please run /login"])
    with pytest.raises(RuntimeError, match="motore non pronto"):
        list(_esegui(cmd, "", righe, 10))


def test_codex_risponde_al_proprietario_del_pc(monkeypatch):
    monkeypatch.delenv("GUARDIAN_CODEX_PER", raising=False)
    assert cervello.codex_permesso({"utente": "Francesco", "proprietario": "Francesco"})
    assert not cervello.codex_permesso({"utente": "Francesco", "proprietario": "Niko"})  # mai il disco di un altro
    assert cervello.codex_permesso({"utente": "Menotti"})


def test_pc_solo_codex_claude_senza_login_non_si_riprova(s, tmp_path, monkeypatch):
    """PC di un socio con Codex: claude è installato ma senza login. Risponde Codex e Claude non si riprova a ogni domanda."""
    monkeypatch.setenv("GUARDIAN_HOME", str(tmp_path / "casa"))
    monkeypatch.setattr(cervello, "scalda", lambda *_: None)
    _, tok = s.register_device("menotti", "PC")
    bin_claude = finto_claude(tmp_path, "Not logged in · Please run /login")
    bin_codex, _ = finto_codex(tmp_path, "Risponde Codex.")
    r1 = s.crea_richiesta("menotti", "ciao")
    r2 = s.crea_richiesta("menotti", "chi è libero?")
    os.remove(bin_claude + ".args") if os.path.exists(bin_claude + ".args") else None
    assert cervello.servi(LocalClient(s, tok), bin_claude=bin_claude, bin_codex=bin_codex, giri=2, intervallo=0) == 0
    assert risposte(s, r1)[-2]["testo"] == "Risponde Codex." and risposte(s, r2)[-2]["testo"] == "Risponde Codex."
    assert not any("Not logged" in x["testo"] for x in risposte(s, r1) + risposte(s, r2))
    ultima_a_claude = json.loads(open(bin_claude + ".args", encoding="utf-8").read())[-1]
    assert "ciao" in ultima_a_claude and "chi è libero?" not in ultima_a_claude  # Claude provato solo alla prima domanda


@pytest.mark.skipif(os.name != "nt", reason="il blocco nasce dai wrapper .CMD di Windows")
def test_motore_bloccato_dietro_un_cmd_viene_fermato_davvero(tmp_path):
    """Un .CMD che lancia un figlio muto (come codex): alla scadenza va chiuso tutto l'albero, non solo cmd.exe."""
    import time
    figlio = tmp_path / "muto.py"; figlio.write_text("import time; time.sleep(120)\n")
    cmd = tmp_path / "motore.cmd"; cmd.write_text(f'@"{sys.executable}" "{figlio}"\n')
    t0 = time.monotonic()
    with pytest.raises(RuntimeError):
        list(cervello._esegui([str(cmd)], "ciao", iter, timeout=2))
    assert time.monotonic() - t0 < 30


def test_il_prompt_contiene_il_registro_della_squadra(monkeypatch):
    monkeypatch.setattr(cervello, "registro_recente", lambda: "- 2026-12-05 amico1 (fatto): memoria a 3 voti")
    p = cervello.costruisci_prompt({"utente": "francesco", "testo": "cosa ha fatto Niko?"})
    assert "amico1 (fatto): memoria a 3 voti" in p and p.endswith("cosa ha fatto Niko?")
    monkeypatch.setattr(cervello, "registro_recente", lambda: "")
    assert "registro condiviso" not in cervello.costruisci_prompt({"testo": "ciao"})
