# Cervello condiviso di Guardian: Supabase + GitHub

## Audit di Supabase (1 dicembre 2026, progetto guardian-nexo)

| Cosa | Stato trovato |
|---|---|
| Tabelle public | 19, **RLS attiva su tutte**, ognuna con almeno una policy |
| Permessi diretti ad `anon` | nessuno: il bridge passa solo da RPC `security definer` con token del PC (hash) |
| Autenticazione | Supabase Auth (email) + tabella `users` (accesso admin/membro). **Oggi c'è un solo utente: menotti** |
| Dispositivi | 1 PC attivo (PC-Menotti, agenti `menotti-claude`, `menotti-codex`), 3 revocati |
| Realtime | activity_events, agents, approvals, costi, guardian_cervello, guardian_risposte, memory, … (devices tolto in 007) |
| Storage | nessun bucket |
| Edge Functions | nessuna (cartella `supabase/functions` assente) |
| Estensioni | plpgsql, pgcrypto, uuid-ossp, pg_stat_statements, supabase_vault. **pgvector non installato** |
| Migrazioni | 001–008, 010, 011 applicate. **009 (smistatore di Niko) NON applicata**: il bridge usa il percorso compatibile |
| Chiavi | nel browser e nei PC solo la chiave anon; la service role non è in nessun file del repo |

## Dove sta ogni pezzo (nomi richiesti → struttura esistente)

Nessuna tabella duplicata: tutto è la tabella `memory` (002) estesa da 010/011.

| Richiesto | Dove |
|---|---|
| global_company_rules | `memory` con `ambito='globale'` (kind regola/correzione) |
| agent_corrections / agent_memories | `memory` con `kind='correzione'`, `ambito='ruolo'`, `ruoli[]` = categorie dello smistatore |
| verified_solutions / lessons_learned | `memory` con `kind='soluzione'` / `'lezione'` |
| knowledge_entries | tutta la tabella `memory` (ricerca full-text italiana `ricerca`) |
| project_knowledge / client_knowledge | `ambito='progetto'` / `'cliente'` + `project_id` (cliente = `riservata`, mai su GitHub) |
| memory_versions | `chiave` + `versione` + catena `superseded_by` |
| memory_conflicts | evento `memoria_conflitto` in `activity_events` + blocco di versione sui file Markdown |
| memory_audit_logs | trigger `memory_registro` → `activity_events` (event_type `memoria`) |
| agent_skills | file `SKILL.md` in `~/.claude/skills` e `~/.codex/skills`, scelte da `esecutore.scegli_skill` |

## Il percorso di una correzione

```
titolare ──► Claude Code (PC1): memory correggi … --ruoli design --chiave x [--permanente]
         └─► dashboard web, pannello Memoria (tipo correzione, ruoli, argomento)
                  │
                  ▼
   Supabase memory  (admin → attiva; altro membro → proposta, la approva l'admin dalla dashboard)
   trigger: registro eventi, sostituzione delle versioni vecchie, segnalazione dei conflitti
                  │  Realtime su `memory` per la dashboard
                  ▼
   ogni PC, quando un agente prende un task: bridge_memoria_pertinente(ruolo del task)
   → solo globale + ruolo + progetto, max 6 voci / 1500 caratteri nel prompt
                  │
                  ▼ (solo se approvata, non riservata, e con --permanente)
   guardian-brain/<cartella>/<chiave>.md  → commit sul proprio branch → PR verso main
```

Perché la consegna è "a richiesta" (pull) e non solo Realtime: un PC spento o scollegato non perde nulla, perché al primo task dopo la riconnessione rilegge le regole attive. Realtime resta per la dashboard.

## Sicurezza (011)
- `memory`: tutti i membri leggono e inseriscono (come sé stessi); **solo l'admin** modifica, approva o cancella.
- Una voce scritta dalla dashboard da un non admin nasce sempre `proposta`; le voci `cliente` sono sempre `riservata`.
- `pulisci()` rifiuta testi con password, chiavi o JWT prima che partano dal PC.

## Risparmio token
L'agente riceve solo le voci del suo ruolo, ordinate per pertinenza col titolo del task. Graphify (`python -m graphify update .`, gratuito, solo AST) tiene la mappa di codice, migrazioni e documenti per rispondere senza rileggere il repo.

## Obsidian
È facoltativo: si può aprire `guardian-brain/` come vault per leggerla. Non serve per far funzionare niente e non va comprato nessun abbonamento.

## Non fatto, di proposito
- **pgvector**: con poche decine di regole basta la ricerca full-text e servirebbe un modello di embedding a pagamento o locale. Si aggiunge quando le voci superano qualche centinaio.
- **Commit automatico**: il Markdown lo scrive il bridge, ma il commit e la PR li fa una persona o il suo agente. Così niente commit per osservazioni temporanee.
