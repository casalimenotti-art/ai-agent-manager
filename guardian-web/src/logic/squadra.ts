// Squadra adesso: chi è acceso, chi lavora e a chi può andare il lavoro. Solo dati veri (devices, agents, tasks).
import type { Agent, Device, Task, User } from '../types';
import { AGENTI_AL_LAVORO, etaSecondi, fa, statoAgente, statoDispositivo } from './status';
import { quoteCorrenti, ramPercentuale, telemetriaCorrente } from './telemetria';

export type StatoPc = 'al_lavoro' | 'libero' | 'limite' | 'errore' | 'offline';
export interface Risorse { ramPct?: number; ram?: string; cpuPct?: number; ollama?: string }
interface ConsumoCodex { breve?: { pct: number; minuti: number }; lunga?: { pct: number; minuti: number }; tokens?: number }
export interface RigaPc { id: number; nome: string; persona: string; ruolo?: string | null; utente: string; stato: StatoPc; task?: string; ultimo: string; risorse: Risorse; codex?: ConsumoCodex }

const gb = (mb: number) => (mb / 1024).toLocaleString('it-IT', { maximumFractionDigits: 1 });
/** RAM/CPU leggibili dalla telemetria del bridge (migrazione 013). Solo i valori presenti: niente numeri inventati. */
export function risorse(t: Device['telemetria']): Risorse {
  if (!t) return {};
  const r: Risorse = {};
  const pct = ramPercentuale(t);
  if (pct !== undefined) {
    r.ramPct = Math.round(pct);
    r.ram = `${gb(t.ram_usata_mb!)} / ${gb(t.ram_tot_mb!)} GB`;
  }
  if (t.cpu_pct !== undefined) r.cpuPct = Math.round(t.cpu_pct);
  if (t.ollama_mb) r.ollama = `IA locale ${gb(t.ollama_mb)} GB`;
  return r;
}

function consumoCodex(agenti: Agent[], ora: number): ConsumoCodex | undefined {
  if (!agenti.length) return undefined;
  const uso = [...agenti].sort((a, b) => Date.parse(b.last_heartbeat ?? '') - Date.parse(a.last_heartbeat ?? ''))[0]?.usage;
  const { breve, lunga } = quoteCorrenti(uso, ora);
  const tokens = uso?.tokens_sessione;
  return {
    breve: breve === undefined ? undefined : { pct: breve, minuti: uso?.five_hour?.window_minutes ?? 300 },
    lunga: lunga === undefined ? undefined : { pct: lunga, minuti: uso?.seven_day?.window_minutes ?? 10080 },
    tokens: typeof tokens === 'number' && Number.isSafeInteger(tokens) && tokens >= 0 ? tokens : undefined,
  };
}

export function squadra(d: { devices: Device[]; agents: Agent[]; tasks: Task[]; users: User[] }, ora: number = Date.now()): RigaPc[] {
  return d.devices.map((pc) => {
    const s = statoDispositivo(pc, ora);
    const agenti = d.agents.filter((a) => a.device_id === pc.id);
    const lavora = agenti.filter((a) => AGENTI_AL_LAVORO.includes(statoAgente(a, ora)));
    const idTask = lavora.find((a) => a.current_task_id)?.current_task_id ?? pc.current_task_id;
    const task = d.tasks.find((t) => t.id === idTask);
    const stato: StatoPc = s === 'offline' ? 'offline' : s === 'limite' ? 'limite' : s === 'errore' ? 'errore'
      : lavora.length || s === 'occupato' ? 'al_lavoro' : 'libero';
    const utente = d.users.find((u) => u.id === pc.user_id);
    return { id: pc.id, nome: pc.nome, utente: pc.user_id, persona: utente?.nome ?? pc.user_id, ruolo: utente?.ruolo, stato,
      task: stato === 'al_lavoro' && task ? `#${task.id} ${task.titolo}` : undefined, ultimo: segnale(pc.last_seen, ora),
      risorse: stato === 'offline' ? {} : risorse(telemetriaCorrente(pc.telemetria, ora)),
      codex: stato === 'offline' ? undefined : consumoCodex(agenti.filter((a) => a.tipo === 'codex' && a.user_id === pc.user_id), ora) };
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
  const disponibilita = liberi.length ? `PC liberi per ${[...new Set(liberi)].join(', ')}.` : 'Nessun PC disponibile ora.';
  return `${accesi.length} PC ${accesi.length === 1 ? 'acceso' : 'accesi'} su ${righe.length}. ${disponibilita}`;
}

/** PC che erano accesi al giro prima e ora sono offline (per l'avviso). */
export function appenaSpenti(prima: RigaPc[], ora: RigaPc[]): RigaPc[] {
  const accesi = new Set(prima.filter((r) => r.stato !== 'offline').map((r) => r.id));
  return ora.filter((r) => r.stato === 'offline' && accesi.has(r.id));
}
