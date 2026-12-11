import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import type { Points } from 'three';
import type { StatoNucleo } from '../logic/guardian';
import { puntoPercorso3D, statoAgenteVisuale, statoMacchinaVisuale } from '../logic/spazio';
import type { ActivityEvent, Agent, Device, Project, Stanza, Task } from '../types';
import { COLORI_ATLAS } from '../logic/atlas';
import { PIANETI, scenaOrbite, testoSuggerimento, type Navicella, type Pianeta } from '../logic/orbite';
import type { AgentLog, User } from '../types';
import { creaOrbite } from './orbite3d';
import { raggioEntrataPx, scalaPerRaggioPx } from './inquadratura';
import { postiPC } from '../logic/stazione';
import { StazioneSpaziale } from './StazioneSpaziale';
import { suona } from './suoni';
import { eVinta } from '../logic/soldi';

const ZONE = ['sviluppo', 'vendite', 'amministrazione'] as const; // frontale, temporale sinistro, temporale destro

const DURATA_IMPULSO = 1600;
const INTERVALLO_FRAME = 1000 / 60;

/** Campioni distribuiti sulla figura intera a metà e a un quarto di densità. */
function indiciAlternati(elementi: number, vertici = 1): Uint16Array {
  const indici = new Uint16Array(elementi * vertici);
  let offset = 0;
  for (const partenza of [0, 2, 1, 3]) {
    for (let i = partenza; i < elementi; i += 4) {
      for (let v = 0; v < vertici; v++) indici[offset++] = i * vertici + v;
    }
  }
  return indici;
}

const PALETTE: Record<StatoNucleo, number> = {
  // proposta 20: la sfera respira con lo stato vero; tinte quasi bianche di DESIGN-GUARDIAN (riposo azzurro, lavoro ciano, decisione ambra, fatto verde)
  offline: 0x8a93a6, error: 0xffb4a8, listening: 0xdceBff, speaking: 0xdceBff,
  thinking: 0x9fe8f5, approval: 0xffd9a0, working: 0x9fe8f5, completed: 0xc8f5d8, idle: 0xdceBff,
};

