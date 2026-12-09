// HUD del Centro, sempre visibile sui bordi (da 1024 px): a sinistra PC e consumi, a destra decisioni e clienti.
// Sopra c'è già la riga di stato (lavori in corso). Solo dati veri: quello che non c'è si scrive «n/d».
import { useEffect, useMemo, useState } from 'react';
import { quotaAttiva } from '../logic/smistatore';
import { squadra } from '../logic/squadra';
import { useG } from '../state';

const STATO = { al_lavoro: ['working', 'al lavoro'], libero: ['online', 'libero'], offline: ['offline', 'spento'], limite: ['error', 'al limite'], errore: ['error', 'errore'] } as const;
const pct = (q: number | undefined) => (q === undefined ? 'n/d' : `${Math.round(q)}%`);

export function Hud() {
  const { snap, apri } = useG();
  const [ora, setOra] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setOra(Date.now()), 15000); return () => clearInterval(t); }, []);
  const pc = useMemo(() => (snap ? squadra(snap, ora) : []), [snap, ora]);
  if (!snap) return null;
  const richieste = snap.approvals.filter((a) => a.status === 'richiesta');
  // stesso conto della riga di stato (report): richieste + lavori fermi in attesa di approvazione senza richiesta
  const attese = [...richieste.map((a) => ({ k: `a${a.id}`, testo: a.action, p: { p: 'approvazione' as const, id: String(a.id) } })),
    ...snap.tasks.filter((t) => t.stato === 'needs_approval' && !richieste.some((a) => a.task_id === t.id))
      .map((t) => ({ k: `t${t.id}`, testo: `#${t.id} ${t.titolo}`, p: { p: 'task' as const, id: String(t.id) } }))];
  const aziende = snap.projects.filter((p) => p.stato === 'attivo').length;

  return (<>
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
              {agenti.map((a) => <span key={a.id} className="hud-uso">{a.nome}: 5 h {pct(quotaAttiva(a.usage!.five_hour))} · settimana {pct(quotaAttiva(a.usage!.seven_day))}</span>)}
            </li>);
        })}
      </ul>
    </aside>
    <aside className="hud hud-dx" aria-label="Da approvare, clienti e incassi">
      <h2 className="hud-titolo">Da approvare <span className="hud-conta">{attese.length}</span></h2>
      {attese.length === 0 ? <p className="dim hud-vuoto">Niente in attesa.</p> : (
        <ul>{attese.slice(0, 3).map((a) => (
          <li key={a.k}><button type="button" className="hud-riga" onClick={() => apri(a.p, true)}>
            <span className="hud-chi">{a.testo}</span></button></li>))}
          {attese.length > 3 && <li><button type="button" className="hud-riga dim" onClick={() => apri({ p: 'approvazioni' }, true)}>e altre {attese.length - 3}…</button></li>}
        </ul>)}
      <h2 className="hud-titolo">Clienti e incassi</h2>
      <dl className="hud-numeri">
        <div><dt>Aziende attive</dt><dd><button type="button" className="hud-num" onClick={() => apri({ p: 'aziende' }, true)}>{aziende}</button></dd></div>
        <div><dt>Incassi del mese</dt><dd title="Serve la tabella degli incassi nel database">n/d</dd></div>
      </dl>
    </aside>
  </>);
}
