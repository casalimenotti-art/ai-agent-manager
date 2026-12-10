import { presenzaSquadra } from '../logic/orbite';
import { ArrowLeft, Bell, Bot, Building2, CircleCheck, Ellipsis, HeartPulse, LayoutDashboard, ListTodo, LogOut, Menu, Mic,
  MessageCircle, MicOff, Moon, Search, Send, ShieldCheck, Square, TriangleAlert, Volume2, X, type LucideIcon } from 'lucide-react';
import { createPortal } from 'react-dom';
import { Fragment, lazy, Suspense, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent as KE } from 'react';
import { AGENTI_AL_LAVORO, fa, statoAgente } from '../logic/status';
import { daSeguire, faseGiorno, testoRiassunto } from '../logic/automazioni';
import { eVinta } from '../logic/soldi';
import { report } from '../logic/report';
import type { ActivityEvent } from '../types';
import { leggiPreferenze, salvaPreferenze, useG, type Messaggio, type Pannello } from '../state';
import { CommandCenter } from './CommandCenter';
import { BarraConversazione, MotivoConversazione, PulsanteConversazione, useConversazione } from './Conversazione';
import { Risveglio } from './Risveglio';
import { useRispondi } from './useRispondi';
import { suona } from './suoni';
import { Parete } from './Parete';
import { Decodifica } from './kit';
import { segnalaRichiesta } from '../volto/segnali';

const VoltoSfondo = lazy(() => import('../volto/VoltoSfondo'));
const Atlas = lazy(() => import('./Atlas'));

/** Preferenze d'aspetto (volto e vetro), aggiornate subito quando si cambiano in Impostazioni. */
function useAspetto() {
  const [p, setP] = useState(leggiPreferenze);
  useEffect(() => { const f = () => setP(leggiPreferenze()); window.addEventListener('guardian:preferenze', f); return () => window.removeEventListener('guardian:preferenze', f); }, []);
  useEffect(() => { const h = document.documentElement; h.classList.toggle('con-volto', p.sfondo === 'atlas' || p.volto !== 'spento'); h.dataset.vetro = p.vetro; }, [p.sfondo, p.volto, p.vetro]);
  return p;
}
import { NAV, PANNELLI, titoloPannello } from './panels';
import { useDettatura } from './useDettatura';
import { Md } from './Md';
import { comandiPer, eseguiComando } from '../logic/comandi';
import { eventiImportanti } from '../logic/rumore';
import { suggerimenti } from '../logic/suggerimenti';
import { ascolta, inSilenzio, parla, smettiDiAscoltare, supportoAscolto, supportoParlato, useVoce, zitto } from './voce';


/** Icona con aspetto 3D (luce, ombra, gradiente ciano) fatta solo di CSS: il disegno resta quello di lucide. */
function Ico3D({ i: I }: { i: LucideIcon }) { return <i className="ico3d" aria-hidden><I size={18} strokeWidth={2.1} /></i>; }

/** Telefono: pulsante menu che apre la tendina a tutto schermo (Esc o tocco fuori per chiudere, focus intrappolato). */
function MenuTelefono() {
  const { apri, chiudi, apriStanza, esci, snap } = useG();
  const [aperto, setAperto] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const foglio = useRef<HTMLDivElement>(null);
  const daApprovare = snap ? report(snap).approvazioni : 0; // stesso conto del KPI «Da approvare»
  const chiudiMenu = () => { setAperto(false); btn.current?.focus(); };
  useEffect(() => { if (aperto) foglio.current?.querySelector<HTMLElement>('button')?.focus(); }, [aperto]);
  const vai = (f: () => void) => { setAperto(false); f(); };
  return (<>
    <button ref={btn} type="button" className="btn ghost icon menu-tel" aria-label="Menu" aria-expanded={aperto} aria-controls="menu-tel" onClick={() => setAperto(true)}><Menu size={20} aria-hidden /></button>
    {aperto && createPortal(<div id="menu-tel" className="menu-foglio" role="dialog" aria-modal="true" aria-label="Menu" ref={foglio}
      onClick={(e) => { if (e.target === e.currentTarget) chiudiMenu(); }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') { e.stopPropagation(); chiudiMenu(); return; }
        if (e.key !== 'Tab') return;
        const el = [...e.currentTarget.querySelectorAll<HTMLElement>('button:not([disabled])')];
        if (e.shiftKey && document.activeElement === el[0]) { e.preventDefault(); el[el.length - 1].focus(); }
        else if (!e.shiftKey && document.activeElement === el[el.length - 1]) { e.preventDefault(); el[0].focus(); }
      }}>
      <div className="menu-testa"><b>Menu</b><button type="button" className="btn ghost icon" onClick={chiudiMenu} aria-label="Chiudi menu"><X size={20} aria-hidden /></button></div>
      <ul>
        <li><button type="button" onClick={() => vai(() => { chiudi(); apriStanza(null); })}><Ico3D i={LayoutDashboard} /><span>Centro</span></button></li>
        {NAV.map((n) => <li key={n.p}><button type="button" onClick={() => vai(() => { chiudi(); apri({ p: n.p }); })}><Ico3D i={n.icona} /><span>{n.nome}</span>
          {n.p === 'approvazioni' && daApprovare > 0 && <em className="menu-badge">{daApprovare} da approvare</em>}</button></li>)}
        <li><button type="button" className="esci" onClick={() => vai(esci)}><Ico3D i={LogOut} /><span>Esci</span></button></li>
      </ul>
    </div>, document.body)}
  </>);
}

