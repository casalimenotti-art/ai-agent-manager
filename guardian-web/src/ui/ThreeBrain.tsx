import { useEffect, useMemo, useRef, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import type { Points } from 'three';
import type { StatoNucleo } from '../logic/guardian';
import { macchinePerScena, puntoPercorso3D, statoAgenteVisuale, statoMacchinaVisuale, type PercorsoSpazio } from '../logic/spazio';
import type { ActivityEvent, Agent, Device, Project, Stanza, Task } from '../types';
import { COLORI_ATLAS } from '../logic/atlas';

const ZONE = ['sviluppo', 'vendite', 'amministrazione'] as const; // frontale, temporale sinistro, temporale destro

const DURATA_IMPULSO = 1600;
const INTERVALLO_FRAME = 1000 / 30;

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
  offline: 0x8a93a6, error: 0xffb4a8, listening: 0xdceBff, speaking: 0xdceBff,
  thinking: 0xf2f6ff, approval: 0xffd9a0, working: 0xf2f6ff, completed: 0xf2f6ff, idle: 0xf2f6ff,
};

/** Cervello Three.js caricato solo quando Atlas è già visibile; il Canvas 2D resta il fallback. */
export function ThreeBrain({ stato, ridotto = false, dispositivi = [], agenti = [], eventi = [], stanze = [], progetti = [], task = [], pannelloAperto = false,
  onReady, onFallback, onApriDispositivi, onApriAgente, onApriStanza }: {
  stato: StatoNucleo; ridotto?: boolean; dispositivi?: Device[]; agenti?: Agent[]; eventi?: ActivityEvent[]; stanze?: Stanza[]; progetti?: Project[]; task?: Task[]; pannelloAperto?: boolean;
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
  const machineData = useMemo(() => macchinePerScena(dispositivi, agenti), [dispositivi, agenti]);
  const datiRef = useRef({ machineData, eventi, stanze, progetti, task });
  datiRef.current = { machineData, eventi, stanze, progetti, task };
  const ultimoEventoRef = useRef(0);
  ultimoEventoRef.current = eventi.reduce((m, e) => Math.max(m, Date.parse(e.timestamp) || 0), 0);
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
        const rapportoPixel = Math.min(1.5, window.devicePixelRatio || 1);
        renderer.setPixelRatio(rapportoPixel);
        renderer.setClearColor(0x000000, 0);
        renderer.domElement.setAttribute('aria-hidden', 'true');
        host.current.appendChild(renderer.domElement);

        const root = new THREE.Group(); scene.add(root);
        const neural = new THREE.Group(); root.add(neural);
        const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.17, 3), new THREE.MeshBasicMaterial({
          color: 0xf2f6ff, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending,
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
        const shellPoints = new THREE.Points(shell, new THREE.PointsMaterial({ color: 0xdceBff, size: piccolo ? 0.04 : 0.032, map: stella, vertexColors: true, transparent: true,
          opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true }));
        // materiale bianco: il colore dello stato va nei punti, così le zone delle stanze tengono il loro colore
        shellPoints.material.color.setHex(0xffffff);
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
        filamentGeometry.setIndex(new THREE.BufferAttribute(indiciAlternati(lungo.length / 2, 2), 1));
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
        const machineGroup = new THREE.Group(); scene.add(machineGroup);
        const nodiPC = machinePositions.map((point, index) => {
          const curve: PercorsoSpazio = { inizio: { x: 0, y: 0, z: 0 },
            controllo: { x: point.x * 0.44 + (index - 1) * 0.18, y: point.y * 0.42, z: 0.18 }, fine: point };
          const pathPoints = Array.from({ length: 43 }, (_, i) => {
            const p = puntoPercorso3D(curve, i / 42); return new THREE.Vector3(p.x, p.y, p.z);
          });
          const pathGeometry = new THREE.BufferGeometry().setFromPoints(pathPoints);
          const path = new THREE.LineBasicMaterial({ color: 0xb3c1d8, transparent: true, opacity: 0.13,
            blending: THREE.AdditiveBlending, depthWrite: false });
          const linea = new THREE.Line(pathGeometry, path); machineGroup.add(linea);
          const node = new THREE.Group(); node.position.copy(point); machineGroup.add(node);
          const orbit = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ size: 0.025,
            transparent: true, blending: THREE.AdditiveBlending }));
          const orbitPositions = new Float32Array(48 * 3);
          for (let i = 0; i < 48; i++) { const a = i / 48 * Math.PI * 2; orbitPositions[i * 3] = Math.cos(a) * 0.28; orbitPositions[i * 3 + 1] = Math.sin(a) * 0.16; }
          orbit.geometry.setAttribute('position', new THREE.BufferAttribute(orbitPositions, 3));
          orbit.rotation.x = index * 0.62; node.add(orbit);
          const luce = new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending });
          node.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.06, 1), luce));
          return { path, orbita: orbit.material, luce, node, linea };
        });
        // porta ogni PC 3D sotto il puntino della sua etichetta: così il filo finisce sulla stella giusta a ogni larghezza
        const allineaPC = (w: number, h: number) => {
          const box = host.current?.getBoundingClientRect(); if (!box) return;
          const cam = camera.clone(); cam.position.set(0, 0, 7.2); cam.updateMatrixWorld();
          nodiPC.forEach(({ node, linea }, i) => {
            const punto = host.current?.querySelector(`.machine-star[data-i='${i}'] .machine-star-point`)?.getBoundingClientRect();
            const visibile = !!punto && punto.width > 0;
            node.visible = visibile; linea.visible = visibile;
            if (!visibile) return;
            const ndc = new THREE.Vector3(((punto.left + punto.width / 2 - box.left) / w) * 2 - 1, 1 - ((punto.top + punto.height / 2 - box.top) / h) * 2, 0.5).unproject(cam);
            const dir = ndc.sub(cam.position).normalize();
            const p = cam.position.clone().addScaledVector(dir, (machinePositions[i].z - cam.position.z) / dir.z);
            machinePositions[i].copy(p); node.position.copy(p);
            const curva: PercorsoSpazio = { inizio: { x: 0, y: 0, z: 0 }, controllo: { x: p.x * 0.44 + (i - 1) * 0.18, y: p.y * 0.42, z: 0.18 }, fine: p };
            linea.geometry.setFromPoints(Array.from({ length: 43 }, (_, k) => { const q = puntoPercorso3D(curva, k / 42); return new THREE.Vector3(q.x, q.y, q.z); }));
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
            allineaPC(larghezza, altezza);
            dati.machineData.forEach((macchina, index) => {
              const { path, orbita, luce } = nodiPC[index];
              const inLavoro = statoMacchinaVisuale(macchina) === 'Al lavoro';
              const tinta = macchina.stato === 'online' ? 0xf2f6ff : 0x8a93a6;
              path.color.setHex(inLavoro ? 0xdceBff : 0xb3c1d8);
              path.opacity = inLavoro ? 0.34 : 0.13;
              orbita.color.setHex(tinta); orbita.opacity = macchina.id === null ? 0.25 : 0.7;
              luce.color.setHex(tinta); luce.opacity = macchina.id === null ? 0.3 : 0.8;
            });
          }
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

        let larghezza = 0; let altezza = 0;
        const size = () => {
          if (!host.current || !renderer) return;
          const w = host.current.clientWidth || window.innerWidth;
          const h = host.current.clientHeight || window.innerHeight;
          larghezza = w; altezza = h;
          renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
          root.scale.setScalar(w < 600 ? 0.6 : w < 1100 ? 0.82 : w < 1400 ? 1 : 1.22); // telefono: cervello più piccolo, i numeri restano leggibili
          allineaPC(w, h);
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
        const down = (event: PointerEvent) => { if (event.button === 0 && free(event.target)) drag = { x: event.clientX, y: event.clientY }; };
        const move = (event: PointerEvent) => {
          pointerX = (event.clientX / Math.max(1, innerWidth) - 0.5) * 2;
          pointerY = (event.clientY / Math.max(1, innerHeight) - 0.5) * 2;
          if (!drag) return;
          if (!free(event.target)) { drag = null; return; }
          yaw += (event.clientX - drag.x) * 0.006; pitch = Math.max(-0.75, Math.min(0.75, pitch + (event.clientY - drag.y) * 0.004));
          drag = { x: event.clientX, y: event.clientY };
          if (!animando) ridisegna.current();
        };
        const up = () => { drag = null; };
        const wheel = (event: WheelEvent) => {
          if (!free(event.target)) return;
          zoom = Math.max(4.8, Math.min(10, zoom * Math.exp(event.deltaY * 0.001)));
          if (!animando) ridisegna.current();
        };
        const key = (event: KeyboardEvent) => {
          if (event.key === 'Escape') { yaw = 0; pitch = 0; zoom = 7.2; if (!animando) ridisegna.current(); }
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
          const breath = 1 + Math.sin(t * (busy ? 1.8 : 0.55)) * (busy ? 0.045 : 0.03) + pulse;
          neural.scale.setScalar(breath);
          // onde di attività che attraversano la corteccia (direzione che ruota) + lampo dopo un evento degli agenti
          const lampo = ridotto ? 0 : Math.max(0, 1 - (Date.now() - ultimoEventoRef.current) / 4000);
          zoneRef.current.forEach((attiva, k) => {
            attivitaZona[k] += (Number(attiva) - attivitaZona[k]) * (ridotto ? 1 : 0.06);
          });
          impulsi.uniforms.uAttZona.value.set(attivitaZona[0], attivitaZona[1], attivitaZona[2]);
          const ampiezza = statoAttuale === 'offline' ? 0 : (busy ? 1.1 : 0.5) + lampo * 1.6;
          const velocita = busy ? 3.2 : 1.2; const dx = Math.cos(t * 0.35); const dz = Math.sin(t * 0.35);
          for (let offset = 0; offset < puntiVisibili; offset++) {
            const i = indiciPunti[offset];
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
          neural.rotation.y = Math.sin(t / 13) * 0.32;
          neural.rotation.x = pitch + Math.sin(t / 13) * 0.06;
          neural.rotation.z = yaw + Math.sin(t / 17) * 0.025;
          rings.forEach((ring, i) => {
            ring.rotation.z = t * (i === 1 ? -0.022 : 0.016);
            ring.scale.setScalar(statoAttuale === 'listening' ? 1 + Math.sin(t * 4 + i) * 0.025 : 1);
          });
          machineGroup.rotation.y = Math.sin(t / 19) * 0.025;
          starField.rotation.z = t * Math.PI * 2 / 450;
          starMaterial.uniforms.uTime.value = t;
          const shiftX = pannelloRef.current ? 0.52 : 0;
          const shiftY = pannelloRef.current && innerWidth < 600 ? -0.82 : 0;
          camera.position.x += (shiftX + pointerX * 0.036 - camera.position.x) * (ridotto ? 1 : 0.025);
          camera.position.y += (shiftY - pointerY * 0.036 - camera.position.y) * (ridotto ? 1 : 0.025);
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

          aggiornaPC(now, ridotto);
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
          renderer?.render(scene, camera);
        };
        const draw = (now: number) => {
          frame = requestAnimationFrame(draw);
          if (now + 1 < prossimoFrame) return;
          prossimoFrame = Math.max(prossimoFrame + INTERVALLO_FRAME, now + 1);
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
            renderer?.setPixelRatio(rapportoPixel * (livelloQualita === 1 ? 0.75 : 0.55));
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
        const visibility = () => {
          const vai = !contestoPerso && !document.hidden && !ridottoRef.current;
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
        document.addEventListener('visibilitychange', visibility);
        visibility();
        stop = () => {
          cancelAnimationFrame(frame); observer.disconnect(); document.removeEventListener('visibilitychange', visibility);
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
          aggiornaMoto.current = () => {};
          rootEl?.setAttribute('data-three-ready', 'false');
        };
      } catch {
        renderer?.dispose(); renderer?.domElement.remove(); fallback();
      }
    }).catch(fallback);

    return () => { chiuso = true; stop?.(); cancelAnimationFrame(frame); };
  }, [onReady, onFallback]);

  useEffect(() => { aggiornaMoto.current(); }, [ridotto]);
  useEffect(() => { ridisegna.current(); }, [stato, pannelloAperto, machineData, eventi, stanze, onApriStanza]);

  return (
    <div className="three-brain" ref={host} data-stato={stato}>
      {!pannelloAperto && onApriStanza && createPortal(<div className="brain-zones" role="group" aria-label="Stanze sulla corteccia">
        {zone.map((st, i) => st && <button key={st.id} type="button" className="brain-zone"
          ref={(el) => { bottoniZone.current[i] = el; }}
          style={{ '--stanza': COLORI_ATLAS[ZONE[i]] } as CSSProperties} data-zona={st.id} data-attiva={zoneAttive[i]} aria-label={'Apri la stanza ' + st.nome}
          onClick={() => onApriStanza?.(st.id)}>
          <span className="brain-zone-punto" aria-hidden="true" />
          <span className="brain-zone-nome" aria-hidden="true">{st.nome}</span>
        </button>)}
      </div>, document.body)}
      <div className="machine-stars" role="group" aria-label="Dispositivi collegati">
        {machineData.map((machine, i) => {
          const label = machine.id === null ? 'PC non collegato — Registra un PC' : `${machine.nome}, ${statoMacchinaVisuale(machine)}, ${machine.agenti.length} agenti`;
          return <button key={machine.id ?? `slot-${i}`} className={`machine-star${machine.id === null ? ' is-empty' : ''}`}
            data-i={i} aria-label={label} title={label} onClick={() => onApriDispositivi?.(machine.id)}>
            <span className="machine-star-point" aria-hidden="true" />
            <span className="machine-star-label">{machine.id === null ? `PC ${i + 1} · non collegato` : machine.nome}</span>
            <span className="machine-star-state">{statoMacchinaVisuale(machine)} · {machine.agenti.length} agenti</span>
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
      </div>
    </div>
  );
}
