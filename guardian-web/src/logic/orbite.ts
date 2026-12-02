// Orbite: chi c'è (M/N/F), quali "pianeti" (strumenti) sono vivi e dove va ogni navicella (agente). Solo dati veri.
import type { ActivityEvent, Agent, AgentLog, Device, User } from '../types';
import { motoreDi, type Motore } from './smistatore';
import { AGENTI_AL_LAVORO, statoAgente, statoDispositivo } from './status';

export type Pianeta = 'web' | 'codice' | 'terminale' | 'github' | 'database' | 'whatsapp' | 'gmail' | 'calendar';
export const PIANETI: Record<Pianeta, { nome: string; colore: string }> = {
  web: { nome: 'Web', colore: '#4f8cff' }, codice: { nome: 'Codice', colore: '#22d3ee' }, terminale: { nome: 'Terminale', colore: '#a3e635' },
  github: { nome: 'GitHub', colore: '#e5e7eb' }, database: { nome: 'Database', colore: '#34d399' }, whatsapp: { nome: 'WhatsApp', colore: '#25d366' },
  gmail: { nome: 'Gmail', colore: '#f87171' }, calendar: { nome: 'Calendar', colore: '#60a5fa' },
};
export const COLORE_MOTORE: Record<Motore, string> = { 'claude-code': '#ff3b3b', codex: '#22c55e', ollama: '#a855f7' };

const VITA_PIANETA_S = 30; // senza uso da 30 s il pianeta fa il lampo e sparisce
const MAX_PIANETI = 8, MAX_NAVICELLE = 12;

/** Dal nome dello strumento (log "Strumento: X") al pianeta. Sconosciuto = nessun pianeta. */
export function pianetaDi(tool: string): Pianeta | null {
  const t = tool.toLowerCase();
  if (t.includes('whatsapp')) return 'whatsapp';
  if (t.includes('gmail')) return 'gmail';
  if (t.includes('calendar')) return 'calendar';
  if (t.includes('supabase') || t.includes('database') || t.includes('sql')) return 'database';
  if (t.includes('github') || t === 'repo_push') return 'github';
  if (/websearch|webfetch|chrome|browser|playwright|navigate/.test(t)) return 'web';
  if (/^(edit|write|multiedit|notebookedit)$/.test(t)) return 'codice';
  if (t === 'bash' || t === 'powershell') return 'terminale';
  return null;
}

export const toolDalLog = (msg: string) => (msg.startsWith('Strumento: ') ? msg.slice('Strumento: '.length).trim() : null);

export interface PianetaVivo { id: Pianeta; nome: string; colore: string; ultimo: number; inUso: boolean; morente: boolean }
export interface Navicella { agentId: string; nome: string; motore: Motore; colore: string; verso: Pianeta | null }

export function scenaOrbite(d: { agents: Agent[]; logs: AgentLog[]; events: ActivityEvent[] }, ora: number = Date.now()) {
  const ultimoUso = new Map<Pianeta, number>();
  const versoAgente = new Map<string, { p: Pianeta; t: number }>();
  const segna = (p: Pianeta | null, t: number, agentId?: string | null) => {
    if (!p || Number.isNaN(t) || ora - t > VITA_PIANETA_S * 1000 + 1500) return; // +1,5 s per il lampo di uscita
    ultimoUso.set(p, Math.max(ultimoUso.get(p) ?? 0, t));
    if (agentId && (versoAgente.get(agentId)?.t ?? 0) < t) versoAgente.set(agentId, { p, t });
  };
  for (const l of d.logs) { const tool = toolDalLog(l.message); if (tool) segna(pianetaDi(tool), Date.parse(l.ts), l.agent_id); }
  for (const e of d.events) if (e.event_type === 'repo_push') segna('github', Date.parse(e.timestamp), e.agent_id);

  const pianeti: PianetaVivo[] = [...ultimoUso.entries()].sort((a, b) => b[1] - a[1]).slice(0, MAX_PIANETI)
    .map(([id, t]) => ({ id, ...PIANETI[id], ultimo: t, inUso: ora - t < 8000, morente: ora - t > VITA_PIANETA_S * 1000 }));
  const vivi = new Set(pianeti.filter((p) => !p.morente).map((p) => p.id));

  const navicelle: Navicella[] = d.agents.filter((a) => motoreDi(a) && statoAgente(a, ora) !== 'offline').slice(0, MAX_NAVICELLE).map((a) => {
    const m = motoreDi(a)!; const v = versoAgente.get(a.id);
    const lavora = AGENTI_AL_LAVORO.includes(statoAgente(a, ora));
    return { agentId: a.id, nome: a.nome, motore: m, colore: COLORE_MOTORE[m], verso: lavora && v && vivi.has(v.p) ? v.p : null };
  });
  return { pianeti, navicelle };
}

/** Stato di ogni socio in alto a destra: 0 offline, 1 dashboard aperta, 2 PC e cervello collegati. */
export interface StatoSocio { id: string; iniziale: string; nome: string; livello: 0 | 1 | 2; testo: string }
export function presenzaSquadra(users: User[], presenti: { id: string }[], devices: Device[], agents: Agent[], ora: number = Date.now()): StatoSocio[] {
  const inDash = new Set(presenti.map((p) => p.id));
  return users.filter((u) => u.stato === 'attivo').map((u) => {
    const pcOn = devices.some((d) => d.user_id === u.id && statoDispositivo(d, ora) !== 'offline');
    const lavora = agents.filter((a) => a.user_id === u.id && AGENTI_AL_LAVORO.includes(statoAgente(a, ora))).map((a) => a.nome);
    const parti = [inDash.has(u.id) ? 'in dashboard' : 'dashboard chiusa', pcOn ? 'PC e cervello collegati' : 'PC spento',
      ...(lavora.length ? [`${lavora.join(', ')} al lavoro`] : [])];
    return { id: u.id, iniziale: u.nome.slice(0, 1).toUpperCase(), nome: u.nome, livello: pcOn ? 2 : inDash.has(u.id) ? 1 : 0, testo: `${u.nome}: ${parti.join(', ')}` };
  });
}