function Header() {
  const { user, snap, diretta, pingOk, pingMs, pingAl, caricato, apri, setPalette, esci, source, pensa, toast } = useG();
  const nonLette = snap?.notifications.filter((n) => !n.read_at).length ?? 0;
  const salute = pingOk === false ? ['crit', 'Database non raggiungibile'] : pingOk ? ['ok', `Database ${Math.round(pingMs ?? 0)} ms`] : ['', 'Verifica…'];
  const aggiornamento = source.modo === 'demo' ? 'Dati locali' : diretta === 'live' ? 'Live' : `Polling 20 s${caricato ? ` · ${fa(new Date(caricato).toISOString())}` : ''}`;
  return (
    <header className="header">
      <MenuTelefono />
      <div className={`brand${pensa ? ' pensa' : ''}`}><svg className="brand-logo" width="22" height="22" viewBox="0 0 32 32" aria-hidden>
        <circle className="onda" cx="16" cy="16" r="11" /><circle className="onda o2" cx="16" cy="16" r="11" />
        <circle cx="16" cy="16" r="11" fill="none" stroke="#F2F6FF" strokeWidth="2" />
        <circle className="nucleo-logo" cx="16" cy="16" r="4" fill="#F2F6FF" /></svg>Guardian <small className="hide-sm">Nova Command Center</small>
        {pensa && <span className="sr-only" role="status">Guardian sta pensando</span>}</div>
      <span className="spacer" />
      <button className={`header-status ${salute[0]}`} onClick={() => apri({ p: 'salute' }, true)}
        aria-label={`${salute[1]}; ${aggiornamento}`} title={`${salute[1]} · ${aggiornamento}${pingAl ? ` · controllato ${fa(new Date(pingAl).toISOString())}` : ''}`}>
        <span aria-hidden="true" /></button>
      <button className="btn ghost sm" onClick={() => setPalette(true)} aria-label="Cerca e comandi (Ctrl+K)"><Search size={16} aria-hidden />
        <span className="hide-sm">Cerca</span> <kbd className="hide-sm">Ctrl K</kbd></button>
      <button className="btn ghost icon rel" onClick={() => apri({ p: 'notifiche' }, true)} aria-label={`Notifiche, ${nonLette} non lette`}>
        <Bell size={18} aria-hidden />{nonLette > 0 && <span className="badge">{nonLette}</span>}</button>
      <Notte />
      {snap && supportoParlato && <button type="button" className="btn ghost sm" onClick={() => { const t = testoRiassunto(snap); toast(t); parla(t); }}
        aria-label="Riassunto vocale della situazione" title="Ascolta il riassunto della situazione"><Volume2 size={16} aria-hidden /><span className="hide-sm">Riassunto</span></button>}
      <Presenti />
      <span className="hide-sm dim" style={{ fontSize: 14 }}>{user.nome}</span>
      <button className="btn ghost icon hide-sm" onClick={esci} aria-label="Esci"><LogOut size={17} aria-hidden /></button>
    </header>
  );
}

/** Modalità notte (01:00–07:30): scena più scura e badge del bot notturno; la mattina un link a ciò che aspetta un sì. */
function Notte() {
  const { snap, apri } = useG();
  const [fase, setFase] = useState(() => faseGiorno(new Date()));
  useEffect(() => { const t = setInterval(() => setFase(faseGiorno(new Date())), 60_000); return () => clearInterval(t); }, []);
  useEffect(() => { document.documentElement.classList.toggle('notte', fase === 'notte'); }, [fase]);
  if (!snap) return null;
  if (fase === 'notte') {
    // shortcut: "bot al lavoro" = un agente al lavoro di notte; il log del bot è sul PC, non nel database
    const lavora = snap.agents.some((a) => AGENTI_AL_LAVORO.includes(statoAgente(a)));
    const t = lavora ? 'Bot notturno al lavoro' : 'Notte';
    return <span className="pill notte-badge" role="status" aria-label={t} title={t}><Moon size={14} aria-hidden /><span className="hide-sm" aria-hidden>{t}</span></span>;
  }
  const n = report(snap).approvazioni;
  return fase === 'mattina' && n > 0
    ? <button type="button" className="btn ghost sm notte-badge" onClick={() => apri({ p: 'approvazioni' }, true)} aria-label={`${n} da approvare`}>
      <ShieldCheck size={15} aria-hidden /><span className="hide-sm">{n} da approvare</span></button> : null;
}

function Presenti() {
  const { presenti, snap, user } = useG();
  if (!snap) return null;
  // Tutti i soci sempre visibili: grigio = offline, bordo ciano = dashboard aperta, anello che pulsa = PC e cervello collegati
  const soci = presenzaSquadra(snap.users, presenti, snap.devices, snap.agents);
  const testo = soci.map((s) => (s.id === user.id ? s.testo.replace(s.nome, 'Tu') : s.testo)).join('. ');
  return (
    <span className="presenti" role="status" aria-label={`Squadra: ${testo}`} title={testo.split('. ').join('\n')}>
      {soci.slice(0, 6).map((s) => <span key={s.id} className={`avatar liv${s.livello}${s.id === user.id ? ' io' : ''}`} aria-hidden>{s.iniziale}</span>)}
    </span>
  );
}

function Rail() {
  const { pannello, apri, chiudi, stanza, apriStanza, snap } = useG();
  const daApprovare = snap ? report(snap).approvazioni : 0; // stesso conto del KPI «Da approvare»
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if (e.key === 'Escape' && !pannello && stanza && !document.querySelector('.palette')) apriStanza(null); };
    window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f);
  }, [pannello, stanza, apriStanza]);
  return (
    <nav className="rail" aria-label="Navigazione">
      <button title="Centro" aria-label="Centro" onClick={() => { chiudi(); apriStanza(null); }} aria-current={!pannello && !stanza}><Ico3D i={LayoutDashboard} /><span>Centro</span></button>
      {/* proposta 13: su PC 5 voci scritte (Centro, Squadra, Lavori, Decisioni, Workflow) più Altro; il resto sta in Altro */}
      {NAV.filter((n) => n.tab || n.p === 'workflow').map((n) => (
        <button key={n.p} className={n.tab ? undefined : 'solo-pc'} title={n.nome} aria-label={n.p === 'approvazioni' && daApprovare ? `${n.nome}, ${daApprovare} da approvare` : n.nome} onClick={() => { chiudi(); apri({ p: n.p }); }} aria-current={pannello?.p === n.p}><Ico3D i={n.icona} /><span>{n.nome}</span>
          {n.p === 'approvazioni' && daApprovare > 0 && <span className="tab-badge solo-tel" aria-hidden>{daApprovare}</span>}</button>
      ))}
      <button title="Altro" aria-label="Altro" onClick={() => { chiudi(); apri({ p: 'altro' }); }} aria-current={pannello?.p === 'altro'}><Ico3D i={Ellipsis} /><span>Altro</span></button>
    </nav>
  );
}

