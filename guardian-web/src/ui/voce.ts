import { useSyncExternalStore } from 'react';
import { erroreMicrofono, LocaleTrascrittore, type Trascrittore, WebSpeechTrascrittore } from '../voce/adattatori';

export const supportoAscolto = WebSpeechTrascrittore.disponibile() || LocaleTrascrittore.supportato();
export const supportoParlato = typeof window !== 'undefined' && 'speechSynthesis' in window;

let stato = { avvio: false, ascolta: false, parla: false, errore: '' as string };
const subs = new Set<() => void>();
const set = (p: Partial<typeof stato>) => { stato = { ...stato, ...p }; subs.forEach((f) => f()); };
let trascrittore: Trascrittore | null = null;
let richiesta = 0;

function chiudi(errore = '') {
  richiesta++;
  trascrittore?.ferma();
  trascrittore = null;
  set({ avvio: false, ascolta: false, errore });
}
export function annullaDettatura() { chiudi(); }

export async function ascolta(onTesto: (t: string) => void) {
  if (!supportoAscolto || stato.avvio || stato.ascolta) return;
  const corrente = ++richiesta;
  set({ avvio: true, errore: '' });
  try {
    const locale = await LocaleTrascrittore.disponibile(8_000);
    if (corrente !== richiesta) return;
    if (!locale && !WebSpeechTrascrittore.disponibile()) {
      chiudi('Il servizio vocale locale non è raggiungibile. Verifica che sia avviato o usa la chat scritta.');
      return;
    }
    trascrittore = locale ? new LocaleTrascrittore() : new WebSpeechTrascrittore(false);
    await trascrittore.avvia({
      pronto: () => { if (corrente === richiesta) set({ avvio: false, ascolta: true }); },
      parziale: () => {},
      finale: (testo) => {
        if (corrente !== richiesta) return;
        chiudi();
        onTesto(testo);
      },
      fine: () => { if (corrente === richiesta) chiudi(); },
      errore: (messaggio) => { if (corrente === richiesta) chiudi(messaggio); },
    });
  } catch (e) {
    if (corrente === richiesta) chiudi(erroreMicrofono(e));
  }
}

export function smettiDiAscoltare() {
  try {
    if (stato.ascolta && trascrittore?.finisci) trascrittore.finisci();
    else chiudi();
  } catch (e) { chiudi(erroreMicrofono(e)); }
}

export function parla(testo: string) {
  if (!supportoParlato) return;
  window.speechSynthesis.cancel();
  const blocchi = testo.slice(0, 2400).match(/[^\n.!?]{1,250}[.!?]?/g)?.map((b) => b.trim()).filter(Boolean) ?? [];
  blocchi.forEach((blocco, i) => {
    const u = new SpeechSynthesisUtterance(blocco);
    u.lang = 'it-IT';
    u.onstart = () => set({ parla: true });
    u.onend = () => { if (i === blocchi.length - 1) set({ parla: false }); };
    u.onerror = () => set({ parla: false });
    window.speechSynthesis.speak(u);
  });
}
export function zitto() { if (supportoParlato) window.speechSynthesis.cancel(); set({ parla: false }); }

export function useVoce() {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => stato, () => stato);
}

/** Orario di silenzio "HH:MM"-"HH:MM" (anche a cavallo della mezzanotte). */
export function inSilenzio(da: string, a: string, ora = new Date()): boolean {
  const m = (s: string) => { const [h, mi] = s.split(':').map(Number); return h * 60 + (mi || 0); };
  const x = ora.getHours() * 60 + ora.getMinutes(); const s = m(da), e = m(a);
  return s <= e ? x >= s && x < e : x >= s || x < e;
}
