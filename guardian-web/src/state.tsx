// Stato condiviso dell'app: dati, diretta/polling, salute, toast, pannelli (con URL) e conversazione con Guardian.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { DataSource, Diretta, Presente, Presenza } from './data/source';
import { applicaCambio } from './logic/live';
import type { Snapshot, User } from './types';

export const POLLING_MS = 20_000;
const PING_MS = 30_000;
const CHAT = 'guardian:chat';

export interface Pannello { p: string; id?: string; filtro?: string }
/** `inCorso`: la risposta sta ancora arrivando; `stato`: cosa sta facendo Guardian adesso («Sto ragionando…»). */
export interface Messaggio { id?: number; da: 'user' | 'guardian'; testo: string; fonte?: string; inCorso?: boolean; stato?: string }
interface Toast { id: number; testo: string; errore?: boolean; annulla?: () => void }

interface Ctx {
  source: DataSource; user: User; snap: Snapshot | null; errore: string | null; caricato: number | null;
  diretta: Diretta; pingMs: number | null; pingOk: boolean | null; pingAl: number | null;
  ricarica: () => Promise<void>;
  esegui: <T>(fn: () => Promise<T>, ok?: string) => Promise<T | undefined>;
  toasts: Toast[]; toast: (testo: string, errore?: boolean) => void;
  /** proposta 17: l'azione distruttiva parte dopo 5 s, finché c'è «Annulla» */
  rimanda: (testo: string, fn: () => void) => void;
  pannello: Pannello | null; traccia: Pannello[]; apri: (p: Pannello, sostituisci?: boolean) => void; indietro: () => void; chiudi: () => void;
  messaggi: Messaggio[]; aggiungiMessaggio: (m: Messaggio) => void; aggiornaMessaggio: (id: number, m: Partial<Messaggio>) => void; pensa: boolean; setPensa: (v: boolean) => void;
  voce: 'ascolto' | 'parla' | null; setVoce: (v: 'ascolto' | 'parla' | null) => void;
  paletteAperta: boolean; setPalette: (v: boolean) => void; esci: () => void;
  stanza: string | null; apriStanza: (id: string | null) => void;
  /** Applica subito la modifica a schermo; se il database la rifiuta torna com'era e lo dice. */
  ottimistico: <T>(cambia: (s: Snapshot) => Snapshot, fn: () => Promise<T>, ok?: string) => Promise<T | undefined>;
  presenti: Presente[];
  parete: boolean; setParete: (v: boolean) => void;
}
const C = createContext<Ctx | null>(null);
export const useG = () => { const c = useContext(C); if (!c) throw new Error('useG fuori dal provider'); return c; };

function leggiUrl(): Pannello | null {
  const q = new URLSearchParams(location.search); const p = q.get('p');
  return p ? { p, id: q.get('id') ?? undefined, filtro: q.get('f') ?? undefined } : null;
}
/** Modalità parete (?parete=1): letta all'avvio, mantenuta nell'URL finché non si esce. */
export const PARETE_INIZIALE = typeof location !== 'undefined' && new URLSearchParams(location.search).get('parete') === '1';
function scriviUrl(p: Pannello | null, stanza: string | null, parete = false) {
  const q = new URLSearchParams();
  if (parete) q.set('parete', '1');
  if (stanza) q.set('s', stanza);
  if (p) { q.set('p', p.p); if (p.id) q.set('id', p.id); if (p.filtro) q.set('f', p.filtro); }
  history.replaceState(null, '', `${location.pathname}${q.toString() ? `?${q}` : ''}`);
}