/** Telemetria al bordo (solo PC): ora, latenza del database, fps della scena, eventi di oggi. Solo valori veri. */
function Telemetria() {
  const { pingMs, pingOk, snap } = useG();
  const [ora, setOra] = useState(() => new Date());
  const [fps, setFps] = useState<string | null>(null);
  useEffect(() => {
    const t = setInterval(() => { setOra(new Date()); setFps(document.querySelector('.atlas-sfondo')?.getAttribute('data-atlas-fps') ?? null); }, 1000);
    return () => clearInterval(t);
  }, []);
  const oggi = new Date().toDateString();
  const eventi = snap?.events.filter((e) => new Date(e.timestamp).toDateString() === oggi).length;
  return (
    <div className="telemetria" aria-hidden>
      <span className={`punto${pingOk === false ? ' ko' : ''}`} />
      <span><b>{ora.toLocaleTimeString('it-IT')}</b></span>
      {pingMs != null && <span>DB <b>{Math.round(pingMs)} ms</b></span>}
      {fps && fps !== '0' && <span>SCENA <b>{fps} fps</b></span>}
      {eventi != null && <span>EVENTI OGGI <b>{eventi}</b></span>}
    </div>
  );
}

// proposta 15: il pannello "nasce" dal punto cliccato (pianeta, voce, bottone) se il clic è di un attimo fa
let ultimoClic = { x: 0, y: 0, t: 0 };
if (typeof window !== 'undefined') window.addEventListener('pointerdown', (e) => { ultimoClic = { x: e.clientX, y: e.clientY, t: performance.now() }; }, true);

function DrawerHost() {
  const { pannello, traccia, chiudi, indietro, snap, errore } = useG();
  const ritorno = useRef<HTMLElement | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const aperto = !!pannello;
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || MOTO_RIDOTTO || innerWidth <= 720 || performance.now() - ultimoClic.t > 800) return;
    const r = el.getBoundingClientRect();
    el.style.transformOrigin = `${ultimoClic.x - r.left}px ${ultimoClic.y - r.top}px`;
    el.animate([{ transform: 'scale(.4)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }], { duration: 220, easing: 'cubic-bezier(.2,.8,.2,1)' });
  }, [aperto]);
  useEffect(() => {
    if (pannello && !ritorno.current) ritorno.current = document.activeElement as HTMLElement;
    // chi sta scrivendo nella chat non perde il focus (e le prime parole) quando il pannello si apre da solo
    if (pannello && !document.activeElement?.closest('.dock')) ref.current?.focus();
    if (!pannello && ritorno.current) { ritorno.current.focus?.(); ritorno.current = null; }
  }, [pannello]);
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if (e.key === 'Escape' && pannello && !document.querySelector('.palette')) chiudi(); };
    window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f);
  }, [pannello, chiudi]);
  if (!pannello) return null;
  const def = PANNELLI[pannello.p];
  if (!def) return null;
  const Corpo = def.componente;
  const largo = window.matchMedia?.('(min-width: 1280px)').matches ?? false;
  return (<>
    <div className="scrim desk-hidden" onClick={chiudi} aria-hidden />
    <div className={`drawer ${def.largo ? 'lg' : ''}`} role="dialog" aria-modal={!largo} aria-labelledby="pannello-titolo" tabIndex={-1} ref={ref}
      onKeyDown={(e) => {
        if (e.key !== 'Tab' || largo) return;
        const elementi = [...(e.currentTarget.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])'))];
        if (!elementi.length) { e.preventDefault(); e.currentTarget.focus(); return; }
        const primo = elementi[0]; const ultimo = elementi[elementi.length - 1];
        if (e.shiftKey && document.activeElement === primo) { e.preventDefault(); ultimo.focus(); }
        else if (!e.shiftKey && document.activeElement === ultimo) { e.preventDefault(); primo.focus(); }
      }}>
      <header>
        {traccia.length > 1 && <button className="btn ghost icon" onClick={indietro} aria-label="Indietro"><ArrowLeft size={18} aria-hidden /></button>}
        <h2 id="pannello-titolo"><Decodifica testo={titoloPannello(pannello)} /></h2>
        <button className="btn ghost icon" onClick={chiudi} aria-label="Chiudi pannello"><X size={18} aria-hidden /></button>
      </header>
      {traccia.length > 1 && <div className="crumbs">{traccia.map((t) => titoloPannello(t)).join(' › ')}</div>}
      <div className="body">{!snap && errore // aperto da link diretto: senza dati il pannello mostrerebbe lo scheletro per sempre
        ? <p className="err" role="alert">Dati non caricati. {errore} Riprovo da solo ogni 20 secondi.</p>
        : <Corpo {...pannello} key={`${pannello.p}-${pannello.id}-${pannello.filtro}`} />}</div>
    </div>
  </>);
}

const MOTO_RIDOTTO = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Testo che si scrive davanti agli occhi: rincorre il testo arrivato (più indietro è, più accelera). */
function Scrittura({ testo, vivo }: { testo: string; vivo: boolean }) {
  const [n, setN] = useState(vivo && !MOTO_RIDOTTO ? 0 : testo.length);
  useEffect(() => {
    if (n >= testo.length) return;
    const f = requestAnimationFrame(() => setN((x) => Math.min(testo.length, x + Math.max(1, Math.ceil((testo.length - x) / 14)))));
    return () => cancelAnimationFrame(f);
  }, [n, testo]);
  return n >= testo.length ? <Md testo={testo} /> : <>{testo.slice(0, n)}</>;
}

