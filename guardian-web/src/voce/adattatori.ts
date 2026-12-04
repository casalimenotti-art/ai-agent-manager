import { parolaDetta } from '../volto/segnali';
// Adattatori della conversazione: ascolto (trascrittori), parlato (TTS) e livello del microfono.
// Livello A (locale, privato) arriva con il bridge (ondata 3); livello B = Web Speech del browser; "finto" solo per i test in demo.
import { rms, Vad } from './vad';
import { ricampiona, unisci, wav16 } from './wav';

export interface Trascrittore {
  readonly nome: string; readonly privato: boolean;
  avvia(cb: { parziale: (t: string) => void; finale: (t: string) => void; errore: (m: string) => void;
    pronto?: () => void; fine?: () => void }, sorgente?: MediaStream): Promise<void>;
  ferma(): void;
  finisci?(): void;
  /** Smette di ascoltare mentre Guardian parla (non si sente da solo); il barge-in usa il livello del microfono. */
  pausa(): void; riprendi(): void;
}
export interface Parlatore { parla(frase: string): Promise<void>; zitto(): void; readonly nome: string }

type Rec = { lang: string; interimResults: boolean; continuous: boolean; start(): void; stop(): void; abort(): void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onstart: (() => void) | null; onend: (() => void) | null; onerror: ((e: { error: string }) => void) | null };
const W = typeof window !== 'undefined' ? (window as unknown as Record<string, unknown>) : {};
const RecCtor = (W.SpeechRecognition || W.webkitSpeechRecognition) as (new () => Rec) | undefined;

function erroreRiconoscimento(codice: string): string {
  if (codice === 'network' || codice === 'service-not-allowed') {
    return 'La trascrizione del browser non risponde. Apri Guardian in Chrome o Safari sul Mac, oppure usa la dettatura di macOS nella chat.';
  }
  if (codice === 'not-allowed') return erroreMicrofono({ name: 'NotAllowedError' });
  if (codice === 'audio-capture') return erroreMicrofono({ name: 'NotFoundError' });
  if (codice === 'language-not-supported') return 'La trascrizione in italiano non è disponibile in questo browser.';
  return 'Trascrizione interrotta. Riprova o usa la chat scritta.';
}

export function erroreMicrofono(errore: unknown): string {
  const nome = errore && typeof errore === 'object' && 'name' in errore ? errore.name : '';
  if (nome === 'NotAllowedError' || nome === 'PermissionDeniedError' || nome === 'SecurityError') {
    return 'Permesso microfono negato. Consenti il microfono per Guardian nelle impostazioni del sito e riprova.';
  }
  if (nome === 'NotFoundError' || nome === 'DevicesNotFoundError') {
    return 'Microfono assente. Seleziona un ingresso audio nelle impostazioni del dispositivo e riprova.';
  }
  if (nome === 'NotReadableError') return 'Microfono occupato o non leggibile. Chiudi le app che lo usano e riprova.';
  return errore instanceof Error && errore.message ? errore.message : 'Microfono non disponibile. Riprova o usa la chat scritta.';
}

export class WebSpeechTrascrittore implements Trascrittore {
  readonly nome = 'Ascolto del browser'; readonly privato = false; // Chrome invia l'audio ai server di Google
  private rec: Rec | null = null; private attivo = false; private inPausa = false;
  constructor(private readonly continuo = true) {}
  static disponibile() { return !!RecCtor; }
  async avvia(cb: Parameters<Trascrittore['avvia']>[0]) {
    if (!RecCtor) throw new Error('Riconoscimento vocale non supportato da questo browser.');
    this.attivo = true;
    const r = new RecCtor(); this.rec = r;
    r.lang = 'it-IT'; r.interimResults = this.continuo; r.continuous = this.continuo;
    r.onstart = () => cb.pronto?.();
    r.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const x = e.results[i]; const t = x[0].transcript.trim();
        if (t) (x.isFinal ? cb.finale : cb.parziale)(t);
      }
    };
    r.onerror = ({ error }) => {
      if (!this.attivo || error === 'no-speech' || error === 'aborted') return;
      this.attivo = false;
      cb.errore(erroreRiconoscimento(error));
    };
    r.onend = () => {
      if (!this.attivo || this.inPausa) return;
      if (this.continuo) {
        try { r.start(); } catch { this.attivo = false; cb.errore(erroreRiconoscimento('')); }
      } else {
        this.attivo = false;
        cb.fine?.();
      }
    };
    r.start();
  }
  pausa() { this.inPausa = true; try { this.rec?.abort(); } catch { /* */ } }
  riprendi() { this.inPausa = false; if (this.attivo) { try { this.rec?.start(); } catch { /* */ } } }
  finisci() { this.rec?.stop(); }
  ferma() {
    this.attivo = false;
    const r = this.rec;
    this.rec = null;
    if (!r) return;
    r.onstart = r.onend = r.onerror = r.onresult = null;
    try { r.abort(); } catch { /* */ }
  }
}

