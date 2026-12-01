# Prompt: Guardian HQ "2100": interfaccia di ultima generazione con dettagli cyberpunk

Target: Claude Code (Opus 5.5), eseguito in questa sessione. Notazione compatta: → porta a, » poi, ✅ fatto, ⏳ da fare, ⚡ prestazioni, 🛡️ sicurezza.

<contesto>
- Repo `C:\Users\casal\hq-worktree`, branch `hq-locale` → push `origin HEAD:claude/gallant-sagan-fwncjr`. Cloudflare pubblica a ogni push; la build fa `tsc -b && vite build`.
- Stack: React 18 + Vite + TS + three.js puro.
  - CSS: `styles/tokens.css` (token), `app.css` (base), `volto.css` (scena e telefono, aggiunte in coda).
- Fatto ✅:
  - barra in basso a 5 voci + foglio Altro;
  - PC allineati ai fili 3D;
  - cervello con stelle a 3 strati, polvere in orbita guidata dai dati, lente di vetro, onde sugli eventi;
  - chat viva (stati reali + scrittura progressiva);
  - cervello sul PC con Claude già pronto (~3 s).
- Strumenti:
  - `VITE_DEMO=1 npx vite --port 5191` (dati di esempio);
  - `E2E_URL=http://localhost:5191 PW=<npm root -g>/@playwright/cli/node_modules/playwright node e2e/audit.mjs` → screenshot a 360/390/430/768/1440, sovrapposizioni, errori.
- Skill da consultare, solo le parti utili: `apple-design` (materials, motion, typography), `impeccable`, `taste-skill`, `shader-dev`, `threejs-shaders`, `web-design-guidelines` (revisione finale obbligatoria).
</contesto>

<visione>
Un centro di comando del 2100: nero profondo, vetro scuro, luce che vive.

- **Base: chiarezza Apple.** Gerarchia netta, spazi su griglia da 4, testo leggibile ≥ 12 px, controlli ≥ 44 px.
- **Livello cyberpunk:** dettagli, non decorazione ovunque. Una regola: ogni effetto è legato a uno stato o a un'interazione, oppure sta solo ai bordi.
- **Palette** (nuovi token):
  - `--neon-ciano #22f0ff` → azione, al lavoro, focus;
  - `--neon-magenta #ff2bd6` → solo accento raro: attesa approvazione, momento firma;
  - `--neon-ambra #ffb84d` → attenzione;
  - `--neon-acido #b6ff3b` → completato;
  - testo `#eaf6ff` e `rgba(234,246,255,.68)`;
  - fondo `#03040a`.
  - Contrasto ≥ 4,5:1 calcolato su fondo e vetro.
- **Tipografia:**
  - corpo: sistema (SF / Segoe);
  - numeri e etichette HUD: monospazio (`--font-mono`) con `tabular-nums`, maiuscolo spaziato SOLO per micro-etichette ≤ 3 parole a 11–12 px.
</visione>

<chicche>
Ognuna leggera, CSS dove possibile, spenta con `prefers-reduced-motion`.

1. **Angoli HUD:** staffe sottili 1 px a forma di "⌐ ¬" ai 4 angoli dei pannelli, dei numeri del Centro e della lente. Ciano al 35%, al 100% al passaggio o al focus.
2. **Scanline:** righe orizzontali appena visibili (opacità 0,035) solo sopra i pannelli in vetro, mai sul testo lungo. Una barra di scansione chiara passa sul pannello quando si apre (600 ms, una volta).
3. **Glitch micro:** 120 ms di spostamento RGB sul numero che CAMBIA davvero (KPI aggiornati dai dati). Mai in loop.
4. **Testo che si decodifica:** le etichette KPI e il titolo del pannello appena aperto appaiono con caratteri casuali che si fissano (~400 ms). Il testo vero è subito nell'accessibilità (`aria-label`).
5. **Telemetria al bordo:** una riga mono a 11 px in basso a sinistra sul PC, con valori VERI: ora, latenza DB in ms, fps della scena, n. eventi oggi. Sul telefono è nascosta.
6. **Bordo vivo dei pannelli:** gradiente conico ciano → magenta che ruota lento (8 s) solo sul pannello attivo o sul campo chat a fuoco.
7. **Griglia prospettica:** pavimento a linee sottilissime sotto il cervello (shader, opacità 0,08) che si perde nel buio, stile synthwave ma sobrio.
8. **Cervello:**
   - il colore di stato vira al magenta quando c'è un'approvazione in attesa;
   - leggera aberrazione cromatica sui filamenti durante "Sto ragionando…" (stato chat `inCorso`).
