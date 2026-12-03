import { describe, expect, it } from 'vitest';
import type { Agent, Device, Task, User } from '../types';
import { appenaSpenti, risorse, segnale, sintesi, squadra } from './squadra';

const ORA = Date.parse('2026-12-02T12:00:00Z');
const fa = (s: number) => new Date(ORA - s * 1000).toISOString();
const pc = (id: number, user_id: string, sec: number | null): Device =>
  ({ id, user_id, nome: `PC-${user_id}`, stato: 'online', limit_reached: false, last_seen: sec === null ? null : fa(sec) });
const users = [{ id: 'menotti', nome: 'Menotti' }, { id: 'amico1', nome: 'Niko' }, { id: 'amico2', nome: 'Francesco' }] as User[];
const tasks = [{ id: 9, titolo: 'Chat a metà schermo' }] as Task[];
const agente = { id: 'amico1-codex', user_id: 'amico1', device_id: 2, nome: 'Codex', tipo: 'codex', capabilities: [], stato: 'working',
  current_task_id: 9, last_heartbeat: fa(10), disponibile: true } as Agent;

describe('squadra', () => {
  const righe = squadra({ devices: [pc(1, 'menotti', 20), pc(2, 'amico1', 30), pc(3, 'amico2', 121)], agents: [agente], tasks, users }, ORA);

  it('offline oltre i 2 minuti di silenzio, al lavoro con il task, libero altrimenti', () => {
    expect(righe.map((r) => r.stato)).toEqual(['libero', 'al_lavoro', 'offline']);
    expect(righe[1].task).toBe('#9 Chat a metà schermo');
    expect(righe[0].ultimo).toBe('20 s fa');
  });

  it('sintesi: quanti accesi e a chi va il lavoro', () => {
    expect(sintesi(righe)).toBe('2 PC accesi su 3: il lavoro va a Menotti.');
    expect(sintesi(righe.map((r) => ({ ...r, stato: 'offline' as const })))).toBe('Nessun PC acceso su 3: i lavori aspettano.');
    expect(sintesi([])).toMatch(/Nessun PC registrato/);
  });

  it('avvisa solo per i PC passati da acceso a spento', () => {
    const dopo = righe.map((r) => (r.id === 1 ? { ...r, stato: 'offline' as const } : r));
    expect(appenaSpenti(righe, dopo).map((r) => r.id)).toEqual([1]); // il 3 era già spento: nessun nuovo avviso
  });

  it('segnale senza dati', () => expect(segnale(null, ORA)).toBe('mai'));

  it('RAM e CPU leggibili, solo se ci sono', () => {
    expect(risorse({ ram_tot_mb: 12288, ram_usata_mb: 9216, cpu_pct: 61.8, ollama_mb: 3072 }))
      .toEqual({ ramPct: 75, ram: '9 / 12 GB', cpuPct: 62, ollama: 'IA locale 3 GB' });
    expect(risorse(null)).toEqual({});
    expect(risorse({ cpu_pct: 5 })).toEqual({ cpuPct: 5 });
  });

  it('mostra le quote e i token sul PC del Codex corrispondente e nasconde le misure offline', () => {
    const telemetria = { ram_tot_mb: 8192, ram_usata_mb: 4096, al: fa(15) };
    const altri = [
      { ...agente, usage: { tokens_sessione: 13_009, five_hour: { pct: 34, resets_at: ORA / 1000 + 300 } } },
      { ...agente, id: 'amico2-codex', user_id: 'amico2', device_id: 3, usage: {
        tokens_sessione: 289, seven_day: { pct: 98, resets_at: ORA / 1000 - 1 },
      } },
    ];
    const d = { devices: [{ ...pc(2, 'amico1', 18), telemetria }, { ...pc(3, 'amico2', 18), telemetria }], agents: altri, tasks, users };
    const [niko, francesco] = squadra(d, ORA);
    expect(niko.risorse.ramPct).toBe(50);
    expect(niko.codex).toMatchObject({ breve: { pct: 34, minuti: 300 }, tokens: 13_009 });
    expect(francesco.codex).toMatchObject({ lunga: undefined, tokens: 289 });
    d.devices[1].last_seen = fa(125);
    expect(squadra(d, ORA)[1]).toMatchObject({ codex: undefined, risorse: {} });
  });
});
