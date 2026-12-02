// Squadra adesso: chi è acceso, chi lavora e a chi può andare il lavoro. Solo dati veri (devices, agents, tasks).
import type { Agent, Device, Task, User } from '../types';
import { AGENTI_AL_LAVORO, etaSecondi, fa, statoAgente, statoDispositivo } from './status';

export type StatoPc = 'al_lavoro' | 'libero' | 'limite' | 'errore' | 'offline';
export interface Risorse { ramPct?: number; ram?: string; cpuPct?: number; ollama?: string }
export interface RigaPc { id: number; nome: string; persona: string; utente: string; stato: StatoPc; task?: string; ultimo: string; risorse: Risorse }

const gb = (mb: number) => (mb / 1024).toLocaleString('it-IT', { maximumFractionDigits: 1 });
/** RAM/CPU leggibili dalla telemetria del bridge (migrazione 013). Solo i valori presenti: niente numeri inventati. */
export function risorse(t: Device['telemetria']): Risorse {
  if (!t) return {};
  const r: Risorse = {};
  if (t.ram_tot_mb && t.ram_usata_mb !== undefined) {
    r.ramPct = Math.round((100 * t.ram_usata_mb) / t.ram_tot_mb);
    r.ram = `${gb(t.ram_usata_mb)} / ${gb(t.ram_tot_mb)} GB`;
  }
  if (t.cpu_pct !== undefined) r.cpuPct = Math.round(t.cpu_pct);
  if (t.ollama_mb) r.ollama = `IA locale ${gb(t.ollama_mb)} GB`;
  return r;
}

export function squadra(d: { devices: Device[]; agents: Agent[]; tasks: Task[]; users: User[] }, ora: number = Date.now()): RigaPc[] {
  return d.devices.map((pc) => {
    const s = statoDispositivo(pc, ora);
    const lavora = d.agents.filter((a) => a.device_id === pc.id && AGENTI_AL_LAVORO.includes(statoAgente(a, ora)));
    const idTask = lavora.find((a) => a.current_task_id)?.current_task_id ?? pc.current_task_id;
    const task = d.tasks.find((t) => t.id === idTask);
    const stato: StatoPc = s === 'offline' ? 'offline' : s === 'limite' ? 'limite' : s === 'errore' ? 'errore'
      : lavora.length || s === 'occupato' ? 'al_lavoro' : 'libero';
    return { id: pc.id, nome: pc.nome, utente: pc.user_id, persona: d.users.find((u) => u.id === pc.user_id)?.nome ?? pc.user_id, stato,
      task: stato === 'al_lavoro' && task ? `#${task.id} ${task.titolo}` : undefined, ultimo: segnale(pc.last_seen, ora),
      risorse: stato === 'offline' ? {} : risorse(pc.telemetria) };
  });
}

/** "12 s fa" sotto il minuto (serve a vedere il battito), poi come fa(). */
export function segnale(ts: string | null | undefined, ora: number = Date.now()): string {
  const s = etaSecondi(ts, ora);
  return s !== null && s >= 0 && s < 60 ? `${Math.floor(s)} s fa` : fa(ts, ora);
}

export function sintesi(righe: RigaPc[]): string {
  if (!righe.length) return 'Nessun PC registrato: avvia il bridge sui PC della squadra.';
  const accesi = righe.filter((r) => r.stato !== 'offline');
  if (!accesi.length) return `Nessun PC acceso su ${righe.length}: i lavori aspettano.`;
  const liberi = accesi.filter((r) => r.stato === 'libero').map((r) => r.persona);
  const dove = liberi.length ? `il lavoro va a ${[...new Set(liberi)].join(', ')}` : 'tutti occupati, il lavoro va in coda';
  return `${accesi.length} PC ${accesi.length === 1 ? 'acceso' : 'accesi'} su ${righe.length}: ${dove}.`;
}

/** PC che erano accesi al giro prima e ora sono offline (per l'avviso). */
export function appenaSpenti(prima: RigaPc[], ora: RigaPc[]): RigaPc[] {
  const accesi = new Set(prima.filter((r) => r.stato !== 'offline').map((r) => r.id));
  return ora.filter((r) => r.stato === 'offline' && accesi.has(r.id));
}