9. **Cursore e focus:** l'anello di focus è un doppio contorno ciano con alone (`box-shadow`), visibile e conforme WCAG.
10. **Suono:** no, non aggiungere suoni nuovi.
</chicche>

<fasi>
Un commit per fase, con la verifica prima.

- **F1 Token + base:** nuovi token neon in `tokens.css`. Applica a pulsanti primari, focus, chip, badge, KPI, dock. Controlla il contrasto.
- **F2 HUD:** angoli HUD (pseudo-elementi `::before`/`::after` con classe `.hud`), telemetria al bordo (dati reali da `useG`: pingMs, snap.events, fps da `data-atlas-fps`).
- **F3 Pannelli:**
  - vetro scuro con scanline, barra di scansione all'apertura, titolo che si decodifica, bordo vivo sul pannello attivo;
  - righe delle liste con hover a luce ciano;
  - stati vuoti con icona e invito.
- **F4 Numeri e chat:**
  - glitch sul cambio dei KPI;
  - bolla Guardian con bordo sinistro ciano 2 px;
  - bolla utente vetro magenta tenue;
  - campo chat a fuoco con bordo vivo.
- **F5 Cervello:** griglia prospettica, virata magenta sull'approvazione, aberrazione durante il ragionamento (uniform nello shader dei filamenti; stato preso da `messaggi`).
- **F6 Login:** schermata di accesso a tema (logo, campo con bordo vivo, sfondo stelle CSS). Non cambiare la logica di autenticazione.
- **F7 Revisione:**
  - `web-design-guidelines` sui file toccati;
  - contrasto;
  - reduced motion;
  - focus da tastiera;
  - audit a 5 larghezze;
  - push, attesa del bundle, riga nel registro.
</fasi>

<vincoli>
- 🛡️ Niente dati inventati: telemetria e stati solo da snapshot, ping o fps veri. Decorazioni senza significato di dato.
- ⚡ Fps della pagina ≥ 55 a 390 e 1440 (audit). Niente `backdrop-filter` nuovo a schermo intero. Animazioni solo `transform`/`opacity`.
- Accessibilità:
  - tutto ciò che si anima ha un'alternativa ferma;
  - testo che si decodifica con `aria-label` del testo finale;
  - effetti mai unico veicolo di uno stato (sempre testo/icona).
- Nessuna nuova dipendenza. Non toccare dati, bridge, Supabase o la logica di autenticazione.
- Stile: magenta raro (≤ 3 punti per schermata). Niente arcobaleni o neon su testo lungo.
</vincoli>

<verifica>
Per ogni fase:
1. `npx tsc -b` ✅, `npx vitest run` ✅, `npm run build` ✅.
2. `audit.mjs`: 0 sovrapposizioni, 0 errori, fps ≥ 55.
3. Guarda `centro-390.png` e `centro-1440.png` e una schermata con un pannello aperto prima di dire fatto.
4. Commit + push. Alla fine: registro e rapporto breve al titolare (cosa vede di nuovo, cosa non è verificato).
</verifica>

<stop>
Fermati e chiedi se:
- serve una dipendenza;
- un effetto fa scendere gli fps sotto 50;
- si deve cambiare la logica dei dati o dell'autenticazione;
- il contrasto non si può rispettare con la palette.
</stop>
