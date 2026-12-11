# Continua di Niko

## Guardian HQ · Voce

Il titolare vuole una conversazione a schermo intero fluida su telefono e computer. La voce deve spiegare come riprendere quando chiude per inattività.

- Branch `codex/hq-niko-voce`. In `guardian-web/src/voce/motore.ts`, il volto riceve il livello grezzo a ogni frame. La variabile CSS si aggiorna oltre uno scarto di 0,02. Dopo 60 secondi di inattività il motore usa il sottotitolo già annunciato dallo screen reader, lascia due secondi per riprendere a parlare e chiude il microfono se il silenzio continua.
- `guardian-web/src/voce/motore.test.ts` verifica l'ordine tra avviso e spegnimento, il livello grezzo e la soglia CSS. TypeScript, 148 test e build sono passati. L'anteprima demo è stata collaudata a 390 e 1512 px con audio simulato. Il rilascio del branch e il collaudo con voce reale spettano a Menotti.
- Prossimo passo di Niko: accessibilità dei sottotitoli, nuove decisioni e spiegazione del pulsante disabilitato su `codex/hq-niko-a11y`.
