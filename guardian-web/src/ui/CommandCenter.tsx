// Vista centrale permanente: non viene mai sostituita dai pannelli.
import { Activity, BarChart3, Bot, Building2, ListTodo, Orbit, Plus, ShieldCheck, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import { statoNucleo, testoStato } from '../logic/guardian';
import { report } from '../logic/report';
import { scadenzeDaGuardare } from '../logic/amministrazione';
import { leggiCasoNexo } from '../logic/casiNexo';
import { rigaStato } from '../logic/rigaStato';
import { eventiImportanti } from '../logic/rumore';
import { fa, statoAgente, statoDispositivo } from '../logic/status';
import { quoteCorrenti } from '../logic/telemetria';
import { leggiPreferenze, salvaPreferenze, useG } from '../state';
import { TASK_TERMINALI, type Task } from '../types';
import { GuardianCore } from './GuardianCore';
import { SquadraAdesso } from './Squadra';
import { Gravita, Scheletro, Sezione, StatoAgente, StatoTask, Vuoto } from './kit';
import { OrbitaStanze, VistaStanza } from './Stanze';
import { useVoce } from './voce';
import { useConversazione } from './Conversazione';
import { OrbitaNexo, PianetiNexo } from './PianetiNexo';
import { ETICHETTE_AZIONE } from './panels/lavoro';

const DA_CONFERMARE = ['spesa', 'pagamento', 'pubblicazione', 'irreversibile', 'email', 'contatto_cliente', 'comando_pericoloso', 'account_esterno'];
/** Proposta 21: decidere dalla riga di stato. Spese, pubblicazioni e invii chiedono un secondo clic di conferma. */
function DecisioniVeloci({ chiudi }: { chiudi: () => void }) {
  const { snap, source, esegui, user, apri } = useG(); const [conferma, setConferma] = useState<number | null>(null);
  useEffect(() => { const f = (e: KeyboardEvent) => { if (e.key === 'Escape') chiudi(); }; window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f); }, [chiudi]);
  const attese = (snap?.approvals ?? []).filter((a) => a.status === 'richiesta' && (!a.comando_dispositivo_id || a.comando_proprietario === user.id)).slice(0, 4);
  const decidi = (id: number, esito: 'approvata' | 'rifiutata') => void esegui(() => source.decidiApprovazione(id, esito, user.id), esito === 'approvata' ? 'Approvata' : 'Rifiutata');
  return (
    <div className="decisioni-veloci" role="group" aria-label="Decisioni per te">
      {attese.length === 0 ? <p className="dim" style={{ margin: 0 }}>Niente che puoi decidere tu adesso.</p> : attese.map((a) => (
        <div key={a.id} className="decisione">
          <span className="pill">{ETICHETTE_AZIONE[a.action_type]}</span>
          <span className="decisione-testo">{a.action}{a.comando_dispositivo_id && a.description && <code title={a.description}>{a.description}</code>}</span>
          {conferma === a.id
            ? <button type="button" className="btn sm primary" onClick={() => { setConferma(null); decidi(a.id, 'approvata'); }}>Conferma: {ETICHETTE_AZIONE[a.action_type].toLowerCase()}</button>
            : <button type="button" className="btn sm primary" onClick={() => DA_CONFERMARE.includes(a.action_type) ? setConferma(a.id) : decidi(a.id, 'approvata')}>Approva</button>}
          <button type="button" className="btn sm" onClick={() => decidi(a.id, 'rifiutata')}>Rifiuta</button>
        </div>))}
      <button type="button" className="btn sm" onClick={() => { chiudi(); apri({ p: 'approvazioni' }, true); }}>Apri tutte con i dettagli</button>
    </div>);
}

const ORDINE: Task['stato'][] = ['running', 'needs_approval', 'blocked', 'failed', 'waiting', 'ready'];
const PESO_PRIO = { urgente: 0, alta: 1, media: 2, bassa: 3 };

export function taskImportanti(tasks: Task[], n = 7) {
  return tasks.filter((t) => ORDINE.includes(t.stato))
    .sort((a, b) => ORDINE.indexOf(a.stato) - ORDINE.indexOf(b.stato) || PESO_PRIO[a.priorita] - PESO_PRIO[b.priorita])
    .slice(0, n);
}

