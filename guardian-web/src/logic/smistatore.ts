import type { Agent, Device } from '../types';
import { statoAgente, statoDispositivo } from './status';

/** Tipo di lavoro di una parte: decide la potenza del modello. */
export type TipoParte = 'semplice' | 'ricerca' | 'codice' | 'design';
export type Motore = 'claude-code' | 'codex';
export interface Scelta { agent_id: string; motore: Motore; modello: string; effort: string; utilizzo: number; motivo: string }

const PAROLE: [TipoParte, RegExp][] = [
  ['design', /\b(sito|landing|design|grafica|demo|animazion|3d|interfaccia|ui|ux|logo|pagina)/i],
  ['codice', /\b(codice|software|app|bug|test|api|script|database|dashboard|deploy|bridge)/i],
  ['ricerca', /\b(cerca|ricerca|trova|analizza|confronta|studia|lead|clienti|concorren)/i],
];

/** Classificazione a parole chiave: veloce, gratuita e prevedibile (nessun modello per decidere). */
export function classificaParte(testo: string): TipoParte {
  return PAROLE.find(([, re]) => re.test(testo))?.[0] ?? 'semplice';
}

// Nomi verificati il 01/12/2026: `claude --help` (alias opus/sonnet, --effort low..max) e ~/.codex/config.toml (gpt-5.6-terra).
// shortcut: i modelli Codex sol/luna non sono verificati su ogni piano; se un PC li rifiuta, usare quello del suo config.toml.
const MODELLI: Record<Motore, Record<TipoParte, [string, string]>> = {
  'claude-code': { semplice: ['sonnet', 'low'], ricerca: ['sonnet', 'medium'], codice: ['opus', 'high'], design: ['opus', 'high'] },
  codex: { semplice: ['gpt-5.6-luna', 'low'], ricerca: ['gpt-5.6-terra', 'medium'], codice: ['gpt-5.6-sol', 'high'], design: ['gpt-5.6-sol', 'high'] },
};

/** Percentuale più alta tra 5 ore e settimana; sconosciuta = 50 (prudente: né prima né ultima scelta). */
export function utilizzo(a: Agent): number {
  const p = [a.usage?.five_hour?.pct, a.usage?.seven_day?.pct].filter((x): x is number => typeof x === 'number');
  return p.length ? Math.max(...p) : 50;
}

export function motoreDi(a: Agent): Motore | null {
  return a.tipo === 'claude-code' ? 'claude-code' : a.tipo === 'codex' ? 'codex' : null;
}

/**
 * Sceglie chi fa una parte: solo agenti disponibili, col PC online e sotto i limiti (5 ore < 95%, settimana < 98%);
 * tra questi il più scarico. A parità di utilizzo (±5 punti) codice e design vanno a Claude Code.
 */
export function scegliAgente(tipo: TipoParte, agenti: Agent[], dispositivi: Device[], ora?: number): Scelta | null {
  const pronti = agenti.filter((a) => {
    const pc = dispositivi.find((d) => d.id === a.device_id);
    const limiti = (a.usage?.five_hour?.pct ?? 0) < 95 && (a.usage?.seven_day?.pct ?? 0) < 98;
    return a.disponibile && motoreDi(a) && pc && statoDispositivo(pc, ora) !== 'offline' && statoAgente(a, ora) !== 'offline' && limiti;
  });
  const preferito = (a: Agent) => (tipo === 'codice' || tipo === 'design') && motoreDi(a) === 'claude-code' ? -5 : 0;
  const migliore = [...pronti].sort((x, y) => (utilizzo(x) + preferito(x)) - (utilizzo(y) + preferito(y)))[0];
  if (!migliore) return null;
  const motore = motoreDi(migliore)!;
  const [modello, effort] = MODELLI[motore][tipo];
  return { agent_id: migliore.id, motore, modello, effort, utilizzo: utilizzo(migliore),
    motivo: `${migliore.nome} è il più scarico tra ${pronti.length} disponibili (${utilizzo(migliore)}%); lavoro ${tipo} → ${modello}, effort ${effort}` };
}
