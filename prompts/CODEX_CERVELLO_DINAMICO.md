# Guardian HQ — continuare a migliorare il cervello 3D (prompt per Codex)

Lingua: italiano. Branch `claude/gallant-sagan-fwncjr` (Cloudflare pubblica da solo guardian-nexo.pages.dev a ogni push). Prima leggi AGENTS.md e guardian-web/DESIGN-GUARDIAN.md. Mappa del codice: `graphify-out/GRAPH_REPORT.md` se presente.

## Stato (28/11 sera, Claude)
- `guardian-web/src/ui/ThreeBrain.tsx`: cervello anatomico a punti (~10k su PC, ~4,3k su telefono), sinapsi con impulsi (ShaderMaterial `impulsi`), onde di attività sulla corteccia (colori aggiornati per frame), lampo dopo un evento. 30 fps, 0 errori, 76 test verdi.
- Sito e localhost differiscono solo per i DATI: la demo locale ha un'approvazione in attesa (cervello oro + alone), online no (bianco).

## Blocchi (uno alla volta, ognuno verificato)
1. **Niente ricostruzione a ogni evento**: oggi `useEffect` dipende da `eventi`, quindi ogni evento rifà tutta la scena (10k punti + griglia sinapsi). Tieni `eventi` in un ref, ricostruisci solo se cambiano PC/agenti; il lampo legge il ref.
2. **Regioni per stanza**: frontale = Sviluppo, temporale sinistro = Vendite, temporale destro = Amministrazione (o simile, coerente con i colori stanza in DESIGN-GUARDIAN.md). Quando un agente di quella stanza lavora, la regione pulsa di più; clic sulla regione apre la stanza.
3. **Impulsi dai PC al cervello**: quando un agente parte o finisce, un impulso viaggia lungo il percorso PC → regione della sua stanza.
4. **Prestazioni**: se fps < 24 per 2 s riduci punti/sinapsi (come già fatto per le stelle con `setDrawRange`); rispetta `prefers-reduced-motion` (già gestito: non rompere `drawStill`).

## Verifica (ogni blocco)
`cd guardian-web && npx tsc --noEmit -p . && npx vitest run`; `npx vite --port 5179`, entra con "menotti" (dati di esempio), controlla `document.querySelector('.atlas-sfondo').dataset.atlasFps` ≥ 24, console senza errori, vista telefono con iframe 390px. Poi `python registro/scrivi.py --chi <tuo-id> --agente codex "…" --file … --esito fatto`, commit, push.

## Vincoli
Solo `guardian-web/src/ui/ThreeBrain.tsx` (+ CSS/test collegati). Niente dipendenze nuove. Accessibilità: il canvas resta `aria-hidden`, i controlli restano bottoni con `aria-label`.