/** Livello A: trascrizione sul PC con il servizio del bridge (sherpa-onnx + Parakeet). L'audio non lascia il computer. */
export class LocaleTrascrittore implements Trascrittore {
  readonly nome = 'Ascolto locale (sherpa-onnx)'; readonly privato = true;
  static url = (import.meta.env.VITE_GUARDIAN_VOCE_URL as string | undefined) || 'http://127.0.0.1:8765';
  private ctx: AudioContext | null = null; private stream: MediaStream | null = null; private nodo: ScriptProcessorNode | null = null;
  private inPausa = false; private vad = new Vad(); private preRoll: Float32Array[] = []; private frase: Float32Array[] = [];
  private numeroAvvio = 0; private possiedeStream = false; private inVolo = 0;
  private chiusura = false; private conclusione: (() => void) | null = null;
  static supportato() {
    return typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && typeof AudioContext !== 'undefined';
  }
  static richiesta(percorso: string, opzioni: RequestInit = {}) {
    const url = new URL(LocaleTrascrittore.url + percorso);
    const localhost = ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname);
    const richiesta: RequestInit & { targetAddressSpace?: 'loopback' } = {
      ...opzioni, ...(localhost ? { targetAddressSpace: 'loopback' } as const : {}),
    };
    return fetch(url, richiesta);
  }
  static async disponibile(timeout = 800): Promise<boolean> {
    if (!this.supportato()) return false;
    const c = new AbortController(); const t = setTimeout(() => c.abort(), timeout);
    try {
      const r = await LocaleTrascrittore.richiesta('/stato', { signal: c.signal });
      return r.ok && !!(await r.json()).pronto;
    } catch { return false; }
    finally { clearTimeout(t); }
  }
  async avvia(cb: Parameters<Trascrittore['avvia']>[0], sorgente?: MediaStream) {
    const avvio = ++this.numeroAvvio;
    const stream = sorgente ?? await navigator.mediaDevices.getUserMedia({ audio: {
      echoCancellation: true, noiseSuppression: true, autoGainControl: true,
    } });
    if (avvio !== this.numeroAvvio) {
      if (!sorgente) stream.getTracks().forEach((t) => t.stop());
      return;
    }
    this.stream = stream; this.possiedeStream = !sorgente;
    this.ctx = new AudioContext();
    const sr = this.ctx.sampleRate;
    this.nodo = this.ctx.createScriptProcessor(4096, 1, 1);
    const invia = () => {
      if (!this.frase.length) return;
      const audio = unisci(this.frase); this.frase = [];
      void this.invia(audio, sr, cb, avvio);
    };
    this.conclusione = () => {
      this.chiusura = true; invia();
      if (!this.inVolo) cb.fine?.();
    };
    this.nodo.onaudioprocess = (e) => {
      if (this.inPausa || this.chiusura || avvio !== this.numeroAvvio) return;
      const x = new Float32Array(e.inputBuffer.getChannelData(0));
      const ev = this.vad.passo(rms(x), performance.now());
      if (ev === 'inizio') this.frase = [...this.preRoll];
      if (this.vad.attivo || ev === 'fine') this.frase.push(x);
      this.preRoll = [...this.preRoll.slice(-3), x];
      if (ev === 'fine') invia();
    };
    this.ctx.createMediaStreamSource(stream).connect(this.nodo); this.nodo.connect(this.ctx.destination);
    if (this.ctx.state === 'suspended') await this.ctx.resume().catch(() => undefined);
    if (avvio !== this.numeroAvvio) return;
    cb.pronto?.();
  }
  private async invia(audio: Float32Array, sr: number, cb: Parameters<Trascrittore['avvia']>[0], avvio: number) {
    this.inVolo++;
    cb.parziale('…');
    try {
      const r = await LocaleTrascrittore.richiesta('/trascrivi', { method: 'POST',
        signal: AbortSignal.timeout(15_000),
        headers: { 'Content-Type': 'audio/wav' }, body: wav16(ricampiona(audio, sr)) });
      const d = await r.json();
      if (avvio !== this.numeroAvvio) return;
      if (!r.ok) { cb.errore('Il servizio vocale locale non riesce a trascrivere. Riprova.'); return; }
      if (d.testo) cb.finale(d.testo); else cb.parziale('');
    } catch {
      if (avvio === this.numeroAvvio) cb.errore('Servizio vocale locale non raggiungibile. Verifica che sia avviato sul Mac.');
    } finally {
      if (avvio === this.numeroAvvio) {
        this.inVolo--;
        if (this.chiusura && !this.inVolo) cb.fine?.();
      }
    }
  }
  pausa() { this.inPausa = true; this.frase = []; }
  riprendi() { this.inPausa = false; }
  finisci() { this.conclusione?.(); }
  ferma() {
    this.numeroAvvio++;
    this.conclusione = null; this.inVolo = 0; this.chiusura = false;
    this.inPausa = false; this.frase = []; this.preRoll = []; this.vad = new Vad();
    this.nodo?.disconnect();
    if (this.possiedeStream) this.stream?.getTracks().forEach((t) => t.stop());
    void this.ctx?.close();
    this.ctx = null; this.nodo = null; this.stream = null;
  }
}

