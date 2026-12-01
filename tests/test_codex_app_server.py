import os
import sys
import textwrap

from bridge import esecutore
from bridge.codex_app_server import esegui_codex


def test_codex_approva_una_sola_volta_nella_cartella_del_task(tmp_path):
    server = tmp_path / "server.py"
    server.write_text(textwrap.dedent(r"""
        import json
        import os
        import sys

        def invia(msg):
            print(json.dumps(msg), flush=True)

        def leggi():
            return json.loads(sys.stdin.readline())

        assert leggi()["method"] == "initialize"
        invia({"id": 1, "result": {}})
        assert leggi()["method"] == "initialized"
        thread = leggi()
        assert thread["params"]["approvalPolicy"] == "untrusted"
        invia({"id": 2, "result": {"thread": {"id": "test"}, "approvalPolicy": "untrusted",
                                   "approvalsReviewer": "user", "sandbox": {"type": "workspaceWrite"}}})
        turn = leggi()
        assert turn["params"]["sandboxPolicy"]["writableRoots"] == [os.getcwd()]
        assert not turn["params"]["sandboxPolicy"]["networkAccess"]
        invia({"id": 3, "result": {}})
        prove = [("npm install three", os.getcwd(), "accept"),
                 ("npm install three", os.getcwd(), "decline"),
                 ("npm install fuori", os.path.dirname(os.getcwd()), "decline"),
                 ("npm install altro", os.getcwd(), "decline")]
        for ident, (cmd, cwd, atteso) in enumerate(prove, 100):
            invia({"id": ident, "method": "item/commandExecution/requestApproval",
                   "params": {"threadId": "test", "command": cmd, "cwd": cwd}})
            assert leggi() == {"id": ident, "result": {"decision": atteso}}
        invia({"method": "item/completed", "params": {"threadId": "test",
               "item": {"type": "agentMessage", "text": "Rapporto"}}})
        invia({"method": "turn/completed", "params": {"threadId": "test", "turn": {"status": "completed"}}})
    """), encoding="utf-8")
    if os.name == "nt":
        avvio = tmp_path / "codex.cmd"
        avvio.write_text(f'@"{sys.executable}" "{server}"\n')
    else:
        avvio = tmp_path / "codex"
        avvio.write_text(f'#!/bin/sh\nexec "{sys.executable}" "{server}"\n')
        avvio.chmod(0o755)
    cartella = tmp_path / "lavoro"
    cartella.mkdir()
    assert esegui_codex(
        str(avvio), "modello-di-prova", "low", cartella, "Crea una demo", ["npm install three", "npm install fuori"],
        esecutore.ammissibile, lambda: "running",
        lambda p: esecutore.termina_processo(p, False), 10,
    ) == ("completed", "Rapporto", ["npm install three", "npm install altro"])
