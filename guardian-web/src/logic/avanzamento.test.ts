import { describe, expect, it } from 'vitest';
import type { ActivityEvent, Task } from '../types';
import { faseTask, motivoBlocco, stessaCausa, ultimaRiga } from './avanzamento';

const t = (id: number, stato: Task['stato'], x: Partial<Task> = {}) => ({ id, titolo: 't', priorita: 'media', stato, files_changed: [], created_at: '', updated_at: '', depends_on: [], ...x }) as Task;

describe('avanzamento (proposte 7 e 8)', () => {
  it('fasi', () => {
    expect([faseTask(t(1, 'ready')), faseTask(t(1, 'running')), faseTask(t(1, 'needs_approval')), faseTask(t(1, 'completed')), faseTask(t(1, 'failed'))]).toEqual([0, 1, 2, 3, -1]);
  });
  it('motivo del blocco in una frase e stessa causa raggruppata', () => {
    const a = t(10, 'blocked', { next_step: 'Aspetta la migrazione 009\nSblocca: #11' });
    const b = t(11, 'blocked', { next_step: 'Aspetta la migrazione 009' });
    const c = t(12, 'blocked'); const ev = [{ id: 1, task_id: 12, severity: 'error', message: 'npm install bloccato', event_type: 'x', timestamp: '' }] as ActivityEvent[];
    expect(motivoBlocco(a, [])).toBe('Aspetta la migrazione 009');
    expect(motivoBlocco(c, ev)).toBe('npm install bloccato');
    expect(motivoBlocco(t(13, 'running'), [])).toBeNull();
    expect(stessaCausa([a, b, c], ev)).toEqual([{ motivo: 'Aspetta la migrazione 009', ids: [10, 11] }]);
  });
  it('ultima riga del registro', () => {
    const logs = [{ id: 1, agent_id: 'm', level: 'info', source: 's', message: 'vecchia', ts: '2026-12-04T10:00:00Z' },
      { id: 2, agent_id: 'm', level: 'info', source: 's', message: 'nuova', ts: '2026-12-04T10:01:00Z' }];
    expect(ultimaRiga(t(1, 'running', { assigned_agent_id: 'm' }), logs)?.message).toBe('nuova');
  });
});
