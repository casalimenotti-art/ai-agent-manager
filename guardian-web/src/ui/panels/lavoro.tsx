// Pannelli del lavoro: task, approvazioni, handoff, memoria. Ogni azione chiama la fonte dati reale.
import { BookOpen, ListTodo, Plus, ShieldCheck, Shuffle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { suggerisci } from '../../logic/assign';
import { classificaParte, scegliAgente } from '../../logic/smistatore';
import { assegnatoAuto } from '../../logic/pianificatore';
import { FASI, faseTask, motivoBlocco, stessaCausa, ultimaRiga } from '../../logic/avanzamento';
import { fa } from '../../logic/status';
import { pianetaNexo } from '../../logic/pianetiNexo';
import { SOCI_MEMORIA, puoVotareMemoria } from '../../logic/memoriaSoci';
import { useG, type Pannello } from '../../state';
import { ACTION_TYPES, MEMORY_KINDS, PRIORITA, TASK_STATI, TASK_TERMINALI, type ActionType, type Memory, type Priorita, type TaskStato } from '../../types';
import { useRispondi } from '../useRispondi';
import { ETICHETTE_TASK, Scheletro, SegnoAgente, StatoTask, Vuoto } from '../kit';

export const ETICHETTE_AZIONE: Record<ActionType, string> = { email: 'Invio email', pubblicazione: 'Pubblicazione', contatto_cliente: 'Contatto con clienti',
  spesa: 'Spesa', pagamento: 'Pagamento', irreversibile: 'Modifica irreversibile', account_esterno: 'Account esterno',
  comando_pericoloso: 'Comando pericoloso', altro: 'Altro' };

export function NuovoLavoroPanel({ filtro }: Pannello) {
  const { snap, apri } = useG();
  const invia = useRispondi();
  const pianeta = pianetaNexo(filtro);
  const [testo, setTesto] = useState('');
  const [progetto, setProgetto] = useState('');
  const [esito, setEsito] = useState('');
  const [invio, setInvio] = useState(false);

  return <form className="card stack" onSubmit={async (e) => {
    e.preventDefault();
    if (invio || !testo.trim()) return;
    setInvio(true);
    setEsito('');
    try {
      const risultato = await invia(testo, { progetto: progetto ? Number(progetto) : undefined, pianeta: pianeta?.id });
      if (typeof risultato === 'string') setEsito(risultato);
    } finally { setInvio(false); }
  }}>
    <label className="field">{pianeta ? `Cosa deve fare Guardian in ${pianeta.nome}?` : 'Cosa deve fare Guardian?'}
      <textarea className="input" name="lavoro" rows={4} maxLength={900} required value={testo}
        placeholder={pianeta?.esempio} onChange={(e) => setTesto(e.target.value)} />
    </label>
    {!pianeta && <label className="field">Progetto
      <select className="input" name="progetto" value={progetto} onChange={(e) => setProgetto(e.target.value)}>
        <option value="">Nessun progetto</option>
        {snap?.projects.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
      </select>
    </label>}
    <button className="btn primary" type="submit" disabled={!snap || invio || !testo.trim()}>
      {invio ? 'Assegnazione in corso…' : 'Crea e assegna'}
    </button>
    <div role="status" style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{esito}</div>
    {esito && <button className="btn" type="button" onClick={() => apri(pianeta ? { p: 'pianeta', id: pianeta.id } : { p: 'tasks', filtro: 'tutti' })}>
      {pianeta ? 'Torna ai lavori del pianeta' : 'Vedi i task'}
    </button>}
  </form>;
}


function NuovoTask({ onFatto }: { onFatto: () => void }) {
  const { snap, source, esegui, user } = useG();
  const [scelta, setScelta] = useState('');
  const [f, setF] = useState({ titolo: '', descrizione: '', priorita: 'media' as Priorita, stato: 'backlog' as TaskStato, project_id: '', agente: '',
    responsabile: user.id, deps: [] as number[], atteso: '', criteri: '', next: '' });
  if (!snap) return null;
  const aperti = snap.tasks.filter((t) => !TASK_TERMINALI.includes(t.stato));
  const sug = suggerisci([], snap.agents, snap.tasks);
  return (
    <form className="card stack" onSubmit={async (e) => {
      e.preventDefault();
      const ok = await esegui(() => source.creaTask({ titolo: f.titolo, descrizione: f.descrizione, priorita: f.priorita, stato: f.stato,
        project_id: f.project_id ? Number(f.project_id) : null, assigned_agent_id: f.agente || null, responsabile: f.responsabile || null,
        depends_on: f.deps, expected_result: f.atteso, completion_criteria: f.criteri, next_step: f.next }, user.id), 'Task creato');
      if (ok) onFatto();
    }}>
      <label className="field">Titolo *<input className="input" required value={f.titolo} onChange={(e) => setF({ ...f, titolo: e.target.value })} /></label>
      <label className="field">Descrizione<textarea className="input" value={f.descrizione} onChange={(e) => setF({ ...f, descrizione: e.target.value })} /></label>
      <div className="grid2">
        <label className="field">Azienda<select className="input" value={f.project_id} onChange={(e) => setF({ ...f, project_id: e.target.value })}>
          <option value="">—</option>{snap.projects.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select></label>
        <label className="field">Responsabile<select className="input" value={f.responsabile} disabled={!!f.agente} onChange={(e) => setF({ ...f, responsabile: e.target.value })}>
          {snap.users.map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}</select></label>
        <label className="field">Agente{sug ? ` (suggerito: ${sug})` : ''}<select className="input" value={f.agente} onChange={(e) => {
          const agente = snap.agents.find((a) => a.id === e.target.value);
          setF({ ...f, agente: agente?.id ?? '', responsabile: agente?.user_id ?? f.responsabile });
          setScelta('');
        }}>
          <option value="">—</option>{snap.agents.map((a) => <option key={a.id} value={a.id}>{a.nome} · {a.id}</option>)}</select></label>
        <div className="stack">
          <button type="button" className="btn" onClick={() => {
            // Guardian sceglie: PC online, sotto i limiti, il più scarico; il task parte da solo sul suo PC (stato "pronto")
            const s = scegliAgente(classificaParte(`${f.titolo} ${f.descrizione}`), snap.agents, snap.devices);
            const a = s && snap.agents.find((x) => x.id === s.agent_id);
            if (s && a) { setF({ ...f, agente: s.agent_id, responsabile: a.user_id, stato: 'ready' }); setScelta(s.motivo); }
            else setScelta('Nessun agente disponibile ora: PC spenti o tutti oltre i limiti di utilizzo.');
          }}><Shuffle size={16} aria-hidden />Assegna in automatico</button>
          <span className="muted" role="status" aria-live="polite">{scelta}</span>
        </div>
        <label className="field">Priorità<select className="input" value={f.priorita} onChange={(e) => setF({ ...f, priorita: e.target.value as Priorita })}>
          {PRIORITA.map((p) => <option key={p}>{p}</option>)}</select></label>
        <label className="field">Stato iniziale<select className="input" value={f.stato} onChange={(e) => setF({ ...f, stato: e.target.value as TaskStato })}>
          {(['backlog', 'planned', 'ready'] as TaskStato[]).map((s) => <option key={s} value={s}>{ETICHETTE_TASK[s]}</option>)}</select></label>
        <label className="field">Dipende da<select className="input" multiple value={f.deps.map(String)} style={{ minHeight: 70 }}
          onChange={(e) => setF({ ...f, deps: Array.from(e.target.selectedOptions).map((o) => Number(o.value)) })}>
          {aperti.map((t) => <option key={t.id} value={t.id}>#{t.id} {t.titolo}</option>)}</select></label>
      </div>
      <label className="field">Risultato atteso<input className="input" value={f.atteso} onChange={(e) => setF({ ...f, atteso: e.target.value })} /></label>
      <label className="field">Criteri di completamento<input className="input" value={f.criteri} onChange={(e) => setF({ ...f, criteri: e.target.value })} /></label>
      <label className="field">Prossimo passo<input className="input" value={f.next} onChange={(e) => setF({ ...f, next: e.target.value })} /></label>
      <button className="btn primary" type="submit"><Plus size={16} aria-hidden />Crea task</button>
    </form>
  );
}

const FILTRI: Record<string, { nome: string; stati: TaskStato[] }> = {
  attivi: { nome: 'Attivi', stati: ['running', 'waiting', 'needs_approval', 'blocked', 'ready'] }, fermi: { nome: 'Bloccati / falliti', stati: ['blocked', 'failed'] },
  coda: { nome: 'In coda', stati: ['backlog', 'planned', 'ready'] }, chiusi: { nome: 'Chiusi', stati: ['completed', 'failed', 'cancelled'] },
  tutti: { nome: 'Tutti', stati: [...TASK_STATI] } };

// proposta 12: la memoria di un task parte al passaggio del mouse, così all'apertura è già pronta (si usa una volta sola, poi si rilegge)
const memoriaTask = new Map<number, Promise<Memory[]>>();
const leggiMemoria = (source: ReturnType<typeof useG>['source'], id: number) => {
  if (!memoriaTask.has(id)) memoriaTask.set(id, source.memoria({ task_id: id }).catch(() => { memoriaTask.delete(id); return []; }));
  return memoriaTask.get(id)!;
};

export function TasksPanel({ filtro }: Pannello) {
  const { snap, apri, source } = useG();
  const [f, setF] = useState(filtro && FILTRI[filtro] ? filtro : 'attivi');
  const [nuovo, setNuovo] = useState(filtro === 'nuovo');
  const [azienda, setAzienda] = useState('');
  if (!snap) return <Scheletro />;
  const lista = snap.tasks.filter((t) => FILTRI[f].stati.includes(t.stato) && (!azienda || String(t.project_id) === azienda));
  return (<>
    <div className="row">
      {Object.entries(FILTRI).map(([k, v]) => <button key={k} className={`btn sm ${f === k ? 'primary' : ''}`} aria-pressed={f === k} onClick={() => setF(k)}>{v.nome}</button>)}
    </div>
    <div className="row">
      <select className="input" style={{ maxWidth: 240 }} value={azienda} onChange={(e) => setAzienda(e.target.value)} aria-label="Filtra per azienda">
        <option value="">Tutte le aziende</option>{snap.projects.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select>
      <button className="btn" onClick={() => setNuovo((n) => !n)} aria-expanded={nuovo}><Plus size={16} aria-hidden />Nuovo task</button>
    </div>
    {nuovo && <NuovoTask onFatto={() => setNuovo(false)} />}
    {stessaCausa(lista, snap.events).map((g) => <p key={g.motivo} className="avviso-causa" role="status">
      <b>{g.ids.length} lavori fermi per lo stesso motivo:</b> {g.motivo} <span className="dim">({g.ids.map((i) => `#${i}`).join(', ')})</span></p>)}
    {lista.length === 0 ? <Vuoto icona={ListTodo} passo={f === 'attivi' ? { testo: 'Nuovo lavoro', p: 'lavoro' } : { testo: 'Vedi tutti', p: 'tasks', filtro: 'tutti' }}>Nessun task in questo filtro.</Vuoto> : (
      <div className="list">{lista.map((t) => {
        const fase = faseTask(t); const riga = t.stato === 'running' ? ultimaRiga(t, snap.logs) : undefined;
        const motivo = motivoBlocco(t, snap.events); const ag = snap.agents.find((a) => a.id === t.assigned_agent_id);
        return (
        <div key={t.id} className="item task-vivo">
          <button type="button" className="task-apri" onPointerEnter={() => void leggiMemoria(source, t.id)} onFocus={() => void leggiMemoria(source, t.id)} onClick={() => apri({ p: 'task', id: String(t.id) })}>
            <span className="t">#{t.id} {t.titolo}</span>
            <span className="s">{ag && <><SegnoAgente a={ag} />{ag.nome} · </>}{t.priorita} · {fa(t.updated_at)}</span>
            {fase >= 0 && <span className="fasi" role="img" aria-label={`Fase: ${FASI[fase]} (${fase + 1} di 4)`}>
              {FASI.map((f, i) => <span key={f} className={i < fase ? 'fatta' : i === fase ? 'ora' : ''} aria-hidden="true">{f}</span>)}</span>}
            {riga && <span className="s mono riga-registro">{riga.message.replace(/^Strumento: /, '')} · {fa(riga.ts)}</span>}
            {motivo && <span className="motivo-blocco">Fermo: {motivo}</span>}
          </button>
          <span className="task-lato">{assegnatoAuto(t) && <span className="pill auto" title="Smistato dal pianificatore all'agente più adatto e scarico">assegnato automaticamente</span>}<StatoTask s={t.stato} />
            {motivo && <button type="button" className="btn sm" onClick={() => apri({ p: 'task', id: String(t.id) })}>Sblocca</button>}</span>
        </div>); })}</div>)}
  </>);
}

export function TaskPanel({ id }: Pannello) {
  const { snap, source, esegui, user, apri, rimanda } = useG();
  const t = snap?.tasks.find((x) => String(x.id) === id);
  const [m, setM] = useState({ stato: t?.stato, priorita: t?.priorita, agente: t?.assigned_agent_id ?? '', next: t?.next_step ?? '' });
  const [mem, setMem] = useState<Memory[] | null>(null);
  useEffect(() => { if (t) setM({ stato: t.stato, priorita: t.priorita, agente: t.assigned_agent_id ?? '', next: t.next_step ?? '' }); }, [t?.id, t?.updated_at]); // eslint-disable-line
  useEffect(() => { if (t) { void leggiMemoria(source, t.id).then(setMem); memoriaTask.delete(t.id); } }, [source, t?.id]); // eslint-disable-line
  if (!snap) return <Scheletro />;
  if (!t) return <Vuoto>Task non trovato (forse è stato eliminato o non hai accesso).</Vuoto>;
  const nome = (uid?: string | null) => snap.users.find((u) => u.id === uid)?.nome ?? uid ?? '—';
  const eventi = snap.events.filter((e) => e.task_id === t.id).slice(0, 15);
  const handoff = snap.handoffs.filter((h) => h.task_id === t.id);
  const appr = snap.approvals.filter((a) => a.task_id === t.id);
  return (<>
    <div className="row"><StatoTask s={t.stato} /><span className="pill">{t.priorita}</span>
      {assegnatoAuto(t) && <span className="pill auto">assegnato automaticamente</span>}
      {!TASK_TERMINALI.includes(t.stato) && (user.id === t.responsabile || user.id === t.created_by) &&
        <button className="btn danger" type="button" onClick={() => {
          rimanda(`Fermo il task #${t.id} tra 5 secondi`, () => void esegui(() => source.fermaTask(t.id, user.id), 'Arresto richiesto'));
        }}>Ferma task</button>}
      {t.project_id && <button className="pill accent" style={{ border: 0, cursor: 'pointer' }} onClick={() => apri({ p: 'azienda', id: String(t.project_id) })}>
        {snap.projects.find((p) => p.id === t.project_id)?.nome}</button>}</div>
    {t.descrizione && <p style={{ margin: 0 }}>{t.descrizione}</p>}
    <dl className="kv">
      <dt>Responsabile</dt><dd>{nome(t.responsabile)}</dd>
      <dt>Agente</dt><dd>{t.assigned_agent_id ? <a href="#" onClick={(e) => { e.preventDefault(); apri({ p: 'agente', id: t.assigned_agent_id! }); }}>{t.assigned_agent_id}</a> : '—'}</dd>
      <dt>Piano</dt><dd>{t.plan_id ? `piano #${t.plan_id}` : '—'}</dd>
      {t.expected_result && <><dt>Risultato atteso</dt><dd>{t.expected_result}</dd></>}
      {t.completion_criteria && <><dt>Criteri</dt><dd>{t.completion_criteria}</dd></>}
      {t.result && <><dt>Risultato</dt><dd>{t.result}</dd></>}
      {t.error && <><dt>Errore</dt><dd style={{ color: 'var(--crit)' }}>{t.error}</dd></>}
      <dt>Dipende da</dt><dd>{t.depends_on.length ? t.depends_on.map((d) => {
        const dt = snap.tasks.find((x) => x.id === d);
        return <button key={d} className="pill" style={{ border: 0, cursor: 'pointer', marginRight: 4 }} onClick={() => apri({ p: 'task', id: String(d) })}>
          #{d} {dt ? ETICHETTE_TASK[dt.stato] : ''}</button>; }) : '—'}</dd>
      <dt>Aggiornato</dt><dd>{fa(t.updated_at)}</dd>
    </dl>
    <form className="card stack" onSubmit={(e) => {
      e.preventDefault();
      const agente = snap.agents.find((a) => a.id === m.agente);
      const cambiaAgente = t.stato !== 'running' && (m.agente || null) !== (t.assigned_agent_id ?? null) && (!m.agente || agente);
      const assegnazione = cambiaAgente ? { assigned_agent_id: agente?.id ?? null, ...(agente ? { responsabile: agente.user_id } : {}) } : {};
      const cambi = { ...assegnazione, ...(m.stato !== t.stato ? { stato: m.stato } : {}), ...(m.priorita !== t.priorita ? { priorita: m.priorita } : {}),
        ...(m.next !== (t.next_step ?? '') ? { next_step: m.next } : {}) };
      if (Object.keys(cambi).length) void esegui(() => source.modificaTask(t.id, cambi, user.id), 'Task aggiornato');
    }}>
      <h3 className="section-title" style={{ margin: 0 }}>Aggiorna</h3>
      <div className="grid2">
        <label className="field">Stato<select className="input" value={m.stato} onChange={(e) => setM({ ...m, stato: e.target.value as TaskStato })}>
          {TASK_STATI.map((s) => <option key={s} value={s}>{ETICHETTE_TASK[s]}</option>)}</select></label>
        <label className="field">Priorità<select className="input" value={m.priorita} onChange={(e) => setM({ ...m, priorita: e.target.value as Priorita })}>
          {PRIORITA.map((p) => <option key={p}>{p}</option>)}</select></label>
        <label className="field">Agente<select className="input" value={m.agente} disabled={t.stato === 'running'} onChange={(e) => setM({ ...m, agente: e.target.value })}>
          <option value="">—</option>{snap.agents.map((a) => <option key={a.id} value={a.id}>{a.nome} · {a.id}</option>)}</select></label>
        <label className="field">Prossimo passo<input className="input" value={m.next} onChange={(e) => setM({ ...m, next: e.target.value })} /></label>
      </div>
      <p className="dim" style={{ fontSize: 12, margin: 0 }}>Il database rifiuta i titoli duplicati, un secondo task in esecuzione per lo stesso agente e i task pronti con dipendenze aperte.
        «Riprova» automatico non esiste: Guardian non esegue i task, li coordina.</p>
      <div className="row"><button className="btn primary" type="submit">Salva</button>
        <button className="btn" type="button" onClick={() => apri({ p: 'approvazioni', filtro: `nuova-${t.id}` })}><ShieldCheck size={16} aria-hidden />Richiedi approvazione</button></div>
    </form>
    {appr.length > 0 && <div className="stack"><h3 className="section-title">Approvazioni</h3>{appr.map((a) => (
      <button key={a.id} className="item" onClick={() => apri({ p: 'approvazione', id: String(a.id) })}><ShieldCheck size={16} aria-hidden />
        <div><div className="t">{a.action}</div><div className="s">{a.status}</div></div></button>))}</div>}
    <div className="stack"><h3 className="section-title">Memoria del task</h3>
      {mem === null ? <Scheletro righe={2} /> : mem.length === 0 ? <Vuoto icona={BookOpen}>Nessuna voce.</Vuoto> :
        mem.map((x) => <div key={x.id} className="item static"><div><div className="t">{x.kind}</div><div style={{ fontSize: 14, whiteSpace: 'pre-wrap' }}>{x.content}</div>
          <div className="s">Fonte: {x.source} · {fa(x.created_at)}</div></div></div>)}</div>
    {handoff.length > 0 && <div className="stack"><h3 className="section-title">Handoff</h3>{handoff.map((h) => (
      <div key={h.id} className="item static"><Shuffle size={16} aria-hidden /><div><div className="t">{h.agent_name} → {h.to_agent_id ?? 'chiunque'} ({h.stato})</div>
        <div className="s">Prossimo passo: {h.next_step}</div></div></div>))}</div>}
    <div className="stack"><h3 className="section-title">Cronologia</h3>
      {eventi.length === 0 ? <Vuoto>Nessun evento.</Vuoto> : eventi.map((e) => <div key={e.id} className="item static"><div><div className="t" style={{ fontWeight: 500 }}>{e.message}</div>
        <div className="s mono">{fa(e.timestamp)} · {e.event_type}</div></div></div>)}</div>
  </>);
}

function NuovaApprovazione({ taskId, contatto, onFatto }: { taskId?: number; contatto: boolean; onFatto: () => void }) {
  const { snap, source, esegui, user } = useG();
  const [f, setF] = useState({ action: '', action_type: (contatto ? 'contatto_cliente' : 'email') as ActionType, reason: '', impact: '', data_involved: '', task_id: taskId ? String(taskId) : '', agent_id: '' });
  const [canale, setCanale] = useState('');
  const [bozza, setBozza] = useState('');
  const [invio, setInvio] = useState(false);
  if (!snap) return null;
  return (
    <form className="card stack" onSubmit={async (e) => { e.preventDefault();
      if (invio) return;
      setInvio(true);
      const ok = await esegui(async () => {
        await source.richiediApprovazione({ ...f, task_id: f.task_id ? Number(f.task_id) : null, agent_id: f.agent_id || null,
          ...(contatto ? { action: `${canale} · ${f.action}`, description: bozza, action_type: 'contatto_cliente' as const, task_id: null } : {}) }, user.id);
        return true;
      }, 'Richiesta registrata');
      setInvio(false);
      if (ok) onFatto(); }}>
      <label className="field">Azione proposta *<input className="input" required value={f.action} onChange={(e) => setF({ ...f, action: e.target.value })} /></label>
      {contatto && <>
        <label className="field">Canale<select className="input" required value={canale} onChange={(e) => setCanale(e.target.value)}>
          <option value="">Scegli il canale</option>{['Email', 'WhatsApp', 'Instagram', 'Telefono'].map((c) => <option key={c}>{c}</option>)}
        </select></label>
        <label className="field">Bozza da verificare<textarea className="input" required maxLength={1500} value={bozza}
          placeholder="Testo da verificare con un socio. Usa un riferimento interno per il destinatario." onChange={(e) => setBozza(e.target.value)} /></label>
      </>}
      <div className="grid2">
        {!contatto && <label className="field">Tipo<select className="input" value={f.action_type} onChange={(e) => setF({ ...f, action_type: e.target.value as ActionType })}>
          {ACTION_TYPES.map((a) => <option key={a} value={a}>{ETICHETTE_AZIONE[a]}</option>)}</select></label>}
        <label className="field">Agente che la propone<select className="input" value={f.agent_id} onChange={(e) => setF({ ...f, agent_id: e.target.value })}>
          <option value="">— (persona)</option>{snap.agents.map((a) => <option key={a.id} value={a.id}>{a.nome} · {a.id}</option>)}</select></label>
      </div>
      <label className="field">Motivo<input className="input" value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} /></label>
      <label className="field">Impatto previsto<input className="input" value={f.impact} onChange={(e) => setF({ ...f, impact: e.target.value })} /></label>
      <label className="field">Dati coinvolti (descrivili, non incollarli)<input className="input" value={f.data_involved} onChange={(e) => setF({ ...f, data_involved: e.target.value })} /></label>
      {!contatto && <label className="field">Task collegato<select className="input" value={f.task_id} onChange={(e) => setF({ ...f, task_id: e.target.value })}>
        <option value="">—</option>{snap.tasks.filter((t) => !TASK_TERMINALI.includes(t.stato)).map((t) => <option key={t.id} value={t.id}>#{t.id} {t.titolo}</option>)}</select></label>}
      <button className="btn primary" type="submit" disabled={invio}>{invio ? 'Invio in corso…' : 'Invia richiesta'}</button>
    </form>
  );
}

export function ApprovalsPanel({ filtro }: Pannello) {
  const { snap, apri } = useG();
  const idTask = filtro?.match(/^nuova-(\d+)$/)?.[1];
  const taskId = idTask ? Number(idTask) : undefined;
  const [nuova, setNuova] = useState(!!filtro?.startsWith('nuova'));
  if (!snap) return <Scheletro />;
  const attese = snap.approvals.filter((a) => a.status === 'richiesta'); const storico = snap.approvals.filter((a) => a.status !== 'richiesta');
  // stessi conti della fascia "Da approvare" (logic/report): anche i task fermi in needs_approval senza una richiesta
  const taskFermi = snap.tasks.filter((t) => t.stato === 'needs_approval' && !attese.some((a) => a.task_id === t.id));
  const riga = (a: typeof snap.approvals[number]) => (
    <button key={a.id} className="item" onClick={() => apri({ p: 'approvazione', id: String(a.id) })}><ShieldCheck size={16} aria-hidden color={a.status === 'richiesta' ? 'var(--warn)' : undefined} />
      <div style={{ flex: 1 }}><div className="t">{a.action}</div><div className="s">{ETICHETTE_AZIONE[a.action_type]} · {fa(a.created_at)}</div></div>
      <span className={`pill ${a.status === 'richiesta' ? 'warn' : a.status === 'approvata' ? 'ok' : 'crit'}`}>{a.status}</span></button>);
  return (<>
    <p className="note">Le azioni esterne richiedono una decisione. I comandi sul PC spettano al suo proprietario.</p>
    <div className="row"><button className="btn" onClick={() => setNuova((n) => !n)} aria-expanded={nuova}><Plus size={16} aria-hidden />Richiedi approvazione</button></div>
    {nuova && <NuovaApprovazione taskId={taskId} contatto={filtro === 'nuova-contatto'} onFatto={() => setNuova(false)} />}
    <h3 className="section-title">In attesa <span className="count">{attese.length + taskFermi.length}</span></h3>
    {attese.length + taskFermi.length === 0 ? <Vuoto icona={ShieldCheck} passo={{ testo: 'Vedi i lavori', p: 'tasks' }}>Niente da approvare. Qui arrivano spese, pubblicazioni e comandi che gli agenti non possono fare da soli.</Vuoto> : <div className="list">{attese.map(riga)}
      {taskFermi.map((t) => <button key={`t${t.id}`} className="item" onClick={() => apri({ p: 'task', id: String(t.id) })}><ListTodo size={16} aria-hidden color="var(--warn)" />
        <div style={{ flex: 1 }}><div className="t">#{t.id} {t.titolo}</div><div className="s">Lavoro fermo in attesa di approvazione · {fa(t.updated_at ?? t.created_at)}</div></div>
        <span className="pill warn">task</span></button>)}</div>}
    <h3 className="section-title">Storico <span className="count">{storico.length}</span></h3>
    {storico.length === 0 ? <Vuoto>Nessuna decisione ancora.</Vuoto> : <div className="list">{storico.map(riga)}</div>}
    <p className="dim" style={{ fontSize: 12 }}>«Chiedi modifiche» e la scadenza delle richieste non esistono ancora nel database: servirebbe una migrazione approvata.</p>
  </>);
}

export function ApprovalPanel({ id }: Pannello) {
  const { snap, source, esegui, user, apri } = useG();
  const a = snap?.approvals.find((x) => String(x.id) === id);
  if (!snap) return <Scheletro />;
  if (!a) return <Vuoto>Approvazione non trovata.</Vuoto>;
  const nome = (uid?: string | null) => snap.users.find((u) => u.id === uid)?.nome ?? uid ?? '—';
  return (<>
    <div className="row"><span className={`pill ${a.status === 'richiesta' ? 'warn' : a.status === 'approvata' ? 'ok' : 'crit'}`}>{a.status}</span>
      <span className="pill">{ETICHETTE_AZIONE[a.action_type]}</span></div>
    <h3 style={{ margin: 0, fontSize: 17 }}>{a.action}</h3>
    {a.comando_dispositivo_id && <div className="stack">
      <code style={{ overflowWrap: 'anywhere' }}>{a.description}</code>
      <span>Cartella: {a.impact}</span>
    </div>}
    <dl className="kv">
      <dt>Proposta da</dt><dd>{a.comando_dispositivo_id ? nome(a.requested_by) : a.agent_id ? `${a.agent_id} (agente)` : nome(a.requested_by)} · {fa(a.created_at)}</dd>
      <dt>{a.comando_dispositivo_id ? 'Giudizio' : 'Motivo'}</dt><dd>{a.reason || '—'}</dd>
      {!a.comando_dispositivo_id && <><dt>Impatto previsto</dt><dd>{a.impact || '—'}</dd>
        <dt>Dati coinvolti</dt><dd>{a.data_involved || '—'}</dd></>}
      {a.description && !a.comando_dispositivo_id && <><dt>Dettagli</dt><dd>{a.description}</dd></>}
      <dt>Task</dt><dd>{a.task_id ? <a href="#" onClick={(e) => { e.preventDefault(); apri({ p: 'task', id: String(a.task_id) }); }}>#{a.task_id}</a> : '—'}</dd>
      {a.decided_by && <><dt>Deciso da</dt><dd>{nome(a.decided_by)} · {fa(a.decided_at)}</dd></>}
    </dl>
    {a.status === 'richiesta' &&
      (!a.comando_dispositivo_id || a.comando_proprietario === user.id) ? (
      <div className="grid2">
        <button className="btn primary" onClick={() => void esegui(() => source.decidiApprovazione(a.id, 'approvata', user.id), 'Approvata')}>Approva</button>
        <button className="btn danger" onClick={() => void esegui(() => source.decidiApprovazione(a.id, 'rifiutata', user.id), 'Rifiutata')}>Rifiuta</button>
      </div>) : <p className="dim">{a.status === 'richiesta' ? 'Decide il proprietario del PC.' : 'Decisione registrata.'}</p>}
  </>);
}

export function HandoffPanel({ filtro }: Pannello) {
  const { snap, source, esegui, user } = useG();
  const [stato, setStato] = useState(filtro ?? 'aperto');
  const [chi, setChi] = useState<Record<number, string>>({});
  if (!snap) return <Scheletro />;
  const lista = snap.handoffs.filter((h) => h.stato === stato);
  return (<>
    <p className="note">Un handoff conserva il contesto per riprendere il lavoro: chi lo prende riparte dal «prossimo passo». Cambiare modello non è un handoff.
      Si salvano dal PC con <span className="mono">guardian_bridge.py checkpoint</span> o dal Guardian classico.</p>
    <div className="row">{(['aperto', 'preso', 'chiuso'] as const).map((s) => <button key={s} className={`btn sm ${stato === s ? 'primary' : ''}`} aria-pressed={stato === s} onClick={() => setStato(s)}>{s}</button>)}</div>
    {lista.length === 0 ? <Vuoto icona={Shuffle}>Nessun handoff {stato}.</Vuoto> : lista.map((h) => (
      <div key={h.id} className="card stack">
        <div className="row between"><b>{h.agent_name} → {h.to_agent_id ?? 'chiunque'}</b><span className="dim" style={{ fontSize: 12 }}>{fa(h.timestamp)}{h.task_id ? ` · task #${h.task_id}` : ''}</span></div>
        <div><b>Prossimo passo:</b> {h.next_step}</div>
        <dl className="kv">
          <dt>Stato</dt><dd>{h.summary}</dd>
          {h.tests_pending && <><dt>Test mancanti</dt><dd>{h.tests_pending}</dd></>}
          {h.dependencies && <><dt>Dipendenze</dt><dd>{h.dependencies}</dd></>}
          {h.important_notes && <><dt>Da non perdere</dt><dd>{h.important_notes}</dd></>}
          {h.files_changed.length > 0 && <><dt>File</dt><dd className="mono" style={{ fontSize: 12 }}>{h.files_changed.join(', ')}</dd></>}
        </dl>
        {h.stato === 'aperto' && <div className="row">
          <select className="input" style={{ maxWidth: 240 }} value={chi[h.id] ?? ''} onChange={(e) => setChi({ ...chi, [h.id]: e.target.value })} aria-label="Chi lo prende">
            <option value="">— lo prendo io</option>{snap.agents.map((a) => <option key={a.id} value={a.id}>{a.nome} · {a.id}</option>)}</select>
          <button className="btn primary" onClick={async () => {
            const ok = await esegui(async () => { await source.prendiHandoff(h.id, chi[h.id] || null, user.id); return true; }, 'Handoff preso');
            if (ok) setStato((attuale) => attuale === 'aperto' ? 'preso' : attuale);
          }}>Prendi in carico</button></div>}
        {h.stato === 'preso' && <button className="btn" onClick={async () => {
          const ok = await esegui(async () => { await source.chiudiHandoff(h.id, user.id); return true; }, 'Handoff chiuso');
          if (ok) setStato((attuale) => attuale === 'preso' ? 'chiuso' : attuale);
        }}>Chiudi</button>}
      </div>))}
  </>);
}

export function MemoriaPanel() {
  const { snap, source, esegui, user } = useG();
  const [q, setQ] = useState(''); const [proj, setProj] = useState('');
  const [voci, setVoci] = useState<Memory[] | null>(null); const [err, setErr] = useState('');
  const [n, setN] = useState({ kind: 'decisione', content: '', source: '', ruoli: '', chiave: '' });
  const [salvataggio, setSalvataggio] = useState(false);
  const [votando, setVotando] = useState<number | null>(null);
  const regola = ['correzione', 'regola', 'soluzione', 'lezione', 'preferenza', 'procedura'].includes(n.kind);
  const cerca = () => { setVoci(null); source.memoria({ q, project_id: proj ? Number(proj) : undefined }).then((v) => { setVoci(v); setErr(''); })
    .catch((e) => { setVoci([]); setErr(e instanceof Error ? e.message : 'Errore'); }); };
  useEffect(cerca, []); // eslint-disable-line
  return (<>
    <form className="row" onSubmit={(e) => { e.preventDefault(); cerca(); }}>
      <input className="input" style={{ flex: 1, minWidth: 160 }} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cerca nella memoria" aria-label="Cerca nella memoria" />
      <select className="input" style={{ maxWidth: 200 }} value={proj} onChange={(e) => setProj(e.target.value)} aria-label="Azienda">
        <option value="">Tutte le aziende</option>{snap?.projects.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select>
      <button className="btn" type="submit">Cerca</button></form>
    {err && <div className="err">{err}</div>}
    {voci === null ? <Scheletro /> : voci.length === 0 ? <Vuoto icona={BookOpen}>Nessuna voce trovata.</Vuoto> : voci.map((m) => (
      <div key={m.id} className="item static"><div><div className="t">{m.kind}{m.versione && m.versione > 1 ? ` v${m.versione}` : ''}{m.ruoli?.length ? ` · per ${m.ruoli.join(', ')}` : m.ambito === 'globale' ? ' · per tutti' : ''}{m.task_id ? ` · task #${m.task_id}` : ''}{m.stato === 'proposta' ? ' · da approvare' : ''}</div>
        <div style={{ fontSize: 14, whiteSpace: 'pre-wrap' }}>{m.content}</div><div className="s">Fonte: {m.source} · {fa(m.created_at)}</div>
        {m.stato === 'proposta' && (m.voti ? <>
          <div className="s" aria-label="Conferme dei soci">{m.voti.length} su {SOCI_MEMORIA.length} conferme</div>
          {puoVotareMemoria(user.id) && <button type="button" className="btn primary" style={{ marginTop: 6 }}
            disabled={votando !== null || m.voti.some((v) => v.socio === user.id)}
            onClick={async () => {
              setVotando(m.id);
              const ok = await esegui(async () => { await source.approvaMemoria(m.id); return true; }, 'Conferma registrata');
              setVotando(null);
              if (ok) cerca();
            }}>{m.voti.some((v) => v.socio === user.id) ? 'Hai confermato' : 'Conferma proposta'}</button>}
        </> : <div className="s">Conferme dei soci disponibili dopo la migrazione della memoria.</div>)}</div></div>))}
    <form className="card stack" onSubmit={async (e) => { e.preventDefault();
      if (salvataggio) return;
      const ruoli = n.ruoli.split(',').map((r) => r.trim().toLowerCase()).filter(Boolean);
      const ambito = !regola ? undefined : ruoli.length ? 'ruolo' : 'globale';
      setSalvataggio(true);
      const ok = await esegui(async () => {
        await source.aggiungiMemoria({ kind: n.kind, content: n.content, source: n.source, ambito, ruoli, chiave: n.chiave.trim().toLowerCase() || null,
          project_id: proj ? Number(proj) : null }, user.id);
        return true;
      }, 'Proposta salvata. Servono tre conferme.');
      setSalvataggio(false);
      if (ok) { setN((attuale) => attuale === n ? { ...n, content: '', source: '', chiave: '' } : attuale); cerca(); } }}>
      <h3 className="section-title" style={{ margin: 0 }}>Aggiungi alla memoria</h3>
      <label className="field">Tipo<select className="input" value={n.kind} onChange={(e) => setN({ ...n, kind: e.target.value })}>{MEMORY_KINDS.map((k) => <option key={k}>{k}</option>)}</select></label>
      <label className="field">Contenuto *<textarea className="input" required value={n.content} onChange={(e) => setN({ ...n, content: e.target.value })} /></label>
      {regola && <label className="field">Per quali agenti (ruoli, separati da virgola; vuoto = tutti)<input className="input" value={n.ruoli}
        onChange={(e) => setN({ ...n, ruoli: e.target.value })} placeholder="design, codice…" /></label>}
      {regola && <label className="field">Argomento (stesso argomento = nuova versione)<input className="input" value={n.chiave}
        onChange={(e) => setN({ ...n, chiave: e.target.value })} placeholder="hero-mobile…" /></label>}
      <label className="field">Fonte * (da dove viene)<input className="input" required value={n.source} onChange={(e) => setN({ ...n, source: e.target.value })} /></label>
      <button className="btn primary" type="submit" disabled={salvataggio}>{salvataggio ? 'Salvataggio…' : 'Salva'}</button>
    </form>
  </>);
}
