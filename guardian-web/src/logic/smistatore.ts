import type { Agent, Device } from '../types';
import { statoAgente, statoDispositivo } from './status';
import { quoteCorrenti, ramPercentuale, telemetriaCorrente } from './telemetria';

/** Categoria di una parte di lavoro: decide lo specialista e la potenza del modello. */
export const CATEGORIE = ['codice', 'sicurezza', 'revisione', 'design', 'ricerca', 'idee', 'clienti', 'vendite', 'semplice'] as const;
export type Categoria = (typeof CATEGORIE)[number];
/** @deprecated nome storico: oggi è una Categoria. */
export type TipoParte = Categoria;
export type Motore = 'claude-code' | 'codex' | 'ollama';
export interface Scelta { agent_id: string; motore: Motore; modello: string; effort: string; utilizzo: number; specialista: boolean; motivo: string }

/** Specializzazioni decise dal titolare (01/12/2026): Claude codice/sicurezza/revisione/design, Codex ricerca/idee/clienti/vendite. */
export const AFFINITA: Record<Motore, Categoria[]> = {
  'claude-code': ['codice', 'sicurezza', 'revisione', 'design'],
  codex: ['ricerca', 'idee', 'clienti', 'vendite'],
  ollama: ['semplice'], // IA locale (gratis, lenta): lavori leggeri, sempre rivisti da Claude o Codex
};

const PAROLE: [Categoria, RegExp][] = [
  ['sicurezza', /\b(sicurezz|vulnerabil|cyber|password|attacc|penetration|owasp|permess)/i],
  ['revisione', /\b(revision|rivedi|controlla il codice|review|audit)/i],
  ['design', /\b(sito|landing|design|grafica|demo|animazion|3d|interfaccia|ui|ux|logo|pagina)/i],
  ['codice', /\b(codice|software|app|bug|test|api|script|database|dashboard|deploy|bridge)/i],
  ['clienti', /\b(lead|clienti|client[ei]|aziende da contattare|prospect)/i],
  ['vendite', /\b(vend|preventiv|offerta|prezz|commercial|pitch)/i],
  ['idee', /\b(idee|idea|brainstorm|proposte|strategi|nome per)/i],
  ['ricerca', /\b(cerca|ricerca|trova|analizza|confronta|studia|concorren)/i],
];

/** Classificazione a parole chiave: veloce, gratuita e prevedibile (fallback quando non c'è il piano del cervello). */
export function classificaParte(testo: string): Categoria {
  return PAROLE.find(([, re]) => re.test(testo))?.[0] ?? 'semplice';
}

// Nomi verificati il 01/12/2026: `claude --help` (alias opus/sonnet, --effort low..max) e ~/.codex/config.toml (gpt-5.6-terra).
// shortcut: i modelli Codex sol/luna non sono verificati su ogni piano; se un PC li rifiuta, usare quello del suo config.toml.
const POTENZA: Record<Categoria, 'leggero' | 'medio' | 'forte'> = {
  codice: 'forte', sicurezza: 'forte', revisione: 'forte', design: 'forte',
  ricerca: 'medio', idee: 'medio', clienti: 'medio', vendite: 'medio', semplice: 'leggero',
};
const MODELLI: Record<Motore, Record<'leggero' | 'medio' | 'forte', [string, string]>> = {
  'claude-code': { leggero: ['sonnet', 'low'], medio: ['sonnet', 'medium'], forte: ['opus', 'high'] },
  codex: { leggero: ['gpt-5.6-luna', 'low'], medio: ['gpt-5.6-terra', 'medium'], forte: ['gpt-5.6-sol', 'high'] },
  ollama: { leggero: ['IA locale', 'locale'], medio: ['IA locale', 'locale'], forte: ['IA locale', 'locale'] },
};
export const modelloPer = (motore: Motore, categoria: Categoria) => MODELLI[motore][POTENZA[categoria]];

/** Percentuale massima tra le finestre correnti. Senza misure, stima prudenziale a 50. */
export function utilizzo(a: Agent, ora = Date.now()): number {
  const { breve, lunga } = quoteCorrenti(a.usage, ora);
  const p = [breve, lunga]
    .filter((x): x is number => x !== undefined);
  return p.length ? Math.max(...p) : 50;
}

