import { describe, expect, it } from 'vitest';
import type { Agent, Device } from '../types';
import { classificaParte, scegliAgente, utilizzo } from './smistatore';

const ORA = Date.parse('2026-12-01T10:00:00Z');
const fa = (s: number) => new Date(ORA - s * 1000).toISOString();
const pc = (id: number, online = true): Device => ({ id, user_id: 'x', nome: `PC${id}`, stato: 'online', limit_reached: false, last_seen: fa(online ? 10 : 3600) });
const ag = (id: string, tipo: string, device_id: number, cinque?: number, sett?: number, extra: Partial<Agent> = {}): Agent => ({
  id, user_id: 'x', device_id, nome: id, tipo, capabilities: [], stato: 'idle', last_heartbeat: fa(10), disponibile: true,
  usage: cinque === undefined ? null : { five_hour: { pct: cinque }, seven_day: { pct: sett ?? 0 } }, ...extra });

describe('smistatore', () => {
  it('classifica i lavori a parole chiave', () => {
    expect(classificaParte('Realizzami un sito per un ristorante')).toBe('design');
    expect(classificaParte('sistema il bug del bridge')).toBe('codice');
    expect(classificaParte('cerca 20 clienti a Roma')).toBe('ricerca');
    expect(classificaParte('rinomina il file')).toBe('semplice');
  });

  it('sceglie il più scarico tra i PC online e sotto i limiti', () => {
    const dev = [pc(1), pc(2), pc(3, false)];
    const agenti = [ag('claude', 'claude-code', 1, 60, 70), ag('codex1', 'codex', 2, 10, 20), ag('codex2', 'codex', 3, 0, 0)];
    const s = scegliAgente('ricerca', agenti, dev, ORA)!;
    expect(s.agent_id).toBe('codex1'); // codex2 ha il PC spento
    expect(s.modello).toBe('gpt-5.6-terra');
  });

  it('esclude chi è oltre i limiti e preferisce Claude per il design a parità', () => {
    const dev = [pc(1), pc(2)];
    expect(scegliAgente('design', [ag('claude', 'claude-code', 1, 96, 10), ag('codex1', 'codex', 2, 50, 50)], dev, ORA)!.agent_id).toBe('codex1');
    const s = scegliAgente('design', [ag('claude', 'claude-code', 1, 30, 30), ag('codex1', 'codex', 2, 27, 27)], dev, ORA)!;
    expect(s.agent_id).toBe('claude');
    expect([s.modello, s.effort]).toEqual(['opus', 'high']);
  });

  it('nessuno disponibile → null; utilizzo sconosciuto = 50', () => {
    expect(scegliAgente('codice', [ag('c', 'claude-code', 1, 10, 10, { disponibile: false })], [pc(1)], ORA)).toBeNull();
    expect(scegliAgente('codice', [ag('c', 'codex', 1, 100, 100)], [pc(1)], ORA)).toBeNull();
    expect(utilizzo(ag('c', 'codex', 1))).toBe(50);
  });
});
