# Cervello centrale (grafo unico per tutti gli agenti) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Un unico grafo di conoscenza di tutti i progetti del titolare, visibile come pagina interattiva, che ogni agente (Claude e Codex) interroga con `graphify query` prima di aprire file, così legge solo le poche righe che servono.

**Architecture:** graphify (`graphifyy` 0.9.105, già installato) fa già quasi tutto: `graphify update <cartella>` costruisce il grafo del codice senza IA (gratis), `graphify global add` unisce ogni grafo in `~/.graphify/global-graph.json`, `graphify export html` produce la mappa visibile, `graphify benchmark` misura il risparmio. Aggiungiamo solo un piccolo script che mette in fila questi comandi per tutti i progetti, una regola scritta per gli agenti e l'aggiornamento automatico dopo ogni commit.

**Tech Stack:** Python 3 (libreria standard + CLI graphify), pytest, git hooks.

**Spec:** questo documento (sezione «Decisioni»). Richiesta del titolare del 10/12/2026: «cervello centrale visualizzabile, tutti gli agenti che manderò potranno attraversare il grafico tramite /graphify, di conseguenza consumano molti meno token».

## Decisioni (prese da me, correggibili)

- **Nome:** «mappa centrale» nel codice (`mappa_centrale.py`), perché «cervello» è già il nome del cervello di Guardian (`tests/test_cervello.py`, `guardian-brain/`). Nella chat resta «cervello centrale».
- **Progetti inclusi** (tag → cartella):
  - `hq` → `C:/Users/casal/hq-worktree` (Guardian HQ, bridge, guardian)
  - `dashboard-pc` → `C:/Users/casal/ai-agent-manager`
  - `browser` → `C:/Users/casal/browser`
  - `pratiche` → `C:/Users/casal/pratiche` (solo testi: entra nel grafo solo con il passo IA facoltativo, Task 4)
- **Grafo del codice senza IA:** `graphify update` (analisi della struttura del codice, zero token). I testi (`.md`) richiedono l'estrazione con IA: la facciamo con **Ollama locale** (`--backend ollama --max-concurrency 1`), mai con token a pagamento, e solo a mano (Task 4).
- **Visibile in locale, non online:** la mappa (`~/.graphify/mappa-centrale.html`) contiene la struttura del codice. Non va su guardian-nexo.pages.dev: lì i file statici sono pubblici anche senza login.
- **Niente IA periodica:** l'aggiornamento parte da un hook git dopo ogni commit (senza IA). Nessun cron.
- **`graphify-out/` fuori da git:** pesa circa 2 MB e cambia a ogni commit.
- **Fuori ambito:** i PC di Niko, Francesco e Pessotto (il grafo globale vive solo su questo PC); il server MCP di graphify (si valuta dopo, se la riga di comando non basta).

## Global Constraints

- Nessuna nuova dipendenza: solo la libreria standard Python e il comando `graphify` già installato (`python -m graphify`).
- Nessun segreto nel grafo: le cartelle con `.env`, `credentials*`, `*.key` sono escluse (graphify rispetta `.gitignore`; il Task 1 lo verifica con un test).
- Mai pubblicare la mappa online; mai inviare niente all'esterno.
- Testi e messaggi per il titolare in italiano semplice.
- `git add` solo dei file di questo piano; push con `git push origin HEAD:claude/gallant-sagan-fwncjr`; una riga in `registro/` + aggiornamento di `continua/menotti.md` dopo ogni task.

## Review Focus

1. **Un progetto manca o il suo grafo si rompe:** lo script continua con gli altri e alla fine dice quale è fallito (exit 1), senza lasciare il grafo globale vuoto. → test in Task 1.
2. **Un `.env` o un file di chiavi finisce nel grafo:** il controllo finale fallisce e il grafo non viene aggiunto. → test in Task 1.
3. **Il grafo si restringe di colpo** (un `update` lanciato dalla cartella sbagliata): graphify si rifiuta senza `--force`; lo script non passa mai `--force` da solo. → test in Task 1.
4. **L'hook rallenta i commit o li blocca se graphify fallisce:** l'hook gira in background e non fa mai fallire il commit. → controllo manuale in Task 3.
5. **Un agente interroga un nome inesistente:** `graphify query` esce con 4; la regola dice di passare a `grep` invece di insistere. → testo della regola in Task 2.

