import { describe, expect, it } from 'vitest';
import { eventiOggi, nomeEvento } from './giornata';

describe('giornata (proposta 9)', () => {
  it('posiziona solo gli eventi di oggi e traduce i tipi', () => {
    const ora = new Date(2026, 11, 4, 18, 0);
    const ev = [{ timestamp: new Date(2026, 11, 4, 12, 0).toISOString() }, { timestamp: new Date(2026, 11, 3, 23, 0).toISOString() }];
    expect(eventiOggi(ev, ora).map((e) => e.pos)).toEqual([50]);
    expect(nomeEvento('task_completed')).toBe('Lavoro finito');
    expect(nomeEvento('nuovo_tipo')).toBe('nuovo tipo');
  });
});
