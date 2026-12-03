import type { Project, Task } from '../types';

export const PIANETI_NEXO = [
  { id: 'icaller', nome: 'iCaller', descrizione: 'Telefonate, receptionist AI e appuntamenti.', colore: 'cyan',
    flusso: ['Mappa chiamate e domande frequenti', 'Prepara e prova il copione vocale', 'Controlla appuntamenti e passaggio a un operatore'],
    esempio: 'Prepara un copione per rispondere alle chiamate e fissare appuntamenti.' },
  { id: 'radar-clienti', nome: 'Radar clienti', descrizione: 'Trova nuove aziende e verifica le opportunità.', colore: 'blue',
    flusso: ['Scegli settore e zona', 'Verifica attività, sito e fonti pubbliche', 'Ordina i prospect per priorità commerciale'],
    esempio: 'Trova attività del Cagliaritano, verifica le fonti pubbliche e prepara le priorità di contatto.' },
  { id: 'recupero-clienti', nome: 'Recupero clienti', descrizione: 'Riapri trattative e riattiva clienti inattivi.', colore: 'violet',
    flusso: ['Individua richieste inevase e trattative ferme', 'Prepara follow-up e proposte di riattivazione', 'Misura risposte, appuntamenti e ritorni'],
    esempio: 'Prepara un piano di riattivazione per le richieste rimaste senza risposta, usando dati aggregati.' },
  { id: 'recupero-incassi', nome: 'Recupero incassi', descrizione: 'Individua ricavi persi e importi da verificare.', colore: 'gold',
    flusso: ['Stima le perdite da prenotazioni mancate e preventivi fermi', 'Verifica scadenze e importi aperti', 'Distingui incassi effettivi e stime'],
    esempio: 'Prepara un prospetto aggregato degli incassi da verificare e separa le stime dagli importi confermati.' },
  { id: 'problem-solving', nome: 'Problem solving', descrizione: 'Correggi i processi che fanno perdere lavoro alle aziende.', colore: 'teal',
    flusso: ['Verifica dove si perdono richieste, clienti o tempo', 'Definisci un pilota con il titolare', 'Confronta i risultati prima e dopo'],
    esempio: 'Imposta un audit delle richieste perse e proponi un pilota con una misura di partenza.' },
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
export const pianetaNexo = (id?: string) => PIANETI_NEXO.find((pianeta) => pianeta.id === id);

export function titoloTaskPianeta(pianeta: PianetaNexo, titolo: string): string {
  const prefisso = `[${pianeta.nome}] `;
  return (titolo.startsWith(prefisso) ? titolo : prefisso + titolo).slice(0, 200);
}

export function progettoPianeta(pianeta: PianetaNexo, progetti: Project[]): Project | undefined {
  return progetti.find((progetto) => progetto.nome.trim().toLocaleLowerCase('it-IT') === pianeta.nome.toLocaleLowerCase('it-IT'));
}

export function taskDelPianeta(pianeta: PianetaNexo, tasks: Task[], progetti: Project[]): Task[] {
  const progetto = progettoPianeta(pianeta, progetti);
  const prefisso = `[${pianeta.nome}] `;
  return tasks.filter((task) => task.titolo.startsWith(prefisso) ||
    (progetto && task.project_id === progetto.id && !PIANETI_NEXO.some((altro) => task.titolo.startsWith(`[${altro.nome}] `))));
}

export function nomeTaskPianeta(pianeta: PianetaNexo, titolo: string): string {
  const prefisso = `[${pianeta.nome}] `;
  return titolo.startsWith(prefisso) ? titolo.slice(prefisso.length) : titolo;
}
