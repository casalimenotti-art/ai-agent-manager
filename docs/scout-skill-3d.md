# Scout 3D: skill e repo per siti web 3D immersivi (2026-12-01)

Fonte: pagine pubbliche (api.github.com, skills.sh, README). Nulla installato, nessun codice eseguito.
Voto 1-5 = utilità per un'agenzia web piccola. Stelle/date letti oggi.

## Skill per agenti
| Voto | Nome / link | Stelle, licenza, aggiornato | Cosa fa | Rischi |
|---|---|---|---|---|
| 5 | greensock/gsap-skills (skill gsap-scrolltrigger) https://github.com/greensock/gsap-skills | 19,3k, MIT (skill), ult. push 2026-07-29; skills.sh 98,3k install, audit Pass x3 | Skill ufficiali GSAP: ScrollTrigger, timeline, pin, scrub, React | Solo markdown. GSAP stesso ha licenza "no charge" non OSI, GitHub la mostra vuota: leggere termini prima di prodotti SaaS |
| 4 | CloudAI-X/threejs-skills https://github.com/CloudAI-X/threejs-skills | 4,6k, MIT, 2026-10-19 | 13 skill three.js: geometrie, materiali, luci, shader, postprocessing, R3F, asset-pipeline | Solo markdown (nessuno script visto). Contenuto non verificato riga per riga |
| 4 | openai/plugins, skill web-3d-asset-pipeline https://www.skills.sh/openai/plugins/web-3d-asset-pipeline | repo 8,5k, licenza non dichiarata nel metadata, 2026-11-18; 114 install, audit Pass x3 | Pulizia GLB, texture, compressione, LOD | Poche installazioni; licenza da controllare nel repo. Solo istruzioni |
| 3 | vladmdgolam/agent-skills (blender-mcp) https://github.com/vladmdgolam/agent-skills | 9, MIT, 2026-10-14 | Flusso Blender -> GLB -> gltf-transform per R3F | Contiene script Python e export CLI: leggerli prima. Autore piccolo. Dipende dal Blender MCP |
| 3 | terminalskills/skills react-three-fiber https://skills.sh/terminalskills/skills/react-three-fiber | repo 220 stelle, 30 install, audit Pass x3 (R3F 9.8, drei 10.7, three r186) | Guida R3F/drei aggiornata | Poca adozione; CloudAI-X copre lo stesso |
| 2 | Copie generiche (mindrally, freshtechbro, avabillions, ecc.) su skills.sh | non verificate | Duplicati three.js/R3F | Versioni vecchie (R3F 8), qualità variabile: da evitare |

## Blender da agente
| Voto | Nome / link | Dati | Cosa fa | Rischi |
|---|---|---|---|---|
| 4 | ahujasid/mcp-for-blender (ex blender-mcp) https://github.com/ahujasid/mcp-for-blender | 36,5k, GPL-3.0 dalla v2.4.0 (fino a 2.3.4 era MIT), push 2026-11-29 | Addon + server MCP: esegue Python in Blender, viewport, import Poly Haven/Sketchfab, generazione 3D AI | Esegue Python arbitrario; socket senza autenticazione (solo localhost, usare SAFE_MODE=1); telemetria anonima di default (DISABLE_TELEMETRY=true), contenuti solo opt-in ma "possono addestrare AI"; piano Premium a pagamento e API a consumo (Meshy, fal.ai, Hunyuan). Salvare il .blend prima. GPL: non incorporare il codice in prodotti chiusi (l'output 3D resta vostro) |

