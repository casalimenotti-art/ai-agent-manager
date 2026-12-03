# Ricerca stile JARVIS usabile (03/12/2026)
Letti davvero: 1-6. Il 7 e solo da risultato di ricerca (non verificato). CodePen risponde 403 (non aggirato). Solo tecniche, nessun asset copiato.

1. openclaw-jarvis-ui (GitHub, ISC) https://github.com/jincocodev/openclaw-jarvis-ui
   Bello: orb 3D che cambia con lo stato dell'agente, accanto a chat e monitor CPU/memoria/token. E gia la tua struttura.
   Tecniche: pannelli con scanline spegnibili in "risparmio energia"; temi colore con rotazione della tinta HSL (una sola variabile cambia tutto).
2. adewaskar/jarvis (GitHub, MIT) https://raw.githubusercontent.com/adewaskar/jarvis/HEAD/README.md
   Bello: reattore 3D (React+Three+GLSL) con sequenza d'avvio in 4 fasi e effetti glitch/pulse/scan.
   Tecniche: un colore/intensita per fase (inattivo/ascolto/risposta); avvio a fasi: barra, anelli a reticolo, accensione centro.
3. Sci_Fi_Interface (chrislemke, solo CSS) https://chrislemke.github.io/website_designs/examples/Sci_Fi_Interface.html
   Bello: catalogo di effetti HUD senza JS ne immagini.
   Tecniche: scanline con repeating-linear-gradient + linea luminosa che scende; angoli tagliati con clip-path: polygon(); radar con conic-gradient ruotato; anelli con box-shadow pulsante e rotazione opposta; luce del bordo = priorita.
4. Jayse Hansen, intervista (FUI, Avengers) https://www.pushing-pixels.org/?p=7447
   Bello: ogni elemento ha uno scopo, tanto nero/spazio vuoto, micro-testo leggibile.
   Tecniche: molto nero attorno ai dati; pattern leggibile a colpo d'occhio e dettaglio solo allo zoom (numero grande + sparkline, dettagli al passaggio).
5. Territory Studio, Blade Runner 2049 https://territorystudio.com/project/blade-runner-2049/
   Bello: interfacce sobrie, icone minimali, usura (ghosting, glitch) come carattere.
   Tecniche: palette ristretta (ciano + 1 accento); piccolo glitch/ghosting (text-shadow offset) solo su avvisi, non sempre.
6. Pagina di ricerca "reattore" CSS-Tricks https://css-tricks.com/?p=268736 (solo snippet: non verificato)
   Tecnica: cerchi concentrici + box-shadow per il bagliore.
7. CodePen kayfo23 https://codepen.io/kayfo23/pen/MWKmLbP (403, non verificato)
   Idea: indicatori circolari con stroke-dasharray su SVG.

## TOP 5 (impatto/fatica, dalla migliore)
1. Angoli tagliati sui riquadri dei 4 numeri: `clip-path: polygon(0 0,calc(100% - 12px) 0,100% 12px,100% 100%,12px 100%,0 calc(100% - 12px))` + bordo ciano 1px (usa `filter: drop-shadow(0 0 6px #22d3ee55)` perche clip-path taglia box-shadow). Poche righe, effetto forte.
2. Anelli segmentati e tick attorno alla sfera: SVG con circle `stroke-dasharray="2 6"` (tick) e `"60 20"` (segmenti), 3 anelli a raggi diversi, `animation: spin 40s/70s/110s linear infinite` (uno in senso inverso). Dentro `@media (prefers-reduced-motion: reduce){ .ring{animation:none} }`.
3. Numeri con sparkline e decodifica: sotto ogni numero una polyline SVG di 20 punti (stroke ciano, 1.5px); al cambio valore, 400 ms di caratteri casuali che si fermano uno a uno (setInterval, saltato se reduced-motion). Testo ciano chiaro #7DF9FF su nero: contrasto ben oltre 4.5:1.
4. Scanline leggera + vignetta sul fondo: `body::after{content:"";position:fixed;inset:0;pointer-events:none;background:repeating-linear-gradient(0deg,#0000 0 3px,#00e5ff08 3px 4px)}` (opacita bassissima, non copre il testo; sparisce con reduced-motion se animata).
5. Linee di connessione sfera-pianeti con punti che scorrono: `<path>` + `stroke-dasharray:2 10; animation: flow 2s linear infinite` (stroke-dashoffset); pianeta al passaggio: bordo che si illumina (`transition: filter .2s`), anche con focus da tastiera. Reduced-motion: linea statica.

Regole comuni: colore ciano come unico accento, grigio-azzurro per i testi secondari (verificare >=4.5:1), animazioni solo su transform/opacity/stroke-dashoffset, stato (attivo/errore) mai solo col colore ma anche con icona/testo.
Non fatto: nessuna prova a schermo delle tecniche sulla dashboard; licenze di 1 e 2 lette solo dal README.
