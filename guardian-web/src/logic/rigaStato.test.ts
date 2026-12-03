import { describe, expect, it } from 'vitest';
import type { Snapshot } from '../types';
import { rigaStato } from './rigaStato';

const ORA = Date.parse('2026-12-03T12:00:00Z');
const PC = { id: 1, nome: 'PC-Menotti', stato: 'online', last_seen: new Date(ORA - 5000).toISOString() };
const snap = (agents: object[], approvals: object[], events: object[], devices: object[] = [PC]) =>
  ({ agents, approvals, events, tasks: [], devices, users: [], projects: [], stanze: [] }) as unknown as Snapshot;
const testi = (s: Snapshot) => rigaStato(s, ORA).map((p) => p.testo);

describe('riga di stato', () => {
  it('vuoto: frasi senza numeri inventati', () => {
    expect(testi(snap([], [], []))).toEqual(['Nessun agente al lavoro', 'Niente da approvare', 'Nessun fatto oggi']);
  });
  it('nessun PC acceso: lo dice, in evidenza', () => {
    const r = rigaStato(snap([], [], [], [{ ...PC, last_seen: new Date(ORA - 3_600_000).toISOString() }]), ORA);
    expect(r[0]).toEqual({ chiave: 'agenti', testo: 'Nessun PC acceso: i lavori aspettano', attenzione: true });
  });
  it('un agente al lavoro con task, decisioni e fatti di oggi', () => {
    const a = { id: 'a', nome: 'Claude', stato: 'working', current_task_id: 12, last_heartbeat: new Date(ORA - 5000).toISOString() };
    const ap = [{ id: 1, status: 'richiesta' }, { id: 2, status: 'richiesta' }];
    const ev = [{ event_type: 'task_completed', timestamp: new Date(ORA - 1000).toISOString() }];
    const r = rigaStato(snap([a], ap, ev), ORA);
    expect(r.map((p) => p.testo)).toEqual(['Claude lavora a #12', '2 decisioni per te', '1 fatto oggi']);
    expect(r.map((p) => p.attenzione)).toEqual([false, true, false]);
  });
});
