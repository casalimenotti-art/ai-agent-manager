# Prompt per Claude Code: presenza in tempo reale dei PC in Guardian HQ

<contesto>
- Repo: worktree `C:\Users\casal\hq-worktree` (branch locale `hq-locale`). Il push su `claude/gallant-sagan-fwncjr` ripubblica https://guardian-nexo.pages.dev in 1-2 minuti (Cloudflare Pages).
- Tre PC sempre accesi: menotti, amico1 (Niko), amico2 (Francesco). Ognuno manda segnali con il bridge (`bridge/guardian_bridge.py run`, un giro ogni N secondi, minimo 15).
- Oggi un PC è "online" se l'ultimo segnale ha meno di 5 minuti (`guardian-web/src/logic/status.ts` → `statoDispositivo`, `dispositivi.ts` → `ONLINE_MINUTI`). Lo smistatore (`guardian-web/src/logic/smistatore.ts`, riga ~72) usa già solo i PC online/occupati.
- Problema del titolare: con 5 minuti scopre tardi se un PC si è spento (blackout, chiuso per sbaglio). E non vede a colpo d'occhio chi è libero e chi sta lavorando, quindi non sa a chi mandare il lavoro.
- Regole: `AGENTS.md`, `guardian-web/DESIGN-GUARDIAN.md` (leggilo prima di toccare la UI), skill `web-design-guidelines` obbligatoria per la UI, Ponytail (codice minimo, niente astrazioni non richieste).
</contesto>

<compito>
1. Rilevamento più rapido: un PC è offline se non manda segnali da più di 3 volte l'intervallo del bridge. Porta `ONLINE_MINUTI` e la soglia di `statoDispositivo` a 2 minuti, con una sola costante condivisa (oggi sono due). Controlla che l'intervallo di default del bridge sia ≤ 30 s; se non lo è, abbassalo a 30.
2. Pannello "Squadra adesso", visibile a tutti gli utenti loggati e in alto nella vista principale. Una riga per PC con:
   - pallino e testo: Online · Al lavoro (con il titolo del task) · Libero · Offline da X min;
   - ultimo segnale relativo ("12 s fa"), aggiornato ogni 5 s senza ricaricare la pagina;
   - in fondo una riga di sintesi: "2 PC accesi su 3: il lavoro va a menotti, amico1".
   Usa solo i dati che la dashboard ha già (devices, agenti, task). Se un dato manca scrivi "non disponibile", mai valori inventati.
3. Avviso quando un PC passa da online a offline mentre la dashboard è aperta: toast visibile più `aria-live="polite"`. Nessun suono e nessuna notifica di sistema.
4. Test vitest per la nuova logica pura: soglia a 2 minuti, sintesi dei PC accesi, rilevamento del passaggio online → offline.
</compito>

<vincoli>
- Tocca solo `guardian-web/src/logic/` (status.ts, dispositivi.ts, eventuale file nuovo `squadra.ts`), il componente del pannello in `guardian-web/src/ui/` e i rispettivi test. Il bridge solo se serve per il punto 1.
- Niente migrazioni del database, niente dipendenze nuove, niente modifiche a RLS o RPC.
- Accessibilità: contrasto AA, stato scritto anche a parole (non solo colore), funziona da tastiera, `prefers-reduced-motion` rispettato.
</vincoli>

<verifica>
- `cd guardian-web && npm test` e `npm run build` devono passare; `python -m pytest -q tests` deve passare se tocchi il bridge.
- Controllo a schermo: avvia `npm run dev` con `VITE_DEMO=1`, guarda il pannello a 1440 px e a 375 px e simula un PC offline nei dati demo.
- Revisione con la skill `web-design-guidelines`, poi `/ponytail:ponytail-review`; correggi quello che trovano.
</verifica>

<stop>
Fermati e chiedi prima di: cambiare lo schema del database, aggiungere dipendenze, cancellare file, fare push se build o test falliscono.
</stop>

<fine>
Commit su `hq-locale`, push su `claude/gallant-sagan-fwncjr`, riga di registro `python registro/scrivi.py --chi menotti --agente claude-code "…" --file …`. Rapporto finale in 5 righe: cosa vede ora il titolare, file toccati, esito di test e build, cosa resta.
</fine>
