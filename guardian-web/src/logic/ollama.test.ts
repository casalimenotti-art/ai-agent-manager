import { describe, expect, it } from 'vitest';
import type { Agent, Device } from '../types';
import { creaTaskDaPiano } from './pianificatore';
import { motoreDi, scegliAgente } from './smistatore';

const ORA = Date.parse('2026-12-03T12:00:00Z');
const iso = (s: number) => new Date(ORA - s * 1000).toISOString();
const pc: Device = { id: 1, user_id: 'menotti', nome: 'PC', stato: 'online', limit_reached: false, last_seen: iso(10) };
const ag = (id: string, tipo: string): Agent => ({ id, user_id: 'menotti', device_id: 1, nome: id, tipo, capabilities: [], stato: 'idle', last_heartbeat: iso(10), disponibile: true });
const claude = ag('menotti-claude', 'claude-code'), locale = ag('menotti-ollama', 'api');

describe('IA locale (Ollama) nello smistatore', () => {
  it("il tipo 'api' è l'IA locale", () => expect(motoreDi(locale)).toBe('ollama'));
  it('prende i lavori leggeri', () => expect(scegliAgente('semplice', [claude, locale], [pc], ORA)?.agent_id).toBe('menotti-ollama'));
  it('non prende il codice se un motore forte è pronto', () => expect(scegliAgente('codice', [claude, locale], [pc], ORA)?.agent_id).toBe('menotti-claude'));
  it('prende tutto se è l\'unico motore acceso', () => expect(scegliAgente('codice', [locale], [pc], ORA)?.motore).toBe('ollama'));
});

describe('revisione automatica dei lavori dell\'IA locale', () => {
  it('ogni lavoro di Ollama crea "Revisione di #N" per un motore forte, sbloccata alla fine', async () => {
    let id = 0; const creati: { titolo: string; assigned_agent_id?: string | null; depends_on?: number[]; stato?: string }[] = []; const sblocchi: string[] = [];
    await creaTaskDaPiano({ daCervello: false, parti: [{ titolo: 'Riassumi le email', categoria: 'semplice', prompt: 'x', dipende_da: [], risultato_atteso: '' }] },
      [claude, locale], [pc], async (t) => { creati.push(t); return { id: ++id }; }, ORA, async (n, s) => { sblocchi.push(`${n}:${s}`); });
    expect(creati.map((t) => [t.titolo, t.assigned_agent_id, t.stato])).toEqual([
      ['Riassumi le email', 'menotti-ollama', 'ready'], ['Revisione di #1', 'menotti-claude', 'planned']]);
    expect(creati[1].depends_on).toEqual([1]);
    expect(sblocchi).toEqual(['1:Sblocca: #2']);
  });
});
