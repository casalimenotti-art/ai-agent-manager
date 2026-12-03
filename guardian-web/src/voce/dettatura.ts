// Dettatura da tastiera (F2): riusa i trascrittori di adattatori.ts (locale sul PC se c'è il servizio, altrimenti Web Speech).
import { FintoTrascrittore, LocaleTrascrittore, WebSpeechTrascrittore, vocaFintaAttiva, type Trascrittore } from './adattatori';

export const SOGLIA_BREVE_MS = 300;
export type FaseF2 = 'fermo' | 'tenuto' | 'mano';
export type AzioneF2 = 'avvia' | 'invia' | 'annulla' | null;
/** Macchina a stati di F2: tieni premuto = push-to-talk, tocco breve = attiva/ferma a mano, Esc = annulla. */
export function passoF2(fase: FaseF2, ev: 'giu' | 'su' | 'esc', durataMs = 0): { fase: FaseF2; azione: AzioneF2 } {
  if (ev === 'esc') return { fase: 'fermo', azione: fase === 'fermo' ? null : 'annulla' };
  if (ev === 'giu') return fase === 'fermo' ? { fase: 'tenuto', azione: 'avvia' } : { fase: 'fermo', azione: 'invia' };
  if (fase !== 'tenuto') return { fase, azione: null };
  return durataMs < SOGLIA_BREVE_MS ? { fase: 'mano', azione: null } : { fase: 'fermo', azione: 'invia' };
}

export interface StatoDett { attiva: boolean; testo: string; errore: string }
const CODA_MS = 900; // dopo il rilascio lascia chiudere l'ultima frase
let locale = false;
/** Da chiamare una volta: sapere se il servizio vocale locale risponde, senza aspettare alla pressione del tasto. */
export const controllaLocale = () => LocaleTrascrittore.disponibile().then((v) => { locale = v; });
export const dettaturaDisponibile = () => vocaFintaAttiva() || locale || WebSpeechTrascrittore.disponibile();
const attesa = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms));

class Dettatura {
  stato: StatoDett = { attiva: false, testo: '', errore: '' };
  private subs = new Set<() => void>();
  private tr: Trascrittore | null = null; private pronto: Promise<void> = Promise.resolve();
  private finali: string[] = []; private parz = '';
  iscrivi = (f: () => void) => { this.subs.add(f); return () => { this.subs.delete(f); }; };
  private set(p: Partial<StatoDett>) { this.stato = { ...this.stato, ...p }; this.subs.forEach((f) => f()); }
  private testo() { return [...this.finali, this.parz && this.parz !== '…' ? this.parz : ''].filter(Boolean).join(' ').trim(); }

  avvia() {
    if (this.tr) return;
    const tr = vocaFintaAttiva() ? new FintoTrascrittore() : locale ? new LocaleTrascrittore() : WebSpeechTrascrittore.disponibile() ? new WebSpeechTrascrittore() : null;
    if (!tr) { this.set({ errore: 'Dettatura non disponibile: questo browser non supporta il riconoscimento vocale.' }); return; }
    this.tr = tr; this.finali = []; this.parz = ''; this.set({ attiva: true, testo: '', errore: '' });
    this.pronto = tr.avvia({
      parziale: (t) => { this.parz = t; this.set({ testo: this.testo() }); },
      finale: (t) => { this.finali.push(t); this.parz = ''; this.set({ testo: this.testo() }); },
      errore: (m) => { this.chiudi(); this.set({ errore: m }); },
    }).catch((e) => { this.chiudi(); this.set({ errore: e instanceof Error && /denied|not allowed|permission/i.test(e.message)
      ? 'Permesso del microfono negato: consentilo dalle impostazioni del sito.' : 'Microfono non disponibile.' }); });
  }
  /** Rilascio: aspetta la coda, poi restituisce il testo detto ("" se niente o se già chiusa per errore). */
  async termina(): Promise<string> {
    if (!this.tr) return '';
    await this.pronto; await attesa(CODA_MS);
    for (let i = 0; i < 40 && this.parz === '…'; i++) await attesa(100); // il servizio locale sta ancora trascrivendo
    const t = this.testo(); this.chiudi(); return t;
  }
  annulla() { this.chiudi(); }
  private chiudi() { this.tr?.ferma(); this.tr = null; this.finali = []; this.parz = ''; this.set({ attiva: false, testo: '' }); }
}
export const dettatura = new Dettatura();