---

### Task 1: Script `mappa_centrale.py` (costruisce, unisce, disegna, misura)

**Files:**
- Create: `strumenti/mappa_centrale.py`
- Create: `tests/test_mappa_centrale.py`
- Modify: `.gitignore` (aggiungere `graphify-out/`)

**Interfaces:**
- Produces:
  - `PROGETTI: dict[str, str]`: tag → cartella, i valori della sezione Decisioni.
  - `comandi(tag: str, cartella: str) -> list[list[str]]`: i comandi in ordine: `[py, -m, graphify, update, cartella]` e poi `[py, -m, graphify, global, add, <cartella>/graphify-out/graph.json, --as, tag]` (`py` = `sys.executable`).
  - `file_proibiti(grafo: dict) -> list[str]`: i `source_file` dei nodi il cui nome corrisponde a `.env`, `.env.*`, `credentials*`, `*.key`, `*.pem`.
  - `main(argv: list[str]) -> int`: `python strumenti/mappa_centrale.py [tag ...]` (senza tag = tutti). Per ogni progetto esegue `comandi`, ma salta `global add` se `file_proibiti` non è vuoto. Alla fine esegue `graphify export html --graph ~/.graphify/global-graph.json` con output in `~/.graphify/mappa-centrale.html` e `graphify benchmark ~/.graphify/global-graph.json`. Stampa una riga per progetto (`ok` / `saltato: motivo`). Restituisce 0 se tutto è ok, altrimenti 1.

- [ ] **Step 1: Scrivi i test che falliscono**

```python
from strumenti import mappa_centrale as m

def test_comandi_in_ordine():
    c = m.comandi('hq', 'C:/x')
    assert c[0][-2:] == ['update', 'C:/x']
    assert c[1][-5:] == ['add', 'C:/x/graphify-out/graph.json', '--as', 'hq']
    assert all('--force' not in x for x in c)

def test_file_proibiti():
    g = {'nodes': [{'source_file': 'a/.env'}, {'source_file': 'b/app.py'}, {'source_file': 'k/server.key'}]}
    assert sorted(m.file_proibiti(g)) == ['a/.env', 'k/server.key']

def test_un_progetto_rotto_non_ferma_gli_altri(monkeypatch):
    fatti = []
    def finto_run(cmd, **k):
        fatti.append(cmd)
        class R: returncode = 1 if 'C:/rotto' in cmd else 0
        return R()
    monkeypatch.setattr(m.subprocess, 'run', finto_run)
    monkeypatch.setattr(m, 'PROGETTI', {'rotto': 'C:/rotto', 'buono': 'C:/buono'})
    monkeypatch.setattr(m, 'leggi_grafo', lambda cartella: {'nodes': []})
    assert m.main([]) == 1
    assert any('C:/buono' in ' '.join(c) for c in fatti)
```

- [ ] **Step 2: Lancia i test e verifica che falliscano**

Run: `python -m pytest tests/test_mappa_centrale.py -q`
Expected: FAIL con `ModuleNotFoundError` / `ImportError` su `strumenti.mappa_centrale`

- [ ] **Step 3: Implementa `strumenti/mappa_centrale.py`**

`subprocess.run(cmd, check=False)` per ogni comando; `leggi_grafo(cartella: str) -> dict` legge `<cartella>/graphify-out/graph.json` con `json.load`. Se `update` fallisce, il progetto è `saltato: grafo non costruito` e si passa al successivo. Aggiungi `graphify-out/` a `.gitignore`.

- [ ] **Step 4: Lancia i test e verifica che passino**

Run: `python -m pytest tests/test_mappa_centrale.py -q`
Expected: `3 passed`

- [ ] **Step 5: Prima costruzione vera**

Run: `python strumenti/mappa_centrale.py`
Expected: `ok` per `hq`, `dashboard-pc`, `browser` (per `pratiche` va bene «saltato»: niente codice); `python -m graphify global list` mostra i tre tag; esiste `~/.graphify/mappa-centrale.html`; il benchmark stampa `Reduction: …x`. **Annota il numero:** è la prova del risparmio da dare al titolare.

