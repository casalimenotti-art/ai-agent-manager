// DemoSource: dati di esempio IN MEMORIA, solo con VITE_DEMO=1 (sviluppo locale e test E2E).
// Non scrive mai su Supabase. L'interfaccia mostra sempre il banner "Dati di esempio — solo locale".
// Applica gli stessi vincoli del DB (titoli unici tra gli aperti, un running per agente, dipendenze, needs_approval).
import type { NuovoWorkflow, Workflow } from '../logic/workflow';
import type { Agent, AgentLog, Approval, Costo, Memory, Scadenza, Snapshot, Stanza, Task, User, Vendita } from '../types';
import { TASK_TERMINALI } from '../types';
import { eventiModificaTask } from './eventi';
import { SOCI_MEMORIA, puoVotareMemoria } from '../logic/memoriaSoci';
import { RUOLO_NIKO } from '../logic/profiloSquadra';
import { controllaFonte, controllaTesto, senzaDatiPersonali, STATO, type DataSource, type Diretta, ErroreDati, type Presente, type Presenza, type ModificaTask, type NuovoTask } from './source';

const min = (m: number) => new Date(Date.now() - m * 60_000).toISOString();
const giorno = (g: number) => { const d = new Date(); d.setDate(d.getDate() + g); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

// solo demo e solo con ?cervello=finto: un cervello di prova dichiarato, per vedere e testare il flusso
const CERVELLO_FINTO = typeof location !== 'undefined' && new URLSearchParams(location.search).get('cervello') === 'finto';

const STANZE: Stanza[] = [
  { id: 'sviluppo', nome: 'Sviluppo & Siti', descrizione: 'Siti, software, test e la dashboard', colore: '#338ced', responsabile: 'menotti', ordine: 1, attiva: true },
  { id: 'vendite', nome: 'Vendite', descrizione: 'Solo vendite: lead, visite, bozze, preventivi, esiti', colore: '#e76624', responsabile: 'amico1', ordine: 2, attiva: true },
  { id: 'amministrazione', nome: 'Amministrazione', descrizione: 'SRL, scadenze, documenti, costi, fornitori', colore: '#9887ef', responsabile: 'amico2', ordine: 3, attiva: true },
];

function seme(): Snapshot & { logs: AgentLog[]; memory: Memory[] } {
  const users: User[] = [
    { id: 'menotti', nome: 'Menotti', ruolo: 'Siti, test, software, dashboard', agente: 'Claude Code', stato: 'attivo', accesso: 'admin' },
    { id: 'amico1', nome: 'Niko', ruolo: RUOLO_NIKO, agente: 'Codex', stato: 'attivo', accesso: 'member' },
    { id: 'amico2', nome: 'Francesco', ruolo: 'Amministrazione', agente: 'Codex', stato: 'attivo', accesso: 'member' },
  ];
  const agents: Agent[] = [
    { id: 'menotti-claude', user_id: 'menotti', device_id: 1, nome: 'Claude Code', tipo: 'claude-code', capabilities: ['python', 'siti', 'test'],
      stato: 'working', current_task_id: 1, last_heartbeat: min(0.5), last_activity: min(1), disponibile: true,
      usage: { five_hour: { pct: 42 }, seven_day: { pct: 18 } } },
    { id: 'amico1-codex', user_id: 'amico1', device_id: 2, nome: 'Codex', tipo: 'codex', capabilities: ['vendite', 'dati'],
      stato: 'idle', last_heartbeat: min(1), last_activity: min(25), disponibile: true },
    { id: 'amico2-codex', user_id: 'amico2', device_id: null, nome: 'Codex', tipo: 'codex', capabilities: ['amministrazione'],
      stato: 'idle', last_heartbeat: min(300), disponibile: true },
  ];
  const t = (p: Partial<Task> & Pick<Task, 'id' | 'titolo' | 'stato'>): Task => ({ priorita: 'media', files_changed: [], depends_on: [],
    created_at: min(600), updated_at: min(30), responsabile: 'menotti', ...p });
  const tasks: Task[] = [
    t({ id: 1, titolo: 'Sito demo Ottica Ungari', stato: 'running', priorita: 'alta', project_id: 1, assigned_agent_id: 'menotti-claude',
      next_step: 'Rifinire il footer e i contatti', expected_result: 'Bozza pronta per la visita', updated_at: min(4) }),
    t({ id: 2, titolo: 'Bozze contatto 30 clienti', stato: 'ready', priorita: 'urgente', project_id: 2, responsabile: 'amico1' }),
    t({ id: 3, titolo: 'Invio preventivo a Bellini B&B', stato: 'needs_approval', project_id: 2, responsabile: 'amico1', assigned_agent_id: 'amico1-codex',
      descrizione: 'Categoria: vendite\nPrepara il preventivo dal verbale della visita.' }), // creato dal pianificatore
    t({ id: 4, titolo: 'Pubblicazione siti demo', stato: 'planned', project_id: 1, depends_on: [1] }),
    t({ id: 5, titolo: 'Apertura partita IVA della SRL', stato: 'blocked', project_id: 3, responsabile: 'amico2', error: 'Manca la firma del notaio' }),
    t({ id: 6, titolo: 'Test dashboard su telefono', stato: 'completed', project_id: 1, updated_at: min(90) }),
    t({ id: 7, titolo: 'Collegare Gmail per le bozze', stato: 'backlog', priorita: 'bassa' }),
  ];
  const ev = (id: number, event_type: string, message: string, m: number, extra: object = {}) =>
    ({ id, event_type, message, timestamp: min(m), files: [], severity: 'info' as const, user_id: 'menotti', ...extra });
  return {
    users, agents, tasks,
    devices: [
      { id: 1, user_id: 'menotti', nome: 'JARVIS-7472', agent_name: 'Claude Code', stato: 'online', limit_reached: false, last_seen: min(0.5), last_checkpoint: min(40),
        telemetria: { ram_tot_mb: 12049, ram_usata_mb: 9100, cpu_pct: 38, ollama_mb: 3000 } },
      { id: 2, user_id: 'amico1', nome: 'PC-Niko', agent_name: 'Codex', stato: 'online', limit_reached: false, last_seen: min(1),
        telemetria: { ram_tot_mb: 16000, ram_usata_mb: 6200, cpu_pct: 12 } },
    ],
    projects: [
      { id: 1, nome: 'Siti web', descrizione: 'Siti demo e siti dei clienti', stato: 'attivo', created_at: min(5000), stanza_id: 'sviluppo' },
      { id: 2, nome: 'Agenzia AI · vendite', descrizione: 'Contatti e preventivi', stato: 'attivo', created_at: min(5000), stanza_id: 'vendite' },
      { id: 3, nome: 'Amministrazione SRL', descrizione: null, stato: 'attivo', created_at: min(5000), stanza_id: 'amministrazione' },
    ],
    stanze: STANZE,
    vendite: ([
      [1, 'Bar Centrale (esempio)', 'visita', 1200, 'Preparare la bozza del preventivo', 'leads CSV riga 4'],
      [2, 'Ottica Ungari', 'proposta', 1800, 'Aspettare risposta sul preventivo', 'visita 26/11'],
      [3, 'Pizzeria Il Forno (esempio)', 'contatto', null, 'Prima telefonata (la fa Niko)', 'leads CSV riga 9'],
      [4, 'Bellini B&B', 'trattativa', 950, 'Approvare l\'invio del preventivo', 'visita 25/11'],
      [5, 'Palestra Fit (esempio)', 'vinto', 2400, null, 'contratto firmato 20/11'],
    ] as const).map(([id, azienda, fase, valore_eur, prossimo_passo, fonte]): Vendita => ({ id, azienda, fase, valore_eur, prossimo_passo, fonte,
      responsabile: 'amico1', created_by: 'amico1', created_at: min(3000), updated_at: min(200 + id * 30) })),
    scadenze: ([
      [1, 'F24 acconto IVA', giorno(4), 'fiscale', 'aperta', 640, 'commercialista, mail 20/11'],
      [2, 'Rinnovo dominio nexo', giorno(-1), 'pagamento', 'aperta', 15, 'avviso del registrar'],
      [3, 'Firma statuto SRL dal notaio', giorno(12), 'documento', 'aperta', null, 'appuntamento notaio'],
      [4, 'Diritto camerale', giorno(40), 'fiscale', 'aperta', 120, 'commercialista'],
    ] as const).map(([id, titolo, data, tipo, stato, importo_eur, fonte]): Scadenza => ({ id, titolo, data, tipo, stato, importo_eur, fonte,
      responsabile: 'amico2', created_by: 'amico2', created_at: min(4000), updated_at: min(4000) })),
    costi: ([
      [1, 'Abbonamento Claude', 100, giorno(-10), 'abbonamenti_ai', 'mensile', 'estratto conto'],
      [2, 'Hosting siti', 12, giorno(-5), 'hosting', 'mensile', 'fattura hosting'],
      [3, 'Dominio .it', 15, giorno(-60), 'hosting', 'annuale', 'fattura registrar'],
      [4, 'Volantini per le visite', 45, giorno(0), 'marketing', 'una_tantum', 'scontrino tipografia'],
    ] as const).map(([id, descrizione, importo_eur, data, categoria, ricorrenza, fonte]): Costo => ({ id, descrizione, importo_eur, data, categoria, ricorrenza, fonte,
      created_by: 'amico2', created_at: min(3000) })),
    cervello: CERVELLO_FINTO ? { modello: 'cervello finto (demo)', ultimo_battito: new Date().toISOString() } : null,
    events: [
      ev(1, 'task_started', 'Claude Code ha preso il task #1: Sito demo Ottica Ungari', 50, { task_id: 1, agent_id: 'menotti-claude', agent_name: 'Claude Code' }),
      ev(2, 'approval_requested', 'Richiesta approvazione: Invio preventivo a Bellini B&B', 35, { task_id: 3, severity: 'warning', user_id: 'amico1' }),
      ev(3, 'task_completed', 'Task #6 running → completed', 90, { task_id: 6 }),
      ev(4, 'checkpoint', 'Handoff salvato. Prossimo passo: Rifinire il footer e i contatti', 40, { task_id: 1, agent_id: 'menotti-claude' }),
      ev(5, 'task_updated', 'Task #5 running → blocked', 120, { task_id: 5, user_id: 'amico2', severity: 'warning' }),
      ev(6, 'agent_connected', 'Codex: unknown → idle', 25, { agent_id: 'amico1-codex', user_id: 'amico1' }),
      ev(7, 'repo_push', 'Push del task #6 sul branch guardian/task-6', 0.2, { task_id: 6, agent_id: 'menotti-claude' }),
    ],
    approvals: [{ id: 1, task_id: 3, action: 'Invio preventivo a Bellini B&B', action_type: 'email', status: 'richiesta', requested_by: 'amico1',
      agent_id: 'amico1-codex', reason: 'Il cliente ha chiesto il preventivo in visita', impact: '1 email al cliente',
      data_involved: 'Email pubblica del B&B, importo del preventivo', created_at: min(35) }],
    notifications: [
      { id: 1, user_id: 'menotti', kind: 'approval_requested', message: 'Da approvare: Invio preventivo a Bellini B&B', ref_table: 'approvals', ref_id: '1', created_at: min(35) },
      { id: 2, user_id: 'menotti', kind: 'task_failed', message: 'Esempio già letto', ref_table: 'tasks', ref_id: '5', read_at: min(60), created_at: min(120) },
    ],
    handoffs: [{ id: 1, task_id: 1, agent_name: 'Claude Code', summary: 'Sito al 70%: header e galleria fatti', next_step: 'Rifinire il footer e i contatti',
      files_changed: ['siti-demo/ottica-ungari.html'], tests_pending: 'Controllo su telefono', important_notes: 'Orari da confermare col cliente',
      from_agent_id: 'menotti-claude', to_agent_id: 'amico1-codex', stato: 'aperto', timestamp: min(40) }],
    logs: [
      { id: 1, agent_id: 'menotti-claude', device_id: 1, task_id: 1, level: 'info', source: 'hook', message: 'Strumento: Edit', ts: min(1) },
      { id: 2, agent_id: 'menotti-claude', device_id: 1, task_id: 1, level: 'info', source: 'hook', message: "Richiesta all'agente: rifinisci il footer", ts: min(3) },
    ],
    memory: [{ id: 1, project_id: 1, kind: 'decisione', content: 'Nei siti demo niente risorse esterne (font, CDN).', source: 'CONTINUA.md', created_by: 'menotti', created_at: min(2000) }],
  };
}

export class DemoSource implements DataSource {
  readonly modo = 'demo' as const;
  private d = seme();
  private ascoltatori = new Set<() => void>();
  private loggato: User | null = null;

  private cambiato() { this.ascoltatori.forEach((f) => f()); }
  private nid(arr: { id: number }[]) { return Math.max(0, ...arr.map((x) => x.id)) + 1; }
  private evento(e: Partial<Snapshot['events'][number]> & { event_type: string; message: string }) {
    this.d.events.unshift({ id: this.nid(this.d.events), files: [], severity: 'info', timestamp: new Date().toISOString(), ...e });
  }
  private notifica(userIds: string[] | null, kind: string, message: string, ref_table: string, ref_id: string | number) {
    for (const u of userIds ?? this.d.users.map((x) => x.id))
      this.d.notifications.unshift({ id: this.nid(this.d.notifications), user_id: u, kind, message, ref_table, ref_id: String(ref_id), created_at: new Date().toISOString() });
  }

  async utente() { return this.loggato; }
  async recuperaPassword() {}
  async nuovaPassword() {}
  async accedi(email: string) { this.loggato = this.d.users.find((u) => email.startsWith(u.id)) ?? this.d.users[0]; return this.loggato; }
  async esci() { this.loggato = null; }
  async carica(userId: string): Promise<Snapshot> {
    // demo: simula un bridge acceso sui PC che lo hanno (agenti con PC), così gli stati non "invecchiano" durante una prova lunga
    const ora = new Date().toISOString();
    for (const a of this.d.agents) if (a.device_id) a.last_heartbeat = ora;
    const { logs: _l, memory: _m, ...s } = this.d;
    // demo: Claude cambia strumento ogni 12 s, così nello spazio nascono e muoiono i pianeti come con un agente vero
    const giro = Math.floor(Date.now() / 12_000), strumenti = ['WebFetch · https://www.google.com/maps/search/pizzeria+cagliari', 'Edit', 'Bash', 'mcp__claude_ai_Gmail__search_threads'];
    const logs = [{ id: giro, agent_id: 'menotti-claude', level: 'info', source: 'demo', message: `Strumento: ${strumenti[giro % strumenti.length]}`, ts: ora }];
    return structuredClone({ ...s, logs, notifications: s.notifications.filter((n) => n.user_id === userId) });
  }
  async ping() { return 1; }
  /** In demo c'è solo chi ha aperto la pagina: nessuna presenza inventata. */
  presenza(u: User, onPresenti: (p: Presente[]) => void): Presenza {
    const dal = new Date().toISOString();
    onPresenti([{ id: u.id, nome: u.nome, stanza: null, dal }]);
    return { segnala: (stanza) => onPresenti([{ id: u.id, nome: u.nome, stanza, dal }]), stop: () => {} };
  }

  ascolta(onCambio: () => void, onDiretta: (d: Diretta) => void) {
    this.ascoltatori.add(onCambio); onDiretta('off');
    return () => { this.ascoltatori.delete(onCambio); };
  }

  private controlla(t: Task) {
    const aperti = this.d.tasks.filter((x) => x.id !== t.id && !TASK_TERMINALI.includes(x.stato));
    if (!TASK_TERMINALI.includes(t.stato) && aperti.some((x) => (x.project_id ?? 0) === (t.project_id ?? 0) && x.titolo.toLowerCase() === t.titolo.toLowerCase()))
      throw new ErroreDati('Esiste già un task aperto con questo titolo in questo progetto.');
    if (t.stato === 'running' && t.assigned_agent_id && aperti.some((x) => x.stato === 'running' && x.assigned_agent_id === t.assigned_agent_id))
      throw new ErroreDati('Questo agente ha già un task in esecuzione: completalo o mettilo in attesa prima.');
    if (['ready', 'running'].includes(t.stato) && t.depends_on.some((d) => this.d.tasks.find((x) => x.id === d)?.stato !== 'completed'))
      throw new ErroreDati('Il task ha dipendenze non ancora completate: non può essere pronto o in esecuzione.');
  }

  async creaTask(n: NuovoTask, by: string) {
    const titolo = controllaTesto(n.titolo, 'titolo', 200);
    if (!titolo) throw new ErroreDati('Il titolo è obbligatorio.');
    const ora = new Date().toISOString();
    const t: Task = { id: this.nid(this.d.tasks), titolo, descrizione: controllaTesto(n.descrizione, 'descrizione') || null, priorita: n.priorita,
      stato: n.stato, project_id: n.project_id ?? null, responsabile: n.responsabile ?? null, assigned_agent_id: n.assigned_agent_id ?? null,
      depends_on: n.depends_on ?? [], files_changed: [], expected_result: n.expected_result || null, completion_criteria: n.completion_criteria || null,
      next_step: controllaTesto(n.next_step, 'prossimo passo', 1000) || null, created_by: by, created_at: ora, updated_at: ora };
    this.controlla(t);
    this.d.tasks.unshift(t);
    this.evento({ event_type: 'task_created', message: `Creato task: ${t.titolo}`, user_id: by, task_id: t.id, project_id: t.project_id });
    this.cambiato();
    return structuredClone(t);
  }

  async modificaTask(id: number, campi: ModificaTask, by: string, versione?: string) {
    const i = this.d.tasks.findIndex((t) => t.id === id);
    if (i < 0) throw new ErroreDati('Task inesistente.');
    const prima = this.d.tasks[i];
    if (versione && versione !== prima.updated_at) throw new ErroreDati('Il task è cambiato. Riaprilo e riprova.');
    if (prima.stato === 'running' && campi.assigned_agent_id !== undefined && campi.assigned_agent_id !== prima.assigned_agent_id)
      throw new ErroreDati('Il task è in corso. L’assegnazione può cambiare quando l’agente ha finito.');
    const dopo: Task = { ...prima, ...campi, updated_at: new Date().toISOString() };
    this.controlla(dopo);
    this.d.tasks[i] = dopo;
    for (const e of eventiModificaTask(prima, dopo, by)) this.evento(e);
    if (dopo.stato === 'failed' && prima.stato !== 'failed') this.notifica(dopo.responsabile ? [dopo.responsabile] : null, 'task_failed', `Task #${id} fallito: ${dopo.titolo}`, 'tasks', id);
    this.cambiato();
    return structuredClone(dopo);
  }

  async fermaTask(id: number, by: string): Promise<void> {
    const t = this.d.tasks.find((x) => x.id === id);
    if (!t || TASK_TERMINALI.includes(t.stato) || (t.created_by !== by && t.responsabile !== by))
      throw new ErroreDati('Il task non può essere fermato.');
    await this.modificaTask(id, { stato: 'cancelled' }, by);
  }

  async decidiApprovazione(id: number, stato: 'approvata' | 'rifiutata', by: string) {
    const a = this.d.approvals.find((x) => x.id === id && x.status === 'richiesta');
    if (!a) throw new ErroreDati('Approvazione già decisa da qualcun altro.');
    Object.assign(a, { status: stato, decided_by: by, decided_at: new Date().toISOString() });
    const t = this.d.tasks.find((x) => x.id === a.task_id);
    if (t && t.stato === 'needs_approval' && !this.d.approvals.some((x) => x.task_id === t.id && x.status === 'richiesta')) {
      t.stato = stato === 'rifiutata' ? 'blocked' : t.depends_on.some((d) => this.d.tasks.find((x) => x.id === d)?.stato !== 'completed') ? 'planned' : 'ready';
      t.updated_at = new Date().toISOString();
    }
    this.evento({ event_type: 'approval_decided', message: `Approvazione #${id} (${a.action}): ${stato}`, user_id: by, task_id: a.task_id });
    if (a.requested_by) this.notifica([a.requested_by], 'approval_decided', `${a.action}: ${stato}`, 'approvals', id);
    this.cambiato();
  }

  async richiediApprovazione(a: Parameters<DataSource['richiediApprovazione']>[0], by: string) {
    const action = controllaTesto(a.action, 'azione', 200);
    if (!action) throw new ErroreDati("Descrivi l'azione da approvare.");
    const id = this.nid(this.d.approvals);
    const riga: Approval = { id, action, action_type: a.action_type, status: 'richiesta', requested_by: by, created_at: new Date().toISOString(),
      description: controllaTesto(a.description, 'descrizione', 1500) || null,
      task_id: a.task_id ?? null, reason: a.reason ?? null, impact: a.impact ?? null, data_involved: a.data_involved ?? null, agent_id: a.agent_id ?? null };
    this.d.approvals.unshift(riga);
    const t = this.d.tasks.find((x) => x.id === riga.task_id);
    if (t && !TASK_TERMINALI.includes(t.stato)) t.stato = 'needs_approval';
    this.evento({ event_type: 'approval_requested', message: `Richiesta approvazione: ${action}`, user_id: by, task_id: riga.task_id, severity: 'warning' });
    this.notifica(null, 'approval_requested', `Da approvare: ${action}`, 'approvals', id);
    this.cambiato();
  }

  private workflows: Workflow[] = [];
  async listaWorkflow() { return structuredClone(this.workflows); }
  async creaWorkflow(w: NuovoWorkflow) {
    this.workflows.unshift({ id: this.nid(this.workflows), user_id: this.loggato?.id ?? 'menotti', giorno_sett: null, ultimo_giorno: null, ...w, attivo: true, created_at: new Date().toISOString() });
  }
  async impostaWorkflow(id: number, attivo: boolean) { const w = this.workflows.find((x) => x.id === id); if (w) w.attivo = attivo; }
  async eliminaWorkflow(id: number) { this.workflows = this.workflows.filter((x) => x.id !== id); }

  async segnaLetta(userId: string, id?: number) {
    for (const n of this.d.notifications) if (n.user_id === userId && (!id || n.id === id) && !n.read_at) n.read_at = new Date().toISOString();
    this.cambiato();
  }

  async creaVendita(v: Parameters<DataSource['creaVendita']>[0], by: string) {
    const azienda = senzaDatiPersonali(controllaTesto(v.azienda, 'azienda', 120), 'azienda');
    if (azienda.length < 2) throw new ErroreDati("Scrivi il nome dell'azienda o il codice del lead.");
    const r: Vendita = { id: this.nid(this.d.vendite), azienda, fase: v.fase, valore_eur: v.valore_eur ?? null, fonte: controllaFonte(v.fonte),
      prossimo_passo: senzaDatiPersonali(controllaTesto(v.prossimo_passo, 'prossimo passo', 500), 'prossimo passo') || null,
      responsabile: v.responsabile ?? by, created_by: by, created_at: new Date().toISOString(), updated_at: new Date().toISOString() };
    this.d.vendite.unshift(r);
    this.evento({ event_type: 'vendita_creata', message: `Pipeline: ${azienda} (${r.fase})`, user_id: by }); this.cambiato();
  }
  async aggiornaVendita(id: number, campi: Parameters<DataSource['aggiornaVendita']>[1], by: string) {
    const r = this.d.vendite.find((x) => x.id === id); if (!r) throw new ErroreDati('Voce della pipeline inesistente.');
    if (campi.prossimo_passo !== undefined) campi.prossimo_passo = senzaDatiPersonali(campi.prossimo_passo, 'prossimo passo') || null;
    const prima = r.fase; Object.assign(r, campi, { updated_at: new Date().toISOString() });
    if (campi.fase && campi.fase !== prima) this.evento({ event_type: 'vendita_fase', message: `Pipeline: ${r.azienda} ${prima} → ${r.fase}`, user_id: by });
    this.cambiato();
  }
  async creaScadenza(v: Parameters<DataSource['creaScadenza']>[0], by: string) {
    const titolo = senzaDatiPersonali(controllaTesto(v.titolo, 'titolo', 200), 'titolo');
    if (titolo.length < 2) throw new ErroreDati('Scrivi cosa scade.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v.data)) throw new ErroreDati('Indica la data della scadenza.');
    this.d.scadenze.push({ id: this.nid(this.d.scadenze), titolo, data: v.data, tipo: v.tipo, stato: 'aperta', importo_eur: v.importo_eur ?? null,
      responsabile: v.responsabile ?? by, fonte: controllaFonte(v.fonte), created_by: by, created_at: new Date().toISOString(), updated_at: new Date().toISOString() });
    this.evento({ event_type: 'scadenza_creata', message: `Scadenza: ${titolo} (${v.data})`, user_id: by }); this.cambiato();
  }
  async aggiornaScadenza(id: number, campi: Parameters<DataSource['aggiornaScadenza']>[1], by: string) {
    const r = this.d.scadenze.find((x) => x.id === id); if (!r) throw new ErroreDati('Scadenza inesistente.');
    Object.assign(r, campi, { updated_at: new Date().toISOString() });
    if (campi.stato) this.evento({ event_type: 'scadenza_aggiornata', message: `Scadenza ${r.titolo}: ${campi.stato}`, user_id: by });
    this.cambiato();
  }
  async creaCosto(v: Parameters<DataSource['creaCosto']>[0], by: string) {
    const descrizione = senzaDatiPersonali(controllaTesto(v.descrizione, 'descrizione', 200), 'descrizione');
    if (descrizione.length < 2) throw new ErroreDati('Descrivi il costo.');
    if (!(v.importo_eur > 0)) throw new ErroreDati("L'importo deve essere maggiore di zero.");
    this.d.costi.unshift({ id: this.nid(this.d.costi), descrizione, importo_eur: v.importo_eur, data: v.data ?? giorno(0), categoria: v.categoria,
      ricorrenza: v.ricorrenza, fonte: controllaFonte(v.fonte), created_by: by, created_at: new Date().toISOString() });
    this.evento({ event_type: 'costo_creato', message: `Costo: ${descrizione}`, user_id: by }); this.cambiato();
  }

  async creaProgetto(nome: string, descrizione: string, by: string) {
    const n = controllaTesto(nome, 'nome', 120);
    if (!n) throw new ErroreDati('Il nome è obbligatorio.');
    if (this.d.projects.some((p) => p.nome.toLowerCase() === n.toLowerCase())) throw new ErroreDati('Esiste già un progetto con questo nome.');
    const id = this.nid(this.d.projects);
    this.d.projects.push({ id, nome: n, descrizione: descrizione || null, stato: 'attivo', created_at: new Date().toISOString() });
    this.evento({ event_type: 'project_created', message: `Creato progetto: ${n}`, user_id: by, project_id: id });
    this.cambiato();
  }

  async registraPc(userId: string, nome: string, _hash: string, by: string) {
    const id = Math.max(0, ...this.d.devices.map((x) => x.id)) + 1;
    this.d.devices.push({ id, user_id: userId, nome, stato: 'offline', last_seen: null } as never);
    this.evento({ event_type: 'device_registered', message: `PC registrato: ${nome}`, user_id: by }); this.cambiato();
  }

  async revocaPc(id: number, _hash: string, by: string, _nome: string) {
    this.d.devices = this.d.devices.filter((v) => v.id !== id);
    this.evento({ event_type: 'device_revoked', message: `PC revocato (#${id})`, user_id: by, severity: 'warning' }); this.cambiato();
  }

  async disponibilitaAgente(agentId: string, disponibile: boolean, by: string) {
    const a = this.d.agents.find((x) => x.id === agentId);
    if (a) a.disponibile = disponibile;
    this.evento({ event_type: 'agent_state', message: `${agentId}: ${disponibile ? 'disponibile' : 'non disponibile'} (manuale)`, user_id: by, agent_id: agentId });
    this.cambiato();
  }

  async prendiHandoff(id: number, agentId: string | null, by: string) {
    const h = this.d.handoffs.find((x) => x.id === id && x.stato === 'aperto');
    if (!h) throw new ErroreDati('Handoff già preso.');
    h.stato = 'preso'; if (agentId) h.to_agent_id = agentId;
    this.evento({ event_type: 'handoff_taken', message: `Handoff #${id} preso${agentId ? ` da ${agentId}` : ''}`, user_id: by, task_id: h.task_id });
    this.cambiato();
  }

  async chiudiHandoff(id: number, by: string) {
    const h = this.d.handoffs.find((x) => x.id === id);
    if (h) h.stato = 'chiuso';
    this.evento({ event_type: 'handoff_closed', message: `Handoff #${id} chiuso`, user_id: by, task_id: h?.task_id });
    this.cambiato();
  }

  async logAgente(agentId: string) { return structuredClone(this.d.logs.filter((l) => l.agent_id === agentId)); }

  async memoria(f: { project_id?: number; task_id?: number; q?: string }) {
    const parole = (f.q ?? '').toLowerCase().split(/\s+/).filter(Boolean);
    return structuredClone(this.d.memory.filter((m) => !m.superseded_by && (!f.project_id || m.project_id === f.project_id) &&
      (!f.task_id || m.task_id === f.task_id) && parole.every((p) => m.content.toLowerCase().includes(p))));
  }

  async approvaMemoria(id: number) {
    const socio = this.loggato?.id;
    if (!socio || !puoVotareMemoria(socio)) throw new ErroreDati('La conferma spetta ai soci attivi.');
    const m = this.d.memory.find((x) => x.id === id && !x.superseded_by);
    if (!m || m.stato === 'archiviata') throw new ErroreDati('Proposta non disponibile.');
    if (m.stato === 'attiva') return true;
    m.voti ??= [];
    if (!m.voti.some((v) => v.socio === socio)) m.voti.push({ socio });
    if (m.voti.length < SOCI_MEMORIA.length) return false;
    m.stato = 'attiva';
    for (const v of this.d.memory) if (m.chiave && v.id < id && v.chiave === m.chiave && v.ambito === m.ambito) v.superseded_by ??= id;
    return true;
  }

  async aggiungiMemoria(m: Parameters<DataSource['aggiungiMemoria']>[0], by: string) {
    const content = controllaTesto(m.content, 'contenuto'); const source = controllaTesto(m.source, 'fonte', 300);
    if (!content || !source) throw new ErroreDati('Contenuto e fonte sono obbligatori.');
    this.d.memory.unshift({ id: this.nid(this.d.memory), kind: m.kind, content, source, project_id: m.project_id ?? null,
      task_id: m.task_id ?? null, created_by: by, created_at: new Date().toISOString(), ambito: m.ambito, ruoli: m.ruoli, chiave: m.chiave, stato: 'proposta', voti: [] });
    this.cambiato();
  }

  async *chiediCervello(_userId: string, testo: string, contesto: Record<string, unknown>): AsyncIterable<string> {
    if (!CERVELLO_FINTO) { yield 'Il cervello non è collegato.'; return; }
    if (contesto.workflow) { // piano di workflow di prova, solo demo
      yield JSON.stringify({ riassunto: '10 reel al giorno per Meta Ads (demo)', spiegazione: 'Ogni giorno un agente cerca 10 idee, un altro prepara le bozze dei reel. Niente viene pubblicato: tu controlli le bozze e decidi.',
        frequenza: 'giorno', ora: 8, giorno_sett: null, parti: [
          { titolo: 'Idee per i reel (demo)', categoria: 'idee', prompt: 'Scrivi 10 idee di reel. Fatto quando: elenco con gancio e testo.', dipende_da: [], risultato_atteso: 'idee.md' },
          { titolo: 'Bozze dei reel (demo)', categoria: 'design', prompt: 'Per ogni idea prepara script e sequenza scene. Fatto quando: 10 bozze.', dipende_da: [0], risultato_atteso: 'bozze.md' }],
        persone: [{ titolo: 'Pubblicare i reel su Meta Ads', tipo: 'pubblicazione', motivo: 'Serve il tuo account e la spesa pubblicitaria va decisa da te.' }] });
      return;
    }
    if (contesto.tipo === 'piano') { // piano di prova dichiarato, solo demo: per vedere lo smistamento in parti
      yield JSON.stringify({ parti: [
        { titolo: 'Ricerca sul cliente (demo)', categoria: 'ricerca', prompt: 'Raccogli dati pubblici sul cliente. Fatto quando: scheda con fonti.', dipende_da: [], risultato_atteso: 'scheda' },
        { titolo: 'Demo del sito (demo)', categoria: 'design', prompt: 'Crea index.html. Fatto quando: si apre senza errori.', dipende_da: [0], risultato_atteso: 'index.html' },
        { titolo: 'Revisione sicurezza (demo)', categoria: 'sicurezza', prompt: 'Controlla form e link. Fatto quando: elenco problemi.', dipende_da: [1], risultato_atteso: 'rapporto' }] });
      return;
    }
    const frasi = [`Risposta di prova del cervello, solo in demo.`, `Ho ricevuto: «${testo.slice(0, 60)}».`,
      `Il contesto aveva ${Object.keys(contesto).length} voci.`];
    const pausa = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
    yield `${STATO}Domanda inviata, aspetto che il cervello sul PC la prenda…`; await pausa(500);
    yield `${STATO}Ho preso la domanda, la passo a Claude Code…`; await pausa(600);
    yield `${STATO}Sto ragionando…`; await pausa(900);
    for (const f of frasi) { await pausa(350); yield f; }
  }
}