/** Voce di Guardian sul PC (Piper italiano maschile via servizio vocale locale /parla): risponde in ~0,2 s, niente cloud. */
export class ParlatoreLocale implements Parlatore {
  readonly nome = 'Voce di Guardian (locale)';
  private audio: HTMLAudioElement | null = null; private url: string | null = null;
  private richiesta: AbortController | null = null;
  private conclusione: (() => void) | null = null;
  static async disponibile(): Promise<boolean> {
    try {
      const c = new AbortController(); const t = setTimeout(() => c.abort(), 800);
      const r = await LocaleTrascrittore.richiesta('/stato', { signal: c.signal }); clearTimeout(t);
      return !!(await r.json()).parla;
    } catch { return false; }
  }
  async parla(frase: string): Promise<void> {
    this.zitto();
    const richiesta = new AbortController();
    this.richiesta = richiesta;
    try {
      const r = await LocaleTrascrittore.richiesta('/parla', { method: 'POST', signal: richiesta.signal,
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ testo: frase }) });
      if (!r.ok) throw new Error('Voce locale non disponibile.');
      const blob = await r.blob();
      if (richiesta.signal.aborted) return;
      this.url = URL.createObjectURL(blob);
      const audio = new Audio(this.url);
      this.audio = audio;
      await new Promise<void>((ok) => {
        this.conclusione = ok;
        audio.onended = audio.onerror = () => ok();
        void audio.play().catch(() => ok());
      });
    } catch (e) {
      if (!richiesta.signal.aborted) throw e;
    } finally {
      if (this.richiesta === richiesta) this.zitto();
    }
  }
  zitto() {
    this.richiesta?.abort(); this.richiesta = null;
    this.audio?.pause(); this.audio = null;
    this.conclusione?.(); this.conclusione = null;
    if (this.url) { URL.revokeObjectURL(this.url); this.url = null; }
  }
}

