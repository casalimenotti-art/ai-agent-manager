# Continua di Niko

## Guardian HQ · Voce

Il titolare vuole una conversazione a schermo intero fluida su telefono e computer. La voce deve spiegare come riprendere quando chiude per inattività.

- Branch `codex/hq-niko-voce`. In `guardian-web/src/voce/motore.ts`, il volto riceve il livello grezzo a ogni frame. La variabile CSS si aggiorna oltre uno scarto di 0,02. Dopo 60 secondi di inattività il motore usa il sottotitolo già annunciato dallo screen reader, lascia due secondi per riprendere a parlare e chiude il microfono se il silenzio continua.
- `guardian-web/src/voce/motore.test.ts` verifica l'ordine tra avviso e spegnimento, il livello grezzo e la soglia CSS. TypeScript, 148 test e build sono passati. L'anteprima demo è stata collaudata a 390 e 1512 px con audio simulato. Il rilascio del branch e il collaudo con voce reale spettano a Menotti.
- Prossimo passo di Menotti: rivedere il branch e collaudare la chiusura con microfono reale dopo il merge.

## Guardian HQ · Accessibilità

Il titolare vuole comandi leggibili su touch e annunci che lascino spazio alla conversazione. Nel branch `codex/hq-niko-a11y`, la barra della conversazione espone allo screen reader le frasi definitive. Il motivo del pulsante vocale disabilitato è visibile sopra la barra di scrittura ed è collegato al pulsante. Il Centro annuncia le nuove richieste di approvazione confrontando gli ID, così il primo caricamento e i normali aggiornamenti dei bottoni restano silenziosi.

File toccati: `guardian-web/src/ui/Conversazione.tsx`, `guardian-web/src/ui/CommandCenter.tsx`, `guardian-web/src/ui/Shell.tsx`.

TypeScript, 153 test e build sono passati. A 390 e 1512 px ho verificato il motivo visibile, l'associazione al pulsante disabilitato e il pannello delle decisioni. Una nuova richiesta inserita nella demo ha attivato il solo stato delle approvazioni del Centro. Il testo parziale simulato è marcato `aria-hidden` nella barra e le frasi complete hanno regioni live dedicate.

Prossimo passo: Menotti verifica con VoiceOver dopo il merge. L'overlay a schermo intero gestisce gli annunci in `Risveglio.tsx` e lì il parziale rimane annunciabile.

## Idee per Vendite da valutare

1. **Coda dei prossimi passi (S).** Nel pianeta Vendite, filtro «Assegnate a me» e vista delle opportunità aperte con il prossimo passo mancante o già annotato. Ordina per ultimo aggiornamento e lascia affiancate le schede della pipeline. Dati: `vendite.fase`, `responsabile`, `prossimo_passo`, `updated_at`. File: `guardian-web/src/ui/StanzeLavoro.tsx`.
2. **Richieste di contatto cliente da decidere (M).** Mostra le richieste commerciali ancora aperte in una coda dedicata. Se c'è `task_id`, mostra titolo, priorità e un collegamento al task. Apri sempre la richiesta esistente per decidere. Dati: `approvals.action_type`, `status`, `task_id`, `created_at`; `tasks.id`, `titolo`, `priorita`. File: `guardian-web/src/ui/panels/lavoro.tsx`, `guardian-web/src/ui/StanzeLavoro.tsx`.
3. **Portafoglio per responsabile (M).** Tabella con numero di proposte e trattative, valore stimato delle opportunità aperte, trattative prive di importo e quota di vinte sulle chiuse. Una riga «Da assegnare» rende visibili le opportunità senza responsabile. Dati: `vendite.responsabile`, `fase`, `valore_eur`. File: `guardian-web/src/ui/StanzeLavoro.tsx`, `guardian-web/src/logic/amministrazione.ts`.
