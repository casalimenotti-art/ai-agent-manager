import { describe, expect, it } from 'vitest';
import { eventiImportanti } from './rumore';

const ev = (event_type: string, message: string, sec: number) => ({ event_type, message, timestamp: new Date(Date.UTC(2026, 11, 3, 12, 0, sec)).toISOString() });

describe('eventiImportanti', () => {
  it('toglie i cambi di stato automatici degli agenti e tiene i lavori', () => {
    const r = eventiImportanti([ev('agent_state', 'Codex: working', 50), ev('task_started', 'Parte #9', 40), ev('agent_connected', 'x', 30)]);
    expect(r.map((e) => e.event_type)).toEqual(['task_started']);
  });
  it('un messaggio ripetuto entro 60 s conta una volta, dopo torna', () => {
    const r = eventiImportanti([ev('error', 'Rete giù', 59), ev('error', 'Rete giù', 30), ev('error', 'Rete giù', 0)]);
    expect(r).toHaveLength(1);
    const lontani = eventiImportanti([ev('error', 'Rete giù', 0), { ...ev('error', 'Rete giù', 0), timestamp: '2026-12-03T11:58:00.000Z' }]);
    expect(lontani).toHaveLength(2);
  });
});
