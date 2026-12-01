# Siti demo 3D immersivi per piccole aziende locali: metodo e fonti

Data ricerca: 2026-12-01. Regola: ogni fatto ha il link letto davvero; senza lettura o conferma = [da verificare]. Le stime di tempi e costi (sezione 5) sono ipotesi mie, non fatti.

## 0. Sintesi onesta
- Il percorso "reale" è: scansione del locale (splat) + 1-2 oggetti modellati in Blender, camera guidata dallo scroll, riserva video per telefoni deboli.
- Nessun esempio trovato è un ristorante o negozio locale (sezione 4): sono tutti marchi o resort. Il formato per piccole aziende è da inventare.
- Soglia di partenza: LCP buono = 2,5 s o meno ([web.dev LCP](https://web.dev/articles/lcp)). Il tuo obiettivo "prima interazione < 2,5 s" coincide con questa soglia: il primo schermo deve essere poster/immagine, il 3D arriva dopo.

## 1. Blender -> web
**Baking (cuocere luce e ombre in texture).** Il manuale Cycles: "Selected to Active" cuoce lo shading degli oggetti selezionati sull'oggetto attivo (low-poly); l'output va su un'immagine collegata al nodo Image Texture attivo o su un Color Attribute ([manuale Blender, Render Baking](https://docs.blender.org/manual/en/latest/render/cycles/baking.html), letto via risultato di ricerca; la pagina diretta ha dato 403). Elenco dei tipi di bake (Diffuse, Combined, AO): [da verificare].

**Export glTF/GLB.** Blender ha l'esportatore glTF 2.0 con opzione Draco: [manuale](https://docs.blender.org/manual/en/latest/addons/import_export/scene_gltf2.html) (pagina letta, ma il riassunto non ha restituito dettagli: opzioni precise [da verificare]).

**Compressione (glTF-Transform CLI).** Comandi verificati: `optimize` (tutto in uno, es. `--compress draco --texture-compress webp`), `draco` (geometria), `meshopt` (geometria e animazioni), `etc1s` e `uastc` (texture KTX2/Basis), `resize` ([glTF-Transform CLI](https://gltf-transform.dev/cli)).

**KTX2/Basis, guida Khronos.**
- ETC1S = più compresso, per texture colore semplici; UASTC = più qualità, da usare per normal map e texture dettagliate ([Khronos KTX Artist Guide](https://raw.githubusercontent.com/KhronosGroup/3D-Formats-Guidelines/main/KTXArtistGuide.md)).
- Esempio nella guida: modello da 13 MB su disco = 96 MB in GPU non compresso; con KTX 10 MB su disco e 21 MB in GPU. Il file su disco non si riduce sempre (Duck: -2%, GPU -82%) (stessa fonte).
- Perché conta: JPEG/PNG si espandono a piena dimensione nella memoria GPU, KTX resta compresso ([Khronos, risultato di ricerca](https://www.khronos.org/news/press/khronos-ktx-2-0-textures-enable-compact-visually-rich-gltf-3d-assets); [conferma dalla guida artisti](https://github.com/KhronosGroup/3D-Formats-Guidelines/blob/main/KTXArtistGuide.md)).

**Caricamento in three.js.** GLTFLoader + DRACOLoader + KTX2Loader + MeshoptDecoder esistono tra gli addons ([indice docs three.js](https://threejs.org/docs/#examples/en/loaders/GLTFLoader)). Il codice di esempio non viene dalla docs: percorsi dei decoder [da verificare] sulla versione usata.

**Budget consigliati (euristiche della community, NON ufficiali: three.js non pubblica un budget mobile).**
- Draw call: 100-200 per telefoni di fascia bassa ([PlayCanvas, guidelines](https://developer.playcanvas.com/user-manual/optimization/guidelines/)); forum cita 50-100 per Quest, "solo una stima" ([forum three.js](https://discourse.threejs.org/t/three-scene-optimization-texture-size-calculation-in-gpu-compression-merge-meshes-what-the-limits/23972)).
- Texture massime 2048 px su mobile, poligoni sotto ~100K nel caso mobile di un blog ([sintesi ricerca, fonti sopra](https://discourse.threejs.org/t/problems-with-performance-on-mobile-devices/23734)).
- MB totali per mobile: nessuna fonte affidabile trovata. Mia regola di lavoro, da validare: GLB+splat sotto 15-20 MB per il primo caricamento [da verificare].
- Misurare con `renderer.info.render.calls/triangles` e `renderer.info.memory` (stessa ricerca, forum three.js).

## 2. "Entrare nel locale vero": fotogrammetria e Gaussian splatting
| Strumento | Cosa risulta | Fonte |
|---|---|---|
| Scaniverse (Niantic Spatial) | Esporta splat in SPZ o PLY, mesh in GLB/USDZ. Prezzo gratis/uso commerciale: non dichiarati nella pagina; condizioni in "Business and developer terms" [da verificare] | [nianticspatial.com/products/capture](https://www.nianticspatial.com/products/capture) |
| Polycam | Free: limitato. Basic 150 $/anno (30 $/mese mensile): splat illimitati. Business 300 $/anno per utente. Gli splat risultano come modalità di cattura; export "Splat PLY" richiede Basic o superiore. Uso commerciale per piano: [da verificare] | [poly.cam/pricing](https://poly.cam/pricing); [ricerca help Polycam](https://learn.poly.cam/hc/en-us/articles/27756102599572-What-File-Types-Can-Polycam-Export) |
| Luma | La pagina prezzi letta mostra solo generazione video/immagini (Plus 30 $/mese con uso commerciale); prezzi e formati della cattura 3D: [da verificare] | [lumalabs.ai/pricing](https://lumalabs.ai/pricing) |
| Postshot (Jawset) | Piano free 0 EUR/mese (addestramento e render fino a 4K SDR, file usabili solo nel piano free); prezzi a pagamento e uso commerciale: [da verificare] | [activation.jawset.com/shop/pricing](https://activation.jawset.com/shop/pricing) (da ricerca, pagina non aperta); [EULA](https://activation.jawset.com/eula) |

**Formati e peso.**
- SPZ: circa 10x più piccolo di PLY; esempio 25 MB contro 250 MB per scena ricca ([Scaniverse SPZ](https://scaniverse.com/news/spz-gaussian-splat-open-source-file-format), da ricerca).
- SOG (PlayCanvas): file WebP + meta.json, "tipicamente 15-20x più piccoli" del PLY; si crea con SplatTransform ([PlayCanvas SOG](https://developer.playcanvas.com/user-manual/gaussian-splatting/formats/sog/)). PlayCanvas indica SOG come consigliato per il web ([PlayCanvas SPZ](https://developer.playcanvas.com/user-manual/gaussian-splatting/formats/spz/)).

**Librerie three.js.**
- Spark (World Labs), MIT: legge PLY, SPZ, SPLAT, KSPLAT, SOG; splat e mesh nella stessa scena; dichiara resa veloce anche su telefoni poco potenti (dichiarazione degli autori, non misurata da me) ([github sparkjsdev/spark](https://github.com/sparkjsdev/spark)).
- GaussianSplats3D (mkkellogg), MIT: "prestazioni sub-ottimali su mobile", non più sviluppato, consiglia Spark ([github](https://github.com/mkkellogg/GaussianSplats3D)).
- Resa reale su telefoni medi (fps, MB): [da verificare], serve test su dispositivi.

**Rischi pratici.** Specchi, vetrine, luce bassa e persone nelle riprese peggiorano la scansione [da verificare]. Privacy: clienti e dipendenti ripresi, serve consenso [da verificare, non è consulenza legale]. Autorizzazione del titolare del locale a scansionare e pubblicare: sempre necessaria.

## 3. Camera guidata dallo scroll, transizioni, riserva
- **ScrollTrigger**: `scrub` collega l'avanzamento dell'animazione alla barra di scorrimento (numero = smussatura); `pin` blocca un elemento mentre si scorre ([docs GSAP ScrollTrigger](https://gsap.com/docs/v3/Plugins/ScrollTrigger/)). Camera su percorso: animare posizione/target della camera three.js con una timeline GSAP legata a scrub (tecnica standard; esempio documentato: Fighter Ready, sezione 4).
- **Licenza GSAP**: lo standard license copre l'uso commerciale, plugin inclusi; divieto di usarlo in strumenti visuali no-code concorrenti di Webflow ([GSAP standard license](https://gsap.com/community/standard-license/)).
- **Lenis** (scroll morbido), MIT, si integra con ScrollTrigger: aggancio a ticker GSAP e `lagSmoothing(0)` ([github Lenis](https://github.com/darkroomengineering/lenis)).
- **Movimento ridotto**: `prefers-reduced-motion: reduce` = l'utente chiede meno movimento; da onorare, e in JS ascoltare l'evento `change` ([web.dev](https://web.dev/articles/prefers-reduced-motion)). GSAP: `gsap.matchMedia()` con due query (`no-preference` e `reduce`) ([docs matchMedia](https://gsap.com/docs/v3/GSAP/gsap.matchMedia()/)).
- **Riserva per telefoni deboli**: schema proposto (mia scelta di progetto): se `reduce`, o GPU debole, o fps medi < 30 nei primi secondi, mostra video MP4/WebM pre-renderizzato del percorso + immagini a scorrimento. Rilevazione GPU/fps: [da verificare] (nessuna fonte letta).
- **Transizioni**: dissolvenza/nebbia tra stanze e tra splat e mesh; esempi di scroll come "beat" narrativo: Shopify Editions (sezione 4).
- Accessibilità: contenuti essenziali (orari, menu, telefono) in HTML normale, non solo nel canvas [da verificare con fonte WCAG, regola mia].

## 4. Otto esempi reali
Tutti dall'elenco [Utsubo, 8 Best Three.js Websites 2026](https://www.utsubo.com/blog/best-threejs-websites-2026) (blog di studio, non un archivio premi: date dei premi non verificate presso Awwwards, tranne dove indicato). Nessuno è un negozio/ristorante.
| # | Sito | Cosa imitare |
|---|---|---|
| 1 | Oryzo (Lusion), oryzo.ai | Un solo oggetto trattato bene, camera lungo lo scroll: adatto a un piatto o prodotto simbolo |
| 2 | IVRESS (Utsubo), brand.ivress.co.jp | WebGPU con riserva WebGL, shader in TSL: preparare la migrazione |
| 3 | Lacoste Ace Breaker, members-play.lacoste.com/ace-breaker-rg/gb/en/ | Micro-gioco con una meccanica: più coinvolgimento di un video hero (idea: sconto a chi gioca) |
| 4 | Shopify Editions Spring 2026, shopify.com/editions/spring2026 | Scroll come narrazione a scene |
| 5 | Hubtown (Unseen Studio), hubtown.co.in | Un centro 3D ben illuminato basta a rendere "premium" un brand ordinario |
| 6 | Explore Primland, explore.ownprimland.com | Luogo reale esplorabile; letto io: pagina del resort con mappa interattiva, avvia senza audio, chiede la modalità verticale su mobile ([sito](https://explore.ownprimland.com)) |
| 7 | Cartier Watches & Wonders (Immersive Garden), cartier.com/watchesandwonders | Una "stanza" per prodotto: ottimo per un menu o un catalogo a sale |
| 8 | Fighter Ready (Launchcore Studios), fighterready.com | Palestra 3D attraversata con lo scroll; Three.js + GSAP; Menzione d'onore su Awwwards, 17 ott 2026 ([Awwwards](https://www.awwwards.com/sites/fighter-ready); [forum three.js](https://discourse.threejs.org/t/fighter-ready-a-scroll-driven-3d-boxing-gym/95681)). Il thread non dà dettagli su caricamento e fallback mobile |

Peso, fps e fallback mobile di questi otto siti: non misurati [da verificare].

## 5. Tabella: tempi e costi per un cliente (STIME MIE, non da fonte)
Ipotesi: lavoro di 1 persona; locale singolo da 40-80 m2; 1 ripresa con telefono; 1 percorso camera di 5-7 tappe; hosting statico; tariffa interna 40 EUR/h; testo/foto forniti dal cliente; nessun 3D su misura per più di 3 oggetti; costo licenze come in sez. 2 (Polycam Basic 150 $/anno o Scaniverse/Postshot free: uso commerciale da verificare); GSAP, three.js, Spark, Lenis gratuiti.
| Voce | Tempo (ore) | Costo diretto |
|---|---|---|
| Sopralluogo e riprese (video, 2 passaggi, luce buona) | 3-4 | 0 (telefono) |
| Addestramento splat + pulizia + conversione SPZ/SOG | 3-6 | 0-150 $ (abbonamento, se serve) |
| 2-3 oggetti/ambienti in Blender, bake, GLB compresso | 8-16 | 0 |
| Pagina three.js + camera su scroll + Spark | 10-16 | 0 |
| Riserva video/immagini + reduced-motion | 3-5 | 0 |
| Test su telefoni (2-3 modelli reali), ottimizzazione | 4-6 | 0 |
| Contenuti, SEO base, hosting, consegna | 3-4 | 0-15 EUR/anno hosting |
| **Totale demo** | **34-57 ore** | **circa 1.400-2.300 EUR di lavoro a 40 EUR/h + 0-165 EUR di costi** |
Versione ridotta (solo splat + 2 tappe scroll + video di riserva): 15-25 ore. Rischio principale: qualità della scansione e peso su telefono, che possono raddoppiare i tempi di test.

## Limiti di questa ricerca
- Non verificati: opzioni esatte dell'export Blender, tipi di bake, prezzi/licenza commerciale di Luma, Polycam, Postshot, Scaniverse; fps reali su telefono; peso dei siti d'esempio.
- Nessun software installato, nessuno contattato.