- [ ] **Step 6: Controlla la mappa a schermo**

Apri `~/.graphify/mappa-centrale.html` con `browser.py` a 1512 e 390 px: i nodi si vedono, la ricerca trova `GuardianCore` e `Scheda`.

- [ ] **Step 7: Commit**

```bash
git add strumenti/mappa_centrale.py tests/test_mappa_centrale.py .gitignore
git commit -m "Mappa centrale: un grafo graphify per tutti i progetti, con mappa HTML e misura dei token"
```

### Task 2: La regola per gli agenti (Claude e Codex)

**Files:**
- Modify: `C:/Users/casal/CLAUDE.md` → nuova sezione «Cervello centrale»; stessa sezione in `C:/Users/casal/AGENTS.md` (per Codex)
- Modify: `C:/Users/casal/.claude/agents/sviluppatore-dashboard.md`, `web-designer.md`, `guardian-manager.md` → una riga che rimanda alla sezione

**Interfaces:**
- Consumes: `~/.graphify/global-graph.json` (Task 1).

- [ ] **Step 1: Scrivi la sezione** (testo fisso):

```markdown
## Cervello centrale: prima il grafo, poi i file
Prima di leggere file per capire codice o progetti, interroga il grafo unico:
`python -m graphify query "<domanda>" --graph ~/.graphify/global-graph.json --budget 1500`
(anche `explain "<nome>"` e `path "A" "B"` con lo stesso `--graph`). Apri solo i file e le righe che il grafo indica.
Se esce con 4 (nessun nodo) o 3 (nome ambiguo, scegli tra i candidati), passa a grep: non insistere.
Il grafo si aggiorna da solo dopo ogni commit; a mano: `python C:/Users/casal/hq-worktree/strumenti/mappa_centrale.py`.
Mappa da guardare: `~/.graphify/mappa-centrale.html`.
```

- [ ] **Step 2: Prova la regola con un agente vero**

Lancia un agente `Explore` con la domanda «dove si decide il colore delle stanze in Guardian HQ?» e la regola nel prompt. Expected: il primo comando dell'agente è `graphify query`, e la risposta cita `coloreStanza` con il file giusto.

- [ ] **Step 3: Commit** (solo i file dentro il repo: `AGENTS.md`/`CLAUDE.md` di `hq-worktree` se li tocchi; quelli in `C:/Users/casal` non sono in git e si annotano nel registro)

### Task 3: Aggiornamento automatico dopo ogni commit

**Files:**
- Modify: hook git di `ai-agent-manager` (vale anche per `hq-worktree`, stesso `.git`) tramite `python -m graphify hook install`

- [ ] **Step 1: Installa e controlla**

Run: `cd C:/Users/casal/ai-agent-manager && python -m graphify hook install && python -m graphify hook status`
Expected: `post-commit` installato.

- [ ] **Step 2: Fai in modo che l'hook aggiorni anche il grafo globale**

Aggiungi in fondo a `.git/hooks/post-commit` una sola riga che lancia, in background e senza bloccare: `python C:/Users/casal/hq-worktree/strumenti/mappa_centrale.py hq dashboard-pc >/dev/null 2>&1 &`.

- [ ] **Step 3: Verifica**

Fai un commit di prova vuoto (`git commit --allow-empty -m prova-hook` su un branch temporaneo, poi cancella il branch). Expected: il commit finisce subito (meno di 2 s) e dopo circa 1 minuto la data di `~/.graphify/global-graph.json` cambia. Con graphify rinominato apposta, il commit riesce lo stesso.

### Task 4 (facoltativo, a mano): testi e pratiche con Ollama

- [ ] **Step 1:** `python -m graphify extract C:/Users/casal/pratiche --backend ollama --max-concurrency 1 --global --as pratiche`
Expected: `global list` mostra `pratiche`. Se Ollama è spento o ci mette più di 30 minuti, ferma e annota: il resto del cervello funziona lo stesso.

### Chiusura

- [ ] Riga nel registro, aggiornamento di `continua/menotti.md`, push.
- [ ] Messaggio al titolare in chat (non al PC): quanti progetti contiene il cervello, il numero `Reduction: …x` del benchmark, dove aprire la mappa.
