# Scout skill citate nel reel (1 dic 2026)
Fonti: api.github.com, README pubblici. Nulla installato o eseguito. Data ultimo commit = pushed_at.

## Schede (voto 1-5 per agenzia web piccola)
1. SEO Audit - https://github.com/coreyhaines31/marketingskills/tree/main/skills/seo-audit
   Autore Corey Haines. 63.6k stelle, MIT, push 2026-11-26. Audit SEO tecnico/on-page.
   Contenuto: SKILL.md + references + evals, solo markdown. Rischi: nessuno (solo testo). Voto 4.
2. AI SEO - .../marketingskills/tree/main/skills/ai-seo (stesso repo/licenza/autore)
   Ottimizzare per risposte AI (GEO/AEO). Solo markdown. Rischi: nessuno. Voto 4.
3. Content Strategy - .../marketingskills/tree/main/skills/content-strategy
   Piano contenuti e pillar. Solo markdown. Voto 3.
4. Pricing - .../marketingskills/tree/main/skills/pricing (il repo ha anche "offers")
   Strategia prezzi/pacchetti. Solo markdown. Voto 3 (utile per i tuoi preventivi).
   Nota 2-4: il repo ha 53 skill; installare solo le cartelle volute, non tutto.
5. Caveman - https://github.com/JuliusBrussee/caveman (skills/ nel repo)
   Autore Julius Brussee. 124k stelle, Apache-2.0, push 2026-11-30. Risposte brevi, meno token.
   Contiene: install.sh/ps1, hooks, proxy locale, CLI npm, MCP, Cloud. TELEMETRIA ON di default
   nella CLI (comandi, token, ID, OS, IP; DO_NOT_TRACK=1 la spegne). Installer curl|bash.
   La sola skill, via "npx skills add", non invia nulla secondo il README. Voto 2 (solo skill: 3).
6. Agent Browser - https://github.com/vercel-labs/agent-browser (skills/agent-browser)
   Vercel Labs. 54.8k stelle, Apache-2.0, push 2026-11-30. CLI Rust per pilotare Chrome.
   Script/binario: si. Scarica Chrome for Testing; puo' leggere cookie/storage, eseguire eval,
   collegarsi a Chrome gia' aperto (--auto-connect) o cloud (Browserbase). Telemetria: non documentata.
   Rischio medio: usare profilo vuoto, mai il Chrome con i login. Voto 4.
7. Video Use - https://github.com/browser-use/video-use (SKILL.md in radice)
   Browser Use. 31.8k stelle, MIT, push 2026-10-08. Montaggio video da agente (tagli, sottotitoli).
   Contiene helpers/ Python, ffmpeg, uv. Richiede chiave ElevenLabs (Scribe): i video vanno a terzi;
   possibile costo a consumo. Setup chiede all'agente shell, yt-dlp opzionale. Voto 2.
8. Video Lens - https://github.com/kar2phi/video-lens (skills/*/SKILL.md)
   kar2phi (account personale). 143 stelle, MIT, push 2026-11-27. Riassume video YouTube.
   Contiene scripts/setup.py, yt-dlp, youtube-transcript-api; server locale :8765; controllo
   aggiornamenti giornaliero su GitHub; upload su video-lens.org solo se chiedi "share".
   Windows "best effort". Voto 2 (poco utile per un'agenzia web).
9. Anti-UI Slop - NON identificata con certezza (nome generico, nessun repo ufficiale univoco).
   Miglior candidato: https://github.com/mocasus/unprompted (mocasus, 469 stelle, MIT, push 2026-11-30).
   Regole anti-slop + linter Node.js offline, hook pre-commit, MCP; installa via npx da GitHub.
   Alternative: pedrojaques99/visant-skills-public (91 stelle, MIT), educlopez/ui-craft (496, MIT).
   Chiedere al titolare quale e' nel reel. Voto 3 (ma gia' coperta da frontend-design/ui-ux-pro-max).
10. VoiceStudio - https://github.com/debpalash/VoiceStudio (NON e' una skill SKILL.md: e' un'app)
   Palash Debnath. Dichiarate ~121k stelle (numero anomalo, da verificare), AGPL-3.0, push 2026-12-01.
   Clonazione/dubbing/trascrizione locale, 646 lingue, motore OmniVoice. App con molti installer
   (curl, PowerShell, Docker, DMG). GPU: NVIDIA CUDA/AMD/Vulkan, ma funziona anche su CPU (lento).
   VRAM, disco e Python non dichiarati; modelli scaricati su richiesta. "15 secondi" non confermato.
   Pesi di default CC-BY-NC: NO uso commerciale per clienti; per quello serve la build Pro a pagamento.
   Telemetria non documentata. Clonare voci altrui: rischio legale/privacy. Voto 1 per l'agenzia.
   Attenzione a cloni omonimi (latentforge, Colab, "CTWBW"): non ufficiali.

## Da installare (solo markdown, licenza chiara)
- seo-audit, ai-seo (priorita'), poi content-strategy, pricing: tutte da coreyhaines31/marketingskills, MIT,
  copiando solo le singole cartelle skills/<nome> (nessuno script).
- Opzionale: la sola skill di Caveman (non CLI/proxy), dopo aver letto il suo SKILL.md.

## Da NON installare
- VoiceStudio: app non skill, AGPL, pesi non commerciali, clonazione vocale a rischio.
- Video Use: invia video a ElevenLabs, serve chiave a pagamento, Python+ffmpeg.
- Video Lens: poco utile, server locale, yt-dlp, rete.
- Caveman completo (CLI/proxy/installer curl|bash): telemetria attiva e proxy.
- Agent Browser: solo dopo test in sandbox con profilo vuoto (controlla il browser, ha eval).
- Anti-UI Slop: prima identificare quale; il linter Node via npx github: esegue codice, ridondante.
