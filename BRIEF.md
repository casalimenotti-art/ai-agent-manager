# Brief verificato — demo Smashtag

Stato: **da approvare**  
Ricerca svolta il 5 dicembre 2026. Il perimetro è il solo sito ufficiale
[smashtag.it](https://www.smashtag.it/); le fonti terze emerse in ricerca non sono
state usate come base dei contenuti.

## Obiettivo

Realizzare una homepage demo mobile-first che aiuti una persona a capire la proposta,
consultare una selezione del menu, trovare le sedi mostrate nella homepage ufficiale
e raggiungere menu e contatti ufficiali.

## Fatti e fonti

| Controllo | Stato | Fatto usato nel demo | Prova ufficiale | Da chiedere |
|---|---|---|---|---|
| Identità e proposta | verificato | Nome “Smash Tag”; contenuto dedicato agli smash burger | [Homepage italiana](https://www.smashtag.it/it/) | Qual è la grafia ufficiale da usare ovunque: “Smash Tag” o “Smashtag”? |
| Claim | verificato | “Non abbiamo creato l’hamburger, lo facciamo meglio” | [Homepage italiana](https://www.smashtag.it/it/) | Autorizzare il riuso nel demo |
| Menu | verificato | Smash Yellow, Smash Brown e Smash Pink con ingredienti e prezzi singoli pubblicati | [Menu italiano](https://www.smashtag.it/it/menu/) | Confermare prezzi, disponibilità e allergeni prima della pubblicazione |
| Sedi | verificato | Piazza Bologna, Prati, Ponte Milvio e Latina con indirizzi | [Homepage italiana](https://www.smashtag.it/it/) | Confermare elenco completo e orari aggiornati |
| Piazza Bologna | verificato | Via Michele di Lando 22-24, Roma | [Pagina store ufficiale](https://www.smashtag.it/it/store-roma-piazza-bologna/) | Confermare eventuale recapito diretto della sede |
| Prati | verificato | Via Vittoria Colonna 19, Roma | [Pagina store ufficiale](https://www.smashtag.it/it/store-roma-prati/) | Confermare eventuale recapito diretto della sede |
| Contatti | verificato | info@smashtag.it, +39 06 8661 5844, WhatsApp +39 351 451 5680 | [Contatti ufficiali](https://www.smashtag.it/it/contatti/) | Confermare canali da rendere cliccabili in produzione |
| Partner delivery | verificato | Il sito dichiara “Exclusive partner with Deliveroo” | [Homepage italiana](https://www.smashtag.it/it/) | Approvare uso del marchio e collegamenti del partner |
| Ragione sociale e P. IVA | non disponibile | **da inserire** | Non trovate nelle pagine ufficiali consultate | Ragione sociale, P. IVA, sede legale e REA |
| Privacy e cookie | non disponibile | **da inserire** | Non trovate nelle pagine ufficiali consultate | Testi legali approvati e titolare del trattamento |

### Dati del menu riportati

- Smash Yellow — salsa Smash Tag, lattuga, smashburger, formaggio americano,
  anelli di cipolla bianca e pomodoro — singolo € 6,90.
- Smash Brown — smashburger, formaggio americano, bacon croccante e salsa
  affumicata Smash Tag — singolo € 7,30.
- Smash Pink — maionese dolce, patatine, smashburger, formaggio americano,
  bacon croccante e salsa Smash Tag — singolo € 7,50.

I dati sono una selezione dimostrativa, non un menu completo. Prezzi, ingredienti,
disponibilità e allergeni vanno riconfermati prima della pubblicazione.

## Direzione visuale

Concept: **“pressa tipografica”**. Il gesto dello smash viene tradotto in blocchi
compressi, cerchi concentrici e titoli larghi; niente fotografie non autorizzate.

- Colori proposti, non dichiarati ufficiali: Ink #17120f, Mustard #ffda1f,
  Hot pink #ff4f9a, Tomato #e9472f, Paper #fff8e9.
- Tipografia: Arial Black/Arial con fallback di sistema, senza dipendenze o
  tracciamento esterno.
- Layout: hero asimmetrico, menu in tre pannelli differenziati, sedi in elenco
  filtrabile; allineamento prevalentemente a sinistra.
- Principi: contrasto alto, ritmo compatto, bordi netti, un solo elemento grafico
  memorabile nel hero, niente card SaaS o animazioni decorative continue.

    ┌──────────────────────────────────────────────┐
    │ SMASH TAG        Menu  Sedi  Contatti        │
    ├───────────────────────┬──────────────────────┤
    │ Claim ufficiale       │ segno “smash”        │
    │ [Vedi il menu]        │ compresso            │
    ├───────────────────────┴──────────────────────┤
    │ 3 prodotti verificati, con ingredienti/prezzo│
    ├──────────────────────────────────────────────┤
    │ Cerca sede [________]  elenco indirizzi      │
    ├──────────────────────────────────────────────┤
    │ Contatti verificati + dati legali da inserire│
    └──────────────────────────────────────────────┘

## Controlli legali e di conformità

La checklist richiesta pratiche/regole-legali-siti-nexo.md non è disponibile in
questo worktree né nei riferimenti Git locali consultabili. È stato applicato un
controllo conservativo, da confrontare con la checklist originale appena disponibile:

- [x] nessun form, invio, prenotazione o pagamento;
- [x] nessun cookie, analytics, font o asset di terzi nel demo;
- [x] contatti riportati solo perché pubblicati sul sito ufficiale;
- [x] marchio Deliveroo citato soltanto come fatto verificato, senza logo;
- [x] prezzi e ingredienti presentati come selezione rilevata, con avviso di verifica;
- [x] nessuna dichiarazione su allergeni, qualità, sostenibilità o provenienza;
- [x] ragione sociale, P. IVA, privacy e cookie marcati **da inserire**;
- [x] collegamenti esterni identificabili e protetti con rel=“noreferrer”;
- [ ] approvazione del titolare del marchio e verifica legale finale;
- [ ] confronto puntuale con la checklist richiesta quando disponibile.

## Opportunità operative osservate

| Priorità | Esito | Prova | Domanda per il titolare |
|---|---|---|---|
| 1. Dati legali completi | da verificare | Non visibili nelle pagine ufficiali consultate | Quali ragione sociale, P. IVA e informative devono comparire? |
| 2. Elenco sedi unico | da verificare | Homepage e pagine store hanno profondità diverse | Qual è l’elenco ufficiale aggiornato con orari e link ordine? |
| 3. Menu affidabile | da verificare | Il menu è pubblico, ma prezzi e disponibilità possono cambiare | Chi approva menu, allergeni e data di validità prima del go-live? |

Prima cosa da chiedere: **dati legali completi e referente che approva menu, sedi e
uso del marchio**.