export function GuardianProvider({ source, user, onEsci, children }: { source: DataSource; user: User; onEsci: () => void; children: ReactNode }) {
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [errore, setErrore] = useState<string | null>(null);
  const [caricato, setCaricato] = useState<number | null>(null);
  const [diretta, setDiretta] = useState<Diretta>('off');
  const [ping, setPing] = useState<{ ms: number | null; ok: boolean | null; al: number | null }>({ ms: null, ok: null, al: null });
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [traccia, setTraccia] = useState<Pannello[]>(() => { const p = leggiUrl(); return p ? [p] : []; });
  // la conversazione resta tra una visita e l'altra (proposta 4), solo in questo browser; si cancella uscendo
  const [messaggi, setMessaggi] = useState<Messaggio[]>(() => {
    try { return (JSON.parse(localStorage.getItem(CHAT) ?? '[]') as Messaggio[]).filter((m) => !m.inCorso && m.testo).slice(-40); } catch { return []; }
  });
  useEffect(() => { try { localStorage.setItem(CHAT, JSON.stringify(messaggi.filter((m) => !m.inCorso).slice(-40))); } catch { /* spazio pieno: pazienza */ } }, [messaggi]);
  const [pensa, setPensa] = useState(false);
  const [voce, setVoce] = useState<'ascolto' | 'parla' | null>(null);
  const [paletteAperta, setPalette] = useState(false);
  const [stanza, apriStanza] = useState<string | null>(() => new URLSearchParams(location.search).get('s'));
  const inCorso = useRef(false); const ancora = useRef(false);
  const snapRef = useRef<Snapshot | null>(null); snapRef.current = snap;
  const [presenti, setPresenti] = useState<Presente[]>([]);
  const [parete, setParete] = useState(PARETE_INIZIALE);
  const presenza = useRef<Presenza | null>(null);

  const toast = useCallback((testo: string, err = false) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-2), { id, testo, errore: err }]); // al massimo 3 avvisi uno sopra l'altro
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), err ? 7000 : 3500);
  }, []);
  const rimanda = useCallback((testo: string, fn: () => void) => {
    const id = Date.now() + Math.random(); const via = () => setToasts((t) => t.filter((x) => x.id !== id));
    const timer = setTimeout(() => { via(); fn(); }, 5000);
    setToasts((t) => [...t.slice(-2), { id, testo, annulla: () => { clearTimeout(timer); via(); } }]);
  }, []);

  const ricarica = useCallback(async () => {
    // richiesta durante un caricamento: si rifà subito dopo, sennò la lettura partita prima di una modifica la cancellerebbe dallo schermo
    if (inCorso.current) { ancora.current = true; return; }
    inCorso.current = true;
    try {
      do {
        ancora.current = false;
        try { setSnap(await source.carica(user.id)); setErrore(null); setCaricato(Date.now()); }
        catch (e) { setErrore(e instanceof Error ? e.message : 'Errore di caricamento'); }
      } while (ancora.current);
    } finally { inCorso.current = false; }
  }, [source, user.id]);

  const esegui = useCallback(async <T,>(fn: () => Promise<T>, ok?: string) => {
    try { const r = await fn(); if (ok) toast(ok); await ricarica(); return r; }
    catch (e) { toast(e instanceof Error ? e.message : 'Operazione non riuscita', true); return undefined; }
  }, [ricarica, toast]);

  useEffect(() => { void ricarica(); }, [ricarica]);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Il cambio arrivato in diretta si applica subito; il ricaricamento completo poco dopo riallinea il resto (PC, conteggi).
    const stop = source.ascolta((c) => {
      const n = c && snapRef.current ? applicaCambio(snapRef.current, c, user.id) : null;
      if (n) { snapRef.current = n; setSnap(n); }
      clearTimeout(timer); timer = setTimeout(() => void ricarica(), n ? 2500 : 400);
    }, setDiretta);
    return () => { clearTimeout(timer); stop(); };
  }, [source, ricarica, user.id]);
  useEffect(() => { // polling sempre (non in demo): `devices` non è in diretta (token_hash, migrazione 007), e senza
    // rilettura i PC accesi sembrerebbero spenti dopo 2 minuti nel pannello "Squadra adesso"
    if (source.modo === 'demo') return;
    const t = setInterval(() => void ricarica(), POLLING_MS);
    return () => clearInterval(t);
  }, [source.modo, ricarica]);
  useEffect(() => {
    const misura = async () => {
      try { const ms = await source.ping(); setPing({ ms, ok: true, al: Date.now() }); }
      catch { setPing({ ms: null, ok: false, al: Date.now() }); }
    };
    void misura(); const t = setInterval(misura, PING_MS); return () => clearInterval(t);
  }, [source]);

  const ottimistico = useCallback(async <T,>(cambia: (s: Snapshot) => Snapshot, fn: () => Promise<T>, ok?: string) => {
    const prima = snapRef.current;
    if (prima) { snapRef.current = cambia(prima); setSnap(snapRef.current); }
    try { const r = await fn(); if (ok) toast(ok); void ricarica(); return r; }
    catch (e) {
      if (prima) setSnap(prima);
      toast(`${e instanceof Error ? e.message : 'Operazione non riuscita'} (modifica annullata)`, true); void ricarica(); return undefined;
    }
  }, [ricarica, toast]);

  useEffect(() => {
    const p = source.presenza(user, setPresenti); presenza.current = p;
    return () => { p.stop(); presenza.current = null; };
  }, [source, user]);
  useEffect(() => { presenza.current?.segnala(stanza); }, [stanza]);

  const pannello = traccia.length ? traccia[traccia.length - 1] : null;
  useEffect(() => { scriviUrl(pannello, stanza, parete); }, [pannello, stanza, parete]);
  const apri = useCallback((p: Pannello, sostituisci?: boolean) => setTraccia((t) => {
    const ultimo = t[t.length - 1];
    if (ultimo && ultimo.p === p.p && ultimo.id === p.id && ultimo.filtro === p.filtro) return t;
    return sostituisci ? [p] : [...t.slice(-5), p];
  }), []);
  const indietro = useCallback(() => setTraccia((t) => t.slice(0, -1)), []);
  const chiudi = useCallback(() => setTraccia([]), []);
  const aggiungiMessaggio = useCallback((m: Messaggio) => setMessaggi((x) => [...x.slice(-40), m]), []);
  const aggiornaMessaggio = useCallback((id: number, m: Partial<Messaggio>) => setMessaggi((x) => x.map((v) => (v.id === id ? { ...v, ...m } : v))), []);

  const v = useMemo<Ctx>(() => ({
    source, user, snap, errore, caricato, diretta, pingMs: ping.ms, pingOk: ping.ok, pingAl: ping.al, ricarica, esegui, toasts, toast, rimanda,
    pannello, traccia, apri, indietro, chiudi, messaggi, aggiungiMessaggio, aggiornaMessaggio, pensa, setPensa, voce, setVoce, paletteAperta, setPalette, esci: () => { try { localStorage.removeItem(CHAT); } catch { /* niente */ } onEsci(); }, stanza, apriStanza, ottimistico, presenti, parete, setParete,
  }), [source, user, snap, errore, caricato, diretta, ping, ricarica, esegui, toasts, toast, rimanda, pannello, traccia, apri, indietro, chiudi,
    messaggi, aggiungiMessaggio, pensa, voce, paletteAperta, onEsci, stanza, ottimistico, presenti, parete]);
  return <C.Provider value={v}>{children}</C.Provider>;
}

