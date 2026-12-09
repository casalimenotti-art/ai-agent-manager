# Continua: lavoro aperto di Menotti (Claude Code)

Aggiornato: 2026-12-09 23:00. Chi riprende legge questo file, il registro (ultime righe di tutti) e poi riparte dal "Prossimo passo".

## Come vuole il lavoro il titolare
- Chiamarlo "fratello", in italiano semplice. Niente online da soli: siti in pratiche/da-approvare, messaggi/email solo dopo il suo ok ("manda").
- Siti: ricetta in ~/.claude/CLAUDE.md (taste-skill, awesome-design-md, impeccable, web-design-guidelines, ui-ux-pro-max, apple-design, entrata-3d-sito) + checklist legale pratiche/regole-legali-siti-nexo.md.
- HQ: leggere guardian-web/DESIGN-GUARDIAN.md; collaudo sul sito vero a 1512px e 390px; niente sovrapposizioni.

## Aperti
1. **HQ "nucleo che parla" + HUD + parola chiave** (scelte del titolare 09/12):
   - FATTO 09/12 sera: `src/ui/Risveglio.tsx` + `src/voce/risveglio.ts` (entrata a schermo intero una volta per sessione, saltabile; dici «Guardian» → nucleo che si accende a tutto schermo e parte la conversazione; spia microfono in alto a destra). Online su guardian-nexo.pages.dev.
   - BLOCCATO: la voce locale (127.0.0.1:8765) non trascrive, manca `pip install sherpa-onnx` + modello parakeet: serve l'ok del titolare. Senza, la parola funziona solo con «Usa il browser» (audio a Google).
   - FATTO 09/12 notte: accensione 3D con scintilla (src/ui/accensione3d.ts: scintilla dietro, camera 180° sul semicerchio, onda sui neuroni). HUD ai lati (src/ui/Hud.tsx: PC e consumi | da approvare, aziende attive, incassi n/d); Calma ora facoltativa in Sistema; interruttori parola Guardian in Sistema.
   - FATTO 09/12 sera tardi: il nucleo del Centro (ThreeBrain) ora è la rete neurale dell'accensione (scelta del titolare: «tieni quella»); nitidezza: DPR fino a 2, mai sotto 1; niente blur sotto 1024 px; HUD «da approvare» = stesso conto della riga di stato.
   - Siti demo: la stessa accensione è nella skill entrata-3d-sito (assets/accensione.js, canvas 2D senza dipendenze, provata a 1536).
   - FATTO 09/12 20:30-21:00 (lavoro autonomo fino alle 22): scarica neurale sugli eventi veri (ThreeBrain); HUD «Clienti e soldi» dai dati che ci sono già (src/logic/soldi.ts: vendite vinte, vinto nel mese, in trattativa, costi del mese, barra obiettivo 30 clienti) = NIENTE tabella incassi necessaria per ora; «Prossima mossa» in cima all'HUD (report().prossime[0]); ogni conversazione a voce accende la scena a schermo intero; telefono: spia solo quando ascolta, bottone Conversazione a icona (nessuna sovrapposizione a 390); avvia-bridge.bat avvia anche la voce locale se sherpa-onnx è installato.
   - FATTO 09/12 22:20-23:00 (nuovo giro 5 ore, dal 3%): titolo scheda «(N) Guardian» con le decisioni; avvisi del PC a scheda nascosta (opt-in in Impostazioni, via service worker); HUD: «Il punto a voce», vinto ultimi 6 mesi (barre), ritmo verso 30 clienti, «Appena successo» (3 eventi); scorciatoie a/n/t/m/i + elenco con «?»; prossima mossa «Ricontatta X» per vendite aperte ferme da 7 g (report.ts) + «Ferma da N g / Sentito oggi» nella pipeline; import lead dal CSV nella pipeline (solo azienda, categoria, zona; src/logic/leadCsv.ts); buongiorno a voce (opt-in); festa nuovo cliente (toast d'oro + scarica oro del nucleo); Guardian risponde a «chi devo ricontattare?» e «quanti clienti abbiamo?»; scorciatoie dell'app installata (manifest). Verificato sul sito vero a 1536 e 390.
   - DA FARE: voce locale = il titolare lancia `! pip install sherpa-onnx` (il modello parakeet è GIÀ in ~/.claude/guardian/modelli), poi riavvia avvia-bridge.bat. FATTO anche: prossima mossa sul telefono (una riga sotto i chip), HUD senza scorrimento orizzontale, sfera dell'accensione dei siti demo più grande in verticale (skill entrata-3d-sito, provata a 390).
   - VECCHIO: HUD sempre visibile sui 4 bordi (lavori sopra, PC/consumi a sinistra, da approvare a destra, clienti/incassi in basso = n/d finché non c'è la tabella, schema da approvare).
   - Centro: il nucleo resta e diventa il volto di Guardian (pulsa quando ascolta, si anima quando parla). Esiste già src/volto/ (stati reali) e src/voce/motore.ts (conversazione con F2 / pulsante).
   - HUD ai bordi, sempre visibili: lavori in corso, da approvare, consumi token per PC, clienti e incassi (solo dati veri dallo snapshot).
   - Parola chiave "Guardian" per avviare la conversazione a mani libere (solo a pagina aperta; preferire l'ascolto locale sherpa, Web Speech manda l'audio a Google: dirlo nell'interfaccia e renderlo attivabile).
   - Prossimo passo: progettare l'ascolto "in attesa" in src/voce (riconosce solo "Guardian" e chiama motore.avvia), poi HUD in Shell.tsx.
2. **Bot WhatsApp con lo stile del titolare**: il titolare voleva che rispondesse da solo agli amici come fosse lui; deciso: bozze nel suo stile, invio uno a uno dopo "manda". Prossimo passo: ricavare lo stile dai SUOI messaggi inviati (niente dati degli amici nel file), skill humanizer da installare (blader/humanizer, verdetto PROVA: pratiche/skill-da-valutare/voce-video-humanizer-2026-12-09.md; l'installazione la fa il titolare).
3. **Video**: claude-popcorn o ffmpeg + whisper locale per i video ricevuti (stesso rapporto). Niente download da Instagram con cookie.
4. **Chiamate al telefono**: solo idee (Twilio + agentcall/voice-call-mcp), servono account e costi: decide il titolare.
8. **Soci al lavoro sulla dashboard (09/12 21:08)**: mandati su WhatsApp a Niko e Francesco 2 prompt Codex a testa. Niko: codex/hq-niko-voce (--livello solo se cambia, avviso prima della chiusura per silenzio + test) e codex/hq-niko-a11y (aria-live, motivo del pulsante disabilitato, 3 idee vendite in continua/amico1.md). Francesco: codex/hq-francesco-css (.cc .hero .stato x13 in volto.css) e codex/hq-francesco-app (sw.js cache, preload immagine volto, 3 idee amministrazione in continua/amico2.md). Prossimo passo: controllare i loro branch e unirli in claude/gallant-sagan-fwncjr dopo build verde e verifica a 390/1512. Loro NON toccano Hud.tsx, ThreeBrain.tsx, Risveglio.tsx, accensione3d.ts, app.css.
5. **PC di Niko**: deve fare git pull e riavviare avvia-bridge.bat (il suo cervello restava bloccato su Codex; corretto in bridge/cervello.py). Eventuale `codex login`.
6. **Skill Cloudflare security-audit**: la installa il titolare con `! npx skills add https://github.com/cloudflare/security-audit-skill --skill security-audit -g -y`, poi audit di Guardian.
7. Proposti, in attesa di ok: pulsante Pausa nell'HQ (serve modifica al database), tetto GUARDIAN_MAX_TASK_GIORNO (proposto 5), workflow "Caccia clienti" da incollare nell'HQ.

## Chiusi oggi
- Rinuncia semestre filtro UniCa inviata (pratiche/rinuncia-unica.md): si aspetta la conferma.
- Cervello: niente più domande bloccate, legge il registro con i nomi veri; esecutore con pausa e tetto.
