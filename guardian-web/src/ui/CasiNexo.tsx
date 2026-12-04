import { useState, type FormEvent } from 'react';
import { conteggiCasi, FASI_CASO, leggiCasoNexo, linkCalendar, serializzaCasoNexo, TIPI_CASO, type CasoNexo, type RegistroNexo } from '../logic/casiNexo';
import { nomeTaskPianeta, titoloTaskPianeta, type PianetaNexo } from '../logic/pianetiNexo';
import { euro } from '../logic/amministrazione';
import { useG } from '../state';
import type { Task } from '../types';

const dataLocale = (iso: string) => {
  const d = new Date(iso);
  return Number.isFinite(d.getTime()) ? new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16) : '';
};
const numero = (f: FormData, k: string) => Number(f.get(k) || 0);

export function CasiNexo({ pianeta, tasks, registro }: { pianeta: PianetaNexo; tasks: Task[]; registro: RegistroNexo }) {
  const { source, user } = useG();
  const righe = tasks.flatMap((t) => {
    const caso = leggiCasoNexo(t);
    return caso ? [{ t, caso }] : [];
  });
  const conti = conteggiCasi(righe.map((riga) => riga.caso));
  const [form, setForm] = useState<{ task?: Task; caso?: CasoNexo } | null>(null);
  const [busy, setBusy] = useState(false);
  const [errore, setErrore] = useState('');
  const [successo, setSuccesso] = useState('');
  const [fase, setFase] = useState<CasoNexo['fase']>('Da verificare');
  const apri = (t?: Task, caso?: CasoNexo) => {
    setErrore('');
    setSuccesso('');
    setFase(caso?.fase ?? 'Da verificare');
    setForm({ task: t, caso });
  };
  async function salva(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!form || busy) return;
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setErrore('');
    try {
      const appuntamento = String(f.get('appuntamento') ?? '');
      const descrizione = serializzaCasoNexo({
        tipo: String(f.get('tipo')), fase, prova: String(f.get('prova') ?? ''),
        valore: Math.round(numero(f, 'valore') * 100), incassato: fase === 'Pagamento verificato' ? Math.round(numero(f, 'incassato') * 100) : 0,
        minutiPersi: numero(f, 'minuti'), appuntamento: appuntamento ? new Date(appuntamento).toISOString() : '',
      });
      if (form.task) await source.modificaTask(form.task.id, { descrizione }, user.id, form.task.updated_at);
      else {
        const riferimento = String(f.get('riferimento')).trim();
        if (!/^[\p{L}\p{N}][\p{L}\p{N} ._/-]{1,39}$/u.test(riferimento)) throw new Error('Usa un codice interno breve, per esempio PR-014.');
        if (righe.some(({ t }) => nomeTaskPianeta(pianeta, t.titolo).toLowerCase() === riferimento.toLowerCase())) {
          throw new Error('Questo riferimento esiste già nel registro.');
        }
        await source.creaTask({ titolo: titoloTaskPianeta(pianeta, riferimento), descrizione, priorita: 'media', stato: 'backlog', responsabile: user.id }, user.id);
      }
      setForm(null);
      setSuccesso('Caso salvato nel registro.');
    } catch (e) {
      setErrore(e instanceof Error ? e.message : 'Salvataggio non riuscito.');
    } finally {
      setBusy(false);
    }
  }
  return <section className="nexo-pianeta-task stack" aria-label="Registro operativo">
    <div className="row between"><h3>Registro operativo</h3><button className="btn sm" type="button" onClick={() => apri()} disabled={busy}>Registra caso</button></div>
    <dl className="nexo-casi-metriche">
      <div><dt>Da seguire</dt><dd>{conti.aperti}</dd></div><div><dt>Esiti con risposta</dt><dd>{conti.risposte}</dd></div>
      <div><dt>Appuntamenti confermati</dt><dd>{conti.prenotazioni}</dd></div>
      {registro === 'recupero-incassi' && <><div><dt>Valore rilevato</dt><dd>{euro(conti.valore)}</dd></div>
        <div><dt>Incassato verificato</dt><dd>{euro(conti.incassato)}</dd></div><div><dt>Tempo perso rilevato</dt><dd>{conti.minuti} min</dd></div></>}
    </dl>
    {form && <form className="stack nexo-caso-form" key={form.task?.id ?? 'nuovo'} onSubmit={salva} aria-label={form.task ? 'Modifica caso' : 'Nuovo caso'}>
      {!form.task && <label className="field">Riferimento interno<input name="riferimento" required maxLength={40} placeholder="PR-014" /></label>}
      <label className="field">Tipo di caso<select name="tipo" defaultValue={form.caso?.tipo}>
        {TIPI_CASO[registro].map((t) => <option key={t}>{t}</option>)}</select></label>
      <label className="field">Esito<select name="fase" value={fase} onChange={(e) => setFase(e.target.value as CasoNexo['fase'])}>
        {FASI_CASO.filter((x) => registro === 'recupero-incassi' || x !== 'Pagamento verificato').map((x) => <option key={x}>{x}</option>)}
      </select></label>
      <label className="field">Riferimento della verifica<input name="prova" maxLength={180} defaultValue={form.caso?.prova} placeholder="Es. rif. fattura o conferma agenda. Usa solo codici interni." /></label>
      {registro === 'recupero-incassi' && <div className="nexo-caso-campi">
        <label className="field">Valore rilevato (€)<input type="number" step=".01" min="0" name="valore" defaultValue={form.caso ? form.caso.valore / 100 : ''} /></label>
        <label className="field">Minuti persi<input type="number" min="0" name="minuti" defaultValue={form.caso?.minutiPersi} /></label>
        {fase === 'Pagamento verificato' && <label className="field">Importo ricevuto (€)<input type="number" min=".01" step=".01" name="incassato" required defaultValue={form.caso ? form.caso.incassato / 100 : ''} /></label>}
      </div>}
      {fase !== 'Pagamento verificato' && <label className="field">Data e ora dell’appuntamento (ora del dispositivo)
        <input type="datetime-local" name="appuntamento" required={fase === 'Appuntamento confermato'} defaultValue={dataLocale(form.caso?.appuntamento ?? '')} /></label>}
      {errore && <p className="err" role="alert">{errore}</p>}
      <div className="row"><button className="btn primary" disabled={busy}>Salva caso</button>
        <button className="btn" type="button" onClick={() => setForm(null)} disabled={busy}>Annulla</button></div>
    </form>}
    {successo && <p role="status">{successo}</p>}
    {righe.length === 0 ? <p className="dim">Nessun caso registrato.</p> : <ul className="nexo-casi-lista">
      {righe.map(({ t, caso }) => <li key={t.id}>
        <button type="button" className="btn nexo-caso-riga" onClick={() => apri(t, caso)} disabled={busy}>
          <strong>{nomeTaskPianeta(pianeta, t.titolo)}</strong><span>{caso.tipo}</span><span>{caso.fase}</span>
        </button>
        {Number.isFinite(Date.parse(caso.appuntamento)) &&
          <a className="btn sm" href={linkCalendar(t.id, caso.appuntamento)} target="_blank" rel="noreferrer">Apri bozza in Google Calendar · 30 min</a>}
      </li>)}
    </ul>}
  </section>;
}