/** Preferenze personali (solo interfaccia): localStorage, con fallback se non disponibile. */
export interface Preferenze { voce: boolean; livello: 'silenzio' | 'critici' | 'importanti' | 'tutti'; silenzioDa: string; silenzioA: string; animazioni: boolean; coloriStanze: 'accesa' | 'soft'; suoni: boolean;
  /** volto di Nova Sentinel come sfondo: animato (WebGL), immagine ferma o spento */ volto: 'acceso' | 'immagine' | 'spento'; /** sfondo del Centro: Atlas (costellazione) o Volto */ sfondo: 'atlas' | 'volto'; vetro: 'forte' | 'leggero' | 'spento';
  /** tendina dei numeri del Centro: chiusa all'avvio */ numeriAperti: boolean; dettagliAperti: boolean; /** proposta 23 */ riassuntoSera: boolean;
  /** di' «Guardian» per svegliarlo (ascolto locale); browser = anche col riconoscimento di Chrome, che manda l'audio a Google */ parolaGuardian: boolean; parolaBrowser: boolean;
  /** Calma: controlli e HUD compaiono solo al movimento (spenta di base: l'HUD resta sempre visibile) */ calma: boolean;
  /** notifiche del sistema operativo quando la scheda è nascosta (permesso del browser) */ notifichePc: boolean;
  /** buongiorno a voce: il punto della situazione al primo clic del mattino */ buongiorno: boolean }
const PREF_DEFAULT: Preferenze = { voce: false, livello: 'critici', silenzioDa: '22:00', silenzioA: '08:00', animazioni: true, coloriStanze: 'accesa', suoni: false, volto: 'acceso', sfondo: 'atlas', vetro: 'leggero', numeriAperti: false, dettagliAperti: false, riassuntoSera: true, parolaGuardian: true, parolaBrowser: false, calma: false, notifichePc: false, buongiorno: false };
export function leggiPreferenze(): Preferenze {
  try { return { ...PREF_DEFAULT, ...JSON.parse(localStorage.getItem('guardian.pref') || '{}') }; } catch { return PREF_DEFAULT; }
}
export function salvaPreferenze(p: Preferenze) {
  try { localStorage.setItem('guardian.pref', JSON.stringify(p)); } catch { /* storage non disponibile */ }
  window.dispatchEvent(new CustomEvent('guardian:preferenze'));
}