export function motoreDi(a: Agent): Motore | null {
  // 'api' = IA locale Ollama del PC (il database ammette claude-code, codex, api, manuale)
  return a.tipo === 'claude-code' ? 'claude-code' : a.tipo === 'codex' ? 'codex' : a.tipo === 'api' ? 'ollama' : null;
}

/** Agenti che possono lavorare adesso: disponibili, PC online, sotto i limiti (5 ore < 95%, settimana < 98%). */
export function agentiPronti(agenti: Agent[], dispositivi: Device[], ora = Date.now()): Agent[] {
  return agenti.filter((a) => {
    const pc = dispositivi.find((d) => d.id === a.device_id);
    const { breve, lunga } = quoteCorrenti(a.usage, ora);
    const ram = ramPercentuale(telemetriaCorrente(pc?.telemetria, ora));
    const limiti = (breve ?? 0) < 95 && (lunga ?? 0) < 98 && (ram ?? 0) < 95;
    return a.disponibile && motoreDi(a) && pc && ['online', 'occupato'].includes(statoDispositivo(pc, ora))
      && !['offline', 'error'].includes(statoAgente(a, ora)) && limiti;
  });
}

/**
 * Sceglie chi fa una parte: prima gli specialisti della categoria (il più scarico); se nessuno è pronto, il più scarico
 * degli altri. Funziona con qualsiasi numero di PC. `carico` (parti già date nello stesso ordine) sparge il lavoro.
 */
export function scegliAgente(categoria: Categoria, agenti: Agent[], dispositivi: Device[], ora = Date.now(), carico: Record<string, number> = {}): Scelta | null {
  const pronti = agentiPronti(agenti, dispositivi, ora);
  const gratuito = (a: Agent) => motoreDi(a) === 'codex' && a.usage?.plan_type === 'free';
  const regolari = pronti.filter((a) => !gratuito(a));
  const forti = regolari.filter((a) => motoreDi(a) !== 'ollama');
  // l'IA locale fa i lavori leggeri; gli altri solo se nessun motore forte è pronto
  const base = categoria === 'semplice' || !forti.length ? regolari : forti;
  const candidati = base.length || categoria !== 'semplice' ? base : pronti;
  const ramPerAgente = (a: Agent) => ramPercentuale(telemetriaCorrente(dispositivi.find((pc) => pc.id === a.device_id)?.telemetria, ora));
  // La quota pesa di più. Una RAM sconosciuta usa il valore neutro solo per ordinare.
  const peso = (a: Agent) => utilizzo(a, ora) + (ramPerAgente(a) ?? 50) * 0.25 + (carico[a.id] ?? 0) * 10;
  const ordina = (l: Agent[]) => [...l].sort((x, y) => peso(x) - peso(y));
  const specialisti = candidati.filter((a) => AFFINITA[motoreDi(a)!].includes(categoria));
  const migliore = ordina(specialisti)[0] ?? ordina(candidati)[0];
  if (!migliore) return null;
  const motore = motoreDi(migliore)!;
  const specialista = specialisti.includes(migliore);
  const [modello, effort] = modelloPer(motore, categoria);
  const pct = utilizzo(migliore, ora);
  const { breve, lunga } = quoteCorrenti(migliore.usage, ora);
  const ram = ramPerAgente(migliore);
  const motivo = motore === 'ollama' ? (categoria === 'semplice' ? "è l'IA locale gratuita per i lavori leggeri" : 'IA locale: nessun motore forte disponibile')
    : gratuito(migliore) ? 'è la riserva gratuita per lavori semplici'
    : specialista ? 'è lo specialista più scarico per ' + categoria
    : 'sostituisce gli specialisti di ' + categoria + ', nessuno disponibile';
  return { agent_id: migliore.id, motore, modello, effort, utilizzo: pct, specialista,
    motivo: [migliore.nome, motivo, breve === undefined && lunga === undefined ? 'quota non rilevata' : `quota usata ${pct}%`,
      ram === undefined ? 'RAM non rilevata' : `RAM usata ${Math.round(ram)}%`, modello + ' · effort ' + effort].join(' · ') };
}
