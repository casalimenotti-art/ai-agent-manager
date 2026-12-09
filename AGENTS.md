# Regole per gli agenti (Codex e Claude Code)

Questo repository è condiviso da tre persone, ognuna con il proprio agente:

| id | Persona | Agente | Di cosa si occupa | Branch |
|---|---|---|---|---|
| menotti | Menotti | Claude Code | siti, test, software, dashboard Guardian | `claude/*` |
| amico1 | nikoopusce7-bit (GitHub) | Codex | vendite e dati clienti | `codex/vendite` |
| amico2 | (da rinominare) | Codex | amministrazione | `codex/amministrazione` |

L'elenco ufficiale è `registro/persone.json`. Chiedi alla persona qual è il suo id se non lo sai.

## Registro condiviso: obbligatorio

Tutti e tre devono vedere cosa fa ogni agente. Quindi, **alla fine di ogni compito** (e quando ti blocchi):

1. Scrivi una riga nel registro con il tuo id:
   ```
   python registro/scrivi.py --chi <tuo-id> --agente codex "Cosa hai fatto, in una frase" --file percorso/toccato --esito fatto
   ```
   (`--agente claude-code` se sei Claude; `--esito` può essere `fatto`, `in corso`, `bloccato`, `fallito`.)
2. Fai commit del lavoro **e** della riga del registro sul **tuo** branch, poi push.
   La dashboard di Menotti legge il registro da tutti i branch su GitHub, anche prima del merge.

Regole del registro:
- Scrivi **solo** nel tuo file `registro/<tuo-id>.jsonl`. Mai modificare o cancellare righe esistenti.
- Mai password, chiavi API, token, codici, né dati personali dei clienti (telefoni, email): solo cosa hai fatto e quali file.

## Come si lavora insieme

- Ognuno lavora sul proprio branch e apre una pull request verso `main`. Nessuno modifica i file di un altro senza PR.
- File condivisi: `leads/2026-11-26-30-clienti.csv` (fonte unica dei clienti), `visite/*.md`, `esiti.csv`.
- Nessun agente invia messaggi, email o pubblica qualcosa da solo: prepara bozze, le invia una persona.
- Non committare mai `.env` o altri file con segreti.

## Design di Guardian HQ
Prima di toccare guardian-web/ leggi guardian-web/DESIGN-GUARDIAN.md.

## Sintonia tra agenti con pochi token (regola del 03/12/2026)

Claude Code e i Codex dei soci restano connessi SENZA rileggere la repo a ogni giro (costa troppi token):

1. **Il lavoro arriva da Guardian, non dalla lettura della repo.** Il bridge (Python, zero token) controlla Supabase ogni pochi secondi e lancia l'agente SOLO quando la dashboard gli assegna un task (`GUARDIAN_ESEGUI=1`). Le domande le prende il cervello del primo PC libero.
2. **Quando parti su un compito leggi solo il minimo:** `git fetch`, poi `git log --oneline -8 origin/claude/gallant-sagan-fwncjr` e le ultime 5 righe di `registro/*.jsonl` degli altri. Apri `GUARDIAN_HANDOFF.md` o altri file solo se il compito li riguarda.
3. **Quando finisci:** una riga in `registro/<tuo-id>.jsonl` (cosa, file, esito), commit e push sul tuo branch. È così che gli altri ti "sentono".
4. **Passaggi di lavoro tra agenti:** `python bridge/guardian_bridge.py checkpoint ... --to-agent <id>` per lasciarlo, `handoff-take <n>` per prenderlo. Mai copiare a mano lunghe conversazioni.
5. **Mai controlli periodici fatti dall'IA** (loop che rileggono repo o dashboard). Se serve aspettare qualcosa, lo aspetta uno script senza IA, che sveglia l'agente solo quando cambia qualcosa.

## Memoria comune e passaggi tra modelli (regola del titolare, 09/12/2026)

GitHub è la memoria comune di TUTTI i modelli (Claude, Codex, Ollama). Vale per ogni lavoro, anche una richiesta piccola: clienti, Guardian, HQ, siti, pratiche.

1. **Alla fine di ogni lavoro:** riga nel registro (vedi sopra) e aggiorna il TUO file `continua/<tuo-id>.md`: come vuole il lavoro il titolare, cosa è aperto, prossimo passo preciso, file toccati, decisioni prese. Commit e push sul tuo branch. Scrivi solo nel tuo file (niente conflitti tra branch).
2. **Passaggio a un altro modello** (token quasi finiti, limite raggiunto, o il lavoro è più adatto a un altro motore: design e codice difficile → Claude; lavori leggeri e paralleli → Codex; riassunti lunghi → Ollama):
   - aggiorna `continua/<tuo-id>.md` con una sezione `## Passaggio` (cosa stavi facendo, a che punto, prossimo passo, cosa NON rifare);
   - `python bridge/guardian_bridge.py checkpoint --summary "…" --next "…" --to-agent <id>` così Guardian lo assegna;
   - commit e push SUBITO, prima che il limite ti fermi.
3. **Quando parti:** `git fetch`, poi leggi `continua/*.md` dagli altri branch (`git show origin/<branch>:continua/<id>.md`) e le ultime righe del registro. Se c'è un `## Passaggio` per te, riparti dal suo prossimo passo.
4. Mai segreti, password, documenti d'identità o dati personali dei clienti in questi file.
