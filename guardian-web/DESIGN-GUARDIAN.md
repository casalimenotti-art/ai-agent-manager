# Design di Guardian HQ

## Visione
Guardian è un centro di comando personale immerso nello spazio profondo: fondo quasi nero, cervello vivo al centro, tre computer collegati e agenti visibili mentre lavorano. La scena è cinematica, scientifica e sobria; niente griglie, card SaaS o neon invadente. Una sola intelligenza, tre macchine, più agenti.

## Scena pulita (titolare, 11/12)
Il Centro deve sembrare l'entrata: fondo nero pieno con le stelle, al centro solo il nucleo. Niente nebbie colorate, pavimenti, anelli decorativi, scanline o stelle cadenti. Sulla scena restano solo: nucleo, riga di stato, prossima mossa, barra per parlare con Guardian (e la spia del microfono quando è attiva). Tutto il resto sta in «Dettagli», nella palette (Ctrl K) o nei pannelli: si sposta, non si cancella.
La barra laterale (da 721 px) è nascosta a riposo. Si apre col cursore sul bordo sinistro, col focus da tastiera o toccando la linguetta, e si chiude 300 ms dopo che il cursore è uscito. È in vetro trasparente con le variabili di Impostazioni › Vetro; con «riduci trasparenza» diventa piena. Sul telefono resta la barra in basso.
I pianeti degli strumenti stanno ai lati del nucleo, mai davanti. Sul telefono non c'è spazio libero intorno al nucleo, quindi non si mostrano.

## Palette e controlli
Fondo `#000000` (massimo `#02030A`), luce stellare `#F2F6FF`; tinte stanza quasi bianche: Sviluppo `#CDEFFF`, Vendite `#FFE7C2`, Amministrazione `#E4DCFF`. In attesa `#FFD9A0`, errore `#FFB4A8`, offline `#8A93A6` al 35%. Percorsi `#DCEBFF`, particelle `#9FE8F5`. Mai comunicare stati solo col colore.

I pulsanti secondari sono pillole chiare e discrete (`rgba(242,246,255,.04)`, bordo bianco al 22%, testo `#F2F6FF`, alone lieve); i primari hanno fondo `rgba(242,246,255,.92)` e testo scuro. Focus evidente, transizioni brevi e contrasto AA. Testo ordinario almeno 14 px (mai sotto 12 px).

## Regola delle sovrapposizioni (titolare, 03/12, obbligatoria)
Quando due oggetti si sovrappongono si vede SOLO quello in primo piano: quello che sta sotto non deve trasparire né spuntare sopra.
- Pannelli, schede, drawer, fumetti e testi hanno fondo opaco e coprono la scena 3D, le etichette dei PC, i pianeti e i pulsanti del Centro.
- Gli overlay della scena (stelle dei PC, pianeti, pulsanti del Centro, chip, HUD) si nascondono quando sopra c'è un pannello, oppure quando si scorre sotto la scena.
- Controllo obbligatorio prima di ogni consegna: a 1512px e a 390px, scorrendo ogni pagina e aprendo ogni pannello fino in fondo, nessun testo deve avere qualcosa disegnato sopra.

## Cervello 3D
Il nucleo Guardian è una geometria 3D reale con prospettiva, luce, guscio di punti, anelli, filamenti e particelle. Ruota e respira lentamente; trascinamento, zoom e reset da tastiera sono accessibili. I suoi stati derivano esclusivamente dallo stato reale di Guardian e della voce. Conservare l’Atlas Canvas 2D come fallback WebGL.
Grandezza (titolare, 11/12): nel Centro il nucleo è grande quanto la sfera alla fine dell'entrata, a ogni schermo. La formula è una sola, in `src/ui/inquadratura.ts`, usata da entrata e Centro: non rimpicciolirlo con scale fisse.

## Tre computer e percorsi
Mostrare i dispositivi registrati e il loro stato effettivo, mai dedurre la connessione senza heartbeat. Completare gli slot mancanti con nodi non collegati. Associare agenti usando le relazioni esistenti; esporre nome, stato e dettagli realmente disponibili. Percorsi tridimensionali collegano ogni computer al nucleo: flussi e marker cambiano solo in risposta a eventi e attività reali; niente metriche o traffico inventati.
I PC sono appena percettibili (titolare, 11/12): satelliti, orbita ed etichette quasi spenti a riposo, pieni solo con puntatore o tastiera. I loro dati restano leggibili nell'HUD «PC e consumi».

## Agenti in movimento
Ogni agente attivo è raggiungibile anche tramite DOM/accessibile. Animazioni e traiettorie seguono stato agente, task ed eventi realtime; approvazione in attesa, completamento ed errore hanno stati leggibili oltre al colore. Nessun movimento casuale.

## Pannelli di vetro
Dettagli e sezioni si aprono sopra la scena in pannelli scuri traslucidi, leggibili e limitati al pannello; il nucleo resta visibile. Riutilizzare i pannelli esistenti. Supportare Esc, tastiera, focus contenuto e ritorno del focus; su telefono usare un foglio inferiore. Rispetta `prefers-reduced-motion`.

**Lezioni (errori veri, 03/12/2026 — non ripeterli):**
- Con un pannello, tendina, chat o menu aperto, gli elementi interattivi della scena (stelle dei PC, stanze, etichette) NON vanno renderizzati sopra: si leggevano e si cliccavano attraverso la tendina. Ogni portale su `document.body` della scena va condizionato a `!pannelloAperto`.
- Lo sfondo con un pannello aperto si scurisce poco (scrim ~0.3) e resta visibile e in movimento; il pannello è vetro scuro leggibile. Mai `backdrop-filter` su uno scrim a schermo intero: rallenta molto il telefono.
- Su telefono nulla (barra chat, fumetto di stato) deve coprire il contenuto del pannello: lasciare spazio in fondo.
- Un lavoro sull'interfaccia è finito solo dopo la verifica sul sito vero (guardian-nexo.pages.dev) a 1512px e a 390px (iframe largo 390px nella pagina), con un pannello aperto.

## Email
La sezione Email è stata tolta (03/12/2026): senza integrazione Gmail era solo un segnaposto. Quando esisterà, mostrare solo messaggi veri e inviare sempre con approvazione.

## Dati, accessibilità e prestazioni
Numeri, macchine, stati e attività provengono dallo snapshot reale. Stelle e polvere sono decorative e dichiarate tali nel riepilogo accessibile; ogni informazione della scena è disponibile anche nei controlli DOM. Usare semantica, nomi accessibili, focus visibile, contrasto AA, target comodi, navigazione da tastiera e regioni live appropriate.

Usare un solo ciclo di rendering, sospenderlo a scheda nascosta, limitare DPR e qualità adattiva, evitare render React per frame, rilasciare risorse e caricare Three.js in modo lazy. Niente blur a schermo intero o nuovi loop di polling.

## Funzionalità e linee guida
Preservare autenticazione, dati Supabase, realtime, stanze, agenti, task, approvazioni, dispositivi, voce, navigazione e logica dei pannelli esistenti. Ogni modifica frontend deve applicare le Vercel Web Interface Guidelines e la skill `web-design-guidelines` quando disponibile.
- **Più sessioni nello stesso worktree (errore vero, 03/12/2026):** `git add guardian-web/src` ha messo nel commit e nel deploy il lavoro a metà di un'altra sessione. Fai sempre `git add` con i nomi dei file che hai toccato tu e guarda `git diff --cached --stat` prima di fare commit.
