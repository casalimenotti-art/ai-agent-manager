import { describe, expect, it } from 'vitest';
import type { Agent, Device } from '../types';
import { classificaParte, scegliAgente, utilizzo } from './smistatore';
import { pcLiberi } from './pianificatore';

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
    expect(classificaParte('controlla la sicurezza delle password')).toBe('sicurezza');
    expect(classificaParte('trova 20 lead a Roma')).toBe('clienti');
    expect(classificaParte('prepara un preventivo')).toBe('vendite');
    expect(classificaParte('rinomina il file')).toBe('semplice');
  });

  it('il codice va allo specialista Claude anche se Codex è più scarico', () => {
    const dev = [pc(1), pc(2)];
    const s = scegliAgente('codice', [ag('claude', 'claude-code', 1, 60, 70), ag('codex1', 'codex', 2, 10, 20)], dev, ORA)!;
    expect([s.agent_id, s.specialista, s.modello]).toEqual(['claude', true, 'opus']);
  });

  it('la ricerca clienti va al Codex specialista più scarico tra 4 PC', () => {
    const dev = [pc(1), pc(2), pc(3), pc(4, false)];
    const agenti = [ag('claude', 'claude-code', 1, 0, 0), ag('codex1', 'codex', 2, 40, 40), ag('codex2', 'codex', 3, 20, 20), ag('codex3', 'codex', 4, 0, 0)];
    const s = scegliAgente('clienti', agenti, dev, ORA)!;
    expect(s.agent_id).toBe('codex2'); // codex3 ha il PC spento, claude non è specialista
    expect(s.modello).toBe('gpt-5.6-terra');
  });

  it('senza specialisti disponibili usa il più scarico degli altri e lo dice', () => {
    const s = scegliAgente('sicurezza', [ag('claude', 'claude-code', 1, 96, 10), ag('codex1', 'codex', 2, 50, 50)], [pc(1), pc(2)], ORA)!;
    expect([s.agent_id, s.specialista]).toEqual(['codex1', false]);
    expect(s.motivo).toMatch(/nessuno disponibile/);
  });

  it('il carico dello stesso ordine sparge le parti tra specialisti', () => {
    const agenti = [ag('codex1', 'codex', 1, 20, 20), ag('codex2', 'codex', 2, 25, 25)];
    expect(scegliAgente('ricerca', agenti, [pc(1), pc(2)], ORA, { codex1: 1 })!.agent_id).toBe('codex2');
  });

  it('preferisce RAM più libera a quote simili e scarta un PC saturo solo con una misura corrente', () => {
    const agenti = [ag('niko', 'codex', 1, 21, 21), ag('francesco', 'codex', 2, 20, 20)];
    const ram = (id: number, usata: number, sec: number) => ({
      ...pc(id), telemetria: { ram_tot_mb: 1000, ram_usata_mb: usata, al: fa(sec) },
    });
    expect(scegliAgente('ricerca', agenti, [ram(1, 400, 10), ram(2, 800, 10)], ORA)?.agent_id).toBe('niko');
    expect(scegliAgente('ricerca', agenti, [ram(1, 960, 10), ram(2, 800, 10)], ORA)?.agent_id).toBe('francesco');
    expect(scegliAgente('ricerca', agenti, [ram(1, 960, 150), ram(2, 800, 10)], ORA)?.agent_id).toBe('niko');
  });

  it('riserva Codex gratuito ai compiti semplici se gli altri sono indisponibili', () => {
    const free = ag('free', 'codex', 1, undefined, undefined, { usage: { plan_type: 'free', seven_day: { pct: 12, window_minutes: 43200 } } });
    const plus = ag('plus', 'codex', 2, 60, 30);
    expect(scegliAgente('semplice', [free, plus], [pc(1), pc(2)], ORA)?.agent_id).toBe('plus');
    expect(scegliAgente('semplice', [free], [pc(1)], ORA)?.agent_id).toBe('free');
    expect(scegliAgente('ricerca', [free], [pc(1)], ORA)).toBeNull();
  });

  it('ignora quote scadute e PC in errore o al limite', () => {
    const a = ag('a', 'codex', 1, undefined, undefined, { usage: { five_hour: { pct: 100, resets_at: ORA / 1000 - 1 }, seven_day: { pct: 19 } } });
    const b = ag('b', 'codex', 2, 0, 0);
    const c = ag('c', 'codex', 3, 5, 5);
    expect(scegliAgente('ricerca', [a, b, c], [pc(1), { ...pc(2), error: 'errore' }, { ...pc(3), limit_reached: true }], ORA)?.utilizzo).toBe(19);
  });

  it('nessuno disponibile → null; utilizzo sconosciuto = 50', () => {
    expect(scegliAgente('codice', [ag('c', 'claude-code', 1, 10, 10, { disponibile: false })], [pc(1)], ORA)).toBeNull();
    expect(scegliAgente('codice', [ag('c', 'codex', 1, 100, 100)], [pc(1)], ORA)).toBeNull();
    expect(utilizzo(ag('c', 'codex', 1))).toBe(50);
  });
});

describe('PC liberi (016)', () => {
  it('4 PC accesi, 2 occupati: il lavoro si divide in 2', () => {
    const dev = [pc(1), pc(2), pc(3), pc(4), pc(5, false)];
    const agenti = [ag('c1', 'claude-code', 1, 10), ag('x2', 'codex', 2, 10), ag('c3', 'claude-code', 3, 10, 0, { current_task_id: 7 }),
      ag('x4', 'codex', 4, 96), ag('x5', 'codex', 5, 0)];
    expect(pcLiberi(agenti, dev, ORA)).toBe(2); // 3 ha un task, 4 è al limite, 5 è spento
  });
});
