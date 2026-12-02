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
