// Proposta 9: la giornata di oggi su una riga 00-24 e i tipi di evento in italiano.
const NOMI: Record<string, string> = {
  task_created: 'Lavoro creato', task_started: 'Lavoro iniziato', task_completed: 'Lavoro finito', task_failed: 'Lavoro fallito',
  task_blocked: 'Lavoro fermo', task_diviso: 'Lavoro diviso', approval_requested: 'Decisione chiesta', approval_decided: 'Decisione presa',
  handoff: 'Passaggio di lavoro', handoff_created: 'Passaggio di lavoro', device_online: 'PC acceso', device_offline: 'PC spento',
  workflow_run: 'Workflow eseguito', task_recuperato: 'Lavoro ripreso',
};
export const nomeEvento = (tipo: string) => NOMI[tipo] ?? tipo.replace(/_/g, ' ');

/** Eventi di oggi (ora locale) con la posizione in % sulla riga 00-24. */
export function eventiOggi<T extends { timestamp: string }>(eventi: T[], ora = new Date()): (T & { pos: number })[] {
  const inizio = new Date(ora); inizio.setHours(0, 0, 0, 0);
  return eventi.flatMap((e) => {
    const t = Date.parse(e.timestamp) - inizio.getTime();
    return t >= 0 && t < 86_400_000 ? [{ ...e, pos: (t / 86_400_000) * 100 }] : [];
  });
}