/** Sotto ogni risposta (proposte 4 e 22): apri i task citati, riprova la domanda, copia il testo. */
function AzioniRisposta({ m, domanda, chiedi }: { m: Messaggio; domanda?: string; chiedi: (q: string) => void }) {
  const { snap, apri } = useG(); const [copiato, setCopiato] = useState(false);
  const citati = [...new Set([...m.testo.matchAll(/#(\d+)/g)].map((x) => Number(x[1])))].filter((id) => snap?.tasks.some((t) => t.id === id)).slice(0, 3);
  return (
    <span className="msg-azioni">
      {citati.map((id) => <button key={id} type="button" className="chip-azione" onClick={() => apri({ p: 'task', id: String(id) })}>Apri #{id}</button>)}
      {domanda && <button type="button" className="chip-azione" onClick={() => chiedi(domanda)}>Riprova</button>}
      <button type="button" className="chip-azione" aria-live="polite" onClick={() => void navigator.clipboard?.writeText(m.testo).then(() => { setCopiato(true); setTimeout(() => setCopiato(false), 1500); })}>
        {copiato ? 'Copiato' : 'Copia'}</button>
    </span>);
}

function Bolla({ m, nuova, domanda, chiedi }: { m: Messaggio; nuova: boolean; domanda?: string; chiedi: (q: string) => void }) {
  const [tutta, setTutta] = useState(false);
  if (m.da === 'user') return <div className="msg user">{m.testo}</div>;
  const scrive = !!m.inCorso; const lunga = !scrive && m.testo.length > 600; // proposta 22: le risposte lunghe si leggono in un riquadro
  return (
    <div className={`msg guardian${scrive ? ' in-corso' : ''}`} aria-busy={scrive}>
      {scrive && (m.stato || !m.testo) && <span className="msg-stato"><span className="puntini" aria-hidden><i /><i /><i /></span>{m.stato ?? 'Sto pensando…'}</span>}
      {m.testo && <span className={`msg-testo${lunga && !tutta ? ' chiusa' : ''}`}><Scrittura testo={m.testo} vivo={nuova || scrive} />{scrive && <span className="cursore" aria-hidden />}</span>}
      {lunga && <button type="button" className="chip-azione" aria-expanded={tutta} onClick={() => setTutta((v) => !v)}>{tutta ? 'Riduci' : 'Leggi tutto'}</button>}
      {m.fonte && !scrive && <span className="src fonti">Fonte: {m.fonte.split(/,\s*/).map((f) => <span key={f} className="pill">{f}</span>)}</span>}
      {!scrive && m.testo && <AzioniRisposta m={m} domanda={domanda} chiedi={chiedi} />}
    </div>
  );
}

function useLargo() { // portale fuori dalla barra: .dock ha transform, che sposterebbe un position:fixed
  const [l, setL] = useState(() => typeof matchMedia === 'function' && matchMedia('(min-width: 1024px)').matches);
  useEffect(() => { const m = matchMedia('(min-width: 1024px)'); const f = () => setL(m.matches); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, []);
  return l;
}

function Dock() {
  const { pannello, messaggi, stanza, snap, pensa, apri } = useG();
  const idMotivoConversazione = useId();
  const [selCmd, setSelCmd] = useState(0);
  const largo = useLargo(); const laterale = largo && !pannello; // proposta 4: su PC la conversazione è un pannello a destra
  const voce = useVoce();
  const [testo, setTesto] = useState('');
  const [aperta, setAperta] = useState(false);
  // proposta 24: sul telefono, con un pannello aperto, la chat diventa un bottone tondo e non copre il pannello
  const [espansa, setEspansa] = useState(false);
  useEffect(() => setEspansa(false), [pannello?.p, pannello?.id]);
  const campo = useRef<HTMLInputElement>(null);
  const fine = useRef<HTMLDivElement>(null);
  const cronologia = useRef<string[]>([]);
  const posizioneCronologia = useRef(-1);
  const coda = messaggi[messaggi.length - 1];
  useEffect(() => { fine.current?.scrollIntoView({ block: 'end' }); }, [messaggi.length, coda?.testo, coda?.stato]);
  const apertoAlle = useRef(Date.now());
  useEffect(() => { if (aperta) apertoAlle.current = Date.now() - 50; }, [aperta]); // riaprendo non si riscrivono i vecchi messaggi

  const rispondi = useRispondi();
  const conv = useConversazione();
  const chiedi = async (q: string) => {
    if (!q.trim()) return;
    const cmd = q.trim().startsWith('/') ? eseguiComando(q) : null; // proposta 5: comandi rapidi
    if (cmd && 'apri' in cmd) { setTesto(''); apri(cmd.apri, true); return; }
    if (cmd) q = cmd.chiedi;
    cronologia.current = [...cronologia.current, q.trim()].slice(-40); posizioneCronologia.current = -1;
    setAperta(true); setTesto('');
    { const pr = leggiPreferenze(); if (pr.dettagliAperti) salvaPreferenze({ ...pr, dettagliAperti: false }); } // la chat ha la scena: Dettagli si chiude, niente bolle sopra i blocchi
    const r = await rispondi(q);
    let t = '';
    if (typeof r === 'string') t = r; else { const parti: string[] = []; for await (const f of r) parti.push(f); t = parti.join(' '); }
    if (t && conv.fase === 'spento' && leggiPreferenze().voce) parla(t);
  };
  const testoRef = useRef(''); testoRef.current = testo;
  const dett = useDettatura((detto) => void chiedi(`${testoRef.current} ${detto}`.trim()), () => conv.fase !== 'spento' || voce.ascolta);
  const proposti = dett.attiva || testo.includes(' ') ? [] : comandiPer(testo);
  const agenteInCorso = snap?.agents.find((a) => ['working', 'waiting', 'needs_approval'].includes(statoAgente(a)));
  const taskInCorso = agenteInCorso && snap?.tasks.find((t) => t.assigned_agent_id === agenteInCorso.id && !['completed', 'failed', 'cancelled'].includes(t.stato));
  const pcInCorso = agenteInCorso?.device_id ? snap?.devices.find((d) => d.id === agenteInCorso.device_id) : undefined;
  const ultimo = messaggi[messaggi.length - 1];
  const prioritario = dett.attiva ? 'Rilascia F2 (o premilo ancora) per inviare, Esc annulla'
    : ultimo?.inCorso ? (ultimo.stato ?? 'Guardian sta scrivendo…')
    : conv.fase === 'elaborazione' || pensa ? 'Guardian sta elaborando la richiesta'
    : voce.ascolta || conv.fase === 'ascolto' ? 'In ascolto'
      : voce.parla || conv.fase === 'parla' ? 'Guardian sta rispondendo' : null;
  // proposta 6: senza niente in corso il fumetto racconta gli ultimi 3 eventi veri, a turno ogni 6 s, con il tempo trascorso
  const ultimiEventi = useMemo(() => (snap ? eventiImportanti(snap.events).slice(0, 3) : []), [snap]);
  const [giro, setGiro] = useState(0);
  useEffect(() => {
    if (ultimiEventi.length < 2 || MOTO_RIDOTTO) return;
    const id = setInterval(() => setGiro((g) => g + 1), 6000); return () => clearInterval(id);
  }, [ultimiEventi.length]);
  const evento = prioritario ? undefined : ultimiEventi[giro % Math.max(1, ultimiEventi.length)];
  const statoComando = prioritario ?? (evento ? `${evento.message} · ${fa(evento.timestamp)}`
    : taskInCorso ? `${agenteInCorso?.nome} lavora a «${taskInCorso.titolo}»${pcInCorso ? ` · ${pcInCorso.nome}` : ''}`
      : ultimo?.da === 'guardian' ? `Risultato pronto · ${ultimo.testo.slice(0, 72)}` : 'Pronto a ricevere un comando');
  useEffect(() => {
    const f = (e: Event) => chiedi((e as CustomEvent<string>).detail);
    window.addEventListener('guardian:chiedi', f); return () => window.removeEventListener('guardian:chiedi', f);
  });

  const convo = (
    <div className={`convo${laterale ? ' laterale' : ''}`} role="log" aria-label="Conversazione con Guardian">
      {messaggi.map((m, i) => <Bolla key={m.id ?? i} m={m} nuova={(m.id ?? 0) > apertoAlle.current} chiedi={(q) => void chiedi(q)}
        domanda={m.da === 'guardian' ? messaggi.slice(0, i).reverse().find((x) => x.da === 'user')?.testo : undefined} />)}
      <div ref={fine} />
    </div>);
  return (
    <div className={`dock${pannello && !espansa ? ' compattabile' : ''}`}>
      {pannello && !espansa && <button type="button" className="dock-tondo" aria-label="Chiedi a Guardian"
        onClick={() => { setEspansa(true); requestAnimationFrame(() => campo.current?.focus()); }}><MessageCircle size={22} aria-hidden /></button>}
      <BarraConversazione />
      {aperta && messaggi.length > 0 && (laterale ? createPortal(convo, document.body) : convo)}
      <div className={`dock-state${evento ? ` sev-${evento.severity}` : ''}`} role="status" aria-live={prioritario ? 'polite' : 'off'} title={statoComando}>{statoComando}</div>
      {!testo && !dett.attiva && <div className="suggerimenti-chat" role="group" aria-label="Domande pronte">
        {suggerimenti(snap, pannello ?? undefined).map((q) => <button key={q} type="button" className="chip-azione"
          onMouseDown={(e) => e.preventDefault()} onClick={() => q.startsWith('/') ? setTesto(q + ' ') : void chiedi(q)}>{q}</button>)}</div>}
      {proposti.length > 0 && <ul className="comandi-chat" id="comandi-chat" role="listbox" aria-label="Comandi rapidi">
        {proposti.map((c, i) => <li key={c.nome} id={`cmd-${c.nome.slice(1)}`} role="option" aria-selected={i === Math.min(selCmd, proposti.length - 1)}
          onMouseDown={(e) => { e.preventDefault(); setTesto(c.nome + ' '); }}><b>{c.nome}</b><span>{c.descrizione}</span></li>)}
      </ul>}
      <MotivoConversazione id={idMotivoConversazione} />
      <form className={`bar${dett.attiva ? ' dettando' : ''}`} onSubmit={(e) => { e.preventDefault(); chiedi(testo); }}>
        {dett.attiva && <span className="dett-label" role="status" aria-live="polite"><Mic size={15} aria-hidden />{dett.chiusura ? 'Trascrivo…' : 'Ti ascolto… (F2)'}</span>}
        <input ref={campo} value={dett.attiva ? dett.testo : testo} readOnly={dett.attiva} onChange={(e) => { setTesto(e.target.value); posizioneCronologia.current = -1; }}
          role="combobox" aria-expanded={proposti.length > 0} aria-controls="comandi-chat" aria-autocomplete="list"
          aria-activedescendant={proposti.length ? `cmd-${proposti[Math.min(selCmd, proposti.length - 1)].nome.slice(1)}` : undefined}
          onKeyDown={(e) => {
            if (proposti.length && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
              e.preventDefault(); setSelCmd((x) => (x + (e.key === 'ArrowDown' ? 1 : proposti.length - 1)) % proposti.length);
            } else if (proposti.length && (e.key === 'Tab' || (e.key === 'Enter' && !eseguiComando(testo)))) {
              e.preventDefault(); setTesto(proposti[Math.min(selCmd, proposti.length - 1)].nome + ' ');
            } else if (proposti.length && e.key === 'Escape') { setTesto(''); }
            else if (e.key === 'ArrowUp' && cronologia.current.length && (e.currentTarget.selectionStart ?? 0) === 0) {
              e.preventDefault(); posizioneCronologia.current = Math.min(cronologia.current.length - 1, posizioneCronologia.current + 1);
              setTesto(cronologia.current[cronologia.current.length - 1 - posizioneCronologia.current]);
            } else if (e.key === 'ArrowDown' && posizioneCronologia.current >= 0) {
              e.preventDefault(); posizioneCronologia.current--;
              setTesto(posizioneCronologia.current < 0 ? '' : cronologia.current[cronologia.current.length - 1 - posizioneCronologia.current]);
            }
          }}
          placeholder={pannello ? 'Chiedi a Guardian su questo pannello…' : stanza ? 'Chiedi a Guardian su questa stanza…' : 'Chiedi a Guardian: «apri vendite», «cosa è bloccato?»'}
          aria-label="Messaggio per Guardian" aria-keyshortcuts="ArrowUp ArrowDown" onFocus={() => setAperta(true)} />
        {messaggi.length > 0 && <button type="button" className="btn ghost sm" onClick={() => setAperta((a) => !a)} aria-expanded={aperta} aria-label={aperta ? 'Nascondi la conversazione' : `Conversazione (${messaggi.length})`}>
          <span className="solo-largo">{aperta ? 'Nascondi' : `Conversazione (${messaggi.length})`}</span>
          <span className="solo-stretto" aria-hidden><MessageCircle size={16} />{aperta ? '' : messaggi.length}</span></button>}
        {voce.parla && <button type="button" className="btn ghost icon" onClick={zitto} aria-label="Interrompi la voce"><Square size={16} aria-hidden /></button>}
        <PulsanteConversazione compatto idMotivo={idMotivoConversazione} />
        <button type="button" className={`btn icon ${voce.ascolta ? 'mic-on' : ''}`} disabled={!supportoAscolto}
          title={supportoAscolto ? (voce.ascolta ? 'Smetti di ascoltare' : 'Parla con Guardian (F2: tieni premuto e parla; il riconoscimento può passare dai server del browser)')
            : 'Voce non disponibile: questo browser non supporta il riconoscimento vocale'}
          aria-label={voce.ascolta ? 'Smetti di ascoltare' : 'Parla con Guardian'} aria-keyshortcuts="F2" aria-pressed={voce.ascolta}
          onClick={() => (voce.ascolta ? smettiDiAscoltare() : ascolta(chiedi))}>
          {voce.ascolta ? <MicOff size={18} aria-hidden /> : <Mic size={18} aria-hidden />}</button>
        <button type="submit" className="btn primary icon" aria-label="Invia" disabled={!testo.trim()}><Send size={17} aria-hidden /></button>
      </form>
      {(voce.errore || dett.errore) && <div className="err" role="alert" style={{ marginTop: 6 }}>{voce.errore || dett.errore}</div>}
    </div>
  );
}

interface Voce { gruppo: string; nome: string; azione: () => void; icona: LucideIcon }
function Palette() {
  const { snap, paletteAperta, setPalette, apri, chiudi, apriStanza, setParete } = useG();
  const [q, setQ] = useState(''); const [sel, setSel] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPalette(!paletteAperta); } };
    window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f);
  }, [setPalette, paletteAperta]);
  // Alla chiusura il focus torna dove era (HIG accessibility › Keyboard)
  useEffect(() => { if (!paletteAperta) return; setQ(''); setSel(0); const prima = document.activeElement as HTMLElement | null; return () => prima?.focus?.(); }, [paletteAperta]);
  const voci = useMemo<Voce[]>(() => {
    const v: Voce[] = [
      { gruppo: 'Azioni', nome: 'Torna al Command Center', azione: () => { chiudi(); apriStanza(null); }, icona: LayoutDashboard },
      { gruppo: 'Azioni', nome: 'Nuovo task', azione: () => apri({ p: 'tasks', filtro: 'nuovo' }, true), icona: ListTodo },
      { gruppo: 'Azioni', nome: 'Task bloccati o falliti', azione: () => apri({ p: 'tasks', filtro: 'fermi' }, true), icona: ListTodo },
      { gruppo: 'Azioni', nome: 'Riepilogo di oggi', azione: () => window.dispatchEvent(new CustomEvent('guardian:chiedi', { detail: 'Fammi un riepilogo della giornata' })), icona: HeartPulse },
      { gruppo: 'Azioni', nome: 'Modalità parete (schermo grande)', azione: () => setParete(true), icona: LayoutDashboard },
      ...NAV.map((n) => ({ gruppo: 'Sezioni', nome: n.nome === 'PC' ? 'Dispositivi (PC)' : n.nome, azione: () => apri({ p: n.p }, true), icona: n.icona })),
    ];
    if (snap) {
      v.push(...snap.stanze.map((st) => ({ gruppo: 'Stanze', nome: `Stanza ${st.nome}`, azione: () => { chiudi(); apriStanza(st.id); }, icona: LayoutDashboard })));
      v.push(...snap.agents.map((a) => ({ gruppo: 'Agenti', nome: `${a.nome} · ${a.id}`, azione: () => apri({ p: 'agente', id: a.id }, true), icona: Bot })));
      v.push(...snap.projects.map((p) => ({ gruppo: 'Aziende', nome: p.nome, azione: () => apri({ p: 'azienda', id: String(p.id) }, true), icona: Building2 })));
      v.push(...snap.tasks.slice(0, 200).map((t) => ({ gruppo: 'Task', nome: `#${t.id} ${t.titolo}`, azione: () => apri({ p: 'task', id: String(t.id) }, true), icona: ListTodo })));
      v.push(...snap.approvals.filter((a) => a.status === 'richiesta').map((a) => ({ gruppo: 'Approvazioni', nome: a.action,
        azione: () => apri({ p: 'approvazione', id: String(a.id) }, true), icona: ShieldCheck })));
    }
    return v;
  }, [snap, apri, chiudi, apriStanza]);
  if (!paletteAperta) return null;
  const parole = q.toLowerCase().split(/\s+/).filter(Boolean);
  const trovate = voci.filter((v) => parole.every((p) => `${v.gruppo} ${v.nome}`.toLowerCase().includes(p))).slice(0, 30);
  const tutte: Voce[] = q.trim() ? [...trovate, { gruppo: 'Guardian', nome: `Chiedi a Guardian: «${q.trim()}»`, icona: Search,
    azione: () => window.dispatchEvent(new CustomEvent('guardian:chiedi', { detail: q.trim() })) }] : trovate;
  const esegui = (v?: Voce) => { if (!v) return; setPalette(false); segnalaRichiesta(); v.azione(); };
  const tasti = (e: KE) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(s + 1, tutte.length - 1)); }
    if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(s - 1, 0)); }
    if (e.key === 'Enter') { e.preventDefault(); esegui(tutte[sel]); }
    if (e.key === 'Escape') { e.preventDefault(); setPalette(false); }
  };
  let gruppo = '';
  return (<>
    <div className="scrim" style={{ zIndex: 69 }} onClick={() => setPalette(false)} aria-hidden />
    <div className="palette" role="dialog" aria-modal="true" aria-label="Cerca e comandi">
      <input ref={input} autoFocus value={q} onChange={(e) => { setQ(e.target.value); setSel(0); }} onKeyDown={tasti} placeholder="Cerca agenti, task, aziende… o scrivi una domanda"
        role="combobox" aria-expanded="true" aria-controls="palette-lista" aria-activedescendant={tutte.length ? `pv-${sel}` : undefined} />
      <ul id="palette-lista" role="listbox">
        {tutte.length === 0 && <li className="dim">Nessun risultato</li>}
        {tutte.map((v, i) => {
          const titolo = v.gruppo !== gruppo ? v.gruppo : null; gruppo = v.gruppo;
          return (<Fragment key={`${v.gruppo}-${v.nome}-${i}`}>{titolo && <li role="presentation" className="grp">{titolo}</li>}
            <li id={`pv-${i}`} role="option" aria-selected={i === sel} onMouseEnter={() => setSel(i)} onClick={() => esegui(v)}>
              <v.icona size={15} aria-hidden />{v.nome}</li></Fragment>);
        })}
      </ul>
      <div className="row dim" style={{ padding: '8px 14px', fontSize: 12, borderTop: '1px solid var(--border-1)' }}>
        <kbd>↑</kbd><kbd>↓</kbd> scegli · <kbd>Invio</kbd> apri · <kbd>Esc</kbd> chiudi</div>
    </div>
  </>);
}

