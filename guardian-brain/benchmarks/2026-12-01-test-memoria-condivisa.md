# Test end-to-end della memoria condivisa: 1 dicembre 2026

Migrazioni `010_memoria_condivisa.sql` e `011_memoria_sicura.sql` applicate al progetto Supabase guardian-nexo (SQL editor: "Success").

| # | Passo | Esito |
|---|---|---|
| 1 | Claude Code sul PC 1 (PC-Menotti, device #4) riceve una correzione: `memory correggi … --ruoli design --chiave hero-mobile --permanente` | ✅ memoria #1 v1 attiva |
| 1b | Seconda correzione con la stessa chiave | ✅ #2 v2 attiva, #1 `superseded_by=2`, evento `memoria_conflitto` (#143) |
| 2 | Salvata su Supabase con registro di controllo | ✅ eventi `memoria` #140–142 in activity_events |
| 3 | Agente design recupera la correzione (`bridge_memoria_pertinente`, e `Esecutore.memoria()` per "Realizzami un sito per una pizzeria") | ✅ riceve solo la v2 |
| 4 | Agente di un ruolo non collegato (ricerca, "trova 20 lead a Roma") | ✅ "Nessuna regola pertinente" / prompt vuoto |
| 5 | Regola permanente scritta in `guardian-brain/agent-knowledge/design/hero-mobile.md` (versione 2), commit su GitHub | ✅ |
| 6 | Persistenza: ogni comando è un processo nuovo che rilegge da Supabase | ✅ |
| 6b | Riavvio vero del bridge (`run`, processo 28720 fermato e rilanciato come 28440), poi recupero | ✅ la #2 è ancora lì; ruolo codice: nessuna regola |
| 6c | Migrazione 011: solo l'admin modifica/approva; le proposte arrivano dalla dashboard | ✅ applicata ("Success") |
| 7 | PC 2 e PC 3 | ❌ **non testato**: nel database c'è un solo PC attivo (gli altri 3 dispositivi sono revocati). Quando Niko e Francesco collegano il PC: `python bridge/guardian_bridge.py memory pertinenti "sito" --ruolo design` deve mostrare la #2 |

Test automatici: `tests/test_memoria_condivisa.py` (conflitto di versione, niente dati riservati su GitHub, prompt corto, lavoro che parte anche senza migrazione). Suite: 99 passati.

Non fatto: pgvector (la ricerca full-text italiana basta per poche regole).