/** Utilizzo Claude/Codex per PC (finestra 5 ore e settimana): solo valori letti dal bridge, scritti piccoli. */
function UsoPc() {
  const { snap } = useG();
  const ora = Date.now();
  const righe = (snap?.agents ?? []).flatMap((a) => {
    const pc = snap?.devices.find((d) => d.id === a.device_id);
    if (!pc || statoDispositivo(pc, ora) === 'offline') return [];
    const { breve, lunga } = quoteCorrenti(a.usage, ora);
    const f = (q: number | undefined) => (q === undefined ? 'n/d' : `${Math.round(q)}%`);
    return breve === undefined && lunga === undefined ? [] : [{ id: a.id, testo: `${pc.nome} ${a.nome} ${f(breve)} / ${f(lunga)}` }];
  });
  if (!righe.length) return null;
  return <ul className="uso-pc" aria-label="Utilizzo Claude e Codex per PC: 5 ore / settimana"><li aria-hidden="true">uso 5 h / settimana</li>{righe.map((r) => <li key={r.id}>{r.testo}</li>)}</ul>;
}

/** Modalità Calma: di base solo sfera, stato e chat. Controlli e telemetria compaiono al movimento/tocco o con H e svaniscono dopo 4 s di quiete. */
function useCalma(attiva: boolean) {
  useEffect(() => {
    const r = document.documentElement; if (!attiva) return;
    let t = 0;
    const mostra = () => { r.classList.add('calma-visibile'); clearTimeout(t); t = window.setTimeout(() => r.classList.remove('calma-visibile'), 4000); };
    const tasto = (e: KeyboardEvent) => { if ((e.key === 'h' || e.key === 'H') && !e.ctrlKey && !e.metaKey && !e.altKey && !(e.target instanceof HTMLElement && e.target.closest('input, textarea, select, [contenteditable]'))) mostra(); };
    r.classList.add('calma');
    window.addEventListener('pointermove', mostra, { passive: true }); window.addEventListener('pointerdown', mostra, { passive: true }); window.addEventListener('keydown', tasto);
    return () => { clearTimeout(t); window.removeEventListener('pointermove', mostra); window.removeEventListener('pointerdown', mostra); window.removeEventListener('keydown', tasto); r.classList.remove('calma', 'calma-visibile'); };
  }, [attiva]);
}

