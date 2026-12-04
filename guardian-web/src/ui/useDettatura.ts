// F2 = dettatura: tieni premuto (push-to-talk) o tocca (attiva/ferma), Esc annulla. Il testo detto va alla chat di Guardian.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { controllaLocale, dettatura, passoF2, type FaseF2 } from '../voce/dettatura';

/** `invia` riceve il testo detto; `bloccata` dice se un'altra voce (conversazione, microfono) sta già usando il microfono. */
export function useDettatura(invia: (testo: string) => void, bloccata: () => boolean) {
  const stato = useSyncExternalStore(dettatura.iscrivi, () => dettatura.stato, () => dettatura.stato);
  const [chiusura, setChiusura] = useState(false);
  const fase = useRef<FaseF2>('fermo'); const giuA = useRef(0);
  const f = useRef({ invia, bloccata }); f.current = { invia, bloccata };
  useEffect(() => { void controllaLocale(); }, []);
  useEffect(() => {
    const applica = (ev: 'giu' | 'su' | 'esc') => {
      const r = passoF2(fase.current, ev, performance.now() - giuA.current); fase.current = r.fase;
      if (r.azione === 'avvia') dettatura.avvia();
      else if (r.azione === 'annulla') { dettatura.annulla(); setChiusura(false); }
      else if (r.azione === 'invia') { setChiusura(true); void dettatura.termina().then((t) => { setChiusura(false); if (t) f.current.invia(t); }); }
    };
    const giu = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && fase.current !== 'fermo') { e.preventDefault(); e.stopImmediatePropagation(); applica('esc'); return; }
      if (e.key !== 'F2') return;
      e.preventDefault();
      if (e.repeat) return;
      const t = e.target instanceof HTMLElement ? e.target : null;
      if (fase.current === 'fermo' && (f.current.bloccata() || (t?.closest('input, textarea, select, [contenteditable]') && !t.closest('.dock')))) return;
      giuA.current = performance.now(); applica('giu');
    };
    const su = (e: KeyboardEvent) => { if (e.key === 'F2') { e.preventDefault(); applica('su'); } };
    window.addEventListener('keydown', giu, true); window.addEventListener('keyup', su, true);
    return () => {
      window.removeEventListener('keydown', giu, true);
      window.removeEventListener('keyup', su, true);
      fase.current = 'fermo';
      dettatura.annulla();
    };
  }, []);
  return { ...stato, chiusura };
}