function Annunci() {
  const { snap, toast, apri, pannello, aggiungiMessaggio } = useG();
  // proposta 23: dopo le 19, una volta al giorno, Guardian scrive da solo il riassunto della giornata in chat (si spegne da Impostazioni)
  useEffect(() => {
    const ora = new Date(); const oggi = ora.toDateString();
    if (!snap || ora.getHours() < 19 || !leggiPreferenze().riassuntoSera || localStorage.getItem('guardian:sera') === oggi) return;
    localStorage.setItem('guardian:sera', oggi);
    aggiungiMessaggio({ id: Date.now(), da: 'guardian', testo: `Riassunto della sera
${testoRiassunto(snap)}`, fonte: 'tasks, approvals, agents' });
  }, [snap, aggiungiMessaggio]);
  // buongiorno a voce: il browser parla solo dopo un gesto, quindi aspetta il primo clic o tasto del mattino (6-12), una volta al giorno
  useEffect(() => {
    const p = leggiPreferenze(); const ora = new Date(); const oggi = ora.toDateString();
    if (!snap || !p.buongiorno || !supportoParlato || ora.getHours() < 6 || ora.getHours() >= 12 || localStorage.getItem('guardian:mattino') === oggi || inSilenzio(p.silenzioDa, p.silenzioA)) return;
    const via = () => { window.removeEventListener('pointerdown', via); window.removeEventListener('keydown', via);
      localStorage.setItem('guardian:mattino', oggi); parla(`Buongiorno. ${testoRiassunto(snap)}`); };
    window.addEventListener('pointerdown', via); window.addEventListener('keydown', via);
    return () => { window.removeEventListener('pointerdown', via); window.removeEventListener('keydown', via); };
  }, [snap]);
  const visti = useRef<Set<number> | null>(null);
  const perOra = useRef<number[]>([]);
  useEffect(() => {
    if (!snap) return;
    const nonLette = snap.notifications.filter((n) => !n.read_at);
    if (visti.current === null) { visti.current = new Set(nonLette.map((n) => n.id)); return; }
    const pref = leggiPreferenze();
    for (const n of nonLette) {
      if (visti.current.has(n.id)) continue;
      visti.current.add(n.id);
      const critica = ['task_failed', 'agent_error'].includes(n.kind);
      const importante = critica || ['approval_requested', 'handoff_to_you'].includes(n.kind);
      const ok = pref.livello === 'tutti' || (pref.livello === 'importanti' && importante) || (pref.livello === 'critici' && critica);
      if (!ok) continue;
      toast(n.message, critica); suona(critica ? 'critico' : 'notifica');
      // scheda nascosta: avviso del PC (solo se acceso in Impostazioni e permesso dato), mai nell'orario di silenzio
      if (pref.notifichePc && document.hidden && typeof Notification !== 'undefined' && Notification.permission === 'granted' && !inSilenzio(pref.silenzioDa, pref.silenzioA)) {
        // via service worker: su Android `new Notification` è vietato e lancerebbe un errore
        navigator.serviceWorker?.getRegistration().then((r) => { if (r) return r.showNotification('Guardian', { body: n.message, tag: `g${n.id}` });
          new Notification('Guardian', { body: n.message, tag: `g${n.id}` }); }).catch(() => { /* avviso non disponibile: resta il toast */ });
      }
      perOra.current = perOra.current.filter((t) => Date.now() - t < 3_600_000);
      if (pref.voce && supportoParlato && !inSilenzio(pref.silenzioDa, pref.silenzioA) && perOra.current.length < 6) { perOra.current.push(Date.now()); parla(n.message); }
    }
  }, [snap, toast, apri]);
  // il titolo della scheda dice quante decisioni aspettano (stesso conto della riga di stato)
  const daDecidere = snap ? report(snap).approvazioni : 0;
  useEffect(() => { document.title = `${daDecidere ? `(${daDecidere}) ` : ''}Guardian · Command Center`; }, [daDecidere]);
  const conv = useConversazione(); const fasePrima = useRef(conv.fase);
  useEffect(() => {
    if (fasePrima.current === 'spento' && conv.fase !== 'spento') suona('ascolto');
    else if (fasePrima.current !== 'spento' && conv.fase === 'spento') suona('fine');
    fasePrima.current = conv.fase;
  }, [conv.fase]);
  // "Segue l'azione": lavoro finito, fallito o un errore restano in evidenza per qualche secondo (il PC spento lo avvisa Squadra)
  const eventiVisti = useRef<Set<number> | null>(null);
  const [evidenza, setEvidenza] = useState<ActivityEvent | null>(null);
  useEffect(() => {
    if (!snap) return;
    if (eventiVisti.current === null) { eventiVisti.current = new Set(snap.events.map((e) => e.id)); return; }
    const nuovi = daSeguire(eventiVisti.current, snap.events);
    for (const e of snap.events) eventiVisti.current.add(e.id);
    if (!nuovi.length) return;
    setEvidenza(nuovi[0]); // gli eventi arrivano dal più recente
    if (nuovi[0].event_type === 'task_completed') suona('completato'); // fallimenti ed errori suonano già con la loro notifica
  }, [snap]);
  // nuovo cliente: la vendita passa a «vinto» = festa (toast d'oro + suono; il nucleo si accende d'oro da solo)
  const vinteViste = useRef<Set<number> | null>(null);
  useEffect(() => {
    if (!snap) return;
    const vinte = snap.events.filter(eVinta);
    if (vinteViste.current === null) { vinteViste.current = new Set(vinte.map((e) => e.id)); return; }
    const nuove = vinte.filter((e) => !vinteViste.current!.has(e.id)); nuove.forEach((e) => vinteViste.current!.add(e.id));
    if (!nuove.length) return;
    const clienti = snap.vendite.filter((v) => v.fase === 'vinto').length;
    toast(`Nuovo cliente! ${nuove[0].message.replace(/^Pipeline: /, '').replace(/( (contatto|visita|proposta|trattativa|perso))? → vinto$/, '')} · ${clienti} su 30`); suona('completato');
  }, [snap, toast]);
  useEffect(() => { if (!evidenza) return; const t = setTimeout(() => setEvidenza(null), 6000); return () => clearTimeout(t); }, [evidenza]);
  // la regione live resta montata (così gli screen reader la annunciano); con un pannello aperto niente sopra la tendina
  if (!evidenza || pannello) return <div className="segue" role="status" />;
  const ok = evidenza.event_type === 'task_completed';
  const task = snap?.tasks.find((t) => t.id === evidenza.task_id);
  const testo = task ? `${ok ? 'Finito' : evidenza.event_type === 'task_failed' ? 'Fallito' : 'Errore'}: #${task.id} ${task.titolo}` : evidenza.message;
  const Icona = ok ? CircleCheck : TriangleAlert;
  return (
    <div className="segue" role="status">
      <button type="button" className={`segue-evidenza${ok ? '' : ' ko'}`} onClick={() => { if (task) apri({ p: 'task', id: String(task.id) }); setEvidenza(null); }}>
        <Icona size={16} aria-hidden /><span>{testo}</span></button>
    </div>
  );
}

