import type { Task } from '../types';

export const TIPI_CASO = {
  icaller: ['Chiamata in entrata', 'Chiamata persa', 'Prenotazione persa', 'Cambio appuntamento'],
  'recupero-incassi': ['Fattura aperta', 'Preventivo fermo', 'Appuntamento mancato', 'Tempo sprecato', 'Richiesta senza risposta'],
  'recupero-clienti': ['Richiesta senza risposta', 'Preventivo fermo', 'Appuntamento mancato', 'Cliente inattivo'],
} as const;
export type RegistroNexo = keyof typeof TIPI_CASO;
export const FASI_CASO = ['Da verificare', 'Da passare a una persona', 'Contatto effettuato', 'Risposta verificata', 'Appuntamento confermato', 'Pagamento verificato', 'Archiviato'] as const;
export type CasoNexo = {
  tipo: string;
  fase: (typeof FASI_CASO)[number];
  prova: string;
  valore: number;
  incassato: number;
  minutiPersi: number;
  appuntamento: string;
};

const PREFISSO = 'NEXO_CASO_V1\n';
const CIFRA_MAX = 100_000_000;
export const leggiCasoNexo = (task: Task): CasoNexo | undefined => {
  if (!task.descrizione?.startsWith(PREFISSO)) return;
  try {
    const c: CasoNexo = JSON.parse(task.descrizione.slice(PREFISSO.length));
    if (typeof c.tipo !== 'string' || typeof c.prova !== 'string' || typeof c.appuntamento !== 'string' || !FASI_CASO.includes(c.fase)) return;
    if (![c.valore, c.incassato, c.minutiPersi].every((v) => Number.isSafeInteger(v) && v >= 0 && v <= CIFRA_MAX)) return;
    return c;
  } catch {
    return undefined;
  }
};

export function serializzaCasoNexo(c: CasoNexo): string {
  if (![c.valore, c.incassato, c.minutiPersi].every((v) => Number.isSafeInteger(v) && v >= 0 && v <= CIFRA_MAX)) {
    throw new Error('Controlla importi e minuti.');
  }
  if (c.fase !== 'Da verificare' && c.fase !== 'Da passare a una persona' && !c.prova.trim()) {
    throw new Error('Indica un riferimento verificabile prima di salvare l’esito.');
  }
  if (c.fase === 'Pagamento verificato' && c.incassato <= 0) throw new Error('Indica l’importo effettivamente ricevuto.');
  if (c.fase === 'Appuntamento confermato' && !Number.isFinite(Date.parse(c.appuntamento))) {
    throw new Error('Indica la data e l’ora confermate.');
  }
  return PREFISSO + JSON.stringify({ ...c, prova: c.prova.trim() });
}

export function conteggiCasi(casi: CasoNexo[]) {
  return {
    aperti: casi.filter((c) => ['Da verificare', 'Da passare a una persona', 'Contatto effettuato'].includes(c.fase)).length,
    risposte: casi.filter((c) => ['Risposta verificata', 'Appuntamento confermato', 'Pagamento verificato'].includes(c.fase)).length,
    prenotazioni: casi.filter((c) => c.fase === 'Appuntamento confermato').length,
    valore: casi.reduce((tot, c) => tot + c.valore, 0) / 100,
    incassato: casi.reduce((tot, c) => tot + (c.fase === 'Pagamento verificato' ? c.incassato : 0), 0) / 100,
    minuti: casi.reduce((tot, c) => tot + c.minutiPersi, 0),
  };
}

export function linkCalendar(id: number, iso: string): string {
  const inizio = new Date(iso);
  const fine = new Date(inizio.getTime() + 30 * 60_000);
  const data = (d: Date) => d.toISOString().replace(/[-:]|\.\d{3}/g, '');
  const q = new URLSearchParams({ action: 'TEMPLATE', text: `Appuntamento Guardian #${id}`, dates: `${data(inizio)}/${data(fine)}`, ctz: 'Europe/Rome' });
  return `https://calendar.google.com/calendar/render?${q}`;
}
