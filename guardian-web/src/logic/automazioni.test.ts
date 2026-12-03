import { describe, expect, it } from 'vitest';
import type { ActivityEvent, Agent, Snapshot, Task } from '../types';
import { daSeguire, faseGiorno, testoRiassunto } from './automazioni';
import { assegnatoAuto } from './pianificatore';

const ORA = Date.parse('2026-12-03T12:00:00Z');
const fa = (s: number) => new Date(ORA - s * 1000).toISOString();
const task = (id: number, stato: Task['stato'], extra: Partial<Task> = {}) =>
  ({ id, titolo: `T${id}`, stato, priorita: 'media', files_changed: [], depends_on: [], created_at: fa(500), updated_at: fa(60), ...extra }) as Task;
const ev = (id: number, event_type: string, severity: ActivityEvent['severity'] = 'info') => ({ id, event_type, message: 'x', timestamp: fa(30), severity }) as ActivityEvent;

describe('testoRiassunto', () => {
  it('dice conti veri, chi lavora e la prima cosa da fare', () => {
    const agents = [{ id: 'menotti-claude', user_id: 'menotti', nome: 'Claude', tipo: 'claude-code', capabilities: [], stato: 'working', last_heartbeat: fa(5), disponibile: true } as Agent];
    const s = { tasks: [task(1, 'running'), task(2, 'failed'), task(3, 'completed')], approvals: [], agents, events: [ev(1, 'task_completed')], scadenze: [] } as unknown as Snapshot;
    const t = testoRiassunto(s, ORA);
    expect(t).toContain('1 lavori aperti, 1 in esecuzione, 1 completati oggi');
    expect(t).toContain('Niente da approvare');
    expect(t).toContain('1 bloccati o falliti');
    expect(t).toContain('Al lavoro: Claude');
    expect(t).toContain('Prima cosa da fare: Analizza il task fallito #2');
  });
});

describe('faseGiorno', () => {
  it('notte 01:00–07:30, mattina fino a mezzogiorno', () => {
    const alle = (h: number, m: number) => new Date(2026, 11, 3, h, m);
    expect(faseGiorno(alle(0, 59))).toBe('giorno');
    expect(faseGiorno(alle(1, 0))).toBe('notte');
    expect(faseGiorno(alle(7, 29))).toBe('notte');
    expect(faseGiorno(alle(7, 30))).toBe('mattina');
    expect(faseGiorno(alle(12, 0))).toBe('giorno');
  });
});

describe('daSeguire', () => {
  it('solo eventi nuovi e importanti', () => {
    const eventi = [ev(1, 'task_completed'), ev(2, 'task_started'), ev(3, 'nota', 'error'), ev(4, 'task_failed')];
    expect(daSeguire(new Set([4]), eventi).map((e) => e.id)).toEqual([1, 3]);
  });
});

describe('assegnatoAuto', () => {
  it('solo i task del pianificatore con un agente', () => {
    expect(assegnatoAuto({ descrizione: 'Categoria: codice\nFai X', assigned_agent_id: 'menotti-claude' })).toBe(true);
    expect(assegnatoAuto({ descrizione: 'Categoria: codice\nFai X', assigned_agent_id: null })).toBe(false);
    expect(assegnatoAuto({ descrizione: 'Scritto a mano', assigned_agent_id: 'menotti-claude' })).toBe(false);
  });
});
