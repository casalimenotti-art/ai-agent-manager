# Metodo NEXO per un sito demo 3D "epico" — 01/12/2026

Sintesi di: [ricerca-siti-3d-immersivi.md](ricerca-siti-3d-immersivi.md) (fonti web), [scout-skill-3d.md](scout-skill-3d.md) (strumenti), [instagram-ispirazioni.md](instagram-ispirazioni.md) (salvati del titolare). Cosa non è verificato è segnato nei file di origine.

## L'idea per il cliente
Apri il sito: vedi il **locale vero** dall'esterno. Scorri: la camera entra dalla porta, attraversa la sala, si ferma sul bancone o sul piatto simbolo, che diventa un oggetto 3D curato. Fine scroll: prenota / chiama / mappa. Su telefoni deboli o con "riduci movimento": stessa storia con video e foto.
Esempi da imitare: Fighter Ready (palestra attraversata con lo scroll, three.js + GSAP), Explore Primland (luogo reale esplorabile), Oryzo (un solo oggetto trattato benissimo), Cartier (una "stanza" per prodotto = menu a sale).

## La catena (passo per passo)
1. **Sopralluogo con il telefono** (con permesso del titolare del locale): 2 giri video lenti, luce buona, 3-4 ore.
2. **Locale vero in 3D = Gaussian splatting** dal video (Scaniverse, Polycam Basic o Postshot; uso commerciale [da verificare] per ognuno) → esporta SPZ/SOG (10-20 volte più leggeri del PLY).
3. **Blender** per gli oggetti "eroe" (piatto, prodotto, insegna): texture PBR, luce "bakata", export GLB.
4. **Compressione** con glTF-Transform: meshopt/Draco per la geometria, KTX2 (UASTC per normal map, ETC1S per il resto).
5. **Pagina web**: three.js + **Spark** (mostra lo splat insieme alle mesh) + GSAP ScrollTrigger (camera sullo scroll, scrub e pin) + Lenis (scroll morbido). `gsap.matchMedia()` per prefers-reduced-motion e versione telefono.
6. **Riserva**: per i telefoni deboli o senza WebGL, video del percorso (anche generato come nel post De-LrmAixqM) + foto.
7. **Test** su 2-3 telefoni veri: obiettivo 60 fps su PC, ≥30 su telefono, prima interazione < 2,5 s (il 3D si carica dopo, con una sfera animata d'attesa).

Tempi stimati: 34-57 ore per la demo completa, 15-25 per quella ridotta (solo oggetto eroe + scroll, senza splat). Sono stime, non misure.

## Chi fa cosa in Guardian (smistatore)
- **Codex (ricerca/idee/clienti)**: scheda del locale da fonti pubbliche, testi, idee di storia per lo scroll.
- **Claude (design/codice)**: pagina three.js + Spark + GSAP, compressione asset, riserva mobile.
- **Claude (sicurezza/revisione)**: controllo finale (form, link, peso, accessibilità).
- **Persona**: sopralluogo, riprese e permesso del locale; Blender per ora a mano o con Blender MCP (vedi rischi sotto).

## Strumenti consigliati (da scout-skill-3d.md)
1. three.js / React Three Fiber / drei (MIT) — base.
2. greensock/gsap-skills con gsap-scrolltrigger (skill ufficiale; GSAP gratuito anche per uso commerciale secondo la ricerca).
3. CloudAI-X/threejs-skills (MIT, solo markdown).
4. glTF-Transform (MIT).
5. Spark (MIT) per gli splat.
Blender MCP: potente ma esegue Python arbitrario, socket senza password (solo localhost, SAFE_MODE=1), telemetria da spegnere, licenza GPL-3.0: **non installato**, decide il titolare.

## Prossimo passo proposto
Prototipo ridotto su un cliente vero di leads/ (oggetto eroe + scroll + riserva mobile) prima di comprare abbonamenti per lo splat. Nessuna installazione fatta: ogni skill o abbonamento va approvato dal titolare.
