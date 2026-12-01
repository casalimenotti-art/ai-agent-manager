# Guardian brain: la conoscenza approvata, versionata

Un solo cervello, due posti:

| Dove | Cosa | Chi scrive |
|---|---|---|
| Supabase, tabella `memory` (migrazione 010) | correzioni, regole, soluzioni, lezioni *vive*: ogni PC le legge subito | il bridge (`memory correggi`) e la dashboard |
| Questa cartella su GitHub | solo le voci **approvate** che devono restare: regole permanenti, procedure, soluzioni verificate | `memory correggi --permanente`, poi commit + PR |

## Cartelle

- `global-rules/` regole che valgono per tutti gli agenti
- `agent-knowledge/<ruolo>/` correzioni e preferenze di un ruolo (design, codice, sicurezza, revisione, ricerca, idee, clienti, vendite, semplice)
- `verified-solutions/` problemi risolti e verificati
- `lessons-learned/` cosa non rifare
- `procedures/` passi ripetibili
- Le skill restano in `~/.claude/skills` e `~/.codex/skills`; l'architettura è in `docs/`.

## Come funziona una correzione

1. Il titolare corregge un agente:
   `python bridge/guardian_bridge.py memory correggi "Nei siti demo il titolo hero sta in 2 righe su mobile" --ruoli design --chiave hero-mobile --permanente`
2. Supabase la salva (`bridge_memoria_correggi`): **attiva** se viene da un admin, **proposta** se viene da un altro membro.
   Stessa `chiave` = nuova versione: la vecchia resta nello storico (`superseded_by`), e il cambio finisce in `activity_events` come `memoria_conflitto`.
3. Ogni PC, prima di far partire un lavoro, chiede a Supabase **solo** le voci del ruolo di quel lavoro + quelle globali
   (`bridge_memoria_pertinente`, massimo 6 voci e 1500 caratteri nel prompt). Un agente di un altro ruolo non le riceve.
4. Con `--permanente` il bridge scrive anche il Markdown qui. Se il file ha già una versione uguale o più nuova si ferma (conflitto):
   prima `git pull`, poi riprova. Il commit lo fa una persona o il suo agente, sul proprio branch.

## Mai qui

Password, chiavi, token, dati personali dei clienti. Le voci `riservata` o con ambito `cliente` non vengono mai scritte in questa cartella.

Obsidian si può usare per leggere questa cartella, ma non serve per far funzionare nulla.