## Librerie 3D
| Voto | Nome / link | Dati | Cosa fa | Rischi |
|---|---|---|---|---|
| 5 | mrdoob/three.js https://github.com/mrdoob/three.js | 119,9k, MIT, push 2026-12-01 | Base del 3D web | Nessuno; attenzione ai cambi API tra release |
| 5 | pmndrs/react-three-fiber https://github.com/pmndrs/react-three-fiber | 34k, MIT, 2026-10-21 | Three.js in React (v9 richiede React 19) | Peso/ottimizzazione manuale su mobile |
| 5 | pmndrs/drei https://github.com/pmndrs/drei | 10,2k, MIT, 2026-11-17 | Helper R3F: controlli, ScrollControls, Environment, Text | Alcuni helper pesanti: usare solo quelli necessari |
| 3 | pmndrs/gltfjsx https://github.com/pmndrs/gltfjsx | 5,9k, MIT, ultimo push 2024-11 | Da GLB a componenti JSX | Poco manutenuto: ok come CLI one-shot, non dipendenza |

## Pipeline glTF
| Voto | Nome / link | Dati | Cosa fa | Rischi |
|---|---|---|---|---|
| 5 | donmccurdy/glTF-Transform https://github.com/donmccurdy/glTF-Transform | 2,1k, MIT, 2026-11-30 | SDK+CLI: optimize, meshopt/Draco, KTX2/WebP, dedup | Non mischiare meshopt di gltfpack con Draco; comprimere per ultimo. Nessuna skill ufficiale: usare doc gltf-transform.dev |
| 4 | zeux/meshoptimizer (gltfpack) https://github.com/zeux/meshoptimizer | 9k, MIT, 2026-11-30 | Semplifica e comprime mesh | Alternativa a glTF-Transform, scegliere una sola catena |

## Gaussian splatting sul web
| Voto | Nome / link | Dati | Cosa fa | Rischi |
|---|---|---|---|---|
| 4 | sparkjsdev/spark https://github.com/sparkjsdev/spark | 4k, MIT, 2026-11-19 | Renderer splat per three.js (PLY, SPZ, SPLAT, SOG), mobile/WebXR | Splat pesanti su telefoni vecchi: servono LOD/compressione, test su device reale |
| 3 | playcanvas/splat-transform https://github.com/playcanvas/splat-transform | 1,5k, MIT, 2026-11-30 | CLI per convertire/comprimere splat | Complemento di Spark |
| 2 | mkkellogg/GaussianSplats3D https://github.com/mkkellogg/GaussianSplats3D | 3k, MIT, ultimo push 2025-10 | Viewer splat three.js | Superato da Spark, manutenzione ferma: non consigliato per nuovi progetti |

## Animazioni a scroll
| Voto | Nome / link | Dati | Cosa fa | Rischi |
|---|---|---|---|---|
| 5 | GSAP + ScrollTrigger (greensock/GSAP) https://github.com/greensock/GSAP | 31,6k, licenza "no charge" non OSI (metadata vuoto), 2026-11-04 | Animazioni a scroll, pin, scrub | Verificare la licenza per ogni caso d'uso commerciale |
| 4 | darkroomengineering/lenis https://github.com/darkroomengineering/lenis | 17,6k, MIT, 2026-11-30 | Smooth scroll | Accessibilità: rispettare prefers-reduced-motion; conflitti con scroll nativo |

## NON consigliati
- Skill duplicate/anonime su skills.sh o marketplace (mindrally, avabillions, freshtechbro, ecc.): versioni vecchie, nessuna verifica, rischio prompt injection dentro SKILL.md.
- Fork non ufficiali di blender-mcp (gorav22, vertiiii, standardgalactic, gitee): codice che esegue Python in Blender, origine incerta.
- GaussianSplats3D per progetti nuovi (Spark è più attivo).
- Funzioni Premium/generazione AI del Blender MCP senza budget e senza leggere i termini dei servizi (costi a consumo, dati inviati a terzi).
- Qualunque skill con script: leggerli prima, nessuna installazione automatica con `npx skills add` senza revisione.

## Non verificato
Contenuto interno dei SKILL.md (solo descrizioni), licenza esatta di GSAP e di openai/plugins, installazioni di CloudAI-X su skills.sh.
