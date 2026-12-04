// Proposta 18: 3 domande pronte sopra la chat, scelte da cosa succede adesso.
import type { Snapshot } from '../types';

export function suggerimenti(s: Snapshot | null, pannello?: { p: string; id?: string }): string[] {
  if (!s) return [];
  const out: string[] = [];
  if (pannello?.p === 'task' && pannello.id) out.push(`Perché il task #${pannello.id} è a questo punto?`);
  if (s.tasks.some((t) => ['blocked', 'failed'].includes(t.stato))) out.push('Cosa è bloccato?');
  if (s.approvals.some((a) => a.status === 'richiesta')) out.push('/approva');
  if (s.tasks.some((t) => t.stato === 'running')) out.push('Chi sta lavorando adesso?');
  out.push('Riassunto della situazione', '/lavoro');
  return [...new Set(out)].slice(0, 3);
}
