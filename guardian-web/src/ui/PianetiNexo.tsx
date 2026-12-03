import { ArrowUpRight, Boxes, Building2, CircleDollarSign, Globe2, PhoneCall, Radar, RotateCcw, Waypoints, Workflow } from 'lucide-react';
import { nomeTaskPianeta, PIANETI_NEXO, pianetaNexo, taskDelPianeta, type PianetaNexo } from '../logic/pianetiNexo';
import { useG, type Pannello } from '../state';
import { StatoTask, Vuoto } from './kit';
import '../styles/pianeti.css';

const ICONE = {
  icaller: PhoneCall, 'radar-clienti': Radar, 'recupero-clienti': RotateCcw, 'recupero-incassi': CircleDollarSign,
  'problem-solving': Waypoints, amministrazione: Building2, 'siti-web': Globe2, automazioni: Workflow, 'software-integrazioni': Boxes,
};

function Globo({ pianeta }: { pianeta: PianetaNexo }) {
  const Icona = ICONE[pianeta.id];
  return <span className="nexo-globo" data-colore={pianeta.colore} aria-hidden="true"><Icona size={19} /></span>;
}

export function PianetiNexo() {
  const { apri, pannello } = useG();
  return (
    <section className="nexo-pianeti" aria-labelledby="titolo-pianeti-nexo">
      <h2 id="titolo-pianeti-nexo">Pianeti NEXO</h2>
      <ul className="nexo-pianeti-elenco">
        {PIANETI_NEXO.map((pianeta) => (
          <li key={pianeta.id}>
            <button type="button" className="nexo-pianeta" aria-pressed={pannello?.p === 'pianeta' && pannello.id === pianeta.id}
              onClick={() => apri({ p: 'pianeta', id: pianeta.id })}>
              <Globo pianeta={pianeta} />
              <span className="nexo-pianeta-testo"><b translate="no">{pianeta.nome}</b><span>{pianeta.descrizione}</span></span>
              <ArrowUpRight size={15} aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function PianetaNexoPanel({ id }: Pannello) {
  const { snap, apri, apriStanza, chiudi } = useG();
  const pianeta = pianetaNexo(id);
  if (!pianeta) return <Vuoto>Pianeta non trovato.</Vuoto>;
  const tasks = snap ? taskDelPianeta(pianeta, snap.tasks, snap.projects) : [];
  return (
    <section className="nexo-pianeta-dettaglio stack" aria-label={pianeta.nome}>
      <div className="nexo-pianeta-intro"><Globo pianeta={pianeta} /><p>{pianeta.descrizione}</p></div>
      <div className="row nexo-pianeta-azioni">
        <button type="button" className="btn primary" onClick={() => apri({ p: 'lavoro', filtro: pianeta.id })}>Nuovo lavoro in {pianeta.nome}</button>
        {pianeta.id === 'amministrazione' && snap?.stanze.some((stanza) => stanza.id === 'amministrazione' && stanza.attiva) &&
          <button type="button" className="btn" onClick={() => { chiudi(); apriStanza('amministrazione'); }}>Apri costi e scadenze</button>}
        {pianeta.id === 'radar-clienti' && <button type="button" className="btn" onClick={() => apri({ p: 'aziende' })}>Vedi aziende</button>}
      </div>
      <section className="nexo-pianeta-percorso">
        <h3>Flusso di lavoro</h3>
        <ol>{pianeta.flusso.map((passo) => <li key={passo}>{passo}</li>)}</ol>
      </section>
      <section className="nexo-pianeta-task">
        <h3>Lavori del pianeta</h3>
        {!snap ? <p className="dim" role="status">Caricamento dei lavori…</p> : tasks.length ? (
          <div className="list">
            {tasks.map((task) => (
              <button type="button" className="item" key={task.id} onClick={() => apri({ p: 'task', id: String(task.id) })}>
                <span className="t">#{task.id} {nomeTaskPianeta(pianeta, task.titolo)}</span><StatoTask s={task.stato} />
              </button>
            ))}
          </div>
        ) : <p className="dim">Nessun lavoro assegnato a questo pianeta.</p>}
      </section>
    </section>
  );
}
