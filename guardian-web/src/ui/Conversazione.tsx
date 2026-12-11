// Modalità conversazione: pulsante, barra dei sottotitoli e collegamento del motore alla risposta di Guardian.
import { AudioLines, Brain, Lock, PhoneOff, Square } from 'lucide-react';
import { cervelloOnline } from '../logic/status';
import { useEffect, useSyncExternalStore } from 'react';
import { LocaleTrascrittore } from '../voce/adattatori';
import { conversazioneSupportata, motore, segnaLocaleDisponibile } from '../voce/motore';

// Livello A prima del browser: se il servizio vocale del bridge risponde su questo PC, l'audio resta qui.
motore.preferisci(async () => {
  const ok = await LocaleTrascrittore.disponibile(); segnaLocaleDisponibile(ok);
  return ok ? new LocaleTrascrittore() : null;
});
import { perLaVoce } from '../voce/vad';
import { useG } from '../state';
import { useRispondi } from './useRispondi';

export function useConversazione() {
  return useSyncExternalStore(motore.iscrivi, () => motore.stato, () => motore.stato);
}

const ETICHETTE = { spento: '', avvio: 'Accendo il microfono…', ascolto: 'Ti ascolto', elaborazione: 'Ci penso…', parla: 'Guardian parla' };

export function StatoCervello() {
  const { snap } = useG();
  const on = cervelloOnline(snap?.cervello);
  return (
    <span className={`pill ${on ? 'ok' : ''}`} title={on ? "Le domande aperte le legge un'intelligenza artificiale sul PC del titolare (risponde soltanto, non agisce)"
      : "Senza l'assistente IA Guardian risponde solo dai dati della dashboard. Si accende dal PC del titolare."}>
      <Brain aria-hidden />{on ? 'Assistente IA attivo' : 'Assistente IA spento · rispondo dai dati'}</span>
  );
}

export function MotivoConversazione({ id }: { id: string }) {
  if (conversazioneSupportata()) return null;
  return (
    <p id={id} className="dim" style={{ margin: '0 0 var(--s-1)', padding: 'var(--s-1) var(--s-2)', background: 'var(--surface-1)', borderRadius: 'var(--r-2)', fontSize: 'var(--fs-sm)' }}>
      Questo browser non supporta la conversazione vocale. Prova Chrome o Edge.
    </p>
  );
}

export function PulsanteConversazione({ compatto = false, idMotivo }: { compatto?: boolean; idMotivo: string }) {
  const s = useConversazione();
  const rispondi = useRispondi();
  const ok = conversazioneSupportata();
  const attiva = s.fase !== 'spento';
  const titolo = !ok ? undefined
    : attiva ? 'Termina la conversazione' : 'Conversazione a voce: parli e Guardian ti risponde a voce (mani libere)';
  const avvia = () => void motore.avvia(async (t) => { const r = await rispondi(t); return typeof r === 'string' ? perLaVoce(r) : r; });
  return (
    <button type="button" className={`btn ${compatto ? 'icon' : 'primary conv-btn'} ${attiva ? 'conv-on' : ''}`} disabled={!ok} title={titolo}
      aria-label={attiva ? 'Termina la conversazione' : 'Avvia la conversazione a voce'} aria-pressed={attiva} aria-describedby={ok ? undefined : idMotivo}
      onClick={() => (attiva ? motore.ferma() : avvia())}>
      {attiva ? <PhoneOff size={compatto ? 17 : 18} aria-hidden /> : <AudioLines size={compatto ? 17 : 18} aria-hidden />}
      {!compatto && (attiva ? 'Termina conversazione' : 'Conversazione')}
    </button>
  );
}

export function BarraConversazione() {
  const s = useConversazione();
  const { pannello, paletteAperta } = useG();
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if (e.key === 'Escape' && motore.stato.fase !== 'spento' && !pannello && !paletteAperta) { e.stopImmediatePropagation(); motore.ferma(); } };
    window.addEventListener('keydown', f, true); return () => window.removeEventListener('keydown', f, true);
  }, [pannello, paletteAperta]);
  if (s.fase === 'spento') return s.errore ? <div className="err" role="alert" style={{ marginBottom: 6 }}>{s.errore}</div> : null;
  const mostraDetto = !s.parziale && s.fase === 'ascolto' && s.detto;
  return (
    <div className="conv-barra" role="region" aria-label="Conversazione a voce" data-fase={s.fase}>
      <div className="row between">
        <span className="row" style={{ gap: 8 }}>
          <span className="conv-onde" aria-hidden><i /><i /><i /><i /></span>
          <b>{ETICHETTE[s.fase]}</b>
          <span className={`pill ${s.privato ? 'ok' : ''}`} title={s.privato ? "L'audio resta sul tuo PC" : "Il browser può inviare l'audio ai suoi server per il riconoscimento"}>
            {s.privato && <Lock aria-hidden />}{s.trascrittore}{s.privato ? ' · privato' : ''}</span>
        </span>
        <span className="row" style={{ gap: 6 }}>
          {s.fase === 'parla' && <button className="btn sm" onClick={() => motore.interrompi(false)}><Square size={14} aria-hidden />Silenzio</button>}
          <button className="btn sm danger" onClick={() => motore.ferma()}><PhoneOff size={14} aria-hidden />Termina</button>
        </span>
      </div>
      <div className="conv-sub">
        {s.parziale && <span className="tu" aria-hidden="true">«{s.parziale}…»</span>}
        <span className={mostraDetto ? 'tu dim' : 'sr-only'} aria-live="polite" aria-atomic="true">{s.detto ? `Hai detto: «${s.detto}»` : ''}</span>
        <span className={s.fraseGuardian ? 'lui' : 'sr-only'} aria-live="polite" aria-atomic="true">{s.fraseGuardian}</span>
        {!s.parziale && !s.fraseGuardian && s.fase === 'ascolto' && !s.detto && <span className="dim">Parla pure. Di' «basta» per chiudere, «silenzio» per zittirmi. Puoi interrompermi parlando.</span>}
      </div>
      {s.errore && <div className="err" role="alert">{s.errore}</div>}
    </div>
  );
}