export class ParlatoreWeb implements Parlatore {
  readonly nome = 'Voce del sistema';
  static disponibile() { return typeof window !== 'undefined' && 'speechSynthesis' in window; }
  private voce(): SpeechSynthesisVoice | undefined {
    const v = window.speechSynthesis.getVoices().filter((x) => x.lang.toLowerCase().startsWith('it'));
    // preferisci una voce locale (non esce dal PC), es. «Microsoft Elsa»
    return v.find((x) => x.localService && /elsa|isabella|alice|federica/i.test(x.name)) ?? v.find((x) => x.localService) ?? v[0];
  }
  parla(frase: string) {
    return new Promise<void>((ok) => {
      const u = new SpeechSynthesisUtterance(frase); u.lang = 'it-IT'; const v = this.voce(); if (v) u.voice = v;
      u.onend = () => ok(); u.onerror = () => ok();
      // il browser non dà l'audio della sintesi: l'inizio di ogni parola fa da ampiezza stimata per il volto
      u.onstart = () => parolaDetta(); u.onboundary = (e) => parolaDetta(e.charLength || 5);
      window.speechSynthesis.speak(u);
    });
  }
  zitto() { window.speechSynthesis.cancel(); }
}

/** Livello reale del microfono (AnalyserNode): per i sottotitoli, il nucleo e il barge-in. Mai simulato nell'app. */
export class Microfono {
  private ctx: AudioContext | null = null; private stream: MediaStream | null = null; private an: AnalyserNode | null = null;
  private buf = new Float32Array(1024);
  private avvio = 0;
  async apri() {
    const avvio = ++this.avvio;
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    if (avvio !== this.avvio) { stream.getTracks().forEach((t) => t.stop()); return; }
    this.stream = stream;
    this.ctx = new AudioContext(); this.an = this.ctx.createAnalyser(); this.an.fftSize = 1024;
    this.ctx.createMediaStreamSource(stream).connect(this.an);
  }
  sorgente() { return this.stream ?? undefined; }
  livello() { if (!this.an) return 0; this.an.getFloatTimeDomainData(this.buf); return rms(this.buf); }
  chiudi() { this.avvio++; this.stream?.getTracks().forEach((t) => t.stop()); void this.ctx?.close(); this.ctx = null; this.an = null; this.stream = null; }
}

// ---------- solo test (VITE_DEMO=1 e ?voce=finta): il "microfono" è simulato dal test, mai nell'app reale ----------
type Finti = { __guardianDici?: (t: string) => void; __guardianParziale?: (t: string) => void; __guardianLivello?: number; __guardianParlato?: string[] };
const F = (typeof window !== 'undefined' ? window : {}) as Finti;
// letto UNA volta al caricamento (l'app poi riscrive l'URL); solo nella build demo
const FINTA = import.meta.env.VITE_DEMO === '1' && typeof location !== 'undefined' && new URLSearchParams(location.search).get('voce') === 'finta';
export const vocaFintaAttiva = () => FINTA;

export class FintoTrascrittore implements Trascrittore {
  readonly nome = 'Ascolto finto (test)'; readonly privato = true; private inPausa = false;
  async avvia(cb: Parameters<Trascrittore['avvia']>[0]) {
    F.__guardianDici = (t) => { if (!this.inPausa) cb.finale(t); };
    F.__guardianParziale = (t) => cb.parziale(t);
    cb.pronto?.();
  }
  pausa() { this.inPausa = true; } riprendi() { this.inPausa = false; }
  ferma() { F.__guardianDici = undefined; }
}
export class FintoParlatore implements Parlatore {
  readonly nome = 'Voce finta (test)'; private stop: (() => void) | null = null;
  parla(frase: string) { (F.__guardianParlato ??= []).push(frase);
    return new Promise<void>((ok) => {
      const parole = setInterval(() => parolaDetta(5), 90); parolaDetta(5);
      const fine = () => { clearInterval(parole); ok(); };
      const t = setTimeout(fine, 400); this.stop = () => { clearTimeout(t); fine(); };
    }); }
  zitto() { this.stop?.(); }
}
export class FintoMicrofono { async apri() {} sorgente() { return undefined; } livello() { return F.__guardianLivello ?? 0; } chiudi() {} }
