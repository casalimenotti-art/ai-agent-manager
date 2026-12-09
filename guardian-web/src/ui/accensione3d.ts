// Accensione di Guardian in 3D: la scintilla nasce dietro la sfera neurale, la camera la segue per 180°
// sul semicerchio equatoriale e l'accensione si propaga sulla superficie finché la sfera è tutta viva.
// Un solo ciclo di render, fermo a scheda nascosta; movimento ridotto = sfera già accesa e ferma.
import * as THREE from 'three';

const DURATA = 2.9; // secondi del volo; dopo la sfera respira

const VERT_PUNTI = `
attribute float aDist; uniform float uFronte; uniform float uPx; uniform float uFlash;
varying float vAcceso; varying float vOnda;
void main() {
  vAcceso = smoothstep(uFronte + 0.02, uFronte - 0.35, aDist);
  vOnda = exp(-pow((aDist - uFronte) * 7.0, 2.0)) * step(0.01, uFronte);
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = (1.2 + vAcceso * 1.4 + vOnda * 5.0 + uFlash * 2.0) * uPx * (3.4 / -mv.z);
  gl_Position = projectionMatrix * mv;
}`;
const FRAG_PUNTI = `
varying float vAcceso; varying float vOnda; uniform float uFlash;
void main() {
  float d = length(gl_PointCoord - 0.5); if (d > 0.5) discard;
  float morbido = smoothstep(0.5, 0.0, d);
  vec3 col = mix(vec3(0.35, 0.42, 0.55), vec3(0.86, 0.92, 1.0), vAcceso) + vec3(0.62, 0.91, 0.96) * vOnda;
  gl_FragColor = vec4(col, (0.07 + vAcceso * 0.8 + vOnda + uFlash * 0.4) * morbido);
}`;
const VERT_LINEE = `
attribute float aDist; uniform float uFronte; varying float vA;
void main() {
  vA = smoothstep(uFronte + 0.02, uFronte - 0.5, aDist) * 0.32 + exp(-pow((aDist - uFronte) * 6.0, 2.0)) * step(0.01, uFronte) * 0.6;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const FRAG_LINEE = `varying float vA; uniform float uFlash; void main() { gl_FragColor = vec4(0.62, 0.91, 0.96, vA + uFlash * 0.15); }`;

/** Bagliore morbido per la scintilla, disegnato una volta su canvas. */
function texBagliore() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d')!; const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.15, 'rgba(220,235,255,.9)'); r.addColorStop(0.45, 'rgba(159,232,245,.25)'); r.addColorStop(1, 'rgba(159,232,245,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

const facile = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

export function avviaAccensione(canvas: HTMLCanvasElement, opz: { ridotto: boolean; livello: () => number }): () => void {
  const piccolo = matchMedia('(max-width: 600px)').matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !piccolo, alpha: false, powerPreference: 'high-performance' });
  renderer.setClearColor(0x000000, 1);
  const scena = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.05, 200);
  const sfera = new THREE.Group(); scena.add(sfera);

  // neuroni sparsi a caso sulla sfera (un leggero spessore la fa sembrare viva, non una gabbia) e distanza angolare dal retro (0,0,-1)
  const N = piccolo ? 650 : 1400;
  const pos = new Float32Array(N * 3), dist = new Float32Array(N), v = new THREE.Vector3();
  for (let i = 0; i < N; i++) {
    v.randomDirection(); const z = v.z;
    v.multiplyScalar(0.94 + Math.random() * 0.1);
    pos.set([v.x, v.y, v.z], i * 3); dist[i] = Math.acos(-z);
  }
  // sinapsi: ogni neurone ai suoi 3 vicini (O(N²) una volta sola, meno di 2 M confronti)
  const lp: number[] = [], ld: number[] = [];
  for (let i = 0; i < N; i++) {
    const vicini: [number, number][] = [];
    for (let j = 0; j < N; j++) {
      if (j === i) continue;
      const dx = pos[i * 3] - pos[j * 3], dy = pos[i * 3 + 1] - pos[j * 3 + 1], dz = pos[i * 3 + 2] - pos[j * 3 + 2], d = dx * dx + dy * dy + dz * dz;
      if (vicini.length < 3 || d < vicini[2][0]) { vicini.push([d, j]); vicini.sort((p, q) => p[0] - q[0]); vicini.length = Math.min(vicini.length, 3); }
    }
    for (const [, j] of vicini) { lp.push(...pos.subarray(i * 3, i * 3 + 3), ...pos.subarray(j * 3, j * 3 + 3)); ld.push(dist[i], dist[j]); }
  }
  const uni = { uFronte: { value: 0 }, uPx: { value: 1 }, uFlash: { value: 0 } };
  const gPunti = new THREE.BufferGeometry();
  gPunti.setAttribute('position', new THREE.BufferAttribute(pos, 3)); gPunti.setAttribute('aDist', new THREE.BufferAttribute(dist, 1));
  const mPunti = new THREE.ShaderMaterial({ vertexShader: VERT_PUNTI, fragmentShader: FRAG_PUNTI, uniforms: uni, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  sfera.add(new THREE.Points(gPunti, mPunti));
  const gLinee = new THREE.BufferGeometry();
  gLinee.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3)); gLinee.setAttribute('aDist', new THREE.Float32BufferAttribute(ld, 1));
  const mLinee = new THREE.ShaderMaterial({ vertexShader: VERT_LINEE, fragmentShader: FRAG_LINEE, uniforms: uni, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  sfera.add(new THREE.LineSegments(gLinee, mLinee));

  // semicerchio equatoriale percorso dalla scintilla: si disegna man mano (scia)
  const SEG = 96, arco = new Float32Array((SEG + 1) * 3);
  for (let i = 0; i <= SEG; i++) { const t = (i / SEG) * Math.PI; arco.set([Math.sin(t) * 1.04, 0, -Math.cos(t) * 1.04], i * 3); }
  const gArco = new THREE.BufferGeometry(); gArco.setAttribute('position', new THREE.BufferAttribute(arco, 3)); gArco.setDrawRange(0, 0);
  const mArco = new THREE.LineBasicMaterial({ color: 0x9fe8f5, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false });
  scena.add(new THREE.Line(gArco, mArco));

  const tex = texBagliore();
  const scintilla = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  scena.add(scintilla);

  // stelle lontane
  const S = piccolo ? 500 : 1400, st = new Float32Array(S * 3);
  for (let i = 0; i < S; i++) { const v = new THREE.Vector3().randomDirection().multiplyScalar(30 + Math.random() * 50); st.set([v.x, v.y, v.z], i * 3); }
  const gStelle = new THREE.BufferGeometry(); gStelle.setAttribute('position', new THREE.BufferAttribute(st, 3));
  const mStelle = new THREE.PointsMaterial({ color: 0xf2f6ff, size: 1.3, sizeAttenuation: false, transparent: true, opacity: 0.7, depthWrite: false });
  const stelle = new THREE.Points(gStelle, mStelle); scena.add(stelle);

  let R = 3.4;
  const misura = () => {
    const w = innerWidth, h = innerHeight, dpr = Math.min(devicePixelRatio || 1, 1.5);
    renderer.setPixelRatio(dpr); renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    R = w / h < 1 ? 3.4 / Math.max(w / h, 0.55) * 0.85 : 3.4; // in verticale la camera si allontana: la sfera entra intera
    uni.uPx.value = dpr * (piccolo ? 1.3 : 1.6);
  };
  misura(); addEventListener('resize', misura);

  const metti = (theta: number) => { camera.position.set(Math.sin(theta) * R, 0.42, -Math.cos(theta) * R); camera.lookAt(0, 0, 0); };
  const disegna = (t: number) => {
    const k = facile(Math.min(Math.max((t - 0.45) / (DURATA - 0.45), 0), 1)); // 0.45 s: la scintilla nasce ferma, poi il volo
    const theta = k * Math.PI;
    metti(theta);
    uni.uFronte.value = t < 0.45 ? (t / 0.45) * 0.25 : 0.25 + k * (Math.PI + 0.6);
    gArco.setDrawRange(0, Math.round(k * SEG) + 1);
    mArco.opacity = 0.8 * (1 - Math.max(0, (t - DURATA) / 0.8));
    const sp = Math.min(t / 0.45, 1);
    scintilla.position.set(Math.sin(theta) * 1.06, 0, -Math.cos(theta) * 1.06);
    const fine = Math.max(0, t - DURATA);
    uni.uFlash.value = fine > 0 ? Math.exp(-fine * 3.5) : 0;
    scintilla.scale.setScalar((0.25 + sp * 0.35 + uni.uFlash.value * 1.6) * (fine > 0 ? Math.exp(-fine * 1.8) : 1));
    // dopo il volo: respiro lento e voce
    const viva = Math.min(fine, 1);
    sfera.rotation.y = fine * 0.12;
    sfera.scale.setScalar(1 + viva * (Math.sin(t * 1.6) * 0.015 + opz.livello() * 0.18));
    stelle.rotation.y = t * 0.006;
    renderer.render(scena, camera);
  };

  if (opz.ridotto) { // sfera già accesa, vista da davanti, nessun movimento
    const fermo = () => { metti(Math.PI); uni.uFronte.value = 9; gArco.setDrawRange(0, 0); scintilla.visible = false; renderer.render(scena, camera); };
    fermo(); addEventListener('resize', fermo);
    return () => { removeEventListener('resize', fermo); removeEventListener('resize', misura); libera(); };
  }

  let raf = 0, t0 = performance.now(), pausa = 0;
  const giro = (now: number) => { raf = requestAnimationFrame(giro); if (!document.hidden) disegna((now - t0) / 1000); };
  const vis = () => { if (document.hidden) pausa = performance.now(); else if (pausa) { t0 += performance.now() - pausa; pausa = 0; } };
  document.addEventListener('visibilitychange', vis);
  raf = requestAnimationFrame(giro);

  function libera() {
    for (const o of [gPunti, gLinee, gArco, gStelle, mPunti, mLinee, mArco, mStelle, scintilla.material, tex]) o.dispose();
    renderer.dispose();
  }
  return () => { cancelAnimationFrame(raf); document.removeEventListener('visibilitychange', vis); removeEventListener('resize', misura); libera(); };
}
