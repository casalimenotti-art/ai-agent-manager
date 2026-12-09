// HUD del Centro sui bordi (da 1024 px): a sinistra PC e consumi, a destra prossima mossa, decisioni, clienti e soldi.
// Sul telefono resta solo la prossima mossa, su una riga. Solo dati veri: quello che non c'è si scrive «n/d».
import { useEffect, useMemo, useState } from 'react';
import { quotaAttiva } from '../logic/smistatore';
import { squadra } from '../logic/squadra';
import { euro, mesiAllObiettivo, soldi, vintoPerMese } from '../logic/soldi';
import { report } from '../logic/report';
import { testoRiassunto } from '../logic/automazioni';
import { eventiImportanti } from '../logic/rumore';
import { fa } from '../logic/status';
import { parla, supportoParlato, useVoce, zitto } from './voce';

import { useG } from '../state';

const OBIETTIVO_CLIENTI = 30; // obiettivo di Nova in 3 anni (pratiche/marketing-nova/0-piano.md)

const STATO = { al_lavoro: ['working', 'al lavoro'], libero: ['online', 'libero'], offline: ['offline', 'spento'], limite: ['error', 'al limite'], errore: ['error', 'errore'] } as const;
const pct = (q: number | undefined) => (q === undefined ? 'n/d' : `${Math.round(q)}%`);

