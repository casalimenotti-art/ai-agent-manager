// Accensione di Guardian: all'apertura (una volta per sessione) e ogni volta che il titolare dice «Guardian»
// la scena si apre a schermo intero: stelle che corrono verso il centro e il nucleo che si accende.
// Dopo il risveglio la scena resta finché dura la conversazione (sottotitoli, Termina). Movimento ridotto: niente corsa.
import { Mic, MicOff, PhoneOff } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { leggiPreferenze, salvaPreferenze } from '../state';
import { motore } from '../voce/motore';
import { Sentinella, type ModoAscolto } from '../voce/risveglio';
import { perLaVoce } from '../voce/vad';
import { useConversazione } from './Conversazione';
import { useRispondi } from './useRispondi';

const ENTRATA_MS = 2400;
const fermo = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const ETICHETTE = { spento: 'Mi accendo…', avvio: 'Accendo il microfono…', ascolto: 'Ti ascolto', elaborazione: 'Ci penso…', parla: '' };

/** Stelle in prospettiva su canvas 2D: corsa forte all'inizio, poi deriva lenta. Un solo ciclo, si ferma a scheda nascosta. */
function useCielo(cv: React.RefObject<HTMLCanvasElement | null>, acceso: boolean) {
  useEffect(() => {
    const c = cv.current; const cx = c?.getContext('2d');
    if (!acceso || !c || !cx) return;
    let W = 0, H = 0, raf = 0, prima = performance.now();
    const t0 = prima, nuova = (z?: number) => ({ x: (Math.random() - 0.5) * 2, y: (Math.random() - 0.5) * 2, z: z ?? Math.random() });
    let stelle: ReturnType<typeof nuova>[] = [];
    const misura = () => {
      const dpr = Math.min(devicePixelRatio || 1, 1.5); // 60 fps anche sul telefono
      W = innerWidth; H = innerHeight; c.width = W * dpr; c.height = H * dpr; cx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const n = Math.min(420, Math.round((W * H) / 3200));
      while (stelle.length < n) stelle.push(nuova()); stelle = stelle.slice(0, n);
    };
    const disegna = (scia: number) => {
      cx.clearRect(0, 0, W, H);
      const f = Math.max(W, H) * 0.5, mx = W / 2, my = H / 2;
      cx.strokeStyle = cx.fillStyle = '#DCEBFF';
      for (const s of stelle) {
        const px = mx + (s.x / s.z) * f * 0.5, py = my + (s.y / s.z) * f * 0.5;
        if (px < -20 || px > W + 20 || py < -20 || py > H + 20) continue;
        const r = Math.max(0.4, (1 - s.z) * 1.8);
        cx.globalAlpha = Math.min(1, (1 - s.z) * 1.4);
        if (scia > 0.02) {
          const z2 = s.z + scia * s.z;
          cx.lineWidth = r; cx.beginPath(); cx.moveTo(px, py); cx.lineTo(mx + (s.x / z2) * f * 0.5, my + (s.y / z2) * f * 0.5); cx.stroke();
        } else { cx.beginPath(); cx.arc(px, py, r, 0, 6.283); cx.fill(); }
      }
      cx.globalAlpha = 1;
    };
    misura(); addEventListener('resize', misura);
    if (fermo()) { disegna(0); return () => removeEventListener('resize', misura); }
    const giro = (t: number) => {
      if (document.hidden) { prima = t; raf = requestAnimationFrame(giro); return; }
      const dt = Math.min((t - prima) / 16.7, 3); prima = t;
      const k = Math.min((t - t0) / 1800, 1), corsa = (1 - k) ** 3 * 0.05;
      for (const s of stelle) { s.z -= (0.0008 + corsa) * dt; if (s.z <= 0.02) Object.assign(s, nuova(1)); }
      disegna(corsa);
      raf = requestAnimationFrame(giro);
    };
    raf = requestAnimationFrame(giro);
    return () => { cancelAnimationFrame(raf); removeEventListener('resize', misura); };
  }, [cv, acceso]);
}