/** Cervello Three.js caricato solo quando Atlas è già visibile; il Canvas 2D resta il fallback. */
export function ThreeBrain({ stato, ridotto = false, dispositivi = [], agenti = [], eventi = [], stanze = [], progetti = [], task = [], logs = [], utenti = [], pannelloAperto = false,
  onReady, onFallback, onApriDispositivi, onApriAgente, onApriStanza }: {
  stato: StatoNucleo; ridotto?: boolean; dispositivi?: Device[]; agenti?: Agent[]; eventi?: ActivityEvent[]; stanze?: Stanza[]; progetti?: Project[]; task?: Task[]; logs?: AgentLog[]; utenti?: User[]; pannelloAperto?: boolean;
  onReady?: () => void; onFallback?: () => void; onApriDispositivi?: (id: number | null) => void; onApriAgente?: (id: string) => void;
  onApriStanza?: (id: string) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const statoRef = useRef(stato); statoRef.current = stato;
  const ridottoRef = useRef(ridotto); ridottoRef.current = ridotto;
  const aggiornaMoto = useRef<() => void>(() => {});
  const pannelloRef = useRef(pannelloAperto); pannelloRef.current = pannelloAperto;
  const ridisegna = useRef<() => void>(() => {});
  const bottoniZone = useRef<(HTMLButtonElement | null)[]>([]);
  const tip = useRef<HTMLDivElement>(null); // suggerimento su pianeti e navicelle (proposta 3): aggiornato a mano, senza render React
  const machineData = useMemo(() => postiPC(dispositivi, agenti), [dispositivi, agenti]);
  const datiRef = useRef({ machineData, eventi, stanze, progetti, task, agenti, logs, utenti });
  datiRef.current = { machineData, eventi, stanze, progetti, task, agenti, logs, utenti };
  // scheda di cosa fa l'agente (o chi lavora su un pianeta) dopo il clic e lo zoom
  const [scheda, setScheda] = useState<{ navi: Navicella[]; pianeta?: Pianeta } | null>(null);
  const setSchedaRef = useRef(setScheda); setSchedaRef.current = setScheda;
  // stazione spaziale del PC cliccato; la sfera si ferma quando la stazione la copre
  const [stazione, setStazione] = useState<{ i: number; origine: { x: number; y: number } } | null>(null);
  const stazioneRef = useRef(stazione); stazioneRef.current = stazione;
  const ritornoFocus = useRef<HTMLElement | null>(null);
  const zoomaPC = useRef<(i: number | null) => void>(() => {});
  const apriStazione = (i: number, el: HTMLElement) => {
    const r = el.querySelector('.machine-star-point')?.getBoundingClientRect() ?? el.getBoundingClientRect();
    ritornoFocus.current = el; zoomaPC.current(i);
    setStazione({ i, origine: { x: r.left + r.width / 2, y: r.top + r.height / 2 } });
  };
  const chiudiStazione = (focus = true) => {
    zoomaPC.current(null); setStazione(null);
    if (focus) requestAnimationFrame(() => ritornoFocus.current?.focus());
  };
  const ultimoEventoRef = useRef(0);
  ultimoEventoRef.current = eventi.reduce((m, e) => Math.max(m, Date.parse(e.timestamp) || 0), 0);
  // colore della scarica = cosa è successo: oro nuovo cliente, verde lavoro finito, rosso fallito, ciano il resto
  const ultimo = eventi.reduce<(typeof eventi)[number] | null>((m, e) => (!m || (Date.parse(e.timestamp) || 0) > (Date.parse(m.timestamp) || 0) ? e : m), null);
  const coloreEventoRef = useRef(0x9fe8f5);
  coloreEventoRef.current = !ultimo ? 0x9fe8f5 : eVinta(ultimo) ? 0xffc24d : ultimo.event_type === 'task_completed' ? 0x9ff5c8 : ultimo.event_type === 'task_failed' ? 0xff8a8a : 0x9fe8f5;
  const zone = ZONE.map((id) => stanze.find((st) => st.id === id && st.attiva));
  const stanzeInLavoro = new Set(agenti.filter((a) => statoAgenteVisuale(a) === 'working').map((a) => {
    const progettoId = task.find((t) => t.id === a.current_task_id)?.project_id;
    return progetti.find((p) => p.id === progettoId)?.stanza_id ?? zone.find((st) => st?.responsabile === a.user_id)?.id;
  }));
  const zoneAttive = zone.map((st) => !!st && stanzeInLavoro.has(st.id));
  const zoneRef = useRef(zoneAttive); zoneRef.current = zoneAttive;

  useEffect(() => {
    let chiuso = false;
    let frame = 0;
    let stop: (() => void) | undefined;
    let renderer: import('three').WebGLRenderer | undefined;
    const fallback = () => { host.current?.closest('.atlas-sfondo')?.setAttribute('data-three-ready', 'false'); onFallback?.(); };

    void import('three').then((THREE) => {
      if (chiuso || !host.current) return;
      try {
        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
        camera.position.z = 7.2;
        renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
        const rapportoPixel = Math.min(innerWidth < 600 ? 1.5 : 2, window.devicePixelRatio || 1); // nitido anche sul telefono (la rete è leggera)
        renderer.setPixelRatio(rapportoPixel);
        renderer.setClearColor(0x000000, 0);
        renderer.domElement.setAttribute('aria-hidden', 'true');
        host.current.appendChild(renderer.domElement);

        const root = new THREE.Group(); scene.add(root);
        const neural = new THREE.Group(); root.add(neural);
        const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.17, 3), new THREE.MeshBasicMaterial({
          color: 0xffe2b8, transparent: true, opacity: 0.07, blending: THREE.AdditiveBlending,
        }));
        neural.add(core);
        const haloMaterial = new THREE.MeshBasicMaterial({ color: 0xffd9a0, transparent: true, opacity: 0.08,
          side: THREE.BackSide, blending: THREE.AdditiveBlending, depthWrite: false });
        const halo = new THREE.Mesh(new THREE.SphereGeometry(0.96, 36, 28), haloMaterial);
        halo.visible = false; neural.add(halo);
        const inner = new THREE.Mesh(new THREE.SphereGeometry(0.075, 24, 16), new THREE.MeshBasicMaterial({
          color: 0xffffff, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending,
        }));
        neural.add(inner);
        // bordo di energia (effetto Fresnel): il nucleo si illumina ai margini, più forte quando pensa
        const fresnelMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
          uniforms: { uColore: { value: new THREE.Color(0x22f0ff) }, uForza: { value: 0.3 }, uTime: { value: 0 } },
          vertexShader: 'varying vec3 vN; varying vec3 vV; varying vec3 vP; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); vP = position; gl_Position = projectionMatrix*mv; }',
          fragmentShader: 'uniform vec3 uColore; uniform float uForza; uniform float uTime; varying vec3 vN; varying vec3 vV; varying vec3 vP; void main(){ float f = pow(1.0 - max(dot(vN, vV), 0.0), 2.6); float vena = 0.75 + 0.25*sin(vP.y*14.0 + vP.x*9.0 - uTime*2.4); gl_FragColor = vec4(uColore * f * vena * uForza, f * uForza); }' });
        const bordo = new THREE.Mesh(new THREE.SphereGeometry(1.0, 48, 32), fresnelMat); neural.add(bordo);
        let apertura = 0; let giro = 0; let tPrima = 0;
        const orbite3d = creaOrbite(THREE, root); // pianeti degli strumenti e navicelle degli agenti
        let orbite = scenaOrbite({ agents: [], logs: [], events: [] }); let orbiteCalcolate = -1e9;
        let viviPrima: Set<Pianeta> | null = null; // per i suoni: un pianeta che nasce, uno che fa il lampo
        const fuoco = new THREE.Vector3(); const raggio = new THREE.Raycaster(); const mouse = new THREE.Vector2(); let clicDa: { x: number; y: number } | null = null;

        const piccolo = innerWidth < 600;
        // rete neurale dell'accensione (scelta del titolare 09/12): neuroni sparsi sulla sfera e sinapsi ai vicini, niente bande né anelli
        const N = piccolo ? 900 : 1800; const NC = 0; const NI = 0; const NT = 0;
        const TOT = N + NC + NI + NT;
        const shellPositions = new Float32Array(TOT * 3); const luci = new Float32Array(TOT * 3);
        let seme = 7; const rnd = () => { seme = (seme * 16807) % 2147483647; return seme / 2147483647; };
        // nucleo astratto: sfera di energia a bande (scelta del titolare), anelli di particelle, nucleo interno e getti ai poli
        for (let i = 0; i < N; i++) { // direzione a caso uniforme + leggero spessore: sembra viva, non una gabbia
          const y = 2 * rnd() - 1; const a = rnd() * Math.PI * 2; const r = Math.sqrt(1 - y * y); const raggio = 0.86 + rnd() * 0.09;
          shellPositions.set([Math.cos(a) * r * raggio, y * raggio, Math.sin(a) * r * raggio], i * 3);
          const l = 0.55 + 0.45 * rnd(); luci.set([l, l, l], i * 3);
        }
        for (let k = 0; k < NC; k++) { // anello di energia inclinato attorno al nucleo
          const i = N + k; const a = rnd() * Math.PI * 2; const rr = 1.16 + (rnd() - 0.5) * 0.08;
          shellPositions.set([Math.cos(a) * rr, Math.sin(a) * rr * 0.18, Math.sin(a) * rr * 0.98], i * 3);
          const l = 0.25 + 0.45 * rnd(); luci.set([l, l, l], i * 3);
        }
        for (let k = 0; k < NI; k++) { // nucleo interno, denso al centro: dà profondità quando ruota
          const i = N + NC + k; const u = rnd() * Math.PI * 2; const v = Math.acos(2 * rnd() - 1); const d = rnd() ** 2 * 0.62;
          shellPositions.set([Math.sin(v) * Math.cos(u) * d, Math.cos(v) * d, Math.sin(v) * Math.sin(u) * d], i * 3);
          const l = 0.2 + 0.4 * (1 - d); luci.set([l, l, l], i * 3);
        }
        for (let k = 0; k < NT; k++) { // getti di energia ai due poli
          const i = N + NC + NI + k; const h = rnd(); const a = rnd() * Math.PI * 2; const rr = 0.07 * (1 - h); const s = k % 2 ? 1 : -1;
          shellPositions.set([Math.cos(a) * rr, s * (0.9 + h * 0.55), Math.sin(a) * rr], i * 3);
          const l = 0.45 * (1 - h) + 0.1; luci.set([l, l, l], i * 3);
        }
        const luciBase = luci.slice(); // le onde di attività modulano questa luminosità di partenza
        // zona di ogni punto: 1 frontale (Sviluppo), 2 temporale sinistro (Vendite), 3 temporale destro (Amministrazione)
        const zona = new Int8Array(TOT);
        for (let i = 0; i < N; i++) {
          const x = shellPositions[i * 3]; const y = shellPositions[i * 3 + 1]; const z = shellPositions[i * 3 + 2];
          zona[i] = z > 0.45 && y > -0.2 ? 1 : y < 0.12 && x < -0.5 ? 2 : y < 0.12 && x > 0.5 ? 3 : 0;
        }
        const coloriZona = ZONE.map((id) => new THREE.Color(COLORI_ATLAS[id]));
        const attivitaZona = [0, 0, 0];
        const ancoreZona = [
          new THREE.Vector3(0, 0.39, 0.77),
          new THREE.Vector3(-0.74, -0.22, 0.22),
          new THREE.Vector3(0.74, -0.22, 0.22),
        ];
        const posizione = new THREE.Vector3();
        const arrivo = new THREE.Vector3();
        const shell = new THREE.BufferGeometry();
        const indiciPunti = indiciAlternati(TOT);
        shell.setIndex(new THREE.BufferAttribute(indiciPunti, 1));
        let puntiVisibili = TOT;
        let livelloQualita = 0;
        shell.setAttribute('position', new THREE.BufferAttribute(shellPositions, 3));
        shell.setAttribute('color', new THREE.BufferAttribute(luci, 3).setUsage(THREE.DynamicDrawUsage));
        const tela = document.createElement('canvas'); tela.width = tela.height = 32; const tc = tela.getContext('2d')!;
        const gr = tc.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, '#fff'); gr.addColorStop(0.35, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
        tc.fillStyle = gr; tc.fillRect(0, 0, 32, 32);
        const stella = new THREE.CanvasTexture(tela);
        const shellPoints = new THREE.Points(shell, new THREE.PointsMaterial({ color: 0xdceBff, size: piccolo ? 0.07 : 0.055, map: stella, vertexColors: true, transparent: true,
          opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true }));
        // materiale bianco: il colore dello stato va nei punti, così le zone delle stanze tengono il loro colore
        shellPoints.material.color.setHex(0xffffff);
        const coloreStato = new THREE.Color();
        neural.add(shellPoints);

        // sinapsi: ogni punto di un campione si collega ai 3 vicini più prossimi (griglia spaziale: niente confronti tutti-con-tutti)
        const M = TOT; const passo = 0.16; const griglia = new Map<string, number[]>();
        const campione = Array.from({ length: M }, (_, i) => Math.floor((i * TOT) / M));
        const cella = (i: number) => [0, 1, 2].map((c) => Math.floor(shellPositions[i * 3 + c] / passo));
        for (const i of campione) { const k = cella(i).join(','); const lista = griglia.get(k); if (lista) lista.push(i); else griglia.set(k, [i]); }
        const sinapsi: number[] = []; const lungo: number[] = []; const semi: number[] = []; const zoneLinee: number[] = [];
        for (const i of campione) {
          const [cx, cy, cz] = cella(i); const vicini: [number, number][] = [];
          for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++)
            for (const j of griglia.get(`${cx + dx},${cy + dy},${cz + dz}`) ?? []) {
              if (j <= i) continue;
              vicini.push([j, (shellPositions[i * 3] - shellPositions[j * 3]) ** 2 + (shellPositions[i * 3 + 1] - shellPositions[j * 3 + 1]) ** 2 + (shellPositions[i * 3 + 2] - shellPositions[j * 3 + 2]) ** 2]);
            }
          const semeSinapsi = rnd();
          for (const [j] of vicini.sort((m, n) => m[1] - n[1]).slice(0, 3)) {
            sinapsi.push(...shellPositions.slice(i * 3, i * 3 + 3), ...shellPositions.slice(j * 3, j * 3 + 3));
            lungo.push(0, 1); semi.push(semeSinapsi, semeSinapsi); zoneLinee.push(zona[i], zona[i]);
          }
        }
        const filamentGeometry = new THREE.BufferGeometry();
        filamentGeometry.setIndex(new THREE.BufferAttribute(indiciAlternati(lungo.length / 2, 2), 1));
        filamentGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(sinapsi), 3));
        filamentGeometry.setAttribute('aT', new THREE.BufferAttribute(new Float32Array(lungo), 1));
        filamentGeometry.setAttribute('aSeme', new THREE.BufferAttribute(new Float32Array(semi), 1));
        filamentGeometry.setAttribute('aZona', new THREE.BufferAttribute(new Float32Array(zoneLinee), 1));
        // impulsi che viaggiano lungo le sinapsi: più veloci e frequenti quando Guardian lavora
        const impulsi = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
          uniforms: { uTime: { value: 0 }, uAttivita: { value: 0.3 }, uColore: { value: new THREE.Color(0xdceBff) },
            uZona1: { value: new THREE.Color() }, uZona2: { value: new THREE.Color() }, uZona3: { value: new THREE.Color() }, uAttZona: { value: new THREE.Vector3() },
            uScO: { value: new THREE.Vector3(0, 0, 1) }, uScF: { value: 99 }, uScC: { value: new THREE.Color() } },
          vertexShader: `attribute float aT; attribute float aSeme; attribute float aZona; uniform vec3 uScO; uniform float uScF; varying float vT; varying float vSeme; varying float vZona; varying float vSc;
            void main() { vT = aT; vSeme = aSeme; vZona = aZona; vSc = exp(-pow((acos(clamp(dot(normalize(position), uScO), -1.0, 1.0)) - uScF) * 6.0, 2.0)); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
          fragmentShader: `uniform float uTime; uniform float uAttivita; uniform vec3 uColore; uniform vec3 uZona1; uniform vec3 uZona2; uniform vec3 uZona3; uniform vec3 uAttZona;
            uniform vec3 uScC; varying float vT; varying float vSeme; varying float vZona; varying float vSc;
            void main() { float ciclo = fract(uTime * (0.25 + uAttivita * 0.6) + vSeme * 7.0);
              float acceso = step(vSeme, 0.18 + uAttivita * 0.5);
              float scintilla = acceso * (1.0 - smoothstep(0.0, 0.12, abs(vT - (ciclo * 1.6 - 0.3))));
              vec3 c = uColore; float a = 0.0;
              if (vZona > 0.5 && vZona < 1.5) { c = uZona1; a = uAttZona.x; } else if (vZona > 1.5 && vZona < 2.5) { c = uZona2; a = uAttZona.y; } else if (vZona > 2.5) { c = uZona3; a = uAttZona.z; }
              gl_FragColor = vec4(mix(mix(uColore, c * 1.4, a), uScC, vSc), 0.14 + a * 0.12 + scintilla * (0.75 + a * 0.4) + vSc * 0.85); }`,
        });
        neural.add(new THREE.LineSegments(filamentGeometry, impulsi));
        coloriZona.forEach((c, k) => (impulsi.uniforms[`uZona${k + 1}`].value as import('three').Color).copy(c));

        const machinePositions = [new THREE.Vector3(-2.65, 1.45, -0.25), new THREE.Vector3(2.65, 1.45, -0.25), new THREE.Vector3(-2.3, -1.45, 0.12), new THREE.Vector3(2.3, -1.45, 0.12)];
        const machineGroup = new THREE.Group(); scene.add(machineGroup);
        // I PC sono satelliti su un'orbita larga attorno al nucleo (i pianeti restano solo per gli strumenti).
        // L'etichetta (bottone) segue il suo satellite: si muove piano e si ferma con il movimento ridotto.
        const R_SAT = 3.05;
        const tracciaPunti = Array.from({ length: 97 }, (_, k) => { const a = k / 96 * Math.PI * 2;
          return new THREE.Vector3(Math.cos(a) * R_SAT, Math.sin(a) * R_SAT * 0.3, Math.sin(a) * R_SAT * 0.5); });
        const traccia = new THREE.Line(new THREE.BufferGeometry().setFromPoints(tracciaPunti), new THREE.LineDashedMaterial({
          color: 0x8fa3c4, transparent: true, opacity: 0.05, dashSize: 0.06, gapSize: 0.08, depthWrite: false })).computeLineDistances();
        machineGroup.add(traccia);
        const corpoGeo = new THREE.BoxGeometry(0.16, 0.12, 0.12), pannelloGeo = new THREE.BoxGeometry(0.26, 0.01, 0.12);
        const nodiPC = machinePositions.map((_, index) => {
          const node = new THREE.Group(); machineGroup.add(node);
          const luce = new THREE.MeshBasicMaterial({ transparent: true });
          node.add(new THREE.Mesh(corpoGeo, luce));
          const pannelliMat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false });
          const pannelli = new THREE.Group();
          for (const lato of [-1, 1]) { const p = new THREE.Mesh(pannelloGeo, pannelliMat); p.position.x = lato * 0.22; pannelli.add(p); }
          node.add(pannelli);
          // angolo stabile per posto: i satelliti non si sovrappongono e non si muovono a caso
          return { orbita: pannelliMat, anello: pannelli, luce, node, fermo: true, offline: true, angolo: index * Math.PI / 2 + 0.5,
            etichetta: null as HTMLElement | null };
        });
        let boxHost: DOMRect | null = null; let boxHud: DOMRect[] = [];
        const proiezione = new THREE.Vector3();
        const posizionaSatelliti = (dt: number, ridotto: boolean) => nodiPC.forEach((n, i) => {
          // velocità dallo stato vero: fermo se scollegato, lento se inattivo, più svelto se lavora
          if (!ridotto && !n.offline) n.angolo += dt * (n.fermo ? 0.035 : 0.12);
          const a = n.angolo, r = camera.aspect < 0.8 ? 1.6 : R_SAT; // telefono: orbita più stretta, resta nello schermo
          traccia.scale.setScalar(r / R_SAT);
          machinePositions[i].set(Math.cos(a) * r, Math.sin(a) * r * 0.3, Math.sin(a) * r * 0.5);
          n.node.position.copy(machinePositions[i]); n.node.rotation.z = Math.sin(a) * 0.3; n.node.rotation.y = -a;
          if (!n.etichetta?.isConnected) n.etichetta = document.querySelector<HTMLElement>(`.machine-stars .machine-star[data-i='${i}']`); // React può ricrearla
          if (!n.etichetta || !boxHost) return;
          proiezione.copy(machinePositions[i]).applyMatrix4(machineGroup.matrixWorld).project(camera);
          const x = boxHost.left + (1 + proiezione.x) * boxHost.width / 2, y = boxHost.top + (1 - proiezione.y) * boxHost.height / 2 + 26;
          n.etichetta.style.left = `${x}px`; n.etichetta.style.top = `${y}px`; // sotto il satellite
          // dietro un pannello dell'HUD l'etichetta non si vede (si vede solo l'oggetto davanti)
          n.etichetta.style.visibility = boxHud.some((h) => x > h.left - 90 && x < h.right + 90 && y > h.top - 20 && y < h.bottom + 30) ? 'hidden' : '';
        });
        // ritrova le etichette dei PC (si ricreano quando cambiano i dati) e la posizione della scena sullo schermo
        const allineaPC = () => {
          boxHost = host.current?.getBoundingClientRect() ?? null;
          boxHud = [...document.querySelectorAll<HTMLElement>('.hud')].map((h) => h.getBoundingClientRect()).filter((r) => r.width > 0);
          nodiPC.forEach((n, i) => {
            n.etichetta = document.querySelector<HTMLElement>(`.machine-stars .machine-star[data-i='${i}']`);
            const punto = n.etichetta?.querySelector('.machine-star-point')?.getBoundingClientRect();
            n.node.visible = !!punto && punto.width > 0;
          });
        };

        const geometriaImpulso = new THREE.SphereGeometry(0.042, 10, 8);
        const segnali = Array.from({ length: 8 }, () => {
          const mesh = new THREE.Mesh(geometriaImpulso, new THREE.MeshBasicMaterial({
            transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
          }));
          mesh.visible = false; scene.add(mesh);
          return { mesh, pc: 0, zona: 0, partenza: -Infinity };
        });
        let prossimoSegnale = 0;
        let eventiVisti = datiRef.current.eventi;
        let idVisti = new Set(eventiVisti.map((event) => event.id));
        let macchineViste: typeof machineData | undefined;
        const aggiornaPC = (now: number, ridotto: boolean) => {
          const dati = datiRef.current;
          if (macchineViste !== dati.machineData) {
            macchineViste = dati.machineData;
            allineaPC();
            dati.machineData.forEach((macchina, index) => {
              const { orbita, luce } = nodiPC[index];
              const inLavoro = statoMacchinaVisuale(macchina) === 'Al lavoro'; nodiPC[index].fermo = !inLavoro;
              nodiPC[index].offline = macchina.stato !== 'online';
              // colore del titolare (stesso della sua etichetta); grigio se il PC è spento
              const tinta = macchina.stato === 'online' ? new THREE.Color(macchina.colore).getHex() : 0x8a93a6;
              orbita.color.setHex(tinta); orbita.opacity = macchina.id === null ? 0.03 : 0.08; // PC appena percettibili: il protagonista è il nucleo
              luce.color.setHex(tinta); luce.opacity = macchina.id === null ? 0.04 : 0.1;
            });
          }
          // proposta 19: in Calma l'anello dei PC fermi sparisce, resta solo la lucina
          const cl = document.documentElement.classList; const calma = cl.contains('calma') && !cl.contains('calma-visibile');
          nodiPC.forEach((n) => { n.anello.visible = !(calma && n.fermo); });
          if (eventiVisti === dati.eventi) return;
          const precedenti = idVisti;
          eventiVisti = dati.eventi;
          idVisti = new Set(eventiVisti.map((event) => event.id));
          if (ridotto) return;
          for (const evento of eventiVisti) {
            if (precedenti.has(evento.id) || !['task_started', 'task_completed', 'task_failed'].includes(evento.event_type)) continue;
            const eta = Date.now() - Date.parse(evento.timestamp);
            if (!Number.isFinite(eta) || eta > 30_000) continue;
            const task = dati.task.find((t) => t.id === evento.task_id);
            const agenteId = evento.agent_id ?? task?.assigned_agent_id;
            const pc = dati.machineData.findIndex((m) =>
              (m.id !== null && m.id === evento.device_id) || m.agenti.some((a) => a.id === agenteId));
            if (pc < 0) continue;
            const progetto = dati.progetti.find((p) => p.id === (evento.project_id ?? task?.project_id));
            const utente = evento.user_id ?? dati.machineData[pc].agenti.find((a) => a.id === agenteId)?.user_id;
            const zona = ZONE.findIndex((id) => dati.stanze.some((st) => st.attiva && st.id === id &&
              (progetto?.stanza_id ? st.id === progetto.stanza_id : !!utente && st.responsabile === utente)));
            if (zona < 0) continue;
            const segnale = segnali[prossimoSegnale];
            prossimoSegnale = (prossimoSegnale + 1) % segnali.length;
            segnale.pc = pc; segnale.zona = zona; segnale.partenza = now;
            segnale.mesh.material.color.copy(coloriZona[zona]);
          }
        };

        const rings: Points[] = [];
        for (const [radius, tilt, amount] of [[1.42, 0.38, 112], [1.62, -0.66, 136], [1.28, 1.04, 96]] as const) {
          const positions = new Float32Array(amount * 3);
          for (let i = 0; i < amount; i++) {
            const a = i / amount * Math.PI * 2;
            positions[i * 3] = Math.cos(a) * radius;
            positions[i * 3 + 1] = Math.sin(a) * radius;
          }
          const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
          const points = new THREE.Points(geometry, new THREE.PointsMaterial({ color: 0xdceBff, size: 0.023, transparent: true,
            opacity: 0.57, blending: THREE.AdditiveBlending, depthWrite: false }));
          points.rotation.x = tilt; neural.add(points); rings.push(points);
        }

        // Campo stellare a tre strati (lontano, medio, vicino): decorazione, non rappresenta dati o traffico.
        let seed = 9173;
        const random = () => { seed = seed * 16807 % 2147483647; return seed / 2147483647; };
        const strati = ([[piccolo ? 700 : 1500, 26, 16, -14, 0.9], [piccolo ? 340 : 700, 20, 12, -7, 1.4], [piccolo ? 90 : 200, 14, 9, -2.5, 2.2]] as const)
          .map(([n, larg, alt, z, grande], livello) => {
            const pos = new Float32Array(n * 3); const fase = new Float32Array(n); const periodo = new Float32Array(n); const dim = new Float32Array(n); const tinta = new Float32Array(n);
            for (let i = 0; i < n; i++) {
              pos[i * 3] = (random() - 0.5) * larg; pos[i * 3 + 1] = (random() - 0.5) * alt; pos[i * 3 + 2] = z - random() * 3;
              fase[i] = random() * Math.PI * 2; periodo[i] = 1.6 + random() * 4.5; dim[i] = grande * (0.55 + random() * random() * 1.6);
              tinta[i] = random(); // sopra 0,82 la stella è calda, sotto azzurra
            }
            const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
            g.setAttribute('aPhase', new THREE.BufferAttribute(fase, 1)); g.setAttribute('aPeriod', new THREE.BufferAttribute(periodo, 1));
            g.setAttribute('aSize', new THREE.BufferAttribute(dim, 1)); g.setAttribute('aTinta', new THREE.BufferAttribute(tinta, 1));
            const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
              uniforms: { uTime: { value: 0 }, uPixel: { value: rapportoPixel }, uLuce: { value: 0.42 + livello * 0.16 } },
              vertexShader: `attribute float aPhase; attribute float aPeriod; attribute float aSize; attribute float aTinta; uniform float uTime; uniform float uPixel; uniform float uLuce;
                varying float vAlpha; varying vec3 vColore;
                void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                  float s = sin(6.28318 * uTime / aPeriod + aPhase); float scintilla = pow(max(0.0, s), 6.0);
                  gl_PointSize = aSize * uPixel * (1.0 + 0.9 * scintilla);
                  vAlpha = uLuce * (0.55 + 0.45 * (s * 0.5 + 0.5)) * (0.7 + 0.8 * scintilla);
                  vColore = mix(vec3(0.78, 0.88, 1.0), vec3(1.0, 0.86, 0.66), step(0.82, aTinta)); }`,
              fragmentShader: `varying float vAlpha; varying vec3 vColore; void main() { float d = distance(gl_PointCoord, vec2(0.5));
                float nucleo = 1.0 - smoothstep(0.0, 0.22, d); float alone = 1.0 - smoothstep(0.1, 0.5, d);
                gl_FragColor = vec4(vColore, vAlpha * (nucleo + alone * 0.35)); }`,
            });
            const p = new THREE.Points(g, m); scene.add(p);
            return { p, g, m, parallasse: [0.05, 0.14, 0.32][livello] };
          });
        const starGeometry = strati[0].g;

        // Stelle cadenti rare (3 code), solo decorazione; ferme con reduced motion.
        const cadenti = Array.from({ length: 3 }, () => {
          const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
          g.setAttribute('color', new THREE.BufferAttribute(new Float32Array([1, 1, 1, 0, 0, 0]), 3));
          const m = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
          scene.add(new THREE.Line(g, m));
          return { g, m, partenza: -1, da: new THREE.Vector3(), dir: new THREE.Vector3() };
        });
        let prossimaCadente = 4;

        // Polvere che orbita attorno al cervello su tre fasce inclinate: scorre più veloce e luminosa quando gli agenti lavorano davvero.
        const NP = piccolo ? 420 : 1100;
        const polvere = new Float32Array(NP * 3); const pRaggio = new Float32Array(NP); const pVel = new Float32Array(NP); const pFascia = new Float32Array(NP);
        for (let i = 0; i < NP; i++) {
          pFascia[i] = i % 3; pRaggio[i] = 1.7 + pFascia[i] * 0.42 + (random() - 0.5) * 0.34;
          polvere[i * 3] = random() * Math.PI * 2; polvere[i * 3 + 1] = (random() - 0.5) * 0.12; polvere[i * 3 + 2] = random();
          pVel[i] = (0.05 + random() * 0.09) * (pFascia[i] === 1 ? -1 : 1);
        }
        const polvereGeo = new THREE.BufferGeometry(); polvereGeo.setAttribute('position', new THREE.BufferAttribute(polvere, 3));
        polvereGeo.setAttribute('aRaggio', new THREE.BufferAttribute(pRaggio, 1)); polvereGeo.setAttribute('aVel', new THREE.BufferAttribute(pVel, 1));
        polvereGeo.setAttribute('aFascia', new THREE.BufferAttribute(pFascia, 1));
        const polvereMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
          uniforms: { uTime: { value: 0 }, uFlusso: { value: 0 }, uPixel: { value: rapportoPixel }, uColore: { value: new THREE.Color(0xffd9a0) } },
          vertexShader: `attribute float aRaggio; attribute float aVel; attribute float aFascia; uniform float uTime; uniform float uFlusso; uniform float uPixel;
            varying float vAlpha;
            mat3 rx(float a) { float c = cos(a), s = sin(a); return mat3(1.0, 0.0, 0.0, 0.0, c, s, 0.0, -s, c); }
            mat3 rz(float a) { float c = cos(a), s = sin(a); return mat3(c, s, 0.0, -s, c, 0.0, 0.0, 0.0, 1.0); }
            void main() {
              float ang = position.x + uTime * aVel * (0.6 + uFlusso * 2.4);
              vec3 p = vec3(cos(ang) * aRaggio, sin(ang) * aRaggio * 0.36, position.y);
              p = rz(aFascia * 1.05 - 0.5) * rx(1.12 + aFascia * 0.22) * p;
              vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
              float vicino = clamp(1.0 + mv.z / 9.0, 0.3, 1.0);
              gl_PointSize = (1.6 + position.z * 2.4) * uPixel * (0.8 + vicino);
              vAlpha = (0.42 + 0.5 * uFlusso) * (0.4 + 0.6 * position.z) * vicino; }`,
          fragmentShader: `uniform vec3 uColore; varying float vAlpha; void main() { float d = distance(gl_PointCoord, vec2(0.5));
            gl_FragColor = vec4(uColore, vAlpha * (1.0 - smoothstep(0.05, 0.5, d))); }`,
        });
        root.add(new THREE.Points(polvereGeo, polvereMat));

        // Anello di vetro dietro il cervello: bordo con aberrazione cromatica e riflesso che gira piano (rifrazione finta, nessuna immagine).
        const lenteMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
          uniforms: { uTime: { value: 0 }, uForza: { value: 0.7 } },
          vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
          fragmentShader: `varying vec2 vUv; uniform float uTime; uniform float uForza;
            float bordo(float r, float c, float w) { return exp(-pow((r - c) / w, 2.0)); }
            void main() { vec2 p = vUv * 2.0 - 1.0; float r = length(p); float a = atan(p.y, p.x);
              float riflesso = pow(max(0.0, cos(a - uTime * 0.12)), 10.0) + 0.5 * pow(max(0.0, cos(a + 2.4 - uTime * 0.07)), 18.0);
              vec3 c = vec3(bordo(r, 0.905, 0.012), bordo(r, 0.9, 0.012), bordo(r, 0.895, 0.012)) * (0.3 + 1.0 * riflesso);
              c += vec3(bordo(r, 0.86, 0.05)) * 0.05;
              c += vec3(1.0, 0.88, 0.7) * bordo(r, 0.62, 0.32) * 0.025;
              gl_FragColor = vec4(c, (c.r + c.g + c.b) / 3.0 * uForza); }`,
        });
        const lente = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 4.5), lenteMat);
        lente.position.z = -0.9; root.add(lente);

        // Pavimento a griglia prospettica sotto il cervello: sottile, si perde nel buio e scorre piano verso chi guarda.
        const grigliaMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
          uniforms: { uTime: { value: 0 }, uColore: { value: new THREE.Color(0x22f0ff) } },
          vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
          fragmentShader: `varying vec2 vUv; uniform float uTime; uniform vec3 uColore;
            float linea(float x, float w) { float d = abs(fract(x) - 0.5); return 1.0 - smoothstep(0.5 - w, 0.5, d); }
            void main() { vec2 g = vec2(vUv.x * 28.0, vUv.y * 18.0 + uTime * 0.35);
              float l = max(linea(g.x, 0.035), linea(g.y, 0.05));
              float sfuma = smoothstep(0.0, 0.55, vUv.y) * (1.0 - smoothstep(0.75, 1.0, vUv.y)) * (1.0 - smoothstep(0.25, 0.5, abs(vUv.x - 0.5)));
              gl_FragColor = vec4(uColore, l * sfuma * 0.16); }`,
        });
        const pavimento = new THREE.Mesh(new THREE.PlaneGeometry(16, 10), grigliaMat);
        pavimento.rotation.x = -Math.PI / 2.15; pavimento.position.set(0, -2.3, -2); scene.add(pavimento);

        // Onde di luce: partono dal cervello quando arriva un evento reale (task iniziato/completato) o cambia lo stato.
        const onde = Array.from({ length: 3 }, () => {
          const m = new THREE.MeshBasicMaterial({ color: 0x9fe8f5, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
          const o = new THREE.Mesh(new THREE.RingGeometry(0.98, 1, 96), m); o.visible = false; root.add(o);
          return { o, m, partenza: -1 };
        });
        let prossimaOnda = 0; let eventoVisto = ultimoEventoRef.current;
        // scarica sulla rete: ogni evento vero accende i neuroni con un'onda che parte da un punto a caso (come l'accensione)
        const scarica = { t0: -1e9, o: new THREE.Vector3(0, 0, 1), c: new THREE.Color() };
        const lanciaOnda = (now: number, colore: number) => { scarica.t0 = now; scarica.o.randomDirection(); scarica.c.setHex(colore); const w = onde[prossimaOnda]; prossimaOnda = (prossimaOnda + 1) % onde.length; w.partenza = now; w.m.color.setHex(colore); };

        let larghezza = 0; let altezza = 0; let grandezzaNucleo = 1;
        const size = () => {
          if (!host.current || !renderer) return;
          const w = host.current.clientWidth || window.innerWidth;
          const h = host.current.clientHeight || window.innerHeight;
          larghezza = w; altezza = h;
          renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
          const scalaRoot = w < 600 ? 0.64 : w < 1100 ? 0.88 : w < 1400 ? 1.08 : 1.32; // pianeti e navicelle
          root.scale.setScalar(scalaRoot);
          // il nucleo (raggio medio 0.905, camera a 7.2) grande quanto la sfera alla fine dell'entrata
          grandezzaNucleo = scalaPerRaggioPx(raggioEntrataPx(innerWidth, innerHeight), h, 0.905, 7.2) / scalaRoot;
          allineaPC();
        };
        size();
        const observer = new ResizeObserver(() => { size(); ridisegna.current(); }); observer.observe(host.current);
        const rootEl = host.current.closest('.atlas-sfondo');
        rootEl?.setAttribute('data-three-ready', 'true');
        onReady?.();
        let start = 0; let prossimoFrame = 0; let count = 0; let fpsStart = 0; let msLenti = 0;
        let contestoPerso = false; let animando = false;
        let ultimoStato = ''; let cambiatoStato = 0;
        let yaw = 0; let pitch = 0; let zoom = 7.2;
        let drag: { x: number; y: number } | null = null;
        let pointerX = 0; let pointerY = 0;
        const free = (target: EventTarget | null) => !(target instanceof Element) || !target.closest('button,a,input,select,textarea,[role="dialog"],.dock,.rail,.header,.palette');
        const down = (event: PointerEvent) => { if (event.button === 0 && free(event.target)) { drag = { x: event.clientX, y: event.clientY }; clicDa = { ...drag }; } };
        const move = (event: PointerEvent) => {
          pointerX = (event.clientX / Math.max(1, innerWidth) - 0.5) * 2;
          pointerY = (event.clientY / Math.max(1, innerHeight) - 0.5) * 2;
          if (!drag) { suggerisci(event); return; }
          if (!free(event.target)) { drag = null; return; }
          yaw += (event.clientX - drag.x) * 0.006; pitch = Math.max(-0.75, Math.min(0.75, pitch + (event.clientY - drag.y) * 0.004));
          drag = { x: event.clientX, y: event.clientY };
          if (!animando) ridisegna.current();
        };
        let ultimoTip = 0;
        const suggerisci = (event: PointerEvent) => {
          const el = tip.current; if (!el || !host.current || event.pointerType === 'touch') return;
          const ora = performance.now(); if (ora - ultimoTip < 80) return; ultimoTip = ora;
          const r = host.current.getBoundingClientRect();
          let testo: string | null = null;
          if (!pannelloRef.current && free(event.target)) {
            mouse.set(((event.clientX - r.left) / r.width) * 2 - 1, -((event.clientY - r.top) / r.height) * 2 + 1);
            raggio.setFromCamera(mouse, camera);
            const colpo = raggio.intersectObjects(orbite3d.cliccabili(), false)[0];
            if (colpo) testo = testoSuggerimento(colpo.object.userData, orbite);
          }
          el.hidden = !testo; host.current.style.cursor = testo ? 'pointer' : '';
          if (testo) { el.textContent = testo; el.style.transform = `translate(${event.clientX + 14}px, ${event.clientY + 14}px)`; }
        };
        const up = (event: PointerEvent) => {
          drag = null;
          // clic (senza trascinare) su un pianeta o una navicella: la telecamera ci vola sopra; Esc per tornare
          if (clicDa && Math.hypot(event.clientX - clicDa.x, event.clientY - clicDa.y) < 5 && host.current) {
            const r = host.current.getBoundingClientRect();
            mouse.set(((event.clientX - r.left) / r.width) * 2 - 1, -((event.clientY - r.top) / r.height) * 2 + 1);
            raggio.setFromCamera(mouse, camera);
            const colpo = raggio.intersectObjects(orbite3d.cliccabili(), false)[0];
            if (colpo) {
              colpo.object.getWorldPosition(fuoco); zoom = 4.6; if (!animando) ridisegna.current();
              const u = colpo.object.userData as { tipo?: string; id?: Pianeta; agentId?: string };
              setSchedaRef.current(u.tipo === 'pianeta' ? { pianeta: u.id, navi: orbite.navicelle.filter((n) => n.verso === u.id) }
                : { navi: orbite.navicelle.filter((n) => n.agentId === u.agentId) });
            }
          }
          clicDa = null;
        };
        const wheel = (event: WheelEvent) => {
          if (!free(event.target)) return;
          zoom = Math.max(4.8, Math.min(10, zoom * Math.exp(event.deltaY * 0.001)));
          if (!animando) ridisegna.current();
        };
        const key = (event: KeyboardEvent) => {
          if (event.key === 'Escape') { yaw = 0; pitch = 0; zoom = 7.2; fuoco.set(0, 0, 0); setSchedaRef.current(null); if (!animando) ridisegna.current(); }
        };
        window.addEventListener('pointerdown', down); window.addEventListener('pointermove', move);
        window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
        window.addEventListener('wheel', wheel, { passive: true }); window.addEventListener('keydown', key);

        const render = (now: number, t: number, ridotto: boolean) => {
          if (contestoPerso) return;
          const statoAttuale = statoRef.current;
          if (statoAttuale !== ultimoStato) { ultimoStato = statoAttuale; cambiatoStato = now; }
          const color = PALETTE[statoAttuale];
          coloreStato.setHex(color);
          shellPoints.material.opacity = statoAttuale === 'offline' ? 0.24 : 0.62;
          halo.visible = statoAttuale === 'approval' || statoAttuale === 'error';
          haloMaterial.color.setHex(color); haloMaterial.opacity = statoAttuale === 'error' ? 0.05 : 0.035;
          halo.scale.setScalar(1 + (statoAttuale === 'approval' ? Math.sin(t * 0.8) * 0.018 : 0));
          const busy = statoAttuale === 'thinking' || statoAttuale === 'working' || statoAttuale === 'listening' || statoAttuale === 'speaking';
          const pulse = !ridotto && statoAttuale === 'completed' ? 0.055 * Math.max(0, 1 - (now - cambiatoStato) / 950) : 0;
          // apertura/chiusura: quando pensa il nucleo si apre e gira più veloce, quando finisce si richiude con un lampo
          const dt = Math.min(0.1, Math.max(0, t - tPrima)); tPrima = t;
          apertura += ((busy ? 1 : 0) - apertura) * (ridotto ? 1 : 0.05);
          giro += dt * (0.05 + apertura * 0.55);
          const chiusura = !ridotto && statoAttuale === 'completed' ? Math.max(0, 1 - (now - cambiatoStato) / 900) : 0;
          const breath = 1 + Math.sin(t * (busy ? 1.8 : 0.55)) * (busy ? 0.045 : 0.03) + pulse + apertura * 0.09 - chiusura * 0.06;
          neural.scale.setScalar(breath * grandezzaNucleo);
          fresnelMat.uniforms.uTime.value = ridotto ? 0 : t;
          fresnelMat.uniforms.uForza.value = statoAttuale === 'offline' ? 0.05 : 0.1 + apertura * 0.35 + chiusura * 0.9;
          fresnelMat.uniforms.uColore.value.setHex(statoAttuale === 'approval' ? 0xff2bd6 : busy ? 0xff5fc8 : 0x22f0ff);
          // onde di attività che attraversano la corteccia (direzione che ruota) + lampo dopo un evento degli agenti
          const lampo = ridotto ? 0 : Math.max(0, 1 - (Date.now() - ultimoEventoRef.current) / 4000);
          zoneRef.current.forEach((attiva, k) => {
            attivitaZona[k] += (Number(attiva) - attivitaZona[k]) * (ridotto ? 1 : 0.06);
          });
          impulsi.uniforms.uAttZona.value.set(attivitaZona[0], attivitaZona[1], attivitaZona[2]);
          const ampiezza = statoAttuale === 'offline' ? 0 : (busy ? 1.1 : 0.5) + lampo * 1.6;
          const velocita = busy ? 3.2 : 1.2; const dx = Math.cos(t * 0.35); const dz = Math.sin(t * 0.35);
          const fronte = (now - scarica.t0) / 1000 * 1.4; const scaricaViva = !ridotto && fronte < Math.PI + 0.6;
          impulsi.uniforms.uScF.value = scaricaViva ? fronte : 99; impulsi.uniforms.uScO.value.copy(scarica.o); impulsi.uniforms.uScC.value.copy(scarica.c);
          for (let offset = 0; offset < puntiVisibili; offset++) {
            const i = indiciPunti[offset];
            if (scaricaViva && i < N) { // il fronte corre sulla superficie: il neurone si accende del colore dell'evento e poi torna
              const px = shellPositions[i * 3], py = shellPositions[i * 3 + 1], pz = shellPositions[i * 3 + 2];
              const d = Math.acos(Math.max(-1, Math.min(1, (px * scarica.o.x + py * scarica.o.y + pz * scarica.o.z) / Math.hypot(px, py, pz))));
              const e = Math.exp(-(((d - fronte) * 6) ** 2));
              if (e > 0.02) { const v = luciBase[i * 3] * (0.6 + 2.2 * e); luci[i * 3] = v * scarica.c.r; luci[i * 3 + 1] = v * scarica.c.g; luci[i * 3 + 2] = v * scarica.c.b; continue; }
            }
            const fase = shellPositions[i * 3] * dx + shellPositions[i * 3 + 1] * 0.45 + shellPositions[i * 3 + 2] * dz;
            const onda = Math.max(0, Math.sin(fase * 5 - t * velocita)) ** 4;
            const v = luciBase[i * 3] * (0.55 + ampiezza * onda); const k = zona[i] - 1; const a = k >= 0 ? attivitaZona[k] : 0;
            if (a > 0.01) { // la zona della stanza al lavoro si colora e pulsa
              const c = coloriZona[k]; const m = a * (0.85 + 0.15 * Math.sin(t * 3 + k)); const g = 1.9 + 0.5 * Math.sin(t * 3 + k); // tinta piena che pulsa
              luci[i * 3] = v * (1 - m + m * c.r * g); luci[i * 3 + 1] = v * (1 - m + m * c.g * g); luci[i * 3 + 2] = v * (1 - m + m * c.b * g);
            } else { luci[i * 3] = v * coloreStato.r; luci[i * 3 + 1] = v * coloreStato.g; luci[i * 3 + 2] = v * coloreStato.b; }
          }
          shell.attributes.color.needsUpdate = true;
          impulsi.uniforms.uTime.value = t; impulsi.uniforms.uColore.value.setHex(color);
          impulsi.uniforms.uAttivita.value += ((statoAttuale === 'offline' ? 0 : busy ? 1 : 0.3) - impulsi.uniforms.uAttivita.value) * 0.05;
          neural.rotation.y = Math.sin(t / 13) * 0.32 + giro;
          neural.rotation.x = pitch + Math.sin(t / 13) * 0.06;
          neural.rotation.z = yaw + Math.sin(t / 17) * 0.025;
          rings.forEach((ring, i) => {
            ring.rotation.z = t * (i === 1 ? -0.022 : 0.016);
            ring.scale.setScalar(statoAttuale === 'listening' ? 1 + Math.sin(t * 4 + i) * 0.025 : 1);
          });
          machineGroup.rotation.y = Math.sin(t / 19) * 0.025;
          strati.forEach(({ p, m, parallasse }, i) => {
            m.uniforms.uTime.value = t; p.rotation.z = t * (i + 1) * 0.0022;
            p.position.x += (-pointerX * parallasse - p.position.x) * (ridotto ? 1 : 0.04);
            p.position.y += (pointerY * parallasse - p.position.y) * (ridotto ? 1 : 0.04);
          });
          const alLavoro = datiRef.current.machineData.reduce((n, m) => n + m.agenti.filter((a) => statoAgenteVisuale(a) === 'working').length, 0);
          const flusso = Math.min(1, alLavoro / 3 + (busy ? 0.25 : 0));
          polvereMat.uniforms.uFlusso.value += (flusso - polvereMat.uniforms.uFlusso.value) * (ridotto ? 1 : 0.03);
          polvereMat.uniforms.uTime.value = ridotto ? 0 : t;
          polvereMat.uniforms.uColore.value.setHex(statoAttuale === 'approval' ? 0xffd9a0 : busy ? 0xbfefff : 0xffe2b8);
          lenteMat.uniforms.uTime.value = ridotto ? 2 : t; lenteMat.uniforms.uForza.value = statoAttuale === 'offline' ? 0.25 : 0.55 + flusso * 0.35;
          lente.lookAt(camera.position);
          grigliaMat.uniforms.uTime.value = ridotto ? 0 : t;
          grigliaMat.uniforms.uColore.value.setHex(statoAttuale === 'approval' ? 0xff2bd6 : 0x22f0ff);
          if (ultimoEventoRef.current > eventoVisto) { eventoVisto = ultimoEventoRef.current; if (!ridotto) lanciaOnda(now, coloreEventoRef.current); }
          if (now === cambiatoStato && !ridotto && (statoAttuale === 'completed' || statoAttuale === 'approval')) lanciaOnda(now, statoAttuale === 'approval' ? 0xffd9a0 : 0x9ff5c8);
          for (const w of onde) {
            const u = (now - w.partenza) / 2200; w.o.visible = w.partenza >= 0 && u >= 0 && u < 1;
            if (!w.o.visible) continue;
            w.o.scale.setScalar((0.9 + u * 2.6) * grandezzaNucleo); w.m.opacity = 0.5 * (1 - u) ** 2; w.o.lookAt(camera.position);
          }
          for (const c of cadenti) {
            if (ridotto) { c.m.opacity = 0; continue; }
            if (c.partenza < 0 && t > prossimaCadente) {
              c.partenza = t; prossimaCadente = t + 5 + random() * 9;
              c.da.set((random() - 0.2) * 12, 2.5 + random() * 3, -6); c.dir.set(-1 - random(), -0.45 - random() * 0.3, 0).normalize();
            }
            const u = c.partenza < 0 ? 1 : (t - c.partenza) / 1.1;
            if (u >= 1) { c.partenza = -1; c.m.opacity = 0; continue; }
            const testa = c.da.clone().addScaledVector(c.dir, u * 9); const coda = testa.clone().addScaledVector(c.dir, -1.6);
            const attr = c.g.attributes.position; attr.setXYZ(0, testa.x, testa.y, testa.z); attr.setXYZ(1, coda.x, coda.y, coda.z); attr.needsUpdate = true;
            c.m.opacity = Math.sin(u * Math.PI) * 0.8;
          }
          const shiftX = pannelloRef.current ? 0.52 : 0;
          // telefono: nucleo un po' più in basso (6% dell'altezza), sotto i comandi in alto
          const shiftY = innerWidth < 600 ? (pannelloRef.current ? -0.82 : 0.33) : 0;
          camera.position.x += (shiftX + fuoco.x * 0.85 + pointerX * 0.036 - camera.position.x) * (ridotto ? 1 : 0.025);
          camera.position.y += (shiftY + fuoco.y * 0.85 - pointerY * 0.036 - camera.position.y) * (ridotto ? 1 : 0.025);
          camera.position.z += (zoom - camera.position.z) * (ridotto ? 1 : 0.08);
          camera.updateMatrixWorld();
          neural.updateWorldMatrix(true, false);
          ancoreZona.forEach((ancora, i) => {
            const bottone = bottoniZone.current[i];
            if (!bottone || pannelloRef.current) return;
            posizione.copy(ancora).applyMatrix4(neural.matrixWorld).project(camera);
            if (Math.abs(posizione.x) >= 0.89 || Math.abs(posizione.y) >= 0.8) {
              bottone.style.visibility = 'hidden';
              return;
            }
            bottone.style.visibility = 'visible';
            const x = (1 + posizione.x) * larghezza / 2;
            const y = (1 - posizione.y) * altezza / 2;
            bottone.style.transform = 'translate3d(' + x + 'px, ' + y + 'px, 0) translate(-50%, -50%)';
          });

          aggiornaPC(now, ridotto); posizionaSatelliti(dt, ridotto);
          machineGroup.updateMatrixWorld();
          for (const { mesh, pc, zona, partenza } of segnali) {
            const u = (now - partenza) / DURATA_IMPULSO;
            mesh.visible = !ridotto && u >= 0 && u < 1;
            if (!mesh.visible) continue;
            const inizio = machineGroup.localToWorld(posizione.copy(machinePositions[pc]));
            const fine = arrivo.copy(ancoreZona[zona]).applyMatrix4(neural.matrixWorld);
            const controllo = { x: inizio.x * 0.45, y: inizio.y * 0.45 + 0.24, z: 0.9 };
            const punto = puntoPercorso3D({ inizio, controllo, fine }, u);
            mesh.position.set(punto.x, punto.y, punto.z);
            mesh.material.opacity = Math.min(1, u * 10, (1 - u) * 7);
          }
          if (now - orbiteCalcolate > 1000) { // la scena delle orbite si ricalcola una volta al secondo, non a ogni frame
            const d = datiRef.current; orbite = scenaOrbite({ agents: d.agenti, logs: d.logs, events: d.eventi, users: d.utenti, tasks: d.task }); orbiteCalcolate = now;
            const vivi = new Set(orbite.pianeti.filter((p) => !p.morente).map((p) => p.id));
            if (viviPrima) { // il primo calcolo non suona: i pianeti già vivi all'apertura non sono "nati" adesso
              if ([...vivi].some((p) => !viviPrima!.has(p))) suona('pianeta');
              else if ([...viviPrima].some((p) => !vivi.has(p))) suona('lampo');
            }
            viviPrima = vivi;
          }
          orbite3d.anima(now, t, ridotto, orbite.pianeti, orbite.navicelle);
          renderer?.render(scene, camera);
        };
        const draw = (now: number) => {
          frame = requestAnimationFrame(draw);
          if (now + 1 < prossimoFrame) return;
          prossimoFrame = Math.max(prossimoFrame + (innerWidth < 600 ? 1000 / 30 : INTERVALLO_FRAME), now + 1);
          start ||= now; fpsStart ||= now;
          render(now, (now - start) / 1000, false);
          const durata = now - fpsStart;
          if (durata < 1000) { count++; return; }
          const fps = count * 1000 / durata;
          rootEl?.setAttribute('data-atlas-fps', String(Math.round(fps)));
          msLenti = fps < 24 ? msLenti + durata : 0;
          if (msLenti >= 2000 && livelloQualita < 2) {
            livelloQualita++;
            msLenti = 0;
            const divisore = livelloQualita === 1 ? 2 : 4;
            puntiVisibili = Math.ceil(TOT / divisore);
            const sinapsiVisibili = Math.ceil(lungo.length / (2 * divisore));
            shell.setDrawRange(0, puntiVisibili);
            filamentGeometry.setDrawRange(0, sinapsiVisibili * 2);
            starGeometry.setDrawRange(0, 280);
            renderer?.setPixelRatio(Math.max(1, rapportoPixel * (livelloQualita === 1 ? 0.75 : 0.6))); // mai sotto 1: sgranato si vede
            rootEl?.setAttribute('data-atlas-polvere', '280');
            rootEl?.setAttribute('data-atlas-punti', String(puntiVisibili));
            rootEl?.setAttribute('data-atlas-sinapsi', String(sinapsiVisibili));
          }
          count = 1; fpsStart = now;
        };
        const drawStill = () => {
          if (!animando && !document.hidden) render(performance.now(), 0, true);
        };
        ridisegna.current = drawStill;
        let inVista = true;
        const visibility = () => {
          // proposta 11: ferma anche quando un pannello copre più del 60% o la scena è fuori dallo schermo
          const coperto = pannelloRef.current && (document.querySelector('.drawer')?.getBoundingClientRect().width ?? 0) > innerWidth * 0.6;
          const vai = !contestoPerso && !document.hidden && !ridottoRef.current && !stazioneRef.current && !coperto && inVista;
          if (vai && !animando) {
            animando = true; prossimoFrame = 0; fpsStart = 0; count = 0; msLenti = 0;
            frame = requestAnimationFrame(draw);
          } else if (!vai) {
            animando = false; cancelAnimationFrame(frame);
            rootEl?.setAttribute('data-atlas-fps', '0');
            drawStill();
          }
        };
        const contextLost = (event: Event) => { event.preventDefault(); contestoPerso = true; visibility(); fallback(); };
        renderer.domElement.addEventListener('webglcontextlost', contextLost);
        aggiornaMoto.current = visibility;
        zoomaPC.current = (i) => { // zoom sul pianeta cliccato (o ritorno alla vista intera)
          if (i === null) { fuoco.set(0, 0, 0); zoom = 7.2; } else { fuoco.copy(machinePositions[i]); zoom = 4.6; }
          if (!animando) ridisegna.current();
        };
        const vista = new IntersectionObserver(([e]) => { inVista = e.isIntersecting; visibility(); });
        vista.observe(host.current);
        document.addEventListener('visibilitychange', visibility);
        visibility();
        stop = () => {
          cancelAnimationFrame(frame); observer.disconnect(); vista.disconnect(); document.removeEventListener('visibilitychange', visibility); orbite3d.chiudi();
          renderer?.domElement.removeEventListener('webglcontextlost', contextLost); window.removeEventListener('pointerdown', down);
          window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up);
          window.removeEventListener('pointercancel', up); window.removeEventListener('wheel', wheel); window.removeEventListener('keydown', key);
          scene.traverse((object) => {
            if (object instanceof THREE.Mesh || object instanceof THREE.Points || object instanceof THREE.Line) {
              object.geometry.dispose();
              const material = object.material;
              if (Array.isArray(material)) material.forEach((item) => item.dispose()); else material.dispose();
            }
          });
          stella.dispose(); renderer?.dispose(); renderer?.domElement.remove();
          ridisegna.current = () => {};
          aggiornaMoto.current = () => {}; zoomaPC.current = () => {};
          rootEl?.setAttribute('data-three-ready', 'false');
        };
      } catch {
        renderer?.dispose(); renderer?.domElement.remove(); fallback();
      }
    }).catch(fallback);

    return () => { chiuso = true; stop?.(); cancelAnimationFrame(frame); };
  }, [onReady, onFallback]);

  useEffect(() => { aggiornaMoto.current(); }, [ridotto]);
  // il PC della stazione aperta è sparito (revocato): chiudi, sennò la sfera resta ferma
  useEffect(() => { if (stazione && machineData[stazione.i]?.id == null) chiudiStazione(false); }, [stazione, machineData]);
  useEffect(() => { // ferma la sfera solo a zoom finito, e la riavvia alla chiusura
    const id = setTimeout(() => aggiornaMoto.current(), stazione ? 700 : 0);
    return () => clearTimeout(id);
  }, [stazione]);
  useEffect(() => { ridisegna.current(); }, [stato, pannelloAperto, machineData, eventi, stanze, onApriStanza]);
  useEffect(() => { if (pannelloAperto && tip.current) tip.current.hidden = true; }, [pannelloAperto]);
  useEffect(() => { const id = setTimeout(() => aggiornaMoto.current(), 300); return () => clearTimeout(id); }, [pannelloAperto]); // dopo l'apertura del pannello // regola delle sovrapposizioni

  return (
    <div className="three-brain" ref={host} data-stato={stato}>
      <svg className="hud-anelli" viewBox="-100 -100 200 200" aria-hidden="true" focusable="false">
        <circle className="hud-a" r="96" />
        <circle className="hud-b" r="86" />
      </svg>
      {!pannelloAperto && onApriStanza && createPortal(<div className="brain-zones" role="group" aria-label="Stanze sulla corteccia">
        {zone.map((st, i) => st && <button key={st.id} type="button" className="brain-zone"
          ref={(el) => { bottoniZone.current[i] = el; }}
          style={{ '--stanza': COLORI_ATLAS[ZONE[i]] } as CSSProperties} data-zona={st.id} data-attiva={zoneAttive[i]} aria-label={'Apri la stanza ' + st.nome}
          onClick={() => onApriStanza?.(st.id)}>
          <span className="brain-zone-punto" aria-hidden="true" />
          <span className="brain-zone-nome" aria-hidden="true">{st.nome}</span>
        </button>)}
      </div>, document.body)}
      {stazione && machineData[stazione.i]?.id != null && <StazioneSpaziale posto={machineData[stazione.i]} task={task} ridotto={ridotto} origine={stazione.origine}
        chiudi={() => chiudiStazione()} apriDettagli={() => { const id = machineData[stazione.i].id; chiudiStazione(false); onApriDispositivi?.(id); }} />}
      {createPortal(<div ref={tip} className="orbita-tip" role="tooltip" hidden />, document.body)}
      {scheda && createPortal(<SchedaOrbita scheda={scheda} chiudi={() => setScheda(null)} />, document.body)}
      {!pannelloAperto && createPortal(<div className="machine-stars" role="group" aria-label="Dispositivi collegati">
        {machineData.map((machine, i) => {
          const label = machine.id === null ? `${machine.nome}, da collegare. Registra un PC` : `${machine.nome}, ${statoMacchinaVisuale(machine)}, ${machine.agenti.length} ${machine.agenti.length === 1 ? "agente" : "agenti"}. Apri la stazione`;
          return <button key={machine.id ?? `slot-${i}`} className={`machine-star${machine.id === null ? ' is-empty' : ''}`}
            data-i={i} aria-label={label} title={machine.nomeOriginale && machine.nomeOriginale !== machine.nome ? `${label} (${machine.nomeOriginale})` : label}
            onClick={(e) => machine.id === null ? onApriDispositivi?.(null) : apriStazione(i, e.currentTarget)}>
            <span className="machine-star-point" aria-hidden="true" />
            <span className="machine-star-label"><span className="pc-iniziale" style={{ '--c': machine.colore } as CSSProperties} aria-hidden="true">{machine.iniziale}</span>
              {machine.id === null ? `${machine.nome} · da collegare` : machine.nome}</span>
            <span className="machine-star-state">{machine.id === null ? 'Nessun dispositivo' : `${statoMacchinaVisuale(machine)} · ${machine.agenti.length} ${machine.agenti.length === 1 ? "agente" : "agenti"}`}</span>
          </button>;
        })}
        {machineData.flatMap((machine, i) => machine.agenti
          .filter((agent) => ['working', 'approval', 'error'].includes(statoAgenteVisuale(agent)))
          .map((agent, j) => {
            const stato = statoAgenteVisuale(agent);
            const label = `${agent.nome}, ${stato === 'working' ? 'al lavoro' : stato === 'error' ? 'in errore' : 'in attesa di approvazione'}`;
            return <button key={agent.id} className={`agent-star${stato === 'approval' ? ' is-waiting' : stato === 'error' ? ' is-error' : ''}`}
              data-i={i} style={{ '--dx': `${(j - 1) * 14}px` } as CSSProperties} aria-label={label} title={label}
              onClick={() => onApriAgente?.(agent.id)}>
              <span className="agent-star-point" aria-hidden="true" /><span className="agent-star-name">{agent.nome}</span>
            </button>;
          }))}
      </div>, document.body)}
    </div>
  );
}

const MOTORE_NOME = { 'claude-code': 'Claude', codex: 'Codex', ollama: 'IA locale' } as const;
const apribile = (s?: string) => !!s && /^https?:\/\//i.test(s); // solo indirizzi web veri, niente javascript: o file:

/** Dopo lo zoom: chi è l'agente (colore del PC), su quale pianeta, cosa guarda, e "Apri pagina" per vederla anche tu. */
function SchedaOrbita({ scheda, chiudi }: { scheda: { navi: Navicella[]; pianeta?: Pianeta }; chiudi: () => void }) {
  return (
    <section className="scheda-orbita" role="dialog" aria-label="Cosa sta facendo l'agente">
      <div className="row between"><b>{scheda.pianeta ? `Pianeta ${PIANETI[scheda.pianeta].nome}` : 'Agente'}</b>
        <button type="button" className="btn ghost sm" onClick={chiudi} aria-label="Chiudi (Esc)">Chiudi</button></div>
      {scheda.navi.length === 0 ? <p className="dim">Nessun agente qui in questo momento.</p> : scheda.navi.map((n) => (
        <div key={n.agentId} className="scheda-agente">
          <span className="scheda-pallino" style={{ background: n.colore, boxShadow: `0 0 0 3px ${n.colorePC}` }} aria-hidden />
          <div style={{ minWidth: 0 }}>
            <div><b>{MOTORE_NOME[n.motore]} di {n.persona}</b>{n.verso && <span className="dim"> · sul pianeta {PIANETI[n.verso].nome}</span>}</div>
            {n.task && <div className="dim">Lavoro: {n.task}</div>}
            {n.dettaglio && <div className="scheda-guarda" title={n.dettaglio}>Sta guardando: {n.dettaglio}</div>}
            {apribile(n.dettaglio) && <a className="btn sm" href={n.dettaglio} target="_blank" rel="noopener noreferrer">Apri pagina</a>}
          </div>
        </div>))}
    </section>
  );
}
