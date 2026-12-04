import { ArrowUpRight, Boxes, Building2, CircleDollarSign, Globe2, MessageSquare, PhoneCall, Radar, RotateCcw, Workflow } from 'lucide-react';
import type { CSSProperties } from 'react';
import { leggiCasoNexo } from '../logic/casiNexo';
import { nomeTaskPianeta, PIANETI_NEXO, pianetaNexo, taskDelPianeta, type PianetaNexo } from '../logic/pianetiNexo';
import { useG, type Pannello } from '../state';
import { CasiNexo } from './CasiNexo';
import { PilotaNexo } from './PilotaNexo';
import { StatoTask, Vuoto } from './kit';
import '../styles/pianeti.css';

const ICONE = {
  icaller: PhoneCall, 'radar-clienti': Radar, 'recupero-clienti': RotateCcw, 'recupero-incassi': CircleDollarSign,
  'contatto-clienti': MessageSquare, amministrazione: Building2, 'siti-web': Globe2, automazioni: Workflow, 'software-integrazioni': Boxes,
};

const ORBITE = [
  { id: 'icaller', nome: 'AI Caller Assistant', x: 26, y: 27 },
  { id: 'recupero-incassi', nome: 'Recupero incassi', x: 74, y: 27 },
  { id: 'radar-clienti', nome: 'Radar clienti', x: 12, y: 53 },
  { id: 'recupero-clienti', nome: 'Recupero clienti', x: 88, y: 53 },
  { id: 'contatto-clienti', nome: 'Contatto clienti', x: 18, y: 81 },
  { id: 'amministrazione', nome: 'Amministrazione', x: 82, y: 81 },
  { id: 'siti-web', nome: 'Siti web', x: 32, y: 97 },
  { id: 'automazioni', nome: 'Automazioni', x: 50, y: 87 },
  { id: 'software-integrazioni', nome: 'Software', x: 68, y: 97 },
];

export function OrbitaNexo() {
  const { apri, pannello } = useG();
  return <nav className="nexo-mappa" aria-label="Pianeti intorno a Guardian" hidden={!!pannello}>
    <div className="nexo-traiettorie" aria-hidden="true"><i /><i /></div>
    <ul>{ORBITE.map(({ id, nome, x, y }, i) => <li key={id}
      style={{ '--x': `${x}%`, '--y': `${y}%`, '--sfasamento': `${-i * 3}s` } as CSSProperties}>
      <button type="button" className="nexo-nodo" data-pilota={i < 2} onClick={() => apri({ p: 'pianeta', id }, true)}>
        <Globo pianeta={pianetaNexo(id)!} /><span>{nome}</span>
      </button>
    </li>)}</ul>
  </nav>;
}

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
  const tutti = snap ? taskDelPianeta(pianeta, snap.tasks, snap.projects) : [];
  const tasks = tutti.filter((t) => !leggiCasoNexo(t));
  const operativi = pianeta.id === 'icaller' || pianeta.id === 'recupero-incassi';
  const registro = pianeta.id === 'icaller' || pianeta.id === 'recupero-incassi' || pianeta.id === 'recupero-clienti' ? pianeta.id : null;
  return (
    <section className="nexo-pianeta-dettaglio stack" aria-label={pianeta.nome}>
      <div className="nexo-pianeta-intro"><Globo pianeta={pianeta} /><p>{pianeta.descrizione}</p></div>
      <div className="row nexo-pianeta-azioni">
        <button type="button" className="btn primary" onClick={() => apri({ p: 'lavoro', filtro: pianeta.id })}>Nuovo lavoro in {pianeta.nome}</button>
        {pianeta.id === 'amministrazione' && snap?.stanze.some((stanza) => stanza.id === 'amministrazione' && stanza.attiva) &&
          <button type="button" className="btn" onClick={() => { chiudi(); apriStanza('amministrazione'); }}>Apri costi e scadenze</button>}
        {pianeta.id === 'radar-clienti' && <button type="button" className="btn" onClick={() => apri({ p: 'aziende' })}>Vedi aziende</button>}
        {pianeta.id === 'amministrazione' && <button type="button" className="btn" onClick={() => apri({ p: 'memoria' })}>Decisioni e procedure condivise</button>}
        {pianeta.id === 'contatto-clienti' && <button type="button" className="btn" onClick={() => apri({ p: 'approvazioni', filtro: 'nuova-contatto' })}>Proponi un ricontatto</button>}
      </div>
      {registro && <CasiNexo key={pianeta.id} pianeta={pianeta} tasks={tutti} registro={registro} />}
      {operativi && <PilotaNexo key={pianeta.id} pianeta={pianeta.id} />}
      {pianeta.id === 'radar-clienti' && <section className="nexo-pianeta-task">
        <h3>Da dove partire nel Cagliaritano</h3>
        <p><strong>Prima scelta: termoidraulica.</strong> Sopralluoghi, installazioni e manutenzione ricorrente danno più occasioni per misurare richieste e appuntamenti recuperati. Verifica il volume con il titolare prima di proporre il pilota.</p>
        <ul className="nexo-fonti">
          <li>Professional Team e Airthermica offrono manutenzione. Professional Team raccoglie anche richieste di appuntamento dal sito. <a href="https://www.professional-team.it/contatti.php" target="_blank" rel="noreferrer">Professional Team</a> · <a href="https://www.airthermica.com/" target="_blank" rel="noreferrer">Airthermica</a></li>
          <li>Elettricisti: Lughe propone sopralluoghi e preventivi. Verifica tempi di risposta e gestione delle urgenze. <a href="https://www.lugheimpiantielettrici.com/" target="_blank" rel="noreferrer">Lughe Impianti</a></li>
          <li>Dentisti: Studio Boero usa più canali per gli appuntamenti. Valuta il solo flusso di segreteria. <a href="https://boerodentifissi.it/contatti/" target="_blank" rel="noreferrer">Studio Boero</a></li>
        </ul>
      </section>}
      {pianeta.id === 'amministrazione' && <section className="nexo-pianeta-task">
        <h3>Pratiche da seguire</h3>
        <ul className="nexo-fonti">
          <li>Società e documenti: atto, statuto, iscrizione, PEC, firma digitale, variazioni e deposito bilancio. <a href="https://www.registroimprese.it/it/societa-di-persone-e-di-capitale" target="_blank" rel="noreferrer">Registro Imprese</a></li>
          <li>Contabilità con il referente: fatture, pagamenti, scadenze fiscali, canoni e rinnovi. <a href="https://www1.agenziaentrate.gov.it/servizi/scadenzario/main.php" target="_blank" rel="noreferrer">Scadenzario Agenzia delle Entrate</a></li>
          <li>Operatività: contratti clienti e fornitori, responsabilità interne e procedure. Registra le date confermate con fonte e responsabile in Costi e scadenze.</li>
        </ul>
      </section>}
      {pianeta.id === 'contatto-clienti' && <p>Scegli il canale e apri una richiesta in Decisioni. La verifica della bozza resta visibile alla squadra e l’invio spetta a un socio.</p>}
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
                <span className="t">#{task.id} {nomeTaskPianeta(pianeta, task.titolo)}
                  {(task.assigned_agent_id || task.responsabile) && <span className="s">
                    {snap?.agents.find((a) => a.id === task.assigned_agent_id)?.nome ??
                      snap?.users.find((u) => u.id === task.responsabile)?.nome ?? task.assigned_agent_id}
                  </span>}
                </span><StatoTask s={task.stato} />
              </button>
            ))}
          </div>
        ) : <p className="dim">Nessun lavoro assegnato a questo pianeta.</p>}
      </section>
    </section>
  );
}
