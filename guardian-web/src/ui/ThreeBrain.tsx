import { useEffect, useMemo, useRef } from 'react';
import type { MeshBasicMaterial, Points, PointsMaterial } from 'three';
import type { StatoNucleo } from '../logic/guardian';
import { macchinePerScena, puntoPercorso3D, statoAgenteVisuale, statoMacchinaVisuale, type PercorsoSpazio } from '../logic/spazio';
import type { ActivityEvent, Agent, Device, Stanza } from '../types';
import { COLORI_ATLAS } from '../logic/atlas';

const ZONE = ['sviluppo', 'vendite', 'amministrazione'] as const; // frontale, temporale sinistro, temporale destro

const PALETTE: Record<StatoNucleo, number> = {
  offline: 0x8a93a6, error: 0xffb4a8, listening: 0xdceBff, speaking: 0xdceBff,
  thinking: 0xf2f6ff, approval: 0xffd9a0, working: 0xf2f6ff, completed: 0xf2f6ff, idle: 0xf2f6ff,
};

/** Cervello Three.js caricato solo quando Atlas è già visibile; il Canvas 2D resta il fallback. */
export function ThreeBrain({ stato, ridotto = false, dispositivi = [], agenti = [], eventi = [], stanze = [], pannelloAperto = false,
  onReady, onFallback, onApriDispositivi, onApriAgente }: {
  stato: StatoNucleo; ridotto?: boolean; dispositivi?: Device[]; agenti?: Agent[]; eventi?: ActivityEvent[]; stanze?: Stanza[]; pannelloAperto?: boolean;
  onReady?: () => void; onFallback?: () => void; onApriDispositivi?: (id: number | null) => void; onApriAgente?: (id: string) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const statoRef = useRef(stato); statoRef.current = stato;
  const ridottoRef = useRef(ridotto); ridottoRef.current = ridotto;
  const pannelloRef = useRef(pannelloAperto); pannelloRef.current = pannelloAperto;
  const materialiStato = useRef<(MeshBasicMaterial | PointsMaterial)[]>([]);
  const ridisegna = useRef<() => void>(() => {});
  const haloRef = useRef<MeshBasicMaterial | null>(null);
  const machineData = useMemo(() => macchinePerScena(dispositivi, agenti), [dispositivi, agenti]);
  // eventi e zone si leggono dai ref a ogni frame: un evento nuovo NON ricostruisce la scena (10k punti + sinapsi)
  const eventiRef = useRef(eventi); eventiRef.current = eventi;
  const ultimoEventoRef = useRef(0);
  ultimoEventoRef.current = eventi.reduce((m, e) => Math.max(m, Date.parse(e.timestamp) || 0), 0);
  const zoneRef = useRef<number[]>([0, 0, 0]);
  zoneRef.current = ZONE.map((id) => { const resp = stanze.find((st) => st.id === id)?.responsabile;
    return agenti.filter((a) => a.user_id === resp && statoAgenteVisuale(a) === 'working').length; });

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
        renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio || 1));
        renderer.setClearColor(0x000000, 0);
        renderer.domElement.setAttribute('aria-hidden', 'true');
        host.current.appendChild(renderer.domElement);

        const root = new THREE.Group(); scene.add(root);
        const neural = new THREE.Group(); root.add(neural);
        const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.17, 3), new THREE.MeshBasicMaterial({
          color: 0xf2f6ff, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending,
        }));
        materialiStato.current = []; // il nucleo resta bianco stella: lo stato si legge da guscio e alone
        neural.add(core);
        const haloMaterial = new THREE.MeshBasicMaterial({ color: 0xffd9a0, transparent: true, opacity: 0.08,
          side: THREE.BackSide, blending: THREE.AdditiveBlending, depthWrite: false });
        const halo = new THREE.Mesh(new THREE.SphereGeometry(0.96, 36, 28), haloMaterial);
        halo.visible = false; neural.add(halo); haloRef.current = haloMaterial;
        const inner = new THREE.Mesh(new THREE.SphereGeometry(0.075, 24, 16), new THREE.MeshBasicMaterial({
          color: 0xffffff, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending,
        }));
        neural.add(inner);

        // cervello anatomico a punti: emisferi con circonvoluzioni, scissura, lobi temporali, cervelletto, tronco e neuroni interni
        const piccolo = innerWidth < 600;
        const N = piccolo ? 3200 : 7600; const NC = piccolo ? 520 : 1100; const NI = piccolo ? 500 : 1300; const NT = piccolo ? 120 : 260;
        const TOT = N + NC + NI + NT;
        const shellPositions = new Float32Array(TOT * 3); const luci = new Float32Array(TOT * 3);
        let seme = 7; const rnd = () => { seme = (seme * 16807) % 2147483647; return seme / 2147483647; };
        const cresta = (v: number) => 1 - Math.abs(Math.sin(v)); // pieghe nette come i giri cerebrali
        for (let i = 0; i < N; i++) {
          const y = 1 - (2 * (i + 0.5)) / N; const r = Math.sqrt(1 - y * y); const t = i * 2.399963;
          let x = Math.cos(t) * r; const z = Math.sin(t) * r;
          const giri = 0.055 * cresta(x * 7.5 + Math.sin(z * 3.1) * 1.6 + y * 2.2) + 0.035 * cresta(z * 11 - y * 6.5 + Math.cos(x * 4) * 1.2)
            + 0.02 * cresta((x + y + z) * 17) + 0.025 * rnd();
          let raggio = 0.84 + giri;
          if (Math.abs(x) < 0.14 && y > -0.25) raggio -= 0.09 * (1 - Math.abs(x) / 0.14); // scissura longitudinale
          const temporale = y < 0.05 && Math.abs(x) > 0.45 ? 0.1 * (0.05 - y) * Math.abs(x) : 0; // lobi temporali più bassi e larghi
          x += Math.sign(x || 1) * 0.06;
          shellPositions.set([x * 1.16 * raggio * (1 + temporale), y * 0.84 * raggio - 0.02 - temporale * 0.4, z * 1.06 * raggio + (y > 0.2 ? 0.04 : 0)], i * 3);
          const l = 0.35 + 0.65 * giri / 0.135; luci.set([l, l, l], i * 3); // le creste dei giri brillano di più
        }
        for (let k = 0; k < NC; k++) { // cervelletto: dietro e sotto, a lamelle orizzontali fitte
          const i = N + k; const u = rnd() * Math.PI * 2; const v = Math.acos(2 * rnd() - 1);
          const lam = 0.9 + 0.1 * cresta(Math.cos(v) * 26);
          shellPositions.set([Math.sin(v) * Math.cos(u) * 0.52 * lam, Math.cos(v) * 0.24 * lam - 0.66, Math.sin(v) * Math.sin(u) * 0.34 * lam - 0.62], i * 3);
          const l = 0.3 + 0.5 * lam ** 8; luci.set([l, l, l], i * 3);
        }
        for (let k = 0; k < NI; k++) { // neuroni interni, deboli: danno profondità quando ruota
          const i = N + NC + k; const u = rnd() * Math.PI * 2; const v = Math.acos(2 * rnd() - 1); const d = Math.cbrt(rnd()) * 0.72;
          shellPositions.set([Math.sin(v) * Math.cos(u) * d * 1.1, Math.cos(v) * d * 0.78, Math.sin(v) * Math.sin(u) * d], i * 3);
          const l = 0.12 + 0.25 * rnd(); luci.set([l, l, l], i * 3);
        }
        for (let k = 0; k < NT; k++) { // tronco encefalico
          const i = N + NC + NI + k; const h = rnd(); const a = rnd() * Math.PI * 2; const rr = 0.13 - h * 0.04;
          shellPositions.set([Math.cos(a) * rr, -0.45 - h * 0.62, Math.sin(a) * rr - 0.3 - h * 0.08], i * 3);
          const l = 0.25 + 0.3 * rnd(); luci.set([l, l, l], i * 3);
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
        const shell = new THREE.BufferGeometry();
        shell.setAttribute('position', new THREE.BufferAttribute(shellPositions, 3));
        shell.setAttribute('color', new THREE.BufferAttribute(luci, 3));
        const tela = document.createElement('canvas'); tela.width = tela.height = 32; const tc = tela.getContext('2d')!;
        const gr = tc.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, '#fff'); gr.addColorStop(0.35, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
        tc.fillStyle = gr; tc.fillRect(0, 0, 32, 32);
        const stella = new THREE.CanvasTexture(tela);
        const shellPoints = new THREE.Points(shell, new THREE.PointsMaterial({ color: 0xdceBff, size: piccolo ? 0.04 : 0.032, map: stella, vertexColors: true, transparent: true,
          opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true }));
        // materiale bianco: il colore dello stato va nei punti, così le zone delle stanze tengono il loro colore
        (shellPoints.material as PointsMaterial).color.setHex(0xffffff);
        const coloreStato = new THREE.Color();
        neural.add(shellPoints);

        // sinapsi: ogni punto di un campione si collega ai 3 vicini più prossimi (griglia spaziale: niente confronti tutti-con-tutti)
        const M = piccolo ? 900 : 2200; const passo = 0.16; const griglia = new Map<string, number[]>();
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
        filamentGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(sinapsi), 3));
        filamentGeometry.setAttribute('aT', new THREE.BufferAttribute(new Float32Array(lungo), 1));
        filamentGeometry.setAttribute('aSeme', new THREE.BufferAttribute(new Float32Array(semi), 1));
        filamentGeometry.setAttribute('aZona', new THREE.BufferAttribute(new Float32Array(zoneLinee), 1));
        // impulsi che viaggiano lungo le sinapsi: più veloci e frequenti quando Guardian lavora
        const impulsi = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
          uniforms: { uTime: { value: 0 }, uAttivita: { value: 0.3 }, uColore: { value: new THREE.Color(0xdceBff) },
            uZona1: { value: new THREE.Color() }, uZona2: { value: new THREE.Color() }, uZona3: { value: new THREE.Color() }, uAttZona: { value: new THREE.Vector3() } },
          vertexShader: `attribute float aT; attribute float aSeme; attribute float aZona; varying float vT; varying float vSeme; varying float vZona;
            void main() { vT = aT; vSeme = aSeme; vZona = aZona; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
          fragmentShader: `uniform float uTime; uniform float uAttivita; uniform vec3 uColore; uniform vec3 uZona1; uniform vec3 uZona2; uniform vec3 uZona3; uniform vec3 uAttZona;
            varying float vT; varying float vSeme; varying float vZona;
            void main() { float ciclo = fract(uTime * (0.25 + uAttivita * 0.6) + vSeme * 7.0);
              float acceso = step(vSeme, 0.18 + uAttivita * 0.5);
              float scintilla = acceso * (1.0 - smoothstep(0.0, 0.12, abs(vT - (ciclo * 1.6 - 0.3))));
              vec3 c = uColore; float a = 0.0;
              if (vZona > 0.5 && vZona < 1.5) { c = uZona1; a = uAttZona.x; } else if (vZona > 1.5 && vZona < 2.5) { c = uZona2; a = uAttZona.y; } else if (vZona > 2.5) { c = uZona3; a = uAttZona.z; }
              gl_FragColor = vec4(mix(uColore, c * 1.4, a), 0.07 + a * 0.12 + scintilla * (0.75 + a * 0.4)); }`,
        });
        neural.add(new THREE.LineSegments(filamentGeometry, impulsi));
        coloriZona.forEach((c, k) => (impulsi.uniforms[`uZona${k + 1}`].value as import('three').Color).copy(c));

        const machinePositions = [new THREE.Vector3(-2.65, 1.45, -0.25), new THREE.Vector3(2.65, 1.45, -0.25), new THREE.Vector3(0, -1.55, 0.12)];
        const activeMarkers: { mesh: import('three').Mesh; curve: PercorsoSpazio; phase: number;
          beganAt: number | null; direction: 'out' | 'back' | 'hold' }[] = [];
        const machineGroup = new THREE.Group(); scene.add(machineGroup);
        machineData.forEach((machine, index) => {
          const point = machinePositions[index];
          const curve: PercorsoSpazio = { inizio: { x: 0, y: 0, z: 0 },
            controllo: { x: point.x * 0.44 + (index - 1) * 0.18, y: point.y * 0.42, z: 0.18 },
            fine: { x: point.x, y: point.y, z: point.z } };
          const pathPoints = Array.from({ length: 43 }, (_, i) => {
            const p = puntoPercorso3D(curve, i / 42); return new THREE.Vector3(p.x, p.y, p.z);
          });
          const pathGeometry = new THREE.BufferGeometry().setFromPoints(pathPoints);
          const activeCount = machine.agenti.filter((agent) => statoAgenteVisuale(agent) === 'working').length;
          const pathMaterial = new THREE.LineBasicMaterial({ color: activeCount ? 0xdceBff : 0xb3c1d8,
            transparent: true, opacity: activeCount ? 0.34 : 0.13, blending: THREE.AdditiveBlending, depthWrite: false });
          machineGroup.add(new THREE.Line(pathGeometry, pathMaterial));

          const node = new THREE.Group(); node.position.copy(point); machineGroup.add(node);
          const tint = machine.id === null ? 0x8a93a6 : machine.stato === 'online' ? 0xf2f6ff : 0x8a93a6;
          const orbit = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ color: tint, size: 0.025,
            transparent: true, opacity: machine.id === null ? 0.25 : 0.7, blending: THREE.AdditiveBlending }));
          const orbitPositions = new Float32Array(48 * 3);
          for (let i = 0; i < 48; i++) { const a = i / 48 * Math.PI * 2; orbitPositions[i * 3] = Math.cos(a) * 0.28; orbitPositions[i * 3 + 1] = Math.sin(a) * 0.16; }
          orbit.geometry.setAttribute('position', new THREE.BufferAttribute(orbitPositions, 3));
          orbit.rotation.x = index * 0.62; node.add(orbit);
          node.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.085, 1), new THREE.MeshBasicMaterial({ color: tint,
            transparent: true, opacity: machine.id === null ? 0.3 : 0.8, blending: THREE.AdditiveBlending })));
          const agents = machine.agenti;
          for (let i = 0; i < agents.length; i++) {
            const agent = agents[i];
            const latest = eventiRef.current.filter((event) => event.agent_id === agent.id && ['task_started', 'task_completed', 'task_failed', 'agent_error'].includes(event.event_type))
              .sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp))[0];
            const statoAgent = statoAgenteVisuale(agent);
            const active = statoAgent === 'working';
            const waiting = statoAgent === 'approval';
            const error = statoAgent === 'error' && (latest?.event_type === 'task_failed' || latest?.event_type === 'agent_error');
            const age = latest ? Date.now() - Date.parse(latest.timestamp) : Number.POSITIVE_INFINITY;
            const returning = !active && latest?.event_type === 'task_completed' && age >= 0 && age < 1800;
            if (!active && !returning && !waiting && !error) continue;
            const marker = new THREE.Mesh(new THREE.SphereGeometry(error ? 0.045 : 0.035, 10, 8), new THREE.MeshBasicMaterial({ color: error ? 0xffb4a8 : waiting ? 0xffd9a0 : 0x9fe8f5,
              transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending }));
            machineGroup.add(marker);
            activeMarkers.push({ mesh: marker, curve, phase: i / Math.max(1, agents.length),
              beganAt: returning && latest ? Date.parse(latest.timestamp) : active && latest?.event_type === 'task_started' && age >= 0 && age < 2800 ? Date.parse(latest.timestamp) : null,
              direction: waiting || error ? 'hold' : returning ? 'back' : 'out' });
          }
        });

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

        // Campo stellare deterministico: decorazione, non rappresenta dati o traffico.
        const stars = new Float32Array(440 * 3);
        const starPhase = new Float32Array(440); const starPeriod = new Float32Array(440); const starSize = new Float32Array(440);
        let seed = 9173;
        const random = () => { seed = seed * 16807 % 2147483647; return seed / 2147483647; };
        for (let i = 0; i < 440; i++) {
          stars[i * 3] = (random() - 0.5) * 15;
          stars[i * 3 + 1] = (random() - 0.5) * 9;
          stars[i * 3 + 2] = -random() * 8;
          starPhase[i] = random() * Math.PI * 2; starPeriod[i] = 2 + random() * 4; starSize[i] = 0.6 + random() * 0.6;
        }
        const starGeometry = new THREE.BufferGeometry(); starGeometry.setAttribute('position', new THREE.BufferAttribute(stars, 3));
        starGeometry.setAttribute('aPhase', new THREE.BufferAttribute(starPhase, 1));
        starGeometry.setAttribute('aPeriod', new THREE.BufferAttribute(starPeriod, 1));
        starGeometry.setAttribute('aSize', new THREE.BufferAttribute(starSize, 1));
        const starMaterial = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
          uniforms: { uTime: { value: 0 } },
          vertexShader: `attribute float aPhase; attribute float aPeriod; attribute float aSize; uniform float uTime; varying float vAlpha;
            void main() { vec4 viewPosition = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * viewPosition;
              gl_PointSize = aSize; vAlpha = 0.32 * (1.0 + 0.15 * sin(6.28318 * uTime / aPeriod + aPhase)); }`,
          fragmentShader: `varying float vAlpha; void main() { float d = distance(gl_PointCoord, vec2(0.5));
            float shape = 1.0 - smoothstep(0.28, 0.5, d); gl_FragColor = vec4(0.95, 0.97, 1.0, vAlpha * shape); }`,
        });
        const starField = new THREE.Points(starGeometry, starMaterial);
        scene.add(starField);

        const size = () => {
          if (!host.current || !renderer) return;
          const w = host.current.clientWidth || window.innerWidth;
          const h = host.current.clientHeight || window.innerHeight;
          renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
          root.scale.setScalar(w < 600 ? 0.6 : w < 1100 ? 0.82 : w < 1400 ? 1 : 1.22); // telefono: cervello più piccolo, i numeri restano leggibili
        };
        size();
        const observer = new ResizeObserver(size); observer.observe(host.current);
        const rootEl = host.current.closest('.atlas-sfondo');
        rootEl?.setAttribute('data-three-ready', 'true');
        onReady?.();
        let start = 0; let last = 0; let count = 0; let fpsStart = 0; let fpsLentoDa = 0;
        let ultimoStato = ''; let cambiatoStato = 0;
        let yaw = 0; let pitch = 0; let zoom = 7.2;
        let drag: { x: number; y: number } | null = null;
        let pointerX = 0; let pointerY = 0;
        const free = (target: EventTarget | null) => !(target instanceof Element) || !target.closest('button,a,input,select,textarea,[role="dialog"],.dock,.rail,.header,.palette');
        const down = (event: PointerEvent) => { if (event.button === 0 && free(event.target)) drag = { x: event.clientX, y: event.clientY }; };
        const move = (event: PointerEvent) => {
          pointerX = (event.clientX / Math.max(1, innerWidth) - 0.5) * 2;
          pointerY = (event.clientY / Math.max(1, innerHeight) - 0.5) * 2;
          if (!drag) return;
          if (!free(event.target)) { drag = null; return; }
          yaw += (event.clientX - drag.x) * 0.006; pitch = Math.max(-0.75, Math.min(0.75, pitch + (event.clientY - drag.y) * 0.004));
          drag = { x: event.clientX, y: event.clientY };
          if (ridottoRef.current) ridisegna.current();
        };
        const up = () => { drag = null; };
        const wheel = (event: WheelEvent) => {
          if (!free(event.target)) return;
          zoom = Math.max(4.8, Math.min(10, zoom * Math.exp(event.deltaY * 0.001)));
          if (ridottoRef.current) ridisegna.current();
        };
        const key = (event: KeyboardEvent) => {
          if (event.key === 'Escape') { yaw = 0; pitch = 0; zoom = 7.2; if (ridottoRef.current) ridisegna.current(); }
        };
        window.addEventListener('pointerdown', down); window.addEventListener('pointermove', move);
        window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
        window.addEventListener('wheel', wheel, { passive: true }); window.addEventListener('keydown', key);

        const draw = (now: number) => {
          frame = requestAnimationFrame(draw);
          if (document.hidden || now - last < 33) return;
          last = now; start ||= now; fpsStart ||= now; count++;
          const t = (now - start) / 1000;
          const statoAttuale = statoRef.current;
          if (statoAttuale !== ultimoStato) { ultimoStato = statoAttuale; cambiatoStato = now; }
          const color = PALETTE[statoAttuale];
          coloreStato.setHex(color);
          (shellPoints.material as PointsMaterial).opacity = statoAttuale === 'offline' ? 0.24 : 0.62;
          halo.visible = statoAttuale === 'approval' || statoAttuale === 'error';
          haloMaterial.color.setHex(color); haloMaterial.opacity = statoAttuale === 'error' ? 0.05 : 0.035;
          halo.scale.setScalar(1 + (statoAttuale === 'approval' ? Math.sin(t * 0.8) * 0.018 : 0));
          const busy = statoAttuale === 'thinking' || statoAttuale === 'working' || statoAttuale === 'listening' || statoAttuale === 'speaking';
          const pulse = statoAttuale === 'completed' ? 0.055 * Math.max(0, 1 - (now - cambiatoStato) / 950) : 0;
          const breath = 1 + Math.sin(t * (busy ? 1.8 : 0.55)) * (busy ? 0.045 : 0.03) + pulse;
          neural.scale.setScalar(breath);
          // onde di attività che attraversano la corteccia (direzione che ruota) + lampo dopo un evento degli agenti
          const lampo = Math.max(0, 1 - (Date.now() - ultimoEventoRef.current) / 4000);
          zoneRef.current.forEach((n, k) => { attivitaZona[k] += ((n > 0 ? 1 : 0) - attivitaZona[k]) * 0.04; });
          impulsi.uniforms.uAttZona.value.set(attivitaZona[0], attivitaZona[1], attivitaZona[2]);
          const ampiezza = statoAttuale === 'offline' ? 0 : (busy ? 1.1 : 0.5) + lampo * 1.6;
          const velocita = busy ? 3.2 : 1.2; const dx = Math.cos(t * 0.35); const dz = Math.sin(t * 0.35);
          for (let i = 0; i < TOT; i++) {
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
          neural.rotation.y = t * Math.PI * 2 / 90;
          neural.rotation.x = pitch + Math.sin(t / 13) * 0.06;
          neural.rotation.z = yaw + Math.sin(t / 17) * 0.025;
          rings.forEach((ring, i) => {
            ring.rotation.z = t * (i === 1 ? -0.022 : 0.016);
            if (statoAttuale === 'listening') ring.scale.setScalar(1 + Math.sin(t * 4 + i) * 0.025);
          });
          activeMarkers.forEach(({ mesh, curve, phase, beganAt, direction }) => {
            if (direction === 'hold') {
              const punto = puntoPercorso3D(curve, 1); mesh.position.set(punto.x, punto.y, punto.z);
            } else if (direction === 'back') {
              const age = Math.max(0, Math.min(1, (Date.now() - (beganAt ?? Date.now())) / 1800));
              const punto = puntoPercorso3D(curve, 1 - age); mesh.position.set(punto.x, punto.y, punto.z);
            } else if (beganAt !== null) {
              const progress = Math.max(0, Math.min(1, (Date.now() - beganAt) / 2800));
              const punto = puntoPercorso3D(curve, progress); mesh.position.set(punto.x, punto.y, punto.z);
            } else {
              const base = puntoPercorso3D(curve, 1);
              base.x += Math.cos(t * 0.32 + phase * Math.PI * 2) * 0.16;
              base.y += Math.sin(t * 0.32 + phase * Math.PI * 2) * 0.12;
              mesh.position.set(base.x, base.y, base.z);
            }
          });
          machineGroup.rotation.y = Math.sin(t / 19) * 0.025;
          starField.rotation.z = t * Math.PI * 2 / 450;
          starMaterial.uniforms.uTime.value = t;
          const shiftX = pannelloRef.current ? 0.52 : 0;
          const shiftY = pannelloRef.current && innerWidth < 600 ? -0.82 : 0;
          camera.position.x += (shiftX + pointerX * 0.036 - camera.position.x) * 0.025;
          camera.position.y += (shiftY - pointerY * 0.036 - camera.position.y) * 0.025;
          camera.position.z += (zoom - camera.position.z) * 0.08;
          renderer?.render(scene, camera);
          if (now - fpsStart >= 1000) {
            const fps = Math.round(count * 1000 / (now - fpsStart));
            rootEl?.setAttribute('data-atlas-fps', String(fps));
            if (fps < 24) fpsLentoDa ||= now; else fpsLentoDa = 0;
            if (fpsLentoDa && now - fpsLentoDa > 2000 && starGeometry.drawRange.count > 280) {
              starGeometry.setDrawRange(0, 280); rootEl?.setAttribute('data-atlas-polvere', '280'); fpsLentoDa = 0;
            }
            count = 0; fpsStart = now;
          }
        };
        const drawStill = () => {
          if (ridottoRef.current) {
            neural.rotation.y = 0; neural.rotation.x = pitch; neural.rotation.z = yaw;
            camera.position.x = (pannelloRef.current ? 0.52 : 0) + pointerX * 0.036;
            camera.position.y = (pannelloRef.current && innerWidth < 600 ? -0.82 : 0) - pointerY * 0.036;
            camera.position.z = zoom;
          }
          renderer?.render(scene, camera);
        };
        ridisegna.current = drawStill;
        const visibility = () => {
          if (document.hidden || ridottoRef.current) { cancelAnimationFrame(frame); drawStill(); }
          else { last = 0; frame = requestAnimationFrame(draw); }
        };
        const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
        const changeMotion = () => { if (motion.matches) { cancelAnimationFrame(frame); drawStill(); } else if (!document.hidden) frame = requestAnimationFrame(draw); };
        const contextLost = (event: Event) => { event.preventDefault(); cancelAnimationFrame(frame); rootEl?.setAttribute('data-atlas-fps', '0'); fallback(); };
        renderer?.domElement.addEventListener('webglcontextlost', contextLost);
        document.addEventListener('visibilitychange', visibility); motion.addEventListener('change', changeMotion);
        if (ridottoRef.current) drawStill(); else frame = requestAnimationFrame(draw);
        stop = () => {
          cancelAnimationFrame(frame); observer.disconnect(); document.removeEventListener('visibilitychange', visibility);
          motion.removeEventListener('change', changeMotion); renderer?.domElement.removeEventListener('webglcontextlost', contextLost); window.removeEventListener('pointerdown', down);
          window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up);
          window.removeEventListener('pointercancel', up); window.removeEventListener('wheel', wheel); window.removeEventListener('keydown', key);
          scene.traverse((object) => {
            if (object instanceof THREE.Mesh || object instanceof THREE.Points || object instanceof THREE.LineSegments) {
              object.geometry.dispose();
              const material = object.material;
              if (Array.isArray(material)) material.forEach((item) => item.dispose()); else material.dispose();
            }
          });
          stella.dispose(); renderer?.dispose(); renderer?.domElement.remove();
          materialiStato.current = []; haloRef.current = null; ridisegna.current = () => {};
          rootEl?.setAttribute('data-three-ready', 'false');
        };
      } catch {
        renderer?.dispose(); renderer?.domElement.remove(); fallback();
      }
    }).catch(fallback);

    return () => { chiuso = true; stop?.(); cancelAnimationFrame(frame); };
  }, [machineData, onReady, onFallback]);

  useEffect(() => {
    for (const material of materialiStato.current) material.color.setHex(PALETTE[stato]);
    if (haloRef.current) { haloRef.current.color.setHex(PALETTE[stato]); haloRef.current.opacity = stato === 'error' ? 0.09 : 0.07; }
    ridisegna.current();
  }, [stato]);
  useEffect(() => { ridisegna.current(); }, [pannelloAperto]);

  return (
    <div className="three-brain" ref={host} data-stato={stato}>
      <div className="machine-stars" role="group" aria-label="Dispositivi collegati">
        {machineData.map((machine, i) => {
          const posizione = [{ left: '28%', top: '26%' }, { left: '72%', top: '26%' }, { left: '50%', top: '77%' }][i];
          const label = machine.id === null ? 'PC non collegato — Registra un PC' : `${machine.nome}, ${statoMacchinaVisuale(machine)}, ${machine.agenti.length} agenti`;
          return <button key={machine.id ?? `slot-${i}`} className={`machine-star${machine.id === null ? ' is-empty' : ''}`}
            style={posizione} aria-label={label} title={label} onClick={() => onApriDispositivi?.(machine.id)}>
            <span className="machine-star-point" aria-hidden="true" />
            <span className="machine-star-label">{machine.id === null ? `PC ${i + 1} · non collegato` : machine.nome}</span>
            <span className="machine-star-state">{statoMacchinaVisuale(machine)} · {machine.agenti.length} agenti</span>
          </button>;
        })}
        {machineData.flatMap((machine, i) => machine.agenti
          .filter((agent) => ['working', 'approval', 'error'].includes(statoAgenteVisuale(agent)))
          .map((agent, j) => {
            const base = [{ left: '28%', top: '26%' }, { left: '72%', top: '26%' }, { left: '50%', top: '77%' }][i];
            const stato = statoAgenteVisuale(agent);
            const label = `${agent.nome}, ${stato === 'working' ? 'al lavoro' : stato === 'error' ? 'in errore' : 'in attesa di approvazione'}`;
            return <button key={agent.id} className={`agent-star${stato === 'approval' ? ' is-waiting' : stato === 'error' ? ' is-error' : ''}`}
              style={{ left: `calc(${base.left} + ${(j - 1) * 14}px)`, top: `calc(${base.top} + 22px)` }} aria-label={label} title={label}
              onClick={() => onApriAgente?.(agent.id)}>
              <span className="agent-star-point" aria-hidden="true" /><span className="agent-star-name">{agent.nome}</span>
            </button>;
          }))}
      </div>
    </div>
  );
}
