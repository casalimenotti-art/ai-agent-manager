import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { SETTORI, settoreRobot, type PostoPC, type Settore } from '../logic/stazione';
import { statoAgenteVisuale, statoMacchinaVisuale } from '../logic/spazio';
import type { Task } from '../types';
import '../styles/stazione.css';

// posizione di ogni settore sulla piattaforma (x, z)
const POSTO: Record<Settore, [number, number]> = { software: [-2.3, -1.5], siti: [2.3, -1.5], design: [-2.3, 1.6], vendite: [2.3, 1.6] };
const COLORE: Record<Settore, number> = { software: 0x67e8f9, siti: 0xa5b4fc, design: 0xf9a8d4, vendite: 0xfcd34d };

/** Cosa fa il PC adesso: agente al lavoro (o in attesa/errore), compito e settore dedotto. */
export function lavoroDelPosto(posto: PostoPC, task: Task[]) {
  const agente = posto.agenti.find((a) => statoAgenteVisuale(a) === 'working');
  const compito = agente ? task.find((t) => t.id === agente.current_task_id) : undefined;
  const testo = compito ? `${compito.titolo} ${compito.descrizione ?? ''}` : '';
  return { agente, compito, settore: settoreRobot(!!agente, testo, agente?.capabilities) };
}

