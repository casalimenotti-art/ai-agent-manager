import type { Project, Task } from '../types';

export const PIANETI_NEXO = [
  { id: 'icaller', nome: 'AI Caller Assistant', descrizione: 'Chiamate in arrivo e perse, prenotazioni e Google Calendar.', colore: 'cyan',
    flusso: ['Rileva chiamate e richieste di appuntamento', 'Verifica disponibilità e passa i casi delicati a una persona', 'Conferma dal calendario e misura le prenotazioni recuperate'],
    esempio: 'Prepara un copione per rispondere alle chiamate e fissare appuntamenti.' },
  { id: 'radar-clienti', nome: 'Radar clienti', descrizione: 'Trova nuove aziende e verifica le opportunità.', colore: 'blue',
    flusso: ['Scegli settore e zona', 'Verifica attività, sito e fonti pubbliche', 'Ordina i prospect per priorità commerciale'],
    esempio: 'Trova attività del Cagliaritano, verifica le fonti pubbliche e prepara le priorità di contatto.' },
  { id: 'recupero-clienti', nome: 'Recupero clienti', descrizione: 'Riapri trattative e riattiva clienti inattivi.', colore: 'violet',
    flusso: ['Individua richieste inevase e trattative ferme', 'Prepara follow-up e proposte di riattivazione', 'Misura risposte, appuntamenti e ritorni'],
    esempio: 'Prepara un piano di riattivazione per le richieste rimaste senza risposta, usando dati aggregati.' },
  { id: 'recupero-incassi', nome: 'Recupero incassi', descrizione: 'Fatture, preventivi, prenotazioni mancate e tempo perso.', colore: 'gold',
    flusso: ['Rileva la perdita e registra fonte, valore e tempo', 'Definisci il prossimo passo e fai verificare i ricontatti', 'Registra risposta, prenotazione e incasso confermati'],
    esempio: 'Prepara un prospetto aggregato degli incassi da verificare e separa le stime dagli importi confermati.' },
  { id: 'contatto-clienti', nome: 'Contatto clienti', descrizione: 'Bozze e approvazioni per email, WhatsApp e Instagram.', colore: 'teal',
    flusso: ['Scegli il canale con il responsabile', 'Prepara la bozza e richiedi la verifica', 'Registra l’esito dopo il contatto umano'],
    esempio: 'Prepara tre bozze di ricontatto e chiedimi quale canale utilizzare e quale bozza approvare.' },
  { id: 'amministrazione', nome: 'Amministrazione', descrizione: 'Burocrazia, documenti, costi e scadenze NEXO.', colore: 'silver',
    flusso: ['Raccogli ciò che serve per ogni pratica', 'Assegna il responsabile e la scadenza', 'Verifica completamento e documenti'],
    esempio: 'Prepara la checklist delle pratiche NEXO da verificare, con responsabili e scadenze.' },
  { id: 'siti-web', nome: 'Siti web', descrizione: 'Audit del sito, demo e consegne ai clienti.', colore: 'blue',
    flusso: ['Verifica presenza online e percorso di contatto', 'Crea la demo del sito', 'Controlla il flusso su telefono prima della consegna'],
    esempio: 'Prepara la struttura di una demo che renda semplice contattare o prenotare presso un’attività.' },
  { id: 'automazioni', nome: 'Automazioni', descrizione: 'Prenotazioni, promemoria e passaggi ripetitivi.', colore: 'teal',
    flusso: ['Descrivi il passaggio manuale da risolvere', 'Progetta il flusso e il passaggio a una persona', 'Prova errori e casi limite'],
    esempio: 'Progetta un flusso di conferma appuntamenti e definisci i casi da passare a una persona.' },
  { id: 'software-integrazioni', nome: 'Software e integrazioni', descrizione: 'Sviluppo su misura, CRM e collegamento tra strumenti.', colore: 'violet',
    flusso: ['Definisci requisiti e sistemi da collegare', 'Costruisci la prima versione', 'Verifica dati, accessi e casi di errore'],
    esempio: 'Definisci i requisiti per collegare un modulo contatti a un CRM e verificare i duplicati.' },
] as const;

export type PianetaNexo = (typeof PIANETI_NEXO)[number];
export const pianetaNexo = (id?: string) => PIANETI_NEXO.find((pianeta) => pianeta.id === (id === 'problem-solving' ? 'recupero-incassi' : id));

function nomiPianeta(pianeta: PianetaNexo): string[] {
  if (pianeta.id === 'icaller') return [pianeta.nome, 'iCaller'];
  if (pianeta.id === 'recupero-incassi') return [pianeta.nome, 'Problem solving'];
  return [pianeta.nome];
}

export function titoloTaskPianeta(pianeta: PianetaNexo, titolo: string): string {
  const prefisso = `[${pianeta.nome}] `;
  return (titolo.startsWith(prefisso) ? titolo : prefisso + titolo).slice(0, 200);
}

export function progettoPianeta(pianeta: PianetaNexo, progetti: Project[]): Project | undefined {
  return progetti.find((progetto) => nomiPianeta(pianeta).some((n) => progetto.nome.trim().toLocaleLowerCase('it-IT') === n.toLocaleLowerCase('it-IT')));
}

export function taskDelPianeta(pianeta: PianetaNexo, tasks: Task[], progetti: Project[]): Task[] {
  const nomi = nomiPianeta(pianeta);
  const progettiAffini = new Set(progetti.filter((p) => nomi.some((n) => p.nome.trim().toLowerCase() === n.toLowerCase())).map((p) => p.id));
  const selezionati = new Set(tasks.filter((task) => nomi.some((n) => task.titolo.startsWith(`[${n}] `)) ||
    (task.project_id != null && progettiAffini.has(task.project_id) &&
      !PIANETI_NEXO.some((altro) => nomiPianeta(altro).some((n) => task.titolo.startsWith(`[${n}] `))))).map((t) => t.id));
  return tasks.filter((t) => selezionati.has(t.id) || selezionati.has(Number(t.titolo.match(/ · #(\d+)$/)?.[1])));
}

export function nomeTaskPianeta(pianeta: PianetaNexo, titolo: string): string {
  const prefisso = nomiPianeta(pianeta).map((n) => `[${n}] `).find((p) => titolo.startsWith(p));
  return prefisso ? titolo.slice(prefisso.length) : titolo;
}
