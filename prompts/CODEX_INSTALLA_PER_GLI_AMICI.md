Sei il Codex di un socio di NEXO SRL. Obiettivo: collegare QUESTO PC a Guardian HQ (dashboard del team), così Menotti può assegnare lavori al mio Codex dalla dashboard e io posso assegnarli ai suoi agenti.

<contesto>
- NON serve creare un progetto Supabase: si usa quello di Menotti, già esistente.
  - Dashboard: https://guardian-nexo.pages.dev
  - Supabase URL: https://tmnycienwjhgcmmkglgc.supabase.co
- Repo pubblico: https://github.com/casalimenotti-art/ai-agent-manager, branch `claude/gallant-sagan-fwncjr` (cartelle `bridge/`, `guardian-web/`). Leggi prima `AGENTS.md`.
- Chi sono: Niko = `amico1` (Vendite, branch `codex/vendite`); Francesco = `amico2` (Amministrazione, branch `codex/amministrazione`). Chiedimelo al primo passo.
- Da Menotti ricevo IN PRIVATO due valori: la chiave anon di Supabase e il codice del PC. Li incollo IO in `bridge/.env`.
</contesto>

<passi>
1. Chiedimi chi sono (amico1 o amico2) e la mia email per la dashboard. Usa quell'id per tutto il resto.
2. Controlla Git e Python >= 3.11 (`git --version`, `python --version`). Se mancano, chiedi prima di installare (`winget install Git.Git`, `winget install Python.Python.3.12`).
3. `git clone https://github.com/casalimenotti-art/ai-agent-manager.git` (se la cartella esiste già: `git fetch`), poi `git checkout claude/gallant-sagan-fwncjr` e `git pull`. Il bridge usa solo la libreria standard di Python: NON installare `requirements.txt`.
4. Copia `bridge/.env.example` in `bridge/.env` e imposta tu:
   GUARDIAN_SUPABASE_URL=https://tmnycienwjhgcmmkglgc.supabase.co
   GUARDIAN_AGENT=Codex
   GUARDIAN_CODEX_AGENT_ID=<id>-codex
   GUARDIAN_CLAUDE_AGENT_ID=   (vuoto)
   GUARDIAN_CAPABILITIES=vendite   (amico1)  oppure  amministrazione   (amico2)
   GUARDIAN_ESEGUI=1
   GUARDIAN_REPO=<percorso assoluto di questo clone>
   GUARDIAN_REPO_BASE=origin/claude/gallant-sagan-fwncjr
   GUARDIAN_CODEX_PER=menotti,amico1,amico2
   (il cervello del mio PC risponde anche alle domande della squadra quando è libero; Codex in sola lettura può LEGGERE i miei file, quindi spiegamelo e mettilo solo se dico sì)
   (con GUARDIAN_REPO ogni lavoro assegnato dalla dashboard parte da una copia del progetto sul branch `guardian/task-N`; a fine lavoro il bridge fa commit e push di quel branch, mai su main)
   Lascia VUOTI `GUARDIAN_SUPABASE_ANON_KEY` e `GUARDIAN_DEVICE_TOKEN`: aprimi il file e aspetta che li incolli io. Non leggerli, non stamparli, non copiarli altrove.
5. Verifica che `git check-ignore bridge/.env` stampi il percorso. Se non lo stampa, FERMATI: il file non deve mai finire su GitHub.
5b. Permesso di push: controlla `git config user.name` e `git config user.email` (se mancano, chiedimi i valori). Poi `git push --dry-run origin HEAD:refs/heads/guardian/prova`: se chiede il login GitHub lo faccio io; se dà 403, FERMATI: Menotti deve aggiungermi come collaboratore del repo (Settings → Collaborators).
6. Collega Codex al bridge: `python bridge/install_hooks.py codex` (argomento SENZA trattini). Stampa una riga `notify = [...]`: aggiungila tu in cima a `~/.codex/config.toml`, fuori da ogni sezione [..], dopo avermela mostrata.
7. Avvia: doppio clic su `bridge\avvia-bridge.bat` (Linux/Mac: `bridge/avvia-bridge.sh`). Parte il bridge e, in una seconda finestra, il cervello. Leggi l'output per 60 secondi: il cervello deve dire "Cervello di Guardian attivo (codex…)".
8. Chiedimi di aprire la dashboard, fare login con la MIA password (la scrivo io) e confermare che il PC risulta "online" nel pannello Dispositivi o nella mia stanza.
9. Solo se ti dico sì: collegamento di `bridge\avvia-bridge.bat` in `shell:startup`, così il bridge parte a ogni accensione.
10. Riga di registro: `python registro/scrivi.py --chi <id> --agente codex "PC collegato a Guardian HQ" --esito fatto`; commit e push SOLO di `registro/` sul mio branch personale.
</passi>

<regole>
- MAI scrivere, stampare o fare commit di password, chiave anon, codice del PC o file `.env`.
- MAI disattivare sandbox, RLS o controlli: il bridge esegue i lavori con `codex exec -s workspace-write` in `~/guardian-lavori/task-N`, e deve restare così.
- MAI inviare messaggi, email o post a nome mio.
- Chiedimi prima di installare pacchetti o modificare file fuori dalla cartella del repo e da `~/.codex/config.toml`.
</regole>

<stop>
Fermati e dimmi esattamente cosa chiedere a Menotti se:
- il login dà "credenziali non valide" o "non hai i permessi" → Menotti non ha ancora creato il mio account;
- il bridge dà errore sul codice del PC (token non valido o revocato) → serve un nuovo codice da Menotti;
- lo stesso errore si ripete 3 volte.
</stop>

<fine>
Fatto quando il bridge gira senza errori, il push di prova è autorizzato e io confermo "online" nella dashboard. Riassumimi in 5 righe: cosa hai fatto, l'output del bridge che prova la connessione e cosa resta da fare.
</fine>
