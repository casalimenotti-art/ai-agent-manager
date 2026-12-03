# Audit Guardian HQ con le lenti Apple (1 dicembre 2026)

Misure prese con `guardian-web/e2e/audit.mjs` (Playwright + Chrome, dati di esempio `VITE_DEMO=1`) a 390×844, 360×640, 430×932, 768×1024 e 1440×900. Screenshot in `guardian-web/e2e/out/audit/` (non committati).

## Summary
Il Centro ha un'idea forte e riconoscibile: un cervello vivo nello spazio con tre PC attorno. Sul telefono però l'ordine non regge ancora. La frase di stato tocca i nomi dei PC a 360 px, il puntino del PC 3 finisce dentro la striscia dei numeri e la barra in basso ha 13 voci che scorrono, con "Approva" tagliata. Valutazione: **Needs work**. Fluidità ok (61 fps a ogni misura, zero errori in console).

## Critical
- **Testo sotto il minimo.** Nomi dei PC 11 px, stato dei PC 10 px, etichette della barra in basso 10 px, etichette dei numeri 10–11 px, badge 11 px, "Nova Command Center" 10,8 px. `typography.md › Specifications`: il minimo su mobile è 11 pt, il predefinito 17. Va portato almeno a 12 px, e a 13 px per tutto ciò che si legge.
- **Barra in basso con 13 voci e scorrimento orizzontale.** A 390 px "Approva" è tagliata e le altre 7 voci sono nascoste. `tab-bars.md › Best practices` chiede poche voci, mai nascoste, senza dover scorrere. Correzione: 5 voci (Centro, Task, Approvazioni, Agenti, Altro) più un foglio "Altro".

## Improvements
### High
- **Sovrapposizioni sul telefono** (script, rettangoli > 2 px):
  - a 390: `machine-star is-empty × kpi` 17×36;
  - a 360: `stato × machine-star` 93×17 e `machine-star × kpi` 17×21;
  - a 768: `hero-comandi × stato` 115×18.

  `layout.md › Best practices`: gli elementi non devono coprirsi. Correzione: frase di stato in un posto fisso della colonna; PC posizionati dentro la fascia del cervello e non in alto in percentuale fissa; a 600–1023 px i comandi su una riga propria.
- **I fili dal cervello ai PC escono dallo schermo** (390 e 768): le linee partono dal centro e finiscono fuori dal bordo, non sulla stella del PC. Sembra un difetto, non un'intenzione.
- **Disco grigio al centro del cervello e sul PC 3.** È il cerchio di selezione/riposo dell'Atlas, disegnato sopra il cervello: sporca il pezzo più bello.

### Medium
- **Intestazione:** "GUARDIAN" in maiuscolo spaziato, puntino bianco fisso senza significato, "Esci" nell'intestazione. `toolbars.md`: le azioni rare e distruttive non vanno nella barra principale.
- **Chip di stato:** "Dati di esempio" si sovrappone visivamente al titolo "Guardian" (a 768 il titolo resta sotto il badge). I chip non hanno ordine fisso.
- **Numeri:** etichette in maiuscolo spaziato che vanno a capo male ("APPROVAZIONI IN ATTESA"). Etichette corte suggerite: Al lavoro, In corso, Da approvare, Fatti oggi.
- **Riga "Esecuzione":** a 360 è tagliata a metà nome; manca un segno che qualcuno stia davvero lavorando.

### Low
- La barra laterale del PC mostra solo icone; il nome compare al passaggio, ma il focus da tastiera va controllato a mano.

## Contrasto (WCAG, su `#05070d` e sul vetro del dock)
| Colore | su fondo | sul vetro |
|---|---|---|
| testo 1 `#f2f6ff` | 18,6:1 | 18,3:1 |
| testo 2 (bianco 68%) | 8,6:1 | 8,5:1 |
| testo 3 (bianco 50%) | 5,0:1 | 4,9:1 |
| accento `#22d3ee` | 11,1:1 | 11,0:1 |
| ambra `#ffd9a0` | 15,0:1 | 14,8:1 |
| rosa `#ffb4a8` | 11,8:1 | 11,6:1 |

Tutti sopra 4,5:1: il problema è la dimensione del testo, non il colore.

## Craft notes
Il pezzo memorabile è il cervello con i filamenti ciano. Per farlo risaltare bisogna togliere: i dischi grigi, le linee che escono dallo schermo e il maiuscolo spaziato ovunque. Un solo momento forte (cervello), tutto il resto quieto.

## What works
- 61 fps stabili anche a 360 px.
- Chat in vetro: il cervello si vede dietro.
- Nessun errore in console.
- Contrasti tutti AA.
- I dati di esempio sono dichiarati ("Dati di esempio — solo locale").

## Platform notes
Web app usata come app sul telefono: valgono i principi e le fondamenta HIG (tipografia, layout, accessibilità, barra in basso), non le API native.

## Le 10 correzioni, in ordine
1. Barra in basso a 5 voci + foglio "Altro".
2. Testo minimo 12 px ovunque (13 px per le etichette).
3. PC dentro la fascia del cervello, niente tocchi con stato e numeri.
4. Numeri con etichette corte, senza maiuscolo spaziato.
5. Comandi a 768 px su riga propria.
6. Linee dei PC che finiscono sulle stelle.
7. Via i dischi grigi sopra il cervello.
8. Intestazione: "Guardian" normale, Esci nel foglio Altro.
9. Riga "Esecuzione" con puntino attivo, scompare se nessuno lavora.
10. Chip in ordine fisso con sfumatura a destra.