// Tasti singoli per lavorare veloce (mai mentre scrivi in un campo); «?» mostra l'elenco
const TASTI: [string, string, Pannello['p'] | null][] = [['a', 'Da approvare', 'approvazioni'], ['n', 'Nuovo lavoro', 'lavoro'], ['t', 'Tutti i task', 'tasks'],
  ['m', 'Mappa operativa', 'mappa'], ['i', 'Impostazioni', 'impostazioni'], ['Ctrl K', 'Cerca e comandi', null], ['F2', 'Tieni premuto e parla', null],
  ['H', 'Mostra i controlli (modalità Calma)', null], ['Esc', 'Chiudi pannello o stanza', null], ['?', 'Questo elenco', null]];
function Scorciatoie() {
  const { apri } = useG(); const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || (e.target instanceof HTMLElement && e.target.closest('input, textarea, select, [contenteditable], dialog[open]:not(.scorciatoie)'))) return;
      if (e.key === '?') { e.preventDefault(); ref.current?.open ? ref.current.close() : ref.current?.showModal(); return; }
      const t = TASTI.find(([k, , p]) => p && k === e.key.toLowerCase());
      if (t && !ref.current?.open) { e.preventDefault(); apri({ p: t[2]! }, true); }
    };
    window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f);
  }, [apri]);
  return (
    <dialog ref={ref} className="scorciatoie" aria-labelledby="scorciatoie-titolo" onClick={(e) => { if (e.target === ref.current) ref.current.close(); }}>
      <h2 id="scorciatoie-titolo">Scorciatoie da tastiera</h2>
      <dl>{TASTI.map(([k, nome]) => <div key={k}><dt><kbd>{k}</kbd></dt><dd>{nome}</dd></div>)}</dl>
      <button type="button" className="btn sm" onClick={() => ref.current?.close()}>Chiudi</button>
    </dialog>);
}

