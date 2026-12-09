// Sentinella: con la pagina aperta ascolta solo la parola «Guardian» e sveglia la conversazione.
// Di base usa l'ascolto locale del bridge (l'audio resta sul PC); il browser solo se il titolare lo ha permesso.
import { LocaleTrascrittore, WebSpeechTrascrittore, type Trascrittore } from './adattatori';

// i riconoscitori italiani scrivono anche «guardiàn», «guardia n», «gardian»
const PAROLA = /\bg(u)?ardi[aà]\s?n\b/i;
export const contieneParola = (testo: string) => PAROLA.test(testo);

export type ModoAscolto = 'locale' | 'browser';

export class Sentinella {
  private tr: Trascrittore | null = null;
  private versione = 0;
  constructor(private sveglia: () => void) {}

  /** Come ascolta; null se non può (niente voce locale e browser non permesso); undefined se un avvio più nuovo l'ha superato. */
  async avvia(browser: boolean): Promise<ModoAscolto | null | undefined> {
    this.ferma();
    const mia = ++this.versione;
    const locale = await LocaleTrascrittore.disponibile();
    if (mia !== this.versione) return undefined; // superata da un avvio più nuovo
    const tr = locale ? new LocaleTrascrittore() : browser && WebSpeechTrascrittore.disponibile() ? new WebSpeechTrascrittore() : null;
    if (!tr) return null;
    this.tr = tr;
    const senti = (t: string) => { if (mia === this.versione && contieneParola(t)) { this.ferma(); this.sveglia(); } };
    try {
      await tr.avvia({ parziale: senti, finale: senti, errore: () => this.ferma() });
    } catch { this.ferma(); return null; }
    if (mia !== this.versione) { tr.ferma(); return undefined; }
    return locale ? 'locale' : 'browser';
  }

  ferma() { this.versione++; this.tr?.ferma(); this.tr = null; }
}
