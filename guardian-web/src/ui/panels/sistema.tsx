// Pannelli di sistema: agenti, aziende, notifiche, attività, statistiche, workflow, PC, salute, impostazioni.
import { Activity, Bell, Bot, Building2, Cpu, Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { cervelloOnline, fa, statoAgente, statoDispositivo } from '../../logic/status';
import { eventiImportanti } from '../../logic/rumore';
import { eventiOggi, nomeEvento } from '../../logic/giornata';
import { squadre } from '../../logic/squadre';
import { motoreDi } from '../../logic/smistatore';
import { leggiPreferenze, salvaPreferenze, useG, type Pannello, type Preferenze } from '../../state';
import { TASK_TERMINALI, type AgentLog, type Severita } from '../../types';
import { Gravita, Scheletro, SegnoAgente, StatoAgente, StatoTask, Vuoto } from '../kit';
import { supportoAscolto, supportoParlato } from '../voce';
import { GraficoLinee } from '../charts';
import { attivitaPerGiorno } from '../../logic/metrics';
import { suona } from '../suoni';
import { useConversazione } from '../Conversazione';
import { conversazioneSupportata } from '../../voce/motore';

export function AgentiPanel() {
  const { snap, apri } = useG();
  if (!snap) return <Scheletro />;
  return (<>
    <h3 className="section-title" style={{ margin: 0 }}>Squadre</h3>
    <p className="dim" style={{ fontSize: 12, margin: 0 }}>Ruoli di lavoro: ogni richiesta va alla squadra giusta, e la squadra usa i motori liberi dei PC.</p>
    <ul className="squadre-griglia">{squadre(snap).map((s) => (
      <li key={s.categoria} className={`squadra-card${s.inCorso ? ' attiva' : ''}`}>
        <b>{s.nome}</b>
        <span className="dim">{s.attivi ? `${s.attivi} ${s.attivi === 1 ? 'lavoro aperto' : 'lavori aperti'}${s.inCorso ? `, ${s.inCorso} in corso` : ''}` : 'nessun lavoro aperto'}</span>
        <span className="squadra-chi-copre">{s.pronti.length ? `Pronti: ${s.pronti.join(', ')}` : 'Nessun motore acceso'}</span>
      </li>))}</ul>
    <h3 className="section-title" style={{ margin: '8px 0 0' }}>Motori collegati</h3>
    <p className="note">Lo stato arriva solo da eventi reali (hook di Claude Code, notify di Codex) inviati dal Guardian Bridge.
      Un PC acceso non rende «online» il suo agente: senza segnali da 180 s lo stato è «sconosciuto».</p>
    {snap.agents.length === 0 ? <Vuoto icona={Bot}>Nessun agente. Sul PC: GUARDIAN_CLAUDE_AGENT_ID o GUARDIAN_CODEX_AGENT_ID in bridge/.env, poi «guardian_bridge.py run».</Vuoto> :
      <div className="list">{snap.agents.map((a) => (
        <button key={a.id} className="item" onClick={() => apri({ p: 'agente', id: a.id })}>
          <div style={{ flex: 1 }}><div className="t"><SegnoAgente a={a} />{a.nome} <span className="dim mono" style={{ fontWeight: 400 }}>{a.id}</span>{motoreDi(a) === 'ollama' && <span className="pill ia-locale">IA locale</span>}</div>
            <div className="s">{snap.users.find((u) => u.id === a.user_id)?.nome} · ultimo segnale {fa(a.last_heartbeat)}{a.disponibile ? '' : ' · non disponibile'}</div></div>
          <StatoAgente s={statoAgente(a)} /></button>))}</div>}
  </>);
}

export function AgentePanel({ id }: Pannello) {
  const { snap, source, esegui, user, apri } = useG();
  const [log, setLog] = useState<AgentLog[] | null>(null);
  const [assegna, setAssegna] = useState('');
  useEffect(() => { if (id) source.logAgente(id, 50).then(setLog).catch(() => setLog([])); }, [source, id]);
  if (!snap) return <Scheletro />;
  const a = snap.agents.find((x) => x.id === id);
  if (!a) return <Vuoto>Agente non trovato.</Vuoto>;
  const s = statoAgente(a); const pc = snap.devices.find((d) => d.id === a.device_id);
  const suoi = snap.tasks.filter((t) => t.assigned_agent_id === a.id);
  const liberi = snap.tasks.filter((t) => !t.assigned_agent_id && ['ready', 'planned', 'backlog'].includes(t.stato));
  return (<>
    <div className="row"><StatoAgente s={s} /><span className="pill mono">{a.tipo}</span>{!a.disponibile && <span className="pill warn">non disponibile</span>}</div>
    <dl className="kv">
      <dt>Collaboratore</dt><dd>{snap.users.find((u) => u.id === a.user_id)?.nome ?? a.user_id}</dd>
      <dt>PC</dt><dd>{pc ? `${pc.nome} (${statoDispositivo(pc)})` : 'non indicato'}</dd>
      <dt>Ultimo segnale</dt><dd>{fa(a.last_heartbeat)}</dd><dt>Ultima attività</dt><dd>{fa(a.last_activity)}</dd>
      <dt>Capacità</dt><dd>{a.capabilities.length ? a.capabilities.join(', ') : '—'}</dd>
      {a.usage && <><dt>Utilizzo</dt><dd className="mono">{[
        [a.usage.five_hour, 300], [a.usage.seven_day, 10080],
      ].flatMap(([finestra, base]) => {
        if (typeof finestra !== 'object' || !finestra || typeof base !== 'number') return [];
        const minuti = finestra.window_minutes ?? base;
        const periodo = minuti % 1440 === 0 ? minuti / 1440 + ' g' : minuti % 60 === 0 ? minuti / 60 + ' h' : minuti + ' min';
        return [periodo + ' ' + Math.round(finestra.pct) + '%'];
      }).join(' · ') || '—'}</dd></>}
      {a.error && <><dt>Errore</dt><dd style={{ color: 'var(--crit)' }}>{a.error}</dd></>}
    </dl>
    {(() => { // stesso grafico dell'Andamento del Centro, solo con gli eventi di questo agente
      const g = attivitaPerGiorno({ ...snap, events: snap.events.filter((e) => e.agent_id === a.id) }, 14);
      const fatti = g.reduce((t, x) => t + x.completati, 0), sett = g.slice(7).reduce((t, x) => t + x.completati, 0);
      return <GraficoLinee titolo="Lavori finiti e attività, ultimi 14 giorni"
        etichette={g.map((x) => new Date(x.giorno).toLocaleDateString('it-IT', { day: 'numeric', month: 'short' }))}
        serie={[{ nome: 'Lavori finiti', valori: g.map((x) => x.completati) }, { nome: 'Eventi', valori: g.map((x) => x.eventi) }]}
        spiega={fatti === 0 ? `${a.nome} non ha finito lavori nelle ultime due settimane.`
          : `${a.nome}: ${fatti === 1 ? '1 lavoro finito' : `${fatti} lavori finiti`} in due settimane, ${sett} negli ultimi 7 giorni.`} />;
    })()}
    <div className="row">
      <button className="btn" onClick={() => void esegui(() => source.disponibilitaAgente(a.id, !a.disponibile, user.id), 'Disponibilità aggiornata')}>
        {a.disponibile ? 'Segna come non disponibile' : 'Segna come disponibile'}</button>
      <button className="btn" onClick={() => apri({ p: 'handoff' })}>Apri handoff</button>
    </div>
    <form className="row" onSubmit={(e) => { e.preventDefault(); if (assegna) void esegui(() => source.modificaTask(Number(assegna), { assigned_agent_id: a.id }, user.id), 'Task assegnato'); }}>
      <select className="input" style={{ flex: 1, minWidth: 180 }} value={assegna} onChange={(e) => setAssegna(e.target.value)} aria-label="Task da assegnare">
        <option value="">Assegna un task libero…</option>{liberi.map((t) => <option key={t.id} value={t.id}>#{t.id} {t.titolo}</option>)}</select>
      <button className="btn primary" type="submit" disabled={!assegna}>Assegna</button></form>
    <h3 className="section-title">Task <span className="count">{suoi.length}</span></h3>
    {suoi.length === 0 ? <Vuoto>Nessun task assegnato.</Vuoto> : <div className="list">{suoi.map((t) => (
      <button key={t.id} className="item" onClick={() => apri({ p: 'task', id: String(t.id) })}><div style={{ flex: 1 }} className="t">#{t.id} {t.titolo}</div><StatoTask s={t.stato} /></button>))}</div>}
    <h3 className="section-title">Log recenti</h3>
    <p className="dim" style={{ fontSize: 12, margin: 0 }}>Solo metadati e richieste troncate a 200 caratteri, mai l'output degli strumenti.</p>
    {log === null ? <Scheletro /> : log.length === 0 ? <Vuoto>Nessun log: arrivano dal bridge con gli hook attivi.</Vuoto> :
      <table className="data"><thead><tr><th>Quando</th><th>Livello</th><th>Fonte</th><th>Messaggio</th></tr></thead>
        <tbody>{log.map((l) => <tr key={l.id}><td className="mono">{fa(l.ts)}</td><td>{l.level}</td><td>{l.source}</td><td>{l.message}</td></tr>)}</tbody></table>}
  </>);
}

export function AziendePanel() {
  const { snap, source, esegui, user, apri } = useG();
  const [f, setF] = useState({ nome: '', descrizione: '' });
  if (!snap) return <Scheletro />;
  return (<>
    <p className="note">Le aziende sono i progetti di Nova. Ricavi, spese e clienti non hanno ancora una fonte reale nel database: non vengono mostrati.</p>
    {snap.projects.length === 0 ? <Vuoto icona={Building2}>Nessuna azienda. Aggiungila con il modulo di questo pannello: i lavori potranno essere legati a lei.</Vuoto> : <div className="list">{snap.projects.map((p) => (
      <button key={p.id} className="item" onClick={() => apri({ p: 'azienda', id: String(p.id) })}><Building2 size={16} aria-hidden />
        <div style={{ flex: 1 }}><div className="t">{p.nome}</div><div className="s">{p.stato} · {snap.tasks.filter((t) => t.project_id === p.id && !TASK_TERMINALI.includes(t.stato)).length} task aperti</div></div></button>))}</div>}
    <form className="card stack" onSubmit={async (e) => { e.preventDefault();
      const ok = await esegui(() => source.creaProgetto(f.nome, f.descrizione, user.id), 'Azienda creata'); if (ok !== undefined) setF({ nome: '', descrizione: '' }); }}>
      <h3 className="section-title" style={{ margin: 0 }}>Nuova azienda</h3>
      <label className="field">Nome *<input className="input" required value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} /></label>
      <label className="field">Descrizione<input className="input" value={f.descrizione} onChange={(e) => setF({ ...f, descrizione: e.target.value })} /></label>
      <button className="btn primary" type="submit"><Plus size={16} aria-hidden />Crea</button></form>
  </>);
}

export function AziendaPanel({ id }: Pannello) {
  const { snap, apri } = useG();
  if (!snap) return <Scheletro />;
  const p = snap.projects.find((x) => String(x.id) === id);
  if (!p) return <Vuoto>Azienda non trovata.</Vuoto>;
  const ts = snap.tasks.filter((t) => t.project_id === p.id);
  const agenti = [...new Set(ts.map((t) => t.assigned_agent_id).filter(Boolean))] as string[];
  const ev = snap.events.filter((e) => e.project_id === p.id || ts.some((t) => t.id === e.task_id)).slice(0, 10);
  const conta = (s: string) => ts.filter((t) => t.stato === s).length;
  return (<>
    {p.descrizione && <p style={{ margin: 0 }}>{p.descrizione}</p>}
    <div className="kpis">{[['In esecuzione', conta('running')], ['Pronti', conta('ready')], ['Bloccati/falliti', conta('blocked') + conta('failed')], ['Completati', conta('completed')]]
      .map(([l, v]) => <div key={l} className="kpi" style={{ cursor: 'default' }}><div className="v">{v}</div><div className="l">{l}</div></div>)}</div>
    <h3 className="section-title">Agenti coinvolti</h3>
    {agenti.length === 0 ? <Vuoto>Nessun agente assegnato ai task.</Vuoto> : <div className="row">{agenti.map((a) =>
      <button key={a} className="pill accent" style={{ border: 0, cursor: 'pointer' }} onClick={() => apri({ p: 'agente', id: a })}>{a}</button>)}</div>}
    <h3 className="section-title">Task <span className="count">{ts.length}</span></h3>
    {ts.length === 0 ? <Vuoto>Nessun task.</Vuoto> : <div className="list">{ts.map((t) => (
      <button key={t.id} className="item" onClick={() => apri({ p: 'task', id: String(t.id) })}><div style={{ flex: 1 }} className="t">#{t.id} {t.titolo}</div><StatoTask s={t.stato} /></button>))}</div>}
    <h3 className="section-title">Eventi recenti</h3>
    {ev.length === 0 ? <Vuoto>Nessun evento.</Vuoto> : ev.map((e) => <div key={e.id} className="item static"><div><div className="t" style={{ fontWeight: 500 }}>{e.message}</div><div className="s">{fa(e.timestamp)}</div></div></div>)}
  </>);
}

export function NotifichePanel() {
  const { snap, source, esegui, user, apri } = useG();
  if (!snap) return <Scheletro />;
  const destinazione = (t?: string | null, id?: string | null): Pannello | null =>
    !id ? null : t === 'tasks' ? { p: 'task', id } : t === 'agents' ? { p: 'agente', id } : t === 'approvals' ? { p: 'approvazione', id } : t === 'handoffs' ? { p: 'handoff' } : null;
  const nonLette = snap.notifications.filter((n) => !n.read_at).length;
  return (<>
    <div className="row between"><span className="muted">{nonLette} non lette</span>
      <button className="btn sm" disabled={!nonLette} onClick={() => void esegui(() => source.segnaLetta(user.id), 'Tutte lette')}>Segna tutte come lette</button></div>
    {snap.notifications.length === 0 ? <Vuoto icona={Bell}>Nessuna notifica. Arrivano per approvazioni, task falliti, agenti in errore e handoff verso di te.</Vuoto> :
      <div className="list">{snap.notifications.map((n) => {
        const dest = destinazione(n.ref_table, n.ref_id);
        return (
          <button key={n.id} className="item" onClick={() => { if (!n.read_at) void esegui(() => source.segnaLetta(user.id, n.id)); if (dest) apri(dest); }}>
            {!n.read_at && <span className="pill accent">nuova</span>}
            <div style={{ flex: 1 }}><div className="t">{n.message}</div><div className="s">{n.kind.replace(/_/g, ' ')} · {fa(n.created_at)}</div></div>
          </button>);
      })}</div>}
  </>);
}

/** Proposta 9: la giornata di oggi su una riga 00-24; un segno per evento, colore e parola per gravità. */
function Giornata({ eventi }: { eventi: { id: number; timestamp: string; message: string; event_type: string; severity: Severita }[] }) {
  const oggi = eventiOggi(eventi); const ora = (Date.now() - new Date().setHours(0, 0, 0, 0)) / 864_000;
  return (
    <figure className="giornata" aria-label={`Oggi: ${oggi.length} eventi`}>
      <div className="giornata-riga">
        {oggi.map((e) => <span key={e.id} className={`giornata-segno sev-${e.severity}`} style={{ left: `${e.pos}%` }}
          title={`${new Date(e.timestamp).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })} · ${nomeEvento(e.event_type)} · ${e.message}`} />)}
        <span className="giornata-ora" style={{ left: `${ora}%` }} aria-hidden="true" />
      </div>
      <figcaption className="giornata-ore" aria-hidden="true"><span>00</span><span>06</span><span>12</span><span>18</span><span>24</span></figcaption>
    </figure>);
}

export function AttivitaPanel() {
  const { snap } = useG();
  const [sev, setSev] = useState<'' | Severita>(''); const [tipo, setTipo] = useState(''); const [ag, setAg] = useState('');
  const [tutti, setTutti] = useState(false);
  if (!snap) return <Scheletro />;
  const base = tutti ? snap.events : eventiImportanti(snap.events);
  const tipi = [...new Set(base.map((e) => e.event_type))].sort();
  const lista = base.filter((e) => (!sev || e.severity === sev) && (!tipo || e.event_type === tipo) && (!ag || e.agent_id === ag));
  return (<>
    <div className="row">
      <select className="input" style={{ maxWidth: 160 }} value={sev} onChange={(e) => setSev(e.target.value as Severita | '')} aria-label="Gravità">
        <option value="">Tutte le gravità</option><option value="info">info</option><option value="warning">attenzione</option><option value="error">errore</option><option value="critical">critico</option></select>
      <select className="input" style={{ maxWidth: 200 }} value={tipo} onChange={(e) => setTipo(e.target.value)} aria-label="Tipo"><option value="">Tutti i tipi</option>{tipi.map((t) => <option key={t} value={t}>{nomeEvento(t)}</option>)}</select>
      <select className="input" style={{ maxWidth: 200 }} value={ag} onChange={(e) => setAg(e.target.value)} aria-label="Agente"><option value="">Tutti gli agenti</option>{snap.agents.map((a) => <option key={a.id} value={a.id}>{a.id}</option>)}</select>
      <label className="row" style={{ gap: 6, fontSize: 14 }}><input type="checkbox" checked={tutti} onChange={(e) => setTutti(e.target.checked)} />
        Mostra anche i cambi di stato automatici</label>
    </div>
    <Giornata eventi={lista} />
    <p className="dim" style={{ fontSize: 12, margin: 0 }}>Ultimi {snap.events.length} eventi reali. I log dettagliati di ogni agente sono nel suo pannello.</p>
    {lista.length === 0 ? <Vuoto icona={Activity}>Nessun evento con questi filtri.</Vuoto> : <div className="list">{lista.map((e) => (
      <div key={e.id} className="item static"><div style={{ flex: 1 }}><div className="t" style={{ fontWeight: 500 }}>{e.message}</div>
        <div className="s mono">{fa(e.timestamp)} · {nomeEvento(e.event_type)}{e.user_id ? ` · ${e.user_id}` : ''}{e.task_id ? ` · task #${e.task_id}` : ''}</div></div><Gravita s={e.severity} /></div>))}</div>}
  </>);
}

export { WorkflowPanel } from './workflow';

export function DispositiviPanel() {
  const { snap } = useG();
  const classico = import.meta.env.VITE_GUARDIAN_CLASSICO_URL as string | undefined;
  if (!snap) return <Scheletro />;
  return (<>
    <p className="note">Un PC è online se il bridge ha inviato un segnale negli ultimi 120 s. La registrazione di un PC (con il token mostrato una sola volta)
      e la revoca si fanno dal Guardian classico{classico ? <> (<a href={classico} target="_blank" rel="noreferrer">apri</a>)</> : ''}.</p>
    {snap.devices.length === 0 ? <Vuoto icona={Cpu}>Nessun PC registrato.</Vuoto> : <div className="list">{snap.devices.map((d) => {
      const s = statoDispositivo(d);
      return (<div key={d.id} className="item static"><Cpu size={18} aria-hidden /><div style={{ flex: 1 }}><div className="t">{d.nome}</div>
        <div className="s">{snap.users.find((u) => u.id === d.user_id)?.nome} · ultimo segnale {fa(d.last_seen)} · checkpoint {fa(d.last_checkpoint)}</div></div>
        <span className={`pill ${s === 'offline' ? '' : s === 'online' || s === 'occupato' ? 'ok' : 'warn'}`}>{s}</span></div>);
    })}</div>}
  </>);
}

export function SalutePanel() {
  const { snap, source, pingOk, pingMs, pingAl, diretta, caricato, errore } = useG();
  const pcOn = snap?.devices.filter((d) => statoDispositivo(d) !== 'offline').length ?? 0;
  const conSegnale = snap?.agents.filter((a) => !['unknown', 'offline'].includes(statoAgente(a))).length ?? 0;
  const fps = document.querySelector('.atlas-sfondo')?.getAttribute('data-atlas-fps');
  const righe: [string, string, string, string][] = [
    ['App', 'ok', 'in esecuzione in questo browser', 'ora'],
    ['Database', pingOk === false ? 'crit' : pingOk ? 'ok' : '', pingOk === false ? 'non raggiungibile' : pingMs !== null ? `${Math.round(pingMs)} ms` : 'verifica…', pingAl ? fa(new Date(pingAl).toISOString()) : '—'],
    ['Dati', errore ? 'crit' : caricato ? 'ok' : '', errore ?? (caricato ? 'caricati' : 'in caricamento'), caricato ? fa(new Date(caricato).toISOString()) : '—'],
    ['Aggiornamenti', diretta === 'live' ? 'ok' : '', source.modo === 'demo' ? 'dati locali (nessuna diretta)' : diretta === 'live' ? 'Realtime attivo' : 'polling ogni 20 s', '—'],
    // ex telemetria al bordo del Centro (11/12): fps della scena ed eventi di oggi, solo valori misurati
    ['Scena 3D', '', fps && fps !== '0' ? `${fps} fps` : 'n/d', 'misurati ora'],
    ['Eventi di oggi', '', snap ? String(snap.events.filter((e) => new Date(e.timestamp).toDateString() === new Date().toDateString()).length) : 'n/d', 'dal registro eventi'],
    ['Bridge dei PC', pcOn ? 'ok' : 'warn', `${pcOn}/${snap?.devices.length ?? 0} PC online`, 'heartbeat < 120 s'],
    ['Agenti', conSegnale ? 'ok' : 'warn', `${conSegnale}/${snap?.agents.length ?? 0} con segnale`, 'bridge < 180 s'],
    ['Cervello (PC del titolare)', cervelloOnline(snap?.cervello) ? 'ok' : '', cervelloOnline(snap?.cervello) ? `online · ${snap?.cervello?.modello ?? ''}` : 'offline: risposte solo dai dati',
      snap?.cervello?.ultimo_battito ? fa(snap.cervello.ultimo_battito) : '—'],
    ['Planner AI', '', 'nel Guardian classico (le chiavi non stanno nel browser)', '—'],
  ];
  return (<table className="data"><thead><tr><th>Componente</th><th>Stato</th><th>Ultimo controllo</th></tr></thead>
    <tbody>{righe.map(([n, c, t, q]) => <tr key={n}><td>{n}</td><td><span className={`pill ${c}`}>{t}</span></td><td className="dim">{q}</td></tr>)}</tbody></table>);
}

function DiagnosticaVoce() {
  const s = useConversazione();
  const media = (v: number[]) => (v.length ? `${Math.round(v.reduce((a, b) => a + b, 0) / v.length)} ms (${v.length} misure)` : 'nessuna misura');
  return (
    <div className="card stack">
      <h3 className="section-title" style={{ margin: 0 }}>Diagnostica voce</h3>
      <dl className="kv">
        <dt>Conversazione</dt><dd>{conversazioneSupportata() ? 'disponibile in questo browser' : 'non disponibile in questo browser'}</dd>
        <dt>Ascolto in uso</dt><dd>{s.trascrittore || '—'}{s.privato ? ' (privato, sul PC)' : s.trascrittore ? ' (audio al browser)' : ''}</dd>
        <dt>Fine frase → testo</dt><dd className="mono">{media(s.misure.fineToTesto)} · obiettivo &lt; 1200 ms</dd>
        <dt>Testo → prima frase</dt><dd className="mono">{media(s.misure.testoToVoce)} · obiettivo &lt; 1500 ms</dd>
        <dt>Interruzione → silenzio</dt><dd className="mono">{media(s.misure.bargeInToSilenzio)} · obiettivo &lt; 200 ms</dd>
        <dt>Ampiezza della voce (volto)</dt><dd>stimata dalle parole: la voce del browser non dà l'audio</dd>
      </dl>
      <p className="dim" style={{ fontSize: 12, margin: 0 }}>Misure di questa sessione, prese durante le conversazioni reali.</p>
    </div>
  );
}

export function ImpostazioniPanel() {
  const { toast, setParete } = useG();
  const [p, setP] = useState<Preferenze>(leggiPreferenze());
  const salva = (n: Preferenze) => { setP(n); salvaPreferenze(n); toast('Preferenze salvate su questo dispositivo'); };
  return (<>
    <div className="card stack">
      <h3 className="section-title" style={{ margin: 0 }}>Voce</h3>
      {!supportoParlato && <p className="note">Questo browser non supporta la sintesi vocale: la voce resta disattivata.</p>}
      <label className="row"><input type="checkbox" checked={p.voce} disabled={!supportoParlato} onChange={(e) => salva({ ...p, voce: e.target.checked })} />
        Guardian legge ad alta voce risposte e annunci</label>
      <p className="dim" style={{ fontSize: 12, margin: 0 }}>Microfono: {supportoAscolto ? 'disponibile (il riconoscimento può passare dai server del browser).' : 'non supportato da questo browser.'}</p>
    </div>
    <DiagnosticaVoce />
    <div className="card stack">
      <h3 className="section-title" style={{ margin: 0 }}>Annunci</h3>
      <label className="field">Livello<select className="input" value={p.livello} onChange={(e) => salva({ ...p, livello: e.target.value as Preferenze['livello'] })}>
        <option value="silenzio">Silenzio</option><option value="critici">Solo critici (task falliti, agenti in errore)</option>
        <option value="importanti">Importanti (+ approvazioni, handoff verso di me)</option><option value="tutti">Tutti</option></select></label>
      <div className="grid2">
        <label className="field">Silenzio dalle<input className="input" type="time" value={p.silenzioDa} onChange={(e) => salva({ ...p, silenzioDa: e.target.value })} /></label>
        <label className="field">alle<input className="input" type="time" value={p.silenzioA} onChange={(e) => salva({ ...p, silenzioA: e.target.value })} /></label>
      </div>
      <p className="dim" style={{ fontSize: 12, margin: 0 }}>Al massimo 6 annunci vocali all'ora. Le preferenze restano su questo dispositivo.</p>
    </div>
    <div className="card stack">
      <h3 className="section-title" style={{ margin: 0 }}>Sfondo</h3>
      <fieldset className="gruppo"><legend>Sfondo del Centro</legend><div className="row">{([['atlas', 'Atlas'], ['volto', 'Volto']] as const).map(([v, n]) => (
        <button key={v} className={`btn sm ${p.sfondo === v ? 'primary' : ''}`} aria-pressed={p.sfondo === v} onClick={() => salva({ ...p, sfondo: v })}>{n}</button>))}</div></fieldset>
      <p className="dim" style={{ fontSize: 12, margin: 0 }}>Atlas: nucleo, stanze, agenti e task disegnati dai dati veri. Volto: l'immagine di Nova Sentinel (le opzioni qui sotto valgono per il Volto).</p>
      <fieldset className="gruppo"><legend>Volto 3D</legend><div className="row">{([['acceso', 'Animato'], ['immagine', 'Solo immagine'], ['spento', 'Spento']] as const).map(([v, n]) => (
        <button key={v} className={`btn sm ${p.volto === v ? 'primary' : ''}`} aria-pressed={p.volto === v} onClick={() => salva({ ...p, volto: v })}>{n}</button>))}</div></fieldset>
      <fieldset className="gruppo"><legend>Vetro dei pannelli</legend><div className="row">{([['forte', 'Vetro forte'], ['leggero', 'Vetro leggero'], ['spento', 'Pannelli opachi']] as const).map(([v, n]) => (
        <button key={v} className={`btn sm ${p.vetro === v ? 'primary' : ''}`} aria-pressed={p.vetro === v} onClick={() => salva({ ...p, vetro: v })}>{n}</button>))}</div></fieldset>
      <p className="dim" style={{ fontSize: 12, margin: 0 }}>Il volto si anima solo con cose vere: richieste, voce, eventi. Sul telefono e con «riduci movimento» resta un'immagine con l'occhio che si illumina.</p>
    </div>
    <div className="card stack">
      <h3 className="section-title" style={{ margin: 0 }}>Suoni e parete</h3>
      <fieldset className="gruppo stack"><legend>Suoni e avvisi</legend>
      <label className="row"><input type="checkbox" checked={p.suoni} onChange={(e) => { salva({ ...p, suoni: e.target.checked }); if (e.target.checked) suona('notifica', true); }} />
        Suoni discreti (notifiche, conversazione, lavoro finito, pianeti che nascono e spariscono)</label>
      <label className="row"><input type="checkbox" checked={p.riassuntoSera !== false} onChange={(e) => salva({ ...p, riassuntoSera: e.target.checked })} />
        Riassunto della sera in chat (dopo le 19, una volta al giorno)</label>
      <label className="row"><input type="checkbox" checked={p.buongiorno} disabled={!supportoParlato} onChange={(e) => salva({ ...p, buongiorno: e.target.checked })} />
        Buongiorno a voce: al primo clic del mattino Guardian dice il punto della situazione (voce del PC)</label>
      {typeof Notification !== 'undefined' && (
        <label className="row"><input type="checkbox" checked={p.notifichePc} onChange={async (e) => {
          const on = e.target.checked && (Notification.permission === 'granted' || await Notification.requestPermission() === 'granted');
          salva({ ...p, notifichePc: on });
          if (e.target.checked && !on) toast('Il browser ha negato le notifiche: riattivale dal lucchetto accanto all\'indirizzo.', true);
        }} />
          Avvisi del PC quando la scheda è nascosta (stesso livello degli annunci)</label>)}
      <p className="dim" style={{ fontSize: 12, margin: 0 }}>Tacciono nell'orario di silenzio. Nessun file audio: sono note brevi generate dal browser.</p>
      </fieldset>
      <fieldset className="gruppo stack"><legend>Parola «Guardian»</legend>
      <label className="row"><input type="checkbox" checked={p.parolaGuardian} onChange={(e) => salva({ ...p, parolaGuardian: e.target.checked })} />
        Di' «Guardian» per accenderlo (microfono aperto con la pagina visibile; spia in alto)</label>
      <label className="row"><input type="checkbox" checked={p.parolaBrowser} onChange={(e) => salva({ ...p, parolaBrowser: e.target.checked })} />
        Se la voce locale del PC non c'è, ascolta col browser (l'audio va ai server di Google)</label>
      </fieldset>
      <fieldset className="gruppo stack"><legend>Schermo</legend>
      <label className="row"><input type="checkbox" checked={p.calma} onChange={(e) => salva({ ...p, calma: e.target.checked })} />
        Modalità Calma: HUD e controlli compaiono solo quando muovi il mouse</label>
      <div><button className="btn sm" onClick={() => setParete(true)}>Apri la modalità parete</button></div>
      <p className="dim" style={{ fontSize: 12, margin: 0 }}>Per uno schermo grande in ufficio: solo lettura, scritte grandi. Indirizzo: <code>?parete=1</code>. Esc per uscire.</p>
      </fieldset>
    </div>
    <div className="card stack">
      <h3 className="section-title" style={{ margin: 0 }}>Colori delle stanze</h3>
      <div className="row">{(['accesa', 'soft'] as const).map((v) => (
        <button key={v} className={`btn sm ${p.coloriStanze === v ? 'primary' : ''}`} aria-pressed={p.coloriStanze === v}
          onClick={() => salva({ ...p, coloriStanze: v })}>{v === 'accesa' ? 'Accesa (dal database)' : 'Soft (più chiara)'}</button>))}</div>
      <p className="dim" style={{ fontSize: 12, margin: 0 }}>Solo su questo dispositivo. I colori «Accesa» li cambia l'admin nella tabella stanze.</p>
    </div>
    <p className="note">Provider AI, utenti e chiavi non si gestiscono da qui: nessuna chiave viene mai mostrata nel browser.</p>
  </>);
}
