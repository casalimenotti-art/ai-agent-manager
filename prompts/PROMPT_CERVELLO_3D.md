# Prompt: cervello 3D di Guardian più vivo e premium

<contesto>
- Repo `C:\Users\casal\hq-worktree`, branch locale `hq-locale` che segue `origin/claude/gallant-sagan-fwncjr` (Cloudflare pubblica ogni push).
- Il cervello è `guardian-web/src/ui/ThreeBrain.tsx`: three.js puro, senza React Three Fiber.
  - Un solo ciclo di rendering, sospeso quando la scheda è nascosta.
  - Nodi dei PC allineati alle etichette DOM (`allineaPC`).
  - Impulsi sugli eventi reali (`aggiornaPC`).
  - Stati presi da Guardian e dalla voce.
- Riferimento visivo: il post salvato su Instagram (DgAmI3KMxdV), cioè siti "premium" con:
  - lente di vetro che rifrange, con aberrazione cromatica sul bordo;
  - spazio profondo e luce calda dietro;
  - movimento lento e continuo;
  - scritte e oggetti che emergono dal buio.
- Il titolare ha scritto: "più dinamico, più stelline, più cose intorno, più figo".
</contesto>

<compito>
Rendi il Centro una scena da sito di design. Il cervello resta il protagonista, attorno c'è vita. In ordine:
1. **Campo stellare a tre strati** (lontano, medio, vicino):
   - parallasse con il puntatore o l'inclinazione;
   - scintillio nello shader;
   - 2–3 stelle cadenti rare.
2. **Polvere e particelle** che orbitano attorno al cervello su anelli inclinati: sono le "sinapsi" in viaggio. La velocità e la densità dipendono dagli agenti al lavoro: con 0 agenti la scena è quieta.
3. **Bagliore (bloom)** leggero sui filamenti e sugli impulsi, con `UnrealBloomPass` a mezza risoluzione. Va disattivato sul telefono se gli fps scendono sotto 50.
4. **Anello di vetro** dietro al cervello, in stile lente:
   - rifrazione finta nello shader (spostamento delle UV + aberrazione cromatica sul bordo);
   - un'orbita lenta;
   - nessuna immagine esterna.
5. **Respiro e reazioni**:
   - il cervello pulsa piano;
   - un'onda di luce parte a ogni evento reale (task iniziato o completato);
   - un lampo caldo quando c'è un'approvazione in attesa.
6. **Luce calda dal basso** sul fondo nero (gradiente), come nel riferimento.
</compito>

<vincoli>
- Niente numeri o traffico inventati: tutto ciò che indica lavoro deriva dallo snapshot reale. Le decorazioni sono stelle e polvere.
- Telefono (390 px): almeno 55 fps in `e2e/audit.mjs`. Densità adattiva: metà particelle sotto 600 px, DPR al massimo 1,5.
- Con `prefers-reduced-motion` la scena è ferma: niente parallasse, niente stelle cadenti.
- Nessuna nuova dipendenza: `three/examples/jsm` è già dentro three.
- Le modifiche restano in `ThreeBrain.tsx` e, se serve, in `volto.css`. Non si toccano dati, bridge e Supabase.
- Stile: un solo momento forte, cioè il cervello e la lente. Niente neon, niente arcobaleni. Palette: oro caldo, ciano dei filamenti, bianco stellare.
</vincoli>

<skill>
Leggi solo le parti che servono:
- `shader-dev` per rifrazione e aberrazione;
- `threejs-postprocessing` per il bloom;
- `threejs-performance` per la densità adattiva;
- `threejs-animation`;
- `apple-design` (motion e materials);
- `taste-skill` (un solo momento forte).
</skill>

<verifica>
1. `npx tsc -b`, `npx vitest run` e `npm run build` passano.
2. `VITE_DEMO=1 npx vite --port 5191`, poi `E2E_URL=http://localhost:5191 PW=<playwright della CLI> node e2e/audit.mjs`:
   - zero sovrapposizioni;
   - zero errori;
   - fps ≥ 55 a 390 e a 1440.
3. Guarda gli screenshot `centro-390.png` e `centro-1440.png` prima di dire "fatto".
4. Commit, push, attesa del bundle online, riga nel registro.
</verifica>

<stop>
Fermati e chiedi se:
- serve una nuova dipendenza;
- gli fps sul telefono restano sotto 50 dopo aver ridotto la densità;
- bisogna cambiare la logica dei dati.
</stop>
