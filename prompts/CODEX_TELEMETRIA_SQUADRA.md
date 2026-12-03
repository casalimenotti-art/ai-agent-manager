# Guardian HQ — RAM e utilizzo Codex

```text
Obiettivo
In «Squadra adesso», mostra su ogni PC connesso la RAM effettivamente usata e, quando Codex è collegato a quel PC, le percentuali delle quote e i token dell’ultima sessione rilevata. Usa RAM e quote correnti per scegliere il PC a cui assegnare nuovi lavori.

Contesto
Repo casalimenotti-art/ai-agent-manager. Leggi AGENTS.md e guardian-web/DESIGN-GUARDIAN.md. Lavora sul branch codex/vendite partendo dall’ultima versione condivisa. La migrazione 013 gestisce già la telemetria di Windows e Linux. bridge/collectors/codex.py legge i limiti di Codex. Lo smistatore usa la specializzazione e le quote.

Intervento
1. Aggiungi la misura di RAM e CPU su macOS con la libreria standard. Mantieni Windows e Linux. Verifica gli errori di raccolta e scarta la telemetria scaduta.
2. Usa gli eventi token_count per leggere il totale dell’ultima sessione Codex e le quote dell’account. Invia valori numerici e la data della misura attraverso agents.usage. Conserva la compatibilità con i vecchi bridge.
3. Mostra RAM e dati Codex sulla riga del PC corrispondente. Distingui quota usata, totale token della sessione e dati mancanti. Non mostrare misure correnti per un PC offline.
4. Mantieni specializzazione e limiti di quota. Tra candidati equivalenti, preferisci il PC con meno RAM occupata e maggiore quota residua. Scarta i PC con RAM quasi esaurita per le nuove assegnazioni.

Limiti
Non modificare lo schema o la produzione. Non leggere né pubblicare segreti, testo delle sessioni o dati cliente. Non installare dipendenze nell’applicazione. Aggiorna il registro di amico1 e pubblica il lavoro sul suo branch.

Verifica
Prova due PC Codex con RAM e quote diverse, un PC offline, una quota scaduta, un PC senza misure e un evento token_count senza quote. Verifica sul Mac il campionamento reale e in anteprima il passaggio dalla misura allo smistamento. Esegui tsc, Vitest e i test Python interessati. Riporta cosa è stato verificato e su quali PC resta da aggiornare il bridge.
```

Destinazione Codex. Il prompt fissa il significato delle misure e i criteri con cui Guardian sceglie il PC.