function Toasts() {
  const { toasts } = useG();
  return <div className="toasts" role="status" aria-live="polite">{toasts.map((t) => <div key={t.id} className={`toast ${t.errore ? 'err' : ''}`}>{t.testo}
    {t.annulla && <button type="button" className="btn sm" onClick={t.annulla}>Annulla</button>}</div>)}</div>;
}

export function Shell() {
  const { source, pannello, parete } = useG();
  const aspetto = useAspetto();
  const volto = aspetto.sfondo === 'atlas' ? <Suspense fallback={null}><Atlas /></Suspense> : aspetto.volto !== 'spento' && <Suspense fallback={null}><VoltoSfondo key={aspetto.volto} punto={parete ? [0.5, 0.45] : undefined} /></Suspense>;
  if (parete) return <>{volto}<Parete /><Annunci /><Toasts /></>;
  const classi = ['shell', pannello && PANNELLI[pannello.p] ? 'con-pannello' : '', pannello && PANNELLI[pannello.p]?.largo ? 'pannello-lg' : ''].join(' ');
  return (
    <>{volto}<Risveglio /><div className={classi}>
      <Header />
      <Rail />
      <main className="main" id="centro"><CommandCenter /></main>
      {source.modo === 'demo' && <div className="demo-banner" role="note">Dati di esempio — solo locale</div>}
      <DrawerHost />
      <Dock />
      <Telemetria />
      <Palette />
      <Scorciatoie />
      <Annunci />
      <Toasts />
    </div></>
  );
}

export type { Pannello };