export function Hud() {
  const { snap, apri, apriStanza } = useG();
  const voce = useVoce();
  const [ora, setOra] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setOra(Date.now()), 15000); return () => clearInterval(t); }, []);
  const pc = useMemo(() => (snap ? squadra(snap, ora) : []), [snap, ora]);
  if (!snap) return null;
  const richieste = snap.approvals.filter((a) => a.status === 'richiesta');
  // stesso conto della riga di stato (report): richieste + lavori fermi in attesa di approvazione senza richiesta
  const attese = [...richieste.map((a) => ({ k: `a${a.id}`, testo: a.action, p: { p: 'approvazione' as const, id: String(a.id) } })),
    ...snap.tasks.filter((t) => t.stato === 'needs_approval' && !richieste.some((a) => a.task_id === t.id))
      .map((t) => ({ k: `t${t.id}`, testo: `#${t.id} ${t.titolo}`, p: { p: 'task' as const, id: String(t.id) } }))];
  const sd = soldi(snap.vendite, snap.costi, new Date(ora));
  const mossa = report(snap, ora).prossime[0];
  const mesi = vintoPerMese(snap.vendite, new Date(ora)); const picco = Math.max(...mesi.map((m) => m.eur));

  const bottoneMossa = (classe: string) => mossa && (
    <button type="button" className={`${classe} p${mossa.priorita}`} onClick={() => mossa.ref.tipo === 'stanza' ? apriStanza(String(mossa.ref.id))
        : apri(mossa.ref.tipo === 'task' ? { p: 'task', id: String(mossa.ref.id) } : mossa.ref.tipo === 'agent' ? { p: 'agente', id: String(mossa.ref.id) } : { p: 'approvazione', id: String(mossa.ref.id) }, true)}>
        <span className="hud-titolo">Prossima mossa · {mossa.priorita === 1 ? 'ora' : mossa.priorita === 2 ? 'presto' : 'poi'}</span>{mossa.testo}</button>);

  return (<>
    {bottoneMossa('mossa-telefono')}
    <aside className="hud hud-sx" aria-label="PC e consumi">
      <h2 className="hud-titolo">PC e consumi</h2>
      <ul>
        {pc.map((r) => {
          const agenti = snap.agents.filter((a) => a.device_id === r.id && a.usage && (a.usage.five_hour || a.usage.seven_day));
          return (
            <li key={r.id}>
              <button type="button" className="hud-riga" onClick={() => apri({ p: 'dispositivi' }, true)}>
                <span className={`dot ${STATO[r.stato][0]}`} aria-hidden />
                <span className="hud-chi"><b translate="no">{r.nome}</b> <span className="dim">{r.persona} · {STATO[r.stato][1]}</span></span>
              </button>
              {agenti.map((a) => (
                <span key={a.id} className="hud-uso"><span className="hud-uso-nome">{a.nome}</span>
                  {([['5 h', a.usage!.five_hour], ['sett.', a.usage!.seven_day]] as const).map(([et, f]) => { const q = quotaAttiva(f, ora);
                    return <span key={et} className={`hud-quota${q === undefined ? '' : q >= 100 ? ' piena' : q >= 90 ? ' alta' : ''}`}>
                      <small>{et}</small><i aria-hidden><b style={{ width: `${Math.min(100, q ?? 0)}%` }} /></i><small>{pct(q)}</small></span>; })}
                </span>))}
            </li>);
        })}
      </ul>
      <h2 className="hud-titolo">Appena successo</h2>
      {(() => { const ev = eventiImportanti(snap.events).slice(0, 3);
        return ev.length === 0 ? <p className="dim hud-vuoto">Niente di nuovo.</p> : (
          <ul>{ev.map((e) => (
            <li key={e.id}><button type="button" className="hud-riga hud-evento" onClick={() => apri(e.task_id ? { p: 'task', id: String(e.task_id) } : { p: 'attivita' }, true)}>
              <span className={`hud-gravita ${e.severity}`} aria-hidden />
              <span className="hud-chi"><span title={e.message}>{e.message}</span><small className="dim">{fa(e.timestamp, ora)}{e.severity === 'error' || e.severity === 'critical' ? ' · errore' : ''}</small></span>
            </button></li>))}</ul>); })()}
    </aside>
    <aside className="hud hud-dx" aria-label="Da approvare, clienti e soldi">
      {bottoneMossa('hud-mossa')}
      <h2 className="hud-titolo">Da approvare <span className="hud-conta">{attese.length}</span></h2>
      {attese.length === 0 ? <p className="dim hud-vuoto">Niente in attesa.</p> : (
        <ul>{attese.slice(0, 3).map((a) => (
          <li key={a.k}><button type="button" className="hud-riga" onClick={() => apri(a.p, true)}>
            <span className="hud-chi" title={a.testo}>{a.testo}</span></button></li>))}
          {attese.length > 3 && <li><button type="button" className="hud-riga dim" onClick={() => apri({ p: 'approvazioni' }, true)}>e altre {attese.length - 3}…</button></li>}
        </ul>)}
      <h2 className="hud-titolo"><button type="button" className="hud-link" onClick={() => apriStanza('vendite')}>Clienti e soldi</button></h2>
      <dl className="hud-numeri">
        <div><dt>Clienti (vendite vinte)</dt><dd>{sd.clienti} / {OBIETTIVO_CLIENTI}</dd></div>
        <div className="hud-barra" aria-hidden><i style={{ width: `${Math.min(100, (sd.clienti / OBIETTIVO_CLIENTI) * 100)}%` }} /></div>
        {(() => { const m = mesiAllObiettivo(snap.vendite, OBIETTIVO_CLIENTI, new Date(ora));
          return m !== null && <div className="hud-ritmo dim"><span title="Al ritmo delle vendite vinte negli ultimi 3 mesi">Di questo passo: {OBIETTIVO_CLIENTI} clienti tra {m >= 24 ? `${Math.round(m / 12)} anni` : `${m} mesi`}</span></div>; })()}
        <div><dt>Vinto nel mese</dt><dd>{euro(sd.vintoMese)}</dd></div>
        {picco > 0 && (
          // vinto negli ultimi 6 mesi: una serie, barre dalla base, valore al passaggio del mouse e per lo screen reader
          <div className="hud-mesi" role="img" aria-label={`Vinto negli ultimi 6 mesi: ${mesi.map((m) => `${m.mese} ${euro(m.eur)}`).join(', ')}`}>
            {mesi.map((m, i) => (
              <span key={i} title={`${m.mese}: ${euro(m.eur)}`}>
                <i style={{ height: `${Math.max(m.eur ? 6 : 1, (m.eur / picco) * 100)}%` }} /><small>{m.mese}</small></span>))}
          </div>)}
        <div><dt>In trattativa</dt><dd>{euro(sd.pipeline)}</dd></div>
        <div><dt>Costi del mese</dt><dd>{euro(sd.costiMese)}</dd></div>
      </dl>
      {supportoParlato && (
        // il punto della situazione letto dal PC (voce del sistema, nessun audio esce dal computer)
        <button type="button" className="hud-voce" data-attivo={voce.parla || undefined}
          onClick={() => voce.parla ? zitto() : parla(`Clienti ${sd.clienti} su ${OBIETTIVO_CLIENTI}, vinto nel mese ${euro(sd.vintoMese)}. ${testoRiassunto(snap, ora)}`)}>
          {voce.parla ? 'Ferma la voce' : 'Il punto a voce'}</button>)}
    </aside>
  </>);
}
