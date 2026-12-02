import { describe, expect, it } from 'vitest';
import type { Agent, Device, Task } from '../types';
import { squadre } from './squadre';

const ORA = Date.parse('2026-12-03T12:00:00Z');
const iso = (s: number) => new Date(ORA - s * 1000).toISOString();
const pc: Device = { id: 1, user_id: 'menotti', nome: 'PC', stato: 'online', limit_reached: false, last_seen: iso(10) };
const ag = (id: string, tipo: string): Agent => ({ id, user_id: 'menotti', device_id: 1, nome: id, tipo, capabilities: [], stato: 'idle', last_heartbeat: iso(10), disponibile: true });
const task = (id: number, titolo: string, stato: Task['stato']) => ({ id, titolo, stato }) as Task;

describe('squadre', () => {
  const s = squadre({ agents: [ag('claude', 'claude-code'), ag('codex', 'codex')], devices: [pc],
    tasks: [task(1, 'Crea il sito della pizzeria', 'running'), task(2, 'Landing per offerta', 'ready'), task(3, 'Cerca nuove skill', 'completed')] }, ORA);
  const per = (c: string) => s.find((x) => x.categoria === c)!;

  it('conta i lavori aperti per squadra, non quelli finiti', () => {
    expect(per('design')).toMatchObject({ nome: 'Siti e design', attivi: 2, inCorso: 1 });
    expect(per('ricerca').attivi).toBe(0);
  });
  it('dice chi copre la squadra: gli specialisti pronti', () => {
    expect(per('design').pronti).toEqual(['claude']);
    expect(per('ricerca').pronti).toEqual(['codex']);
  });
  it('senza specialisti pronti la copre chiunque sia pronto', () => {
    const solo = squadre({ agents: [ag('codex', 'codex')], devices: [pc], tasks: [] }, ORA);
    expect(solo.find((x) => x.categoria === 'design')!.pronti).toEqual(['codex']);
  });
});
