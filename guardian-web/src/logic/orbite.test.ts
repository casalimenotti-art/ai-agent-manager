import { describe, expect, it } from 'vitest';
import type { ActivityEvent, Agent, AgentLog, Device, User } from '../types';
import { pianetaDi, presenzaSquadra, scenaOrbite, testoSuggerimento, toolDalLog } from './orbite';

const ORA = Date.parse('2026-12-03T12:00:00Z');
const fa = (s: number) => new Date(ORA - s * 1000).toISOString();
const ag = (id: string, tipo: string, stato: Agent['stato'], user_id = 'menotti'): Agent =>
  ({ id, user_id, device_id: 1, nome: id, tipo, capabilities: [], stato, last_heartbeat: fa(5), disponibile: true });
const log = (agent_id: string, tool: string, s: number) => ({ id: s, agent_id, level: 'info', source: 'hook', message: `Strumento: ${tool}`, ts: fa(s) }) as AgentLog;

describe('pianetaDi', () => {
  it('riconosce gli strumenti veri', () => {
    expect(pianetaDi('WebSearch')).toBe('web');
    expect(pianetaDi('mcp__claude-in-chrome__navigate')).toBe('web');
    expect(pianetaDi('Edit')).toBe('codice');
    expect(pianetaDi('Bash')).toBe('terminale');
    expect(pianetaDi('mcp__claude_ai_Gmail__send_message')).toBe('gmail');
    expect(pianetaDi('mcp__claude_ai_Google_Calendar__create_event')).toBe('calendar');
    expect(pianetaDi('Read')).toBe(null);
  });
});

describe('scenaOrbite', () => {
  const agents = [ag('menotti-claude', 'claude-code', 'working'), ag('menotti-codex', 'codex', 'idle'), ag('menotti-ollama', 'api', 'idle')];
  it('pianeti dai log recenti, navicella che lavora vola sul suo pianeta, colori per motore', () => {
    const s = scenaOrbite({ agents, logs: [log('menotti-claude', 'WebSearch', 3), log('menotti-codex', 'Edit', 200)],
      events: [{ id: 1, event_type: 'repo_push', message: 'push', timestamp: fa(10), severity: 'info' } as ActivityEvent] }, ORA);
    expect(s.pianeti.map((p) => p.id)).toEqual(['web', 'github']); // il log di 200 s fa è scaduto
    const claude = s.navicelle.find((n) => n.agentId === 'menotti-claude')!;
    expect(claude).toMatchObject({ verso: 'web', colore: '#ff3b3b' });
    expect(s.navicelle.find((n) => n.motore === 'ollama')!).toMatchObject({ verso: null, colore: '#a855f7' });
  });
  it('un pianeta senza uso da più di 30 s è morente (lampo)', () => {
    const s = scenaOrbite({ agents, logs: [log('menotti-claude', 'Bash', 31)], events: [] }, ORA);
    expect(s.pianeti[0]).toMatchObject({ id: 'terminale', morente: true });
  });
});

describe('presenzaSquadra', () => {
  it('3 livelli: offline, dashboard aperta, PC e cervello collegati', () => {
    const users = [{ id: 'menotti', nome: 'Menotti', stato: 'attivo' }, { id: 'amico1', nome: 'Niko', stato: 'attivo' }, { id: 'amico2', nome: 'Francesco', stato: 'attivo' }] as User[];
    const devices = [{ id: 1, user_id: 'menotti', nome: 'PC', stato: 'online', limit_reached: false, last_seen: fa(10) }] as Device[];
    const r = presenzaSquadra(users, [{ id: 'amico1' }], devices, [ag('menotti-claude', 'claude-code', 'working')], ORA);
    expect(r.map((s) => [s.iniziale, s.livello])).toEqual([['M', 2], ['N', 1], ['F', 0]]);
    expect(r[0].testo).toBe('Menotti: dashboard chiusa, PC e cervello collegati, menotti-claude al lavoro');
  });
});

describe('cosa sta guardando', () => {
  it('separa strumento e indirizzo, e la navicella porta persona, colore del PC e pagina', () => {
    expect(toolDalLog('Strumento: WebFetch · https://x.it/a')).toEqual({ tool: 'WebFetch', dettaglio: 'https://x.it/a' });
    expect(toolDalLog('Strumento: Bash')).toEqual({ tool: 'Bash', dettaglio: undefined });
    const a = ag('amico1-codex', 'codex', 'working', 'amico1');
    const s = scenaOrbite({ agents: [a], logs: [log('amico1-codex', 'WebFetch · https://x.it/a', 2)], events: [],
      users: [{ id: 'amico1', nome: 'Niko', stato: 'attivo' }] as User[] }, ORA);
    expect(s.navicelle[0]).toMatchObject({ verso: 'web', persona: 'Niko', colorePC: '#fb923c', colore: '#22c55e', dettaglio: 'https://x.it/a' });
  });
});

describe('testoSuggerimento (proposta 3)', () => {
  it('dice chi usa il pianeta e cosa fa l\'agente', () => {
    const ora = Date.parse('2026-12-04T10:00:00Z');
    const s = { pianeti: [{ id: 'web' as const, nome: 'Web', colore: '', ultimo: ora - 20_000, inUso: false, morente: false }],
      navicelle: [{ agentId: 'm', nome: 'Claude', motore: 'claude-code' as const, colore: '', verso: 'web' as const, persona: 'Menotti', colorePC: '', task: 'Revisione di #12' }] };
    expect(testoSuggerimento({ tipo: 'pianeta', id: 'web' }, s, ora)).toBe('Web · usato 20 s fa · Claude Code di Menotti');
    expect(testoSuggerimento({ tipo: 'agente', agentId: 'm' }, s, ora)).toBe('Claude Code di Menotti · lavora a «Revisione di #12» · su Web');
    expect(testoSuggerimento({ tipo: 'agente', agentId: 'x' }, s, ora)).toBeNull();
  });
});