export function CommandCenter() {
  const { snap, pingOk, pensa, setVoce, apri, errore, stanza, apriStanza } = useG();
  const { ascolta: pushToTalk } = useVoce();
  const [dettagli, setDettagli] = useState(() => leggiPreferenze().dettagliAperti);
  const [decVeloci, setDecVeloci] = useState(false);
  useEffect(() => { const f = () => setDettagli(leggiPreferenze().dettagliAperti); window.addEventListener('guardian:preferenze', f); return () => window.removeEventListener('guardian:preferenze', f); }, []);
  const cambiaDettagli = () => { const v = !dettagli; setDettagli(v); salvaPreferenze({ ...leggiPreferenze(), dettagliAperti: v }); };
  const conv = useConversazione();
  const ascolta = pushToTalk || conv.fase === 'ascolto';
  const voce = conv.fase === 'parla' ? 'parla' : ascolta ? 'ascolto' : null;
  useEffect(() => setVoce(voce), [setVoce, voce]);
  const opz = { pingOk, ascolta, pensa: pensa || conv.fase === 'elaborazione', parla: conv.fase === 'parla' };
  const stato = statoNucleo(snap, opz);
  useEffect(() => { window.scrollTo({ top: 0 }); }, [stanza]);
  useCalma(!stanza);
  // scorrendo sotto la scena, l'overlay fisso della scena (stelle, pulsanti, chip) sparisce: sotto restano solo i pannelli
  useEffect(() => {
    const r = document.documentElement;
    const f = () => r.classList.toggle('scena-sotto', window.scrollY > 24);
    f(); window.addEventListener('scroll', f, { passive: true });
    return () => { window.removeEventListener('scroll', f); r.classList.remove('scena-sotto'); };
  }, []);
  if (stanza) return (
    <div className="stack">
      <button className="nucleo-compatto" onClick={() => apriStanza(null)} aria-label="Guardian: torna al centro">
        <GuardianCore stato={stato} />
        <span><b>Guardian</b><span className="stato-c" aria-live="polite">{testoStato(snap, opz)}</span></span>
      </button>
      <VistaStanza id={stanza} />
    </div>
  );
  const r = snap ? report(snap) : null;
  const scadenze = snap ? scadenzeDaGuardare(snap.scadenze, 2).slice(0, 3) : [];
  const avvisi = snap?.notifications.filter((n) => !n.read_at &&
    /appuntament|opportunit|nuov[oa] (?:client|lead)|pagament/i.test(n.kind + ' ' + n.message)).slice(0, 3) ?? [];
  const completati = snap?.tasks.filter((t) => t.stato === 'completed' && !leggiCasoNexo(t))
    .sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at)).slice(0, 4) ?? [];
  const nome = (uid?: string | null) => snap?.users.find((u) => u.id === uid)?.nome ?? uid ?? '—';
  const agente = (id?: string | null) => snap?.agents.find((a) => a.id === id)?.nome;

  return (
    <div className="cc">
      <section className="hero" aria-label="Guardian">
        <GuardianCore stato={stato} />
        <div>
          <h1>Guardian</h1>
          <p className="stato" aria-live="polite">{opz.ascolta || opz.pensa || opz.parla || pingOk === false || !snap ? testoStato(snap, opz) : ''}</p>
          <div className="row hero-comandi">
            <button type="button" className="btn ghost sm tendina-btn" aria-expanded={dettagli} aria-controls="dettagli-centro" onClick={cambiaDettagli}>
              <BarChart3 size={14} aria-hidden /> {dettagli ? 'Chiudi dettagli' : 'Dettagli'}</button>
            <button type="button" className="btn ghost sm" onClick={() => apri({ p: 'lavoro' }, true)}>
              <Plus size={14} aria-hidden /> Nuovo lavoro</button>
            <a className="btn ghost sm" href="#titolo-pianeti-nexo"><Orbit size={14} aria-hidden /> Elenco pianeti</a>
          </div>
          <OrbitaNexo />
          <div className="stellar-status" aria-label="Stato dei collegamenti">
            <button type="button" onClick={() => apri({ p: 'dispositivi' }, true)}>PC {snap ? `${snap.devices.filter((d) => statoDispositivo(d) !== 'offline').length}/${snap.devices.length}` : '—'}</button>
          </div>
          <UsoPc />
          {errore && <p className="err" role="alert">{errore}</p>}
          <div className="riga-stato" id="numeri-centro" role="group" aria-label="Stato del lavoro" aria-live="polite">
            {r ? rigaStato(snap!).map((x) => (
              <button key={x.chiave} type="button" className={`riga-parte${x.attenzione ? ' ambra' : ''}`}
                aria-expanded={x.chiave === 'approvazioni' ? decVeloci : undefined}
                onClick={() => x.chiave === 'approvazioni' ? setDecVeloci((v) => !v) : apri({ p: x.chiave === 'agenti' ? (x.attenzione ? 'dispositivi' : 'agenti') : 'attivita' }, true)}>{x.testo}</button>
            )) : <span className="riga-parte" aria-busy>Collegamento ai dati…</span>}
          </div>
          {decVeloci && <DecisioniVeloci chiudi={() => setDecVeloci(false)} />}
        </div>
      </section>

      {(scadenze.length > 0 || avvisi.length > 0) && <Sezione titolo="Da vedere subito" icona={Activity} conta={scadenze.length + avvisi.length} className="col-7">
        <div className="list">
          {scadenze.map((sc) => <button key={sc.id} className="item" type="button" onClick={() => apri({ p: 'pianeta', id: 'amministrazione' })}>
            <span className="pill warn">{sc.tipo === 'pagamento' ? 'Pagamento' : 'Scadenza'}</span><span className="t">{sc.titolo} · {sc.data}</span></button>)}
          {avvisi.map((n) => <button key={n.id} className="item" type="button" onClick={() => apri({ p: 'notifiche' })}>{n.message}</button>)}
        </div>
      </Sezione>}
      <SquadraAdesso />
      {completati.length > 0 && <Sezione titolo="Ultimi lavori completati" icona={ListTodo} className="col-7">
        <div className="list">{completati.map((t) => <button key={t.id} className="item" type="button" onClick={() => apri({ p: 'task', id: String(t.id) })}>
          <div><div className="t">#{t.id} {t.titolo}</div><div className="s">{agente(t.assigned_agent_id) ?? nome(t.responsabile ?? t.created_by)} · {fa(t.updated_at)}</div></div>
          <StatoTask s={t.stato} />
        </button>)}</div>
      </Sezione>}
      <PianetiNexo />

      {dettagli && <aside className="dettagli-centro" id="dettagli-centro" aria-labelledby="titolo-dettagli">
      <h2 id="titolo-dettagli" className="details-heading">Dettagli del Centro</h2>
      <OrbitaStanze />

      <Sezione titolo="Prossime azioni" icona={Sparkles} conta={r?.prossime.length} className="col-5">
        {!r ? <Scheletro /> : r.prossime.length === 0 ? <Vuoto icona={Sparkles}>Nessuna azione urgente.</Vuoto> : (
          <div className="list">
            {r.prossime.slice(0, 6).map((a, i) => (
              <button key={i} className="item" onClick={() => a.ref.tipo === 'stanza' ? apriStanza(String(a.ref.id)) : apri(a.ref.tipo === 'task' ? { p: 'task', id: String(a.ref.id) }
                : a.ref.tipo === 'agent' ? { p: 'agente', id: String(a.ref.id) } : { p: 'approvazione', id: String(a.ref.id) })}>
                <span className={`pill ${a.priorita === 1 ? 'crit' : a.priorita === 2 ? 'warn' : 'accent'}`}>{a.priorita === 1 ? 'Ora' : a.priorita === 2 ? 'Presto' : 'Poi'}</span>
                <span className="t" style={{ fontWeight: 500 }}>{a.testo}</span>
              </button>
            ))}
          </div>)}
        <p className="dim" style={{ fontSize: 12, margin: '8px 0 0' }}>Calcolate dai dati con regole fisse, senza modelli AI.</p>
      </Sezione>

      <Sezione titolo="Flotta agenti" icona={Bot} conta={snap?.agents.length} className="col-7"
        azione={<button className="btn ghost sm" onClick={() => apri({ p: 'agenti' })}>Tutti</button>}>
        {!snap ? <Scheletro /> : snap.agents.length === 0 ? <Vuoto icona={Bot}>Nessun agente registrato. Avvia il Guardian Bridge sui PC.</Vuoto> : (
          <div className="agent-grid">
            {snap.agents.map((a) => {
              const s = statoAgente(a); const t = snap.tasks.find((x) => x.id === a.current_task_id);
              const uso = a.usage?.five_hour?.pct;
              return (
                <button key={a.id} className="card click agent" onClick={() => apri({ p: 'agente', id: a.id })} aria-label={`Agente ${a.nome} di ${nome(a.user_id)}`}>
                  <div className="row between"><div className="row"><span className={`dot ${s}`} aria-hidden /><b>{a.nome}</b></div><StatoAgente s={s} /></div>
                  <div className="dim mono" style={{ fontSize: 12, margin: '4px 0 8px' }}>{a.id} · {nome(a.user_id)}</div>
                  <div style={{ fontSize: 14 }}>{t ? `#${t.id} ${t.titolo}` : <span className="dim">Nessun task corrente</span>}</div>
                  <div className="dim" style={{ fontSize: 12, marginTop: 6 }}>Ultimo segnale {fa(a.last_heartbeat)}</div>
                  {typeof uso === 'number' && <div style={{ marginTop: 8 }}><div className="meter" title={`Utilizzo 5 ore: ${Math.round(uso)}%`}>
                    <span className={uso >= 90 ? 'hi' : ''} style={{ width: `${Math.min(100, uso)}%` }} /></div>
                    <div className="dim" style={{ fontSize: 12, marginTop: 2 }}>Utilizzo 5 h {Math.round(uso)}%</div></div>}
                </button>);
            })}
          </div>)}
      </Sezione>

      <Sezione titolo="Task attivi" icona={ListTodo} conta={snap?.tasks.filter((t) => !TASK_TERMINALI.includes(t.stato)).length} className="col-7"
        azione={<button className="btn ghost sm" onClick={() => apri({ p: 'tasks' })}>Vedi tutti</button>}>
        {!snap ? <Scheletro /> : taskImportanti(snap.tasks).length === 0 ? <Vuoto icona={ListTodo} passo={{ testo: 'Nuovo lavoro', p: 'lavoro' }}>Nessun lavoro attivo. Scrivi cosa serve e Guardian lo divide tra i PC liberi.</Vuoto> : (
          <div className="list">
            {taskImportanti(snap.tasks).map((t) => (
              <button key={t.id} className="item" onClick={() => apri({ p: 'task', id: String(t.id) })}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="t">#{t.id} {t.titolo}</div>
                  <div className="s">{agente(t.assigned_agent_id) ?? nome(t.responsabile)} · {snap.projects.find((p) => p.id === t.project_id)?.nome ?? 'senza azienda'} · {fa(t.updated_at)}</div>
                  {t.next_step && <div className="s" style={{ color: 'var(--text-2)' }}>→ {t.next_step}</div>}
                </div>
                <div className="stack" style={{ alignItems: 'flex-end', gap: 4 }}><StatoTask s={t.stato} /><span className="dim" style={{ fontSize: 12 }}>{t.priorita}</span></div>
              </button>))}
          </div>)}
      </Sezione>

      <Sezione titolo="Approvazioni in attesa" icona={ShieldCheck} conta={r?.approvazioni} className="col-5"
        azione={<button className="btn ghost sm" onClick={() => apri({ p: 'approvazioni' })}>Centro approvazioni</button>}>
        {!snap ? <Scheletro /> : !snap.approvals.some((a) => a.status === 'richiesta') ? <Vuoto icona={ShieldCheck}>Niente da approvare. Qui arrivano spese, pubblicazioni e comandi che gli agenti non possono fare da soli.</Vuoto> : (
          <div className="list">
            {snap.approvals.filter((a) => a.status === 'richiesta').slice(0, 5).map((a) => (
              <button key={a.id} className="item" onClick={() => apri({ p: 'approvazione', id: String(a.id) })}>
                <ShieldCheck size={18} color="var(--warn)" aria-hidden />
                <div><div className="t">{a.action}</div><div className="s">{a.action_type} · da {agente(a.agent_id) ?? nome(a.requested_by)} · {fa(a.created_at)}</div></div>
              </button>))}
          </div>)}
      </Sezione>

      <Sezione titolo="Attività recente" icona={Activity} className="col-7"
        azione={<button className="btn ghost sm" onClick={() => apri({ p: 'attivita' })}>Timeline</button>}>
        {!snap ? <Scheletro /> : eventiImportanti(snap.events).length === 0 ? <Vuoto icona={Activity}>Nessuna attività importante.</Vuoto> : (
          <div className="list">
            {eventiImportanti(snap.events).slice(0, 6).map((e) => (
              <div key={e.id} className="item static">
                <div style={{ flex: 1 }}><div className="t" style={{ fontWeight: 500 }}>{e.message}</div>
                  <div className="s mono">{fa(e.timestamp)} · {e.event_type}{e.agent_name ? ` · ${e.agent_name}` : ''}</div></div>
                <Gravita s={e.severity} />
              </div>))}
          </div>)}
      </Sezione>

      <Sezione titolo="Aziende" icona={Building2} conta={snap?.projects.length} className="col-5"
        azione={<button className="btn ghost sm" onClick={() => apri({ p: 'aziende' })}>Gestisci</button>}>
        {!snap ? <Scheletro /> : snap.projects.length === 0 ? <Vuoto icona={Building2} passo={{ testo: 'Aggiungi azienda', p: 'aziende' }}>Nessuna azienda. Ogni lavoro può essere legato a un cliente.</Vuoto> : (
          <div className="list">
            {snap.projects.filter((p) => p.stato === 'attivo').map((p) => {
              const ts = snap.tasks.filter((t) => t.project_id === p.id);
              const avvisi = ts.filter((t) => ['blocked', 'failed', 'needs_approval'].includes(t.stato)).length;
              return (
                <button key={p.id} className="item" onClick={() => apri({ p: 'azienda', id: String(p.id) })}>
                  <Building2 size={18} aria-hidden color="var(--accent-2)" />
                  <div style={{ flex: 1 }}><div className="t">{p.nome}</div>
                    <div className="s">{ts.filter((t) => !TASK_TERMINALI.includes(t.stato)).length} task aperti · {ts.filter((t) => t.stato === 'completed').length} completati</div></div>
                  {avvisi > 0 && <span className="pill warn">{avvisi} da guardare</span>}
                </button>);
            })}
          </div>)}
      </Sezione>
      </aside>}
    </div>
  );
}
