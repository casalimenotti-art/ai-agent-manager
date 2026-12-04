// Comandi rapidi nella chat con "/" (proposta 5): aprono un pannello o mandano una domanda a Guardian.
export interface Comando { nome: string; descrizione: string }
export type Esito = { apri: { p: string; id?: string } } | { chiedi: string };

export const COMANDI: Comando[] = [
  { nome: '/lavoro', descrizione: 'Nuovo lavoro da dividere tra i PC' },
  { nome: '/stato', descrizione: 'Riassunto della situazione adesso' },
  { nome: '/approva', descrizione: 'Decisioni che aspettano te' },
  { nome: '/assegna', descrizione: 'Assegna un task (es. /assegna #12)' },
  { nome: '/ferma', descrizione: 'Ferma un task (es. /ferma #12)' },
  { nome: '/workflow', descrizione: 'Lavori automatici e orari' },
];

/** Comandi che iniziano come quello che si sta scrivendo ("/" li mostra tutti). */
export const comandiPer = (testo: string) => {
  const t = testo.trim().toLowerCase().split(/\s+/)[0];
  return t.startsWith('/') ? COMANDI.filter((c) => c.nome.startsWith(t)) : [];
};

/** "/ferma #12" → apre il task 12 (fermarlo resta un clic tuo); null se non è un comando. */
export function eseguiComando(testo: string): Esito | null {
  const [cmd, ...resto] = testo.trim().split(/\s+/); const id = /#?(\d+)/.exec(resto.join(' '))?.[1];
  switch (cmd?.toLowerCase()) {
    case '/lavoro': return { apri: { p: 'lavoro' } };
    case '/stato': return { chiedi: 'Riassunto della situazione' };
    case '/approva': return { apri: { p: 'approvazioni' } };
    case '/assegna': case '/ferma': return { apri: id ? { p: 'task', id } : { p: 'tasks' } };
    case '/workflow': return { apri: { p: 'workflow' } };
    default: return null;
  }
}
