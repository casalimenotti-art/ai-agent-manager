// Pianeti degli strumenti e navicelle degli agenti dentro la scena 3D di ThreeBrain. Pool fissi (8 + 12): nessuna allocazione per frame.
import type * as THREE_NS from 'three';
import type { Navicella, Pianeta, PianetaVivo } from '../logic/orbite';
import { PIANETI } from '../logic/orbite';

type T = typeof THREE_NS;
const SIMBOLO: Record<Pianeta, string> = { web: 'W', codice: '</>', terminale: '>_', github: 'G', database: 'DB', whatsapp: 'WA', gmail: 'M', calendar: '31' };
const ORDINE: Pianeta[] = ['web', 'codice', 'terminale', 'github', 'database', 'whatsapp', 'gmail', 'calendar'];
const SCIA = 14;

/** Lettera neon su sfondo trasparente: va su uno sprite, quindi guarda sempre la telecamera e non si deforma. */
function lettera(THREE: T, id: Pianeta) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d')!; const col = '#cfd6e4';
  g.font = `bold ${SIMBOLO[id].length > 2 ? 46 : 64}px ui-monospace, Consolas, monospace`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.shadowColor = col; g.shadowBlur = 18; g.fillStyle = col; g.fillText(SIMBOLO[id], 64, 66); // alone colorato
  g.shadowBlur = 4; g.fillStyle = '#ffffff'; g.fillText(SIMBOLO[id], 64, 66); // cuore bianco della lettera
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/** Luna irregolare: icosaedro con bozzi e crateri, luce e ombra "cotte" nei colori dei vertici (niente luci in scena). */
function luna(THREE: T, seme: number) {
  const geo = new THREE.IcosahedronGeometry(0.2, 3); const pos = geo.attributes.position as THREE_NS.BufferAttribute;
  const v = new THREE.Vector3(); const luce = new THREE.Vector3(-0.5, 0.6, 0.65).normalize();
  const crateri = Array.from({ length: 6 }, (_, k) => new THREE.Vector3(Math.sin(seme * 7 + k * 3.1), Math.cos(seme * 3 + k * 1.7), Math.sin(seme + k * 5.3)).normalize());
  const scuro = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).normalize();
    let r = 1 + 0.07 * Math.sin(v.x * 5 + seme) * Math.cos(v.y * 4 - seme) + 0.04 * Math.sin((v.z + v.x) * 9 + seme * 2); // forma storta
    let buco = 0;
    for (const c of crateri) { const d = v.distanceTo(c); if (d < 0.38) { r -= 0.06 * (1 - d / 0.38) ** 2; buco = Math.max(buco, 1 - d / 0.38); } }
    scuro[i] = buco; pos.setXYZ(i, v.x * 0.2 * r, v.y * 0.2 * r, v.z * 0.2 * r);
  }
  geo.computeVertexNormals();
  const n = geo.attributes.normal as THREE_NS.BufferAttribute; const col = new THREE.Color(0xaab2c0); // tutte grigie: lune vere
  const colori = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(n, i); const l = (0.16 + 0.84 * Math.max(0, v.dot(luce))) * (1 - 0.45 * scuro[i]);
    colori.set([col.r * l, col.g * l, col.b * l], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colori, 3));
  return geo;
}