export function Risveglio() {
  const conv = useConversazione();
  const rispondi = useRispondi();
  const [pref, setPref] = useState(leggiPreferenze);
  const [scena, setScena] = useState<'entrata' | 'risveglio' | null>(() => (sessionStorage.getItem('guardian.entrata') || fermo() ? null : 'entrata'));
  const [modo, setModo] = useState<ModoAscolto | null>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const termina = useRef<HTMLButtonElement>(null);
  const partita = useRef(false);
  const rispondiRef = useRef(rispondi); rispondiRef.current = rispondi;
  useCielo(cv, scena !== null);

  useEffect(() => { const f = () => setPref(leggiPreferenze()); window.addEventListener('guardian:preferenze', f); return () => window.removeEventListener('guardian:preferenze', f); }, []);

  // entrata all'apertura: una volta per sessione, si salta con un tasto o un tocco
  useEffect(() => {
    if (scena !== 'entrata') return;
    sessionStorage.setItem('guardian.entrata', '1');
    const fine = () => setScena((s) => (s === 'entrata' ? null : s));
    const t = setTimeout(fine, ENTRATA_MS);
    window.addEventListener('keydown', fine); window.addEventListener('pointerdown', fine);
    return () => { clearTimeout(t); window.removeEventListener('keydown', fine); window.removeEventListener('pointerdown', fine); };
  }, [scena]);

  // la sentinella ascolta solo a conversazione spenta e pagina visibile (il microfono non è mai doppio)
  const sentinella = useRef<Sentinella | null>(null);
  useEffect(() => {
    const s = new Sentinella(() => {
      setScena('risveglio'); partita.current = false;
      void document.documentElement.requestFullscreen?.().catch(() => { /* senza un gesto il browser può rifiutare: la scena copre comunque tutto */ });
      void motore.avvia(async (t) => { const r = await rispondiRef.current(t); return typeof r === 'string' ? perLaVoce(r) : r; });
    });
    sentinella.current = s;
    return () => s.ferma();
  }, []);
  useEffect(() => {
    const s = sentinella.current;
    if (!s) return;
    const accendi = () => {
      if (pref.parolaGuardian && conv.fase === 'spento' && !document.hidden) void s.avvia(pref.parolaBrowser).then((m) => { if (m !== undefined) setModo(m); });
      else { s.ferma(); setModo(null); }
    };
    accendi();
    document.addEventListener('visibilitychange', accendi);
    return () => { document.removeEventListener('visibilitychange', accendi); s.ferma(); };
  }, [pref.parolaGuardian, pref.parolaBrowser, conv.fase]);

  // finita la conversazione si chiude la scena
  useEffect(() => {
    if (scena !== 'risveglio') return;
    if (conv.fase !== 'spento') { partita.current = true; termina.current?.focus(); return; }
    if (partita.current || conv.errore) {
      setScena(null);
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    }
  }, [scena, conv.fase, conv.errore]);

  useEffect(() => {
    if (scena !== 'risveglio') return;
    const f = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); motore.ferma(); } };
    window.addEventListener('keydown', f, true); return () => window.removeEventListener('keydown', f, true);
  }, [scena]);

  const cambia = (p: Partial<typeof pref>) => salvaPreferenze({ ...pref, ...p });

  const spia = pref.parolaGuardian && (
    <div className="spia-parola" role="status">
      {modo ? <><span className="spia-punto" aria-hidden /><Mic size={14} aria-hidden />Microfono aperto: aspetto «Guardian»{modo === 'locale' ? ' · audio solo sul PC' : ' · ascolto del browser'}</>
        : <><MicOff size={14} aria-hidden />«Guardian» non attivo: serve la voce locale sul PC</>}
      {!modo && !pref.parolaBrowser && <button type="button" className="btn sm" onClick={() => cambia({ parolaBrowser: true })}
        title="Il riconoscimento di Chrome invia l'audio ai server di Google">Usa il browser</button>}
      <button type="button" className="btn sm" onClick={() => cambia({ parolaGuardian: false })}>Spegni</button>
    </div>
  );

  return (<>
    {spia}
    {scena && createPortal(
      <div className={`accensione ${scena}`} data-fase={conv.fase} role={scena === 'risveglio' ? 'dialog' : undefined}
        aria-modal={scena === 'risveglio' || undefined} aria-label={scena === 'risveglio' ? 'Guardian acceso: conversazione a voce' : undefined}
        aria-hidden={scena === 'entrata' || undefined}>
        <canvas ref={cv} className="acc-cielo" aria-hidden />
        <div className="acc-nucleo" aria-hidden><i /><i /><i /><b /></div>
        <p className="acc-nome">GUARDIAN</p>
        {scena === 'risveglio' && (
          <div className="acc-voce">
            <p className="acc-stato" aria-live="polite">{conv.fraseGuardian || conv.parziale || ETICHETTE[conv.fase]}</p>
            {conv.detto && !conv.parziale && <p className="acc-detto">Hai detto: «{conv.detto}»</p>}
            {conv.errore && <p className="err" role="alert">{conv.errore}</p>}
            <button ref={termina} type="button" className="btn" onClick={() => motore.ferma()}><PhoneOff size={16} aria-hidden />Termina</button>
          </div>
        )}
      </div>, document.body)}
  </>);
}
