// Componenti di base del design system.
import { AlertTriangle, CheckCircle2, CircleDashed, CircleHelp, Loader2, PauseCircle, PlayCircle, ShieldAlert, WifiOff, XCircle,
  type LucideIcon } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { AgentStato, Severita, TaskStato } from '../types';
import { useG } from '../state';
import { COLORE_MOTORE, colorePersona } from '../logic/orbite';
import { motoreDi } from '../logic/smistatore';
import type { Agent } from '../types';

/** Proposta 25: ogni agente ha lo stesso segno ovunque, come nella scena: pallino del motore, anello della persona. */
export function SegnoAgente({ a }: { a: Agent }) {
  const m = motoreDi(a);
  return <span className="segno-agente" aria-hidden="true" style={{ '--m': m ? COLORE_MOTORE[m] : '#8a93a6', '--p': colorePersona(a.user_id ?? a.id) } as React.CSSProperties} />;
}

export const ETICHETTE_TASK: Record<TaskStato, string> = { backlog: 'Da fare', planned: 'Pianificato', ready: 'Pronto', running: 'In esecuzione',
  waiting: 'In attesa', blocked: 'Bloccato', needs_approval: 'Da approvare', completed: 'Completato', failed: 'Fallito', cancelled: 'Annullato' };
export const ETICHETTE_AGENTE: Record<AgentStato, string> = { online: 'Online', offline: 'Offline', idle: 'Inattivo', working: 'Al lavoro',
  waiting: 'In attesa', needs_approval: 'Chiede permesso', error: 'Errore', unknown: 'Sconosciuto' };

const STILE_TASK: Record<TaskStato, [string, LucideIcon]> = {
  backlog: ['', CircleDashed], planned: ['', CircleDashed], ready: ['accent', PlayCircle], running: ['accent', Loader2], waiting: ['warn', PauseCircle],
  blocked: ['serious', AlertTriangle], needs_approval: ['warn', ShieldAlert], completed: ['ok', CheckCircle2], failed: ['crit', XCircle], cancelled: ['', XCircle] };
const STILE_AGENTE: Record<AgentStato, [string, LucideIcon]> = {
  online: ['ok', CheckCircle2], idle: ['ok', CheckCircle2], working: ['accent', Loader2], waiting: ['warn', PauseCircle],
  needs_approval: ['warn', ShieldAlert], error: ['crit', XCircle], offline: ['', WifiOff], unknown: ['', CircleHelp] };

export function StatoTask({ s }: { s: TaskStato }) {
  const [c, I] = STILE_TASK[s]; return <span className={`pill ${c}`}><I aria-hidden />{ETICHETTE_TASK[s]}</span>;
}
export function StatoAgente({ s }: { s: AgentStato }) {
  const [c, I] = STILE_AGENTE[s]; return <span className={`pill ${c}`}><I aria-hidden />{ETICHETTE_AGENTE[s]}</span>;
}
export function Gravita({ s }: { s: Severita }) {
  if (s === 'info') return null;
  const c = s === 'warning' ? 'warn' : 'crit';
  return <span className={`pill ${c}`}><AlertTriangle aria-hidden />{s === 'warning' ? 'attenzione' : s === 'error' ? 'errore' : 'critico'}</span>;
}
/** Stato vuoto: cosa manca e (proposta 16) il primo passo per riempirlo. */
export function Vuoto({ icona: I = CircleDashed, children, passo }: { icona?: LucideIcon; children: ReactNode; passo?: { testo: string; p: string; filtro?: string } }) {
  const { apri } = useG();
  return <div className="empty" role="status"><I size={22} aria-hidden /><div>{children}</div>
    {passo && <button type="button" className="btn sm" onClick={() => apri({ p: passo.p, filtro: passo.filtro })}>{passo.testo}</button>}</div>;
}
export function Scheletro({ righe = 3 }: { righe?: number }) {
  return <div className="stack" aria-busy="true" aria-label="Caricamento">{Array.from({ length: righe }, (_, i) => <div key={i} className="skeleton" style={{ width: `${90 - i * 12}%` }} />)}</div>;
}
export function Sezione({ titolo, icona: I, conta, azione, children, className = '' }:
  { titolo: string; icona?: LucideIcon; conta?: number; azione?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`card ${className}`} aria-label={titolo}>
      <h3 className="section-title">{I && <I size={15} aria-hidden />}{titolo}{conta !== undefined && <span className="count">{conta}</span>}<span className="grow" />{azione}</h3>
      {children}
    </section>
  );
}

const SIMBOLI = '01<>/\\|=+*#%$§ABCDEF';
const FERMO = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Testo che appare "decodificandosi" (~400 ms). Chi usa lo screen reader sente subito il testo vero. */
export function Decodifica({ testo }: { testo: string }) {
  const [n, setN] = useState(FERMO ? testo.length : 0);
  useEffect(() => { setN(FERMO ? testo.length : 0); }, [testo]);
  useEffect(() => {
    if (n >= testo.length) return;
    const t = setTimeout(() => setN((x) => Math.min(testo.length, x + Math.max(1, Math.ceil(testo.length / 14)))), 28);
    return () => clearTimeout(t);
  }, [n, testo]);
  const coda = testo.slice(n).replace(/\S/g, () => SIMBOLI[Math.floor(Math.random() * SIMBOLI.length)]);
  return <span className="decodifica" aria-label={testo}><span aria-hidden>{testo.slice(0, n)}<span className="nc">{coda}</span></span></span>;
}

/** Quando il valore cambia davvero (non al primo disegno): lampo RGB e per ~400 ms cifre che scorrono.
 *  Il valore vero resta nel DOM (solo trasparente): lo screen reader non legge mai i caratteri intermedi. */
export function Glitch({ valore, children }: { valore: unknown; children: ReactNode }) {
  const prima = useRef(valore); const [lampo, setLampo] = useState(0); const [scorre, setScorre] = useState<string | null>(null);
  useEffect(() => {
    if (prima.current === valore) return;
    prima.current = valore;
    if (FERMO) return;
    setLampo((x) => x + 1);
    const lung = Math.max(1, String(valore).length); const fine = Date.now() + 400;
    const giro = () => Date.now() >= fine ? setScorre(null)
      : setScorre(Array.from({ length: lung }, () => SIMBOLI[Math.floor(Math.random() * SIMBOLI.length)]).join(''));
    giro(); const id = setInterval(giro, 50); const stop = setTimeout(() => { clearInterval(id); setScorre(null); }, 420);
    return () => { clearInterval(id); clearTimeout(stop); };
  }, [valore]);
  return (
    <span key={lampo} className={lampo ? 'glitch' : undefined} style={{ display: 'inline-block', position: 'relative' }}>
      <span style={scorre ? { opacity: 0 } : undefined}>{children}</span>
      {scorre && <span aria-hidden style={{ position: 'absolute', inset: 0, textAlign: 'center', color: '#9fe8f5' }}>{scorre}</span>}
    </span>
  );
}