export function StazioneSpaziale({ posto, task, ridotto, origine, chiudi, apriDettagli }: {
  posto: PostoPC; task: Task[]; ridotto: boolean; origine: { x: number; y: number }; chiudi: () => void; apriDettagli: () => void;
}) {
  const { agente, compito, settore } = lavoroDelPosto(posto, task);
  const settoreRef = useRef(settore); settoreRef.current = settore;
  const host = useRef<HTMLDivElement>(null);
  const radice = useRef<HTMLElement>(null);
  const indietro = useRef<HTMLButtonElement>(null);
  const cambia = useRef<() => void>(() => {});
  const nomeSettore = SETTORI.find((s) => s.id === settore)?.nome;
  const frase = !agente ? 'Nessun agente al lavoro: il robot aspetta al centro.'
    : settore ? `Il robot è nel settore ${nomeSettore}${compito ? `, lavoro: ${compito.titolo}` : ''}.`
      : `Un agente è al lavoro${compito ? ` su «${compito.titolo}»` : ''}, ma il settore non è riconoscibile: il robot resta al centro.`;

  useEffect(() => { indietro.current?.focus(); }, []);
  useEffect(() => { cambia.current(); }, [settore]);
  useEffect(() => {
    // Esc esce; Tab resta dentro la finestra
    const tasto = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); chiudi(); return; }
      if (e.key !== 'Tab') return;
      const el = [...(radice.current?.querySelectorAll<HTMLElement>('button:not(:disabled)') ?? [])];
      if (!el.length) return;
      const primo = el[0]; const ultimo = el[el.length - 1];
      if (e.shiftKey && document.activeElement === primo) { e.preventDefault(); ultimo.focus(); }
      else if (!e.shiftKey && document.activeElement === ultimo) { e.preventDefault(); primo.focus(); }
    };
    window.addEventListener('keydown', tasto, true);
    return () => window.removeEventListener('keydown', tasto, true);
  }, [chiudi]);

  useEffect(() => {
    let chiuso = false; let stop: (() => void) | undefined;
    void import('three').then((THREE) => {
      const el = host.current; if (chiuso || !el) return;
      const piccolo = innerWidth < 600;
      let renderer: import('three').WebGLRenderer;
      try { renderer = new THREE.WebGLRenderer({ alpha: true, antialias: !piccolo, powerPreference: 'low-power' }); } catch { el.dataset.errore = 'true'; return; }
      renderer.setPixelRatio(piccolo ? 1 : Math.min(1.5, devicePixelRatio || 1));
      renderer.domElement.setAttribute('aria-hidden', 'true'); el.appendChild(renderer.domElement);
      const seg = piccolo ? 14 : 28;
      const scena = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 60);
      scena.add(new THREE.AmbientLight(0xb8c8ff, 0.7));
      const sole = new THREE.DirectionalLight(0xffffff, 1.4); sole.position.set(4, 8, 5); scena.add(sole);
      const mat = (c: number, extra: object = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.55, metalness: 0.3, ...extra });
      const aggiungi = (g: import('three').Object3D, m: import('three').Object3D, x = 0, y = 0, z = 0) => { m.position.set(x, y, z); g.add(m); return m; };
      const box = (w: number, h: number, d: number, m: import('three').Material) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);

      // piattaforma e anello
      aggiungi(scena, new THREE.Mesh(new THREE.CylinderGeometry(4.6, 4.8, 0.3, seg * 2), mat(0x1b2438)), 0, -0.15, 0);
      const anello = aggiungi(scena, new THREE.Mesh(new THREE.TorusGeometry(4.7, 0.05, 8, seg * 3), new THREE.MeshBasicMaterial({ color: 0x67e8f9 })), 0, 0.02, 0);
      anello.rotation.x = Math.PI / 2;

      // quattro settori: base che si illumina quando il robot ci lavora + un oggetto riconoscibile
      const luci = {} as Record<Settore, import('three').MeshStandardMaterial>;
      const animati: ((t: number, attivo: boolean) => void)[] = [];
      for (const s of SETTORI) {
        const g = new THREE.Group(); const [x, z] = POSTO[s.id]; g.position.set(x, 0, z); scena.add(g);
        const base = new THREE.MeshStandardMaterial({ color: 0x24304a, emissive: COLORE[s.id], emissiveIntensity: 0.05, roughness: 0.6 });
        luci[s.id] = base; aggiungi(g, new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.25, 0.1, seg), base), 0, 0.05, 0);
        const schermo = new THREE.MeshBasicMaterial({ color: COLORE[s.id] });
        if (s.id === 'software') { // scrivania con terminale: righe di codice che si allungano
          aggiungi(g, box(1.5, 0.12, 0.7, mat(0x3b4a6b)), 0, 0.55, -0.2);
          aggiungi(g, box(1.1, 0.7, 0.06, mat(0x0b1020)), 0, 1.0, -0.5);
          const righe = [0, 1, 2, 3].map((i) => aggiungi(g, box(0.8, 0.06, 0.02, schermo), 0, 1.2 - i * 0.14, -0.46) as import('three').Mesh);
          righe.forEach((r, i) => { r.scale.x = 0.3 + 0.2 * i; });
          animati.push((t, a) => righe.forEach((r, i) => { r.scale.x = a ? 0.35 + 0.65 * Math.abs(Math.sin(t * 2.2 + i * 1.7)) : 0.3 + 0.2 * i; }));
        } else if (s.id === 'siti') { // schermo con pagine web impilate
          aggiungi(g, box(1.8, 1.2, 0.08, mat(0x0b1020)), 0, 1.0, -0.4);
          const pagine = [0, 1, 2].map((i) => aggiungi(g, box(0.5, 0.7, 0.02, new THREE.MeshBasicMaterial({ color: COLORE.siti, transparent: true, opacity: 0.45 })), -0.55 + i * 0.55, 1.0, -0.34) as import('three').Mesh);
          aggiungi(g, box(1.6, 0.1, 0.02, schermo), 0, 1.5, -0.34);
          animati.push((t, a) => pagine.forEach((p, i) => { p.position.y = 1.0 + (a ? 0.07 * Math.sin(t * 2 + i * 1.3) : 0); }));
        } else if (s.id === 'design') { // tavola grafica inclinata con forme di colore
          const tavola = aggiungi(g, box(1.7, 0.08, 1.1, mat(0x3b4a6b)), 0, 0.7, -0.1); tavola.rotation.x = -0.35;
          for (const [i, c] of [0xf9a8d4, 0x67e8f9, 0xfcd34d].entries()) aggiungi(g, new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 8), new THREE.MeshBasicMaterial({ color: c })), -0.45 + i * 0.45, 0.88 - i * 0.02, -0.1);
          const penna = aggiungi(g, box(0.05, 0.05, 0.5, schermo), 0.1, 1.0, 0.1); penna.rotation.y = 0.5;
          animati.push((t, a) => { penna.rotation.y = a ? 0.5 + 0.5 * Math.sin(t * 2.4) : 0.5; });
        } else { // antenna radar
          aggiungi(g, new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.12, 1.0, 10), mat(0x3b4a6b)), 0, 0.6, -0.2);
          const antenna = new THREE.Group(); antenna.position.set(0, 1.15, -0.2); g.add(antenna);
          const piatto = new THREE.Mesh(new THREE.SphereGeometry(0.55, seg, 8, 0, Math.PI * 2, 0, Math.PI / 2.4), new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.4, metalness: 0.5, side: THREE.DoubleSide }));
          piatto.rotation.x = -Math.PI / 2.6; antenna.add(piatto);
          animati.push((t, a) => { antenna.rotation.y = a ? t * 1.2 : 0.4; });
        }
      }

      // robot
      const robot = new THREE.Group(); scena.add(robot);
      aggiungi(robot, new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.62, seg), mat(0xe2e8f0)), 0, 0.5, 0);
      aggiungi(robot, new THREE.Mesh(new THREE.SphereGeometry(0.27, seg, 12), mat(0xf8fafc)), 0, 1.05, 0);
      aggiungi(robot, box(0.34, 0.1, 0.08, new THREE.MeshBasicMaterial({ color: 0x22d3ee })), 0, 1.07, 0.22);
      const braccia = [-1, 1].map((l) => aggiungi(robot, box(0.1, 0.4, 0.1, mat(0xcbd5e1)), l * 0.4, 0.55, 0.05) as import('three').Mesh);
      const mira = (id: Settore | null) => (id ? POSTO[id] : [0, 0]) as [number, number];
      const dove = (id: Settore | null): [number, number] => { const [x, z] = mira(id); return id ? [x * 0.55, z * 0.55 + (z > 0 ? 0.5 : -0.2) ] : [x, z]; };
      let [px, pz] = dove(settoreRef.current); robot.position.set(px, 0, pz);

      const dimensiona = () => {
        const w = el.clientWidth || 600; const h = el.clientHeight || 400;
        renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
        const lontano = w / h < 1 ? 15 : 10.5; camera.position.set(0, lontano * 0.62, lontano); camera.lookAt(0, 0.5, 0);
      };
      dimensiona();
      const osserva = new ResizeObserver(() => { dimensiona(); disegna(0, true); }); osserva.observe(el);

      let frame = 0; let ultimo = 0; let trascorso = 0;
      const disegna = (now: number, fermo: boolean) => {
        const dt = fermo ? 0 : Math.min(0.1, (now - ultimo) / 1000); ultimo = now; trascorso += dt;
        const s = settoreRef.current; const [tx, tz] = dove(s);
        const dx = tx - px; const dz = tz - pz; const dist = Math.hypot(dx, dz);
        const passo = fermo ? dist : Math.min(dist, dt * 2.2); // da fermo salta subito al settore
        if (dist > 0.01) { px += (dx / dist) * passo; pz += (dz / dist) * passo; robot.rotation.y = Math.atan2(dx, dz); }
        const inMarcia = dist > 0.05;
        robot.position.set(px, inMarcia && !fermo ? 0.06 * Math.abs(Math.sin(trascorso * 10)) : 0, pz);
        if (!inMarcia && s) robot.rotation.y = Math.atan2(-px, -pz); // guarda il centro-settore
        const lavora = !!s && !inMarcia && !fermo;
        braccia.forEach((b, i) => { b.rotation.x = lavora ? Math.sin(trascorso * 14 + i * 3) * 0.5 : 0; });
        for (const k of SETTORI) luci[k.id].emissiveIntensity = k.id === s ? 0.55 + (fermo ? 0 : 0.2 * Math.sin(trascorso * 3)) : 0.05;
        animati.forEach((fn) => fn(fermo ? 0 : trascorso, lavora));
        if (!fermo) { const a = trascorso * 0.08; const r = camera.position.length(); camera.position.x = Math.sin(a) * r * 0.12; camera.lookAt(0, 0.5, 0); }
        renderer.render(scena, camera);
      };
      const ciclo = (now: number) => { frame = requestAnimationFrame(ciclo); disegna(now, false); };
      const avvia = () => {
        cancelAnimationFrame(frame);
        if (!ridotto && !document.hidden) { ultimo = performance.now(); frame = requestAnimationFrame(ciclo); } else disegna(0, true);
      };
      cambia.current = avvia; avvia();
      document.addEventListener('visibilitychange', avvia);
      stop = () => {
        cancelAnimationFrame(frame); osserva.disconnect(); document.removeEventListener('visibilitychange', avvia); cambia.current = () => {};
        scena.traverse((o) => {
          if (o instanceof THREE.Mesh) { o.geometry.dispose(); (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose()); }
        });
        renderer.dispose(); renderer.domElement.remove();
      };
    }).catch(() => { if (host.current) host.current.dataset.errore = 'true'; });
    return () => { chiuso = true; stop?.(); };
  }, [ridotto]);

  return createPortal(
    <section ref={radice} className="stazione" role="dialog" aria-modal="true" aria-labelledby="stazione-titolo"
      style={{ transformOrigin: `${origine.x}px ${origine.y}px` }}>
      <header className="stazione-testa">
        <button ref={indietro} type="button" className="stazione-btn" onClick={chiudi} aria-label="Indietro (Esc)">← Indietro</button>
        <h2 id="stazione-titolo"><span className="pc-iniziale" style={{ '--c': posto.colore } as React.CSSProperties} aria-hidden="true">{posto.iniziale}</span>
          Stazione di {posto.nome}</h2>
        <span className="stazione-stato">{statoMacchinaVisuale(posto)} · {posto.agenti.length} {posto.agenti.length === 1 ? 'agente' : 'agenti'}</span>
        <button type="button" className="stazione-btn" onClick={apriDettagli}>Dettagli PC</button>
      </header>
      <div className="stazione-scena" ref={host}>
        <p className="stazione-errore">La scena 3D non è disponibile su questo dispositivo: usa l’elenco dei settori qui sotto.</p>
      </div>
      <footer className="stazione-piede">
        <p role="status" aria-live="polite">{frase}</p>
        <ul className="stazione-settori" aria-label="Settori della stazione">
          {SETTORI.map((s) => <li key={s.id} aria-current={s.id === settore ? 'true' : undefined} data-attivo={s.id === settore}>
            {s.nome}{s.id === settore ? ' · robot qui' : ''}</li>)}
        </ul>
      </footer>
    </section>, document.body);
}