export function creaOrbite(THREE: T, padre: THREE_NS.Object3D) {
  const gruppo = new THREE.Group(); padre.add(gruppo);
  let rOrbita = 1.45; let conPianeti = true; // aggiornati da misura() quando cambia la grandezza del nucleo
  const geoAlone = new THREE.SphereGeometry(0.29, 20, 14);
  const pianeti = new Map<Pianeta, { mesh: THREE_NS.Mesh; alone: THREE_NS.Mesh; mat: THREE_NS.MeshBasicMaterial; aloneMat: THREE_NS.MeshBasicMaterial;
    segno: THREE_NS.Sprite; segnoMat: THREE_NS.SpriteMaterial; nato: number; morto: number; pos: THREE_NS.Vector3; a: number }>();
  ORDINE.forEach((id, i) => {
    // posto fisso per ogni pianeta, metà a destra e metà a sinistra del nucleo (mai davanti: titolare 11/12)
    const a = (i % 2 ? Math.PI : 0) + (Math.floor(i / 2) - 1.5) * 0.32;
    const pos = new THREE.Vector3();
    const mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0 });
    const aloneMat = new THREE.MeshBasicMaterial({ color: 0xcfd6e4, transparent: true, opacity: 0, side: THREE.BackSide, blending: THREE.AdditiveBlending, depthWrite: false });
    const segnoMat = new THREE.SpriteMaterial({ map: lettera(THREE, id), transparent: true, opacity: 0, depthWrite: false });
    const mesh = new THREE.Mesh(luna(THREE, i + 1), mat); const alone = new THREE.Mesh(geoAlone, aloneMat); const segno = new THREE.Sprite(segnoMat);
    mesh.position.copy(pos); alone.position.copy(pos); mesh.visible = alone.visible = segno.visible = false;
    mesh.userData = { tipo: 'pianeta', id, nome: PIANETI[id].nome };
    gruppo.add(mesh, alone, segno); pianeti.set(id, { mesh, alone, mat, aloneMat, segno, segnoMat, nato: -1, morto: -1, pos, a });
  });

  // agenti = sfere di energia: piccolo nucleo bianco + alone colorato additivo (sprite, sempre rotondo) + scia
  const geoNave = new THREE.SphereGeometry(0.032, 12, 8);
  const tela = document.createElement('canvas'); tela.width = tela.height = 64; const tg = tela.getContext('2d')!;
  const sfum = tg.createRadialGradient(32, 32, 0, 32, 32, 32); sfum.addColorStop(0, 'rgba(255,255,255,1)'); sfum.addColorStop(0.25, 'rgba(255,255,255,0.55)'); sfum.addColorStop(1, 'rgba(255,255,255,0)');
  tg.fillStyle = sfum; tg.fillRect(0, 0, 64, 64); const bagliore = new THREE.CanvasTexture(tela);
  const telaAnello = document.createElement('canvas'); telaAnello.width = telaAnello.height = 64; const ta = telaAnello.getContext('2d')!;
  ta.strokeStyle = '#fff'; ta.lineWidth = 6; ta.beginPath(); ta.arc(32, 32, 26, 0, Math.PI * 2); ta.stroke(); const cerchio = new THREE.CanvasTexture(telaAnello);
  const navi = Array.from({ length: 12 }, (_, i) => {
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0 });
    const mesh = new THREE.Mesh(geoNave, mat); mesh.visible = false;
    const aloneMat = new THREE.SpriteMaterial({ map: bagliore, color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
    const alone = new THREE.Sprite(aloneMat); mesh.add(alone);
    const anelloMat = new THREE.SpriteMaterial({ map: cerchio, color: 0xffffff, transparent: true, opacity: 0, depthWrite: false });
    const anello = new THREE.Sprite(anelloMat); anello.scale.setScalar(0.12); mesh.add(anello); // colore del PC: di chi è l'agente
    const scia = new THREE.BufferGeometry(); scia.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SCIA * 3), 3));
    const sciaMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending });
    const linea = new THREE.Line(scia, sciaMat); linea.frustumCulled = false;
    gruppo.add(mesh, linea);
    return { mesh, mat, alone, aloneMat, anelloMat, linea, sciaMat, fase: i * 0.83, pos: new THREE.Vector3(), prima: true, agentId: '' };
  });
  const meta = new THREE.Vector3(); const BIANCO = new THREE.Color(0xffffff);

  /** Un frame: `now` in ms (performance), `t` in secondi. */
  function anima(now: number, t: number, ridotto: boolean, vivi: PianetaVivo[], navicelle: Navicella[]) {
    const presenti = new Map(vivi.map((p) => [p.id, p]));
    for (const [id, p] of pianeti) {
      const v = presenti.get(id);
      if (v && !v.morente) { if (p.nato < 0) { p.nato = now; p.morto = -1; } }
      else if (p.nato >= 0 && p.morto < 0) p.morto = now; // nasce, si usa, esplode
      let scala = 0, opac = 0, alone = 0;
      if (p.nato >= 0 && p.morto < 0) {
        const u = Math.min(1, (now - p.nato) / 600); scala = ridotto ? 1 : 1 - (1 - u) ** 3; opac = 1;
        alone = (v?.inUso ? 0.35 + 0.2 * Math.sin(t * 4) : 0.15);
      } else if (p.morto >= 0) {
        const u = (now - p.morto) / 650;
        if (u >= 1 || ridotto) { p.nato = -1; p.morto = -1; } else { scala = 1 + u * 0.9; opac = 1 - u; alone = 0.8 * (1 - u); } // lampo di uscita
      }
      p.mesh.visible = p.alone.visible = conPianeti && opac > 0;
      p.mesh.scale.setScalar(scala); p.alone.scale.setScalar(scala * (1 + 0.08 * Math.sin(t * 2)));
      p.mat.opacity = opac; p.aloneMat.opacity = alone; p.mesh.rotation.y = t * 0.4; p.mesh.rotation.x = t * 0.13;
      const o = t * 0.9 + p.pos.x; // la lettera è in orbita attorno alla sua luna
      p.segno.visible = conPianeti && opac > 0; p.segno.position.set(p.pos.x + Math.cos(o) * 0.3 * scala, p.pos.y + 0.06 + Math.sin(o * 0.5) * 0.04, p.pos.z + Math.sin(o) * 0.3 * scala);
      p.segno.scale.setScalar(0.34 * Math.max(0.01, scala)); p.segnoMat.opacity = opac;
    }
    navi.forEach((n, i) => {
      const dati = navicelle[i];
      n.mesh.visible = n.linea.visible = !!dati;
      if (!dati) { n.prima = true; return; }
      if (n.agentId !== dati.agentId) { n.agentId = dati.agentId; n.prima = true; }
      n.mat.color.set(dati.colore).lerp(BIANCO, 0.55); n.aloneMat.color.set(dati.colore); n.sciaMat.color.set(dati.colore);
      n.anelloMat.color.set(dati.colorePC); n.anelloMat.opacity = 0.95; n.mesh.userData = { tipo: 'agente', agentId: dati.agentId };
      const p = dati.verso && conPianeti ? pianeti.get(dati.verso) : undefined;
      const a = t * (p ? 1.6 : 0.35) + n.fase;
      if (p && p.nato >= 0) meta.set(p.pos.x + Math.cos(a) * 0.36, p.pos.y + Math.sin(a) * 0.36 * 0.6, p.pos.z + Math.sin(a) * 0.2); // atterrato: gira attorno al pianeta
      else meta.set(Math.cos(a) * rOrbita, Math.sin(a * 1.3) * 0.35, Math.sin(a) * rOrbita * 0.6); // libera: in orbita appena fuori dal nucleo
      if (n.prima || ridotto) { n.pos.copy(meta); n.prima = false; } else n.pos.lerp(meta, 0.045);
      n.mesh.position.copy(n.pos); n.mat.opacity = 1;
      const battito = p ? 1.2 + 0.35 * Math.sin(t * 7 + n.fase) : 1 + 0.15 * Math.sin(t * 2.5 + n.fase); // al lavoro pulsa più forte
      n.alone.scale.setScalar(ridotto ? 0.2 : 0.2 * battito); n.aloneMat.opacity = 0.9;
      const attr = n.linea.geometry.attributes.position as THREE_NS.BufferAttribute; const arr = attr.array as Float32Array;
      arr.copyWithin(3, 0, (SCIA - 1) * 3); arr[0] = n.pos.x; arr[1] = n.pos.y; arr[2] = n.pos.z; attr.needsUpdate = true;
      n.sciaMat.opacity = ridotto ? 0 : 0.55;
    });
  }

  /** Oggetti cliccabili (pianeti visibili e navicelle) per il raycast dello zoom. */
  const cliccabili = () => [...[...pianeti.values()].filter((p) => p.mesh.visible).map((p) => p.mesh), ...navi.filter((n) => n.mesh.visible).map((n) => n.mesh)];
  const chiudi = () => { geoAlone.dispose(); geoNave.dispose(); pianeti.forEach((p) => { p.mesh.geometry.dispose(); p.mat.dispose(); p.aloneMat.dispose(); p.segnoMat.map?.dispose(); p.segnoMat.dispose(); });
    navi.forEach((n) => { n.mat.dispose(); n.aloneMat.dispose(); n.anelloMat.dispose(); n.sciaMat.dispose(); n.linea.geometry.dispose(); }); bagliore.dispose(); cerchio.dispose(); padre.remove(gruppo); };
  /** rNucleo = raggio del nucleo nello spazio di `padre`. Pianeti ai lati, fuori dal disco; senza spazio ai lati (telefono) non si mostrano. */
  function misura(rNucleo: number, spazioAiLati: boolean) {
    rOrbita = rNucleo + 0.35; conPianeti = spazioAiLati;
    const r = rNucleo + 0.6;
    pianeti.forEach((p) => { p.pos.set(Math.cos(p.a) * r, Math.sin(p.a) * r, Math.sin(p.a * 2) * 0.3); p.mesh.position.copy(p.pos); p.alone.position.copy(p.pos); });
  }

  return { anima, cliccabili, chiudi, misura };
}
