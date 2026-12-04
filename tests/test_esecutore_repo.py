import subprocess

from bridge import esecutore


def git(*a, cwd):
    return subprocess.run(["git", *a], cwd=cwd, capture_output=True, text=True, check=True).stdout.strip()


def test_task_lavora_su_copia_del_repo_e_consegna_il_branch(tmp_path, monkeypatch):
    origine, clone = tmp_path / "origine.git", tmp_path / "clone"
    git("init", "-q", "--bare", str(origine), cwd=tmp_path)
    git("clone", "-q", str(origine), str(clone), cwd=tmp_path)
    for k, v in (("user.name", "test"), ("user.email", "t@t")):
        git("config", k, v, cwd=clone)
    (clone / "app.txt").write_text("v1")
    git("add", ".", cwd=clone); git("commit", "-qm", "base", cwd=clone); git("push", "-q", "origin", "HEAD:base", cwd=clone)
    monkeypatch.setenv("GUARDIAN_REPO", str(clone))
    monkeypatch.setenv("GUARDIAN_REPO_BASE", "origin/base")
    monkeypatch.setenv("GUARDIAN_LAVORI", str(tmp_path / "lavori"))

    c = esecutore.cartella_lavoro(7)
    assert (c / "app.txt").read_text() == "v1"  # il progetto c'è, non una cartella vuota
    assert esecutore.cartella_lavoro(7) == c  # secondo giro (es. dopo approvazione): stessa cartella

    (c / "app.txt").write_text("v2")
    nota = esecutore.consegna(c, {"id": 7, "titolo": "Cambia app"})
    assert nota == "Consegnato sul branch guardian/task-7"
    assert "Task #7: Cambia app" in git("log", "-1", "--format=%s", "guardian/task-7", cwd=origine)


def test_pc_spento_il_task_riparte_dal_salvataggio(tmp_path, monkeypatch):
    origine = tmp_path / "origine.git"
    git("init", "-q", "--bare", str(origine), cwd=tmp_path)
    cloni = []
    for nome in ("pc1", "pc2"):  # due PC con la stessa repo
        c = tmp_path / nome
        git("clone", "-q", str(origine), str(c), cwd=tmp_path)
        for k, v in (("user.name", "test"), ("user.email", "t@t")):
            git("config", k, v, cwd=c)
        cloni.append(c)
    (cloni[0] / "app.txt").write_text("v1")
    git("add", ".", cwd=cloni[0]); git("commit", "-qm", "base", cwd=cloni[0]); git("push", "-q", "origin", "HEAD:base", cwd=cloni[0])
    monkeypatch.setenv("GUARDIAN_REPO_BASE", "origin/base")

    monkeypatch.setenv("GUARDIAN_REPO", str(cloni[0])); monkeypatch.setenv("GUARDIAN_LAVORI", str(tmp_path / "lavori1"))
    c1 = esecutore.cartella_lavoro(9)
    (c1 / "app.txt").write_text("v2"); (c1 / "nuovo.txt").write_text("a metà")
    assert esecutore.salva_wip(c1, 9)
    assert not esecutore.salva_wip(c1, 9)  # niente di nuovo: nessun salvataggio
    assert git("status", "--porcelain", cwd=c1)  # la cartella dell'agente non è stata toccata

    # il PC 1 si spegne: il PC 2 riprende il task dal salvataggio, con le modifiche ancora da consegnare
    monkeypatch.setenv("GUARDIAN_REPO", str(cloni[1])); monkeypatch.setenv("GUARDIAN_LAVORI", str(tmp_path / "lavori2"))
    c2 = esecutore.cartella_lavoro(9)
    assert (c2 / "app.txt").read_text() == "v2" and (c2 / "nuovo.txt").read_text() == "a metà"
    assert esecutore.consegna(c2, {"id": 9, "titolo": "Sito"}) == "Consegnato sul branch guardian/task-9"
    rami = git("branch", "--list", cwd=origine)
    assert "guardian/task-9" in rami and "guardian/task-9-wip" not in rami  # il salvataggio si cancella a consegna fatta
