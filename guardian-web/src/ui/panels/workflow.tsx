// Workflow: l'utente scrive cosa vuole, Guardian fa il piano, "Avvia" crea i task sui PC liberi (e, se ricorrente, il bridge li ripete).
import { GitBranchPlus, Pause, Play, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { cervelloOnline } from '../../logic/status';
import { scegliAgente } from '../../logic/smistatore';
import { avviaWorkflow, descriviFrequenza, promptWorkflow, validaWorkflow, workflowDiRiserva, type PianoWorkflow, type Workflow } from '../../logic/workflow';
import { useG } from '../../state';
import { STATO } from '../../data/source';
import { Sezione, Vuoto } from '../kit';

export function WorkflowPanel() {
  const { snap, source, user, rimanda } = useG();
  const [testo, setTesto] = useState('');
  const [piano, setPiano] = useState<PianoWorkflow | null>(null);
  const [lavoro, setLavoro] = useState('');   // cosa sta facendo Guardian ora
  const [esito, setEsito] = useState('');
  const [errore, setErrore] = useState('');
  const [lista, setLista] = useState<Workflow[] | null>(null);
  const [elimina, setElimina] = useState<number | null>(null);

  const ricarica = useCallback(() => { source.listaWorkflow?.().then(setLista).catch(() => setLista(null)); }, [source]);
  useEffect(ricarica, [ricarica]);
  if (!snap) return null;

  async function crea() {
    setErrore(''); setEsito(''); setPiano(null); setLavoro('Guardian prepara il piano…');
    try {
      let p = workflowDiRiserva(testo);
      if (cervelloOnline(snap!.cervello) || cervelloOnline({ ultimo_battito: await source.battitoCervello?.().catch(() => null) })) {
        let risposta = '';
        try {
          for await (const f of source.chiediCervello(user.id, promptWorkflow(testo), { tipo: 'piano', workflow: true }, 150_000)) {
            if (f.startsWith(STATO)) setLavoro(f.slice(STATO.length)); else { risposta += f; setLavoro('Scrivo il piano…'); }
          }
        } catch { /* resta il piano semplice */ }
        p = validaWorkflow(risposta, testo) ?? p;
      }
      setPiano(p);
    } finally { setLavoro(''); }
  }

  async function avvia() {
    if (!piano) return;
    setErrore(''); setLavoro('Creo i task e li assegno ai PC…');
    try {
      const righe = await avviaWorkflow(piano, testo, snap!.agents, snap!.devices, source, user.id);
      setEsito(`${righe.join('\n')}\n${piano.frequenza === 'una_volta' ? 'I task partono da soli sui PC.' : `I task di oggi partono da soli; poi Guardian li ripete: ${descriviFrequenza(piano.frequenza, piano.ora, piano.giorno_sett).toLowerCase()}.`}${piano.persone.length ? '\nI passi che spettano a te sono in «Da approvare».' : ''}`);
      setPiano(null); setTesto(''); ricarica();
    } catch (e) { setErrore((e as Error).message); } finally { setLavoro(''); }
  }

  async function cambia(fn: () => Promise<void> | undefined) {
    setErrore('');
    try { await fn(); ricarica(); } catch (e) { setErrore((e as Error).message); }
  }

  return <div className="stack" style={{ paddingBottom: 72 }}>
    <form className="card stack" onSubmit={(e) => { e.preventDefault(); if (!lavoro && testo.trim()) void crea(); }}>
      <label className="field">Cosa vuoi automatizzare?
        <textarea className="input" name="workflow" rows={3} maxLength={700} required value={testo} autoComplete="off"
          placeholder="Es. ogni giorno 10 reel pubblicitari per Meta Ads…" onChange={(e) => { setTesto(e.target.value); setPiano(null); }} />
      </label>
      <button className="btn primary" type="submit" disabled={!!lavoro || !testo.trim()}><GitBranchPlus size={16} aria-hidden />{lavoro && !piano ? 'Creo il piano…' : 'Crea'}</button>
      <div role="status" aria-live="polite" className="muted">{lavoro}</div>
    </form>

    {piano && <section className="card stack" aria-label="Piano del workflow">
      <h3 className="section-title">Il piano</h3>
      <p><b>{piano.riassunto}</b></p>
      <p>{descriviFrequenza(piano.frequenza, piano.ora, piano.giorno_sett)}</p>
      {piano.spiegazione && <p>{piano.spiegazione}</p>}
      {!piano.daCervello && <p className="note">Il cervello di Guardian non ha risposto: questo è un piano semplice. Puoi avviarlo o riscrivere la richiesta.</p>}
      <h4>Lo fa Guardian da solo</h4>
      <ol className="stack">{piano.parti.map((p, i) => {
        const s = scegliAgente(p.categoria, snap.agents, snap.devices); const a = s && snap.agents.find((x) => x.id === s.agent_id);
        return <li key={i}><b>{p.titolo}</b> <span className="pill">{p.categoria}</span><br />
          <span className="muted">{a ? `Va a ${a.nome} (${snap.devices.find((d) => d.id === a.device_id)?.nome ?? a.user_id})` : 'Nessun agente libero ora: resta in coda'}{p.dipende_da.length ? ` · dopo il passo ${p.dipende_da.map((d) => d + 1).join(', ')}` : ''}</span></li>;
      })}</ol>
      <h4>Lo fai tu</h4>
      {piano.persone.length ? <ul className="stack">{piano.persone.map((g, i) => <li key={i}><b>{g.titolo}</b><br /><span className="muted">{g.motivo}</span></li>)}</ul>
        : <p className="muted">Nessun passo richiede una persona.</p>}
      <p className="note">Guardian prepara solo bozze: non pubblica, non invia e non spende da solo. Ogni passo tuo diventa una richiesta «Da approvare».</p>
      <div className="row"><button className="btn primary" type="button" disabled={!!lavoro} onClick={() => void avvia()}><Play size={16} aria-hidden />Avvia</button>
        <button className="btn" type="button" onClick={() => setPiano(null)}>Cambia richiesta</button></div>
    </section>}

    {esito && <div className="card" role="status" style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{esito}</div>}
    {errore && <div className="card" role="alert">{errore}</div>}

    {lista && <Sezione titolo="Workflow ricorrenti" icona={GitBranchPlus} conta={lista.length}>
      {lista.length === 0 ? <Vuoto icona={GitBranchPlus}>Nessun workflow ricorrente. Scrivi sopra cosa vuoi e premi Crea.</Vuoto> : <div className="list">{lista.map((w) => <div key={w.id} className="item static">
        <div style={{ flex: 1, minWidth: 0 }}><div className="t">{w.titolo}</div>
          <div className="s">{descriviFrequenza(w.frequenza, w.ora, w.giorno_sett)} · {w.attivo ? 'attivo' : 'in pausa'} · {w.piano.parti.length} {w.piano.parti.length === 1 ? 'passo' : 'passi'} automatici{w.piano.persone.length ? `, ${w.piano.persone.length} da approvare` : ''}</div></div>
        {w.user_id === user.id && <>
          <button className="btn sm" type="button" onClick={() => void cambia(() => source.impostaWorkflow?.(w.id, !w.attivo))}>
            {w.attivo ? <Pause size={14} aria-hidden /> : <Play size={14} aria-hidden />}{w.attivo ? 'Pausa' : 'Riprendi'}</button>
          {elimina === w.id
            ? <button className="btn sm danger" type="button" onClick={() => { setElimina(null); rimanda(`Elimino «${w.titolo}» tra 5 secondi`, () => void cambia(() => source.eliminaWorkflow?.(w.id))); }}>Conferma elimina</button>
            : <button className="btn sm" type="button" aria-label={`Elimina ${w.titolo}`} onClick={() => setElimina(w.id)}><Trash2 size={14} aria-hidden />Elimina</button>}
        </>}
      </div>)}</div>}
    </Sezione>}
  </div>;
}
