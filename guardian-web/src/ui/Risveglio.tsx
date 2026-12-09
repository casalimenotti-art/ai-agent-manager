// Accensione di Guardian: all'apertura (una volta per sessione) e ogni volta che il titolare dice «Guardian»
// la scena si apre a schermo intero: la scintilla nasce dietro la sfera neurale, la camera gira di 180° e Guardian si accende.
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

const ENTRATA_MS = 3600;
const fermo = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const ETICHETTE = { spento: 'Mi accendo…', avvio: 'Accendo il microfono…', ascolto: 'Ti ascolto', elaborazione: 'Ci penso…', parla: '' };

/** Scena 3D dell'accensione (Three caricato solo quando serve). */
function useScena(cv: React.RefObject<HTMLCanvasElement | null>, acceso: boolean) {
  useEffect(() => {
    const c = cv.current;
    if (!acceso || !c) return;
    let ferma: (() => void) | undefined, via = false;
    void import('./accensione3d').then(({ avviaAccensione }) => {
      if (!via) ferma = avviaAccensione(c, { ridotto: fermo(), livello: () => motore.stato.livello });
    });
    return () => { via = true; ferma?.(); };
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
  useScena(cv, scena !== null);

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

  // ogni conversazione a voce (bottone, F2 o parola) accende Guardian a schermo intero; l'entrata in corso lascia il posto
  useEffect(() => {
    if (conv.fase === 'avvio' && scena !== 'risveglio') { partita.current = false; setScena('risveglio'); }
  }, [conv.fase, scena]);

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
    <div className={`spia-parola ${modo ? 'aperta' : 'spenta'}`} role="status">
      {modo ? <><span className="spia-punto" aria-hidden /><Mic size={14} aria-hidden /><span className="spia-lungo">Microfono aperto: aspetto «Guardian»{modo === 'locale' ? ' · audio solo sul PC' : ' · ascolto del browser'}</span><span className="spia-corto">In ascolto «Guardian»</span></>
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
