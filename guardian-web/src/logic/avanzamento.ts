// Proposte 7 e 8: a che punto è ogni lavoro (4 fasi) e perché un lavoro è fermo, in una frase umana.
import type { ActivityEvent, AgentLog, Task } from '../types';

export const FASI = ['Preso', 'Lavora', 'Revisione', 'Fatto'] as const;

/** Indice della fase (0-3), -1 se il lavoro non è ancora partito o è fallito/annullato. */
export function faseTask(t: Pick<Task, 'stato'>): number {
  switch (t.stato) {
    case 'planned': case 'ready': return 0;
    case 'running': case 'blocked': return 1;
    case 'needs_approval': case 'waiting': return 2;
    case 'completed': return 3;
    default: return -1;
  }
}

const pulisci = (s: string) => s.replace(/^Sblocca:.*$/gm, '').replace(/\s+/g, ' ').trim();

/** Perché è fermo: errore, poi prossimo passo scritto dall'agente, poi l'ultimo evento del task. */
export function motivoBlocco(t: Task, eventi: ActivityEvent[]): string | null {
  if (!['blocked', 'failed'].includes(t.stato)) return null;
  const testo = (t.error && pulisci(t.error)) || (t.next_step && pulisci(t.next_step))
    || pulisci(eventi.find((e) => e.task_id === t.id && e.severity !== 'info')?.message ?? '');
  return testo ? testo.slice(0, 160) : 'Motivo non scritto dall\'agente: apri il task per vedere il registro.';
}

/** Più lavori fermi per la stessa causa: un solo avviso ("3 lavori fermi per lo stesso motivo"). */
export function stessaCausa(tasks: Task[], eventi: ActivityEvent[]): { motivo: string; ids: number[] }[] {
  const g = new Map<string, number[]>();
  for (const t of tasks) { const m = motivoBlocco(t, eventi); if (m) g.set(m, [...(g.get(m) ?? []), t.id]); }
  return [...g.entries()].filter(([, ids]) => ids.length > 1).map(([motivo, ids]) => ({ motivo, ids }));
}

/** Ultima riga del registro dell'agente sul task (es. "Strumento: Edit · index.html"). */
export const ultimaRiga = (t: Task, logs: AgentLog[] = []) =>
  logs.filter((l) => l.task_id === t.id || (!!t.assigned_agent_id && l.agent_id === t.assigned_agent_id))
    .sort((a, b) => Date.parse(b.ts) - Date.parse(a.ts))[0];
