import type { DataSource } from '../data/source';
import { ACTION_TYPES, type ActionType, type Agent, type Device } from '../types';
import { creaTaskDaPiano, pianoDiRiserva, validaPiano, type Parte } from './pianificatore';
import { CATEGORIE } from './smistatore';

/** Passo che solo una persona può fare (account, pagamenti, pubblicazione): diventa una richiesta "Da approvare", mai un task per un agente. */
export interface PassoPersona { titolo: string; tipo: ActionType; motivo: string }
export type Frequenza = 'una_volta' | 'giorno' | 'settimana';
export interface PianoWorkflow {
  riassunto: string; spiegazione: string; frequenza: Frequenza; ora: number; giorno_sett: number | null;
  parti: Parte[]; persone: PassoPersona[]; daCervello: boolean;
}
/** Riga della tabella workflows (migrazione 014). */
export interface Workflow {
  id: number; user_id: string; titolo: string; descrizione: string; piano: { parti: Parte[]; persone: PassoPersona[] };
  frequenza: 'giorno' | 'settimana'; ora: number; giorno_sett: number | null; attivo: boolean; ultimo_giorno: string | null; created_at: string;
}
export type NuovoWorkflow = Pick<Workflow, 'titolo' | 'descrizione' | 'piano' | 'frequenza' | 'ora'> & { giorno_sett?: number | null; ultimo_giorno?: string };

const GIORNI = ['lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato', 'domenica'];
export const VINCOLO = 'VINCOLO: prepara solo bozze e file nella cartella del task. Non pubblicare, inviare, spendere né usare account: lo fa una persona.';
const ESTERNO = /pubblic|\bpost|invi[ao]|mail|newsletter|meta|instagram|facebook|tiktok|\bads\b|annunc|campagn|spes[ae]|budget|pagament|whatsapp|social/i;
const norm = (t: string) => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

export function promptWorkflow(descrizione: string): string {
  return `Pianifica questo lavoro per Guardian (4 PC con agenti AI). Dividi in 1-4 parti AUTOMATICHE per agenti (categorie: ${CATEGORIE.join(', ')}), parti indipendenti quando possibile.
Ogni agente prepara solo BOZZE: pubblicare, inviare, spendere, usare account o password lo fa sempre una persona. Elenca quei passi in "persone" (tipo: ${ACTION_TYPES.join('|')}).
Prompt di ogni parte max 120 parole: obiettivo, vincoli, "Fatto quando:". Mai password o chiavi. "spiegazione": come funziona, 3-5 frasi semplici per chi non è tecnico.
frequenza: una_volta | giorno | settimana (se settimana: giorno_sett 1=lunedì..7=domenica); ora 0-23 se ricorrente.
Rispondi SOLO con JSON: {"riassunto":"...","spiegazione":"...","frequenza":"...","ora":9,"giorno_sett":null,"parti":[{"titolo":"...","categoria":"...","prompt":"...","dipende_da":[],"risultato_atteso":"..."}],"persone":[{"titolo":"...","tipo":"pubblicazione","motivo":"..."}]}
Lavoro: ${descrizione.slice(0, 700)}`;
}

/** Frequenza dalle parole dell'utente (serve alla riserva e quando il cervello non la indica). */
export function leggiFrequenza(testo: string): { frequenza: Frequenza; ora: number; giorno_sett: number | null } {
  const t = norm(testo);
  const ora = Math.min(23, Number(/\balle (?:ore )?(\d{1,2})\b/.exec(t)?.[1] ?? 9));
  const g = GIORNI.findIndex((x) => new RegExp(`\\b${norm(x)}\\b`).test(t));
  if (/ogni giorno|tutti i giorni|al giorno|giornalier|quotidian/.test(t)) return { frequenza: 'giorno', ora, giorno_sett: null };
  if (/ogni settimana|settimanal|a settimana|\bogni (lunedi|martedi|mercoledi|giovedi|venerdi|sabato|domenica)/.test(t)) return { frequenza: 'settimana', ora, giorno_sett: g >= 0 ? g + 1 : 1 };
  return { frequenza: 'una_volta', ora, giorno_sett: null };
}

/** Regola non negoziabile: i prompt portano il vincolo "solo bozze" e ogni passo esterno ha un passo "persona" (Da approvare). */
export function applicaSicurezza(p: PianoWorkflow, descrizione: string): PianoWorkflow {
  const parti = p.parti.map((x) => x.prompt.includes(VINCOLO) ? x : { ...x, prompt: `${x.prompt}\n${VINCOLO}` });
  const persone = [...p.persone];
  const testo = `${descrizione} ${p.parti.map((x) => `${x.titolo} ${x.prompt}`).join(" ")}`.replaceAll(VINCOLO, "");
  if (!persone.length && ESTERNO.test(testo)) {
    const tipo: ActionType = /spes|budget|ads|pagament/i.test(testo) ? 'spesa' : /mail|newsletter|invi/i.test(testo) ? 'email' : 'pubblicazione';
    persone.push({ titolo: 'Controllare le bozze e decidere se pubblicare o inviare', tipo, motivo: 'Guardian prepara solo bozze: pubblicazioni, invii e spese li decidi tu.' });
  }
  return { ...p, parti, persone };
}

export function workflowDiRiserva(descrizione: string): PianoWorkflow {
  const base = pianoDiRiserva(descrizione);
  return applicaSicurezza({ ...leggiFrequenza(descrizione), riassunto: descrizione.slice(0, 200), daCervello: false, parti: base.parti, persone: [],
    spiegazione: 'Piano semplice: il cervello di Guardian non era raggiungibile, quindi il lavoro è un solo passo per un agente.' }, descrizione);
}

/** Valida la risposta del cervello (JSON): parti come per Nuovo lavoro, in più persone/frequenza. Null se non valida. */
export function validaWorkflow(testo: string, descrizione: string): PianoWorkflow | null {
  const base = validaPiano(testo); if (!base) return null;
  let x: Record<string, unknown>;
  try { x = JSON.parse(testo.slice(testo.indexOf('{'), testo.lastIndexOf('}') + 1)); } catch { return null; }
  const str = (v: unknown, max: number) => typeof v === 'string' ? v.trim().slice(0, max) : '';
  const persone: PassoPersona[] = [];
  for (const g of Array.isArray(x.persone) ? x.persone.slice(0, 6) : []) {
    const titolo = str(g?.titolo, 160); if (!titolo) continue;
    persone.push({ titolo, tipo: ACTION_TYPES.includes(g.tipo) ? g.tipo : 'altro', motivo: str(g.motivo, 300) || 'Serve una persona.' });
  }
  const letta = leggiFrequenza(descrizione);
  const frequenza = (['una_volta', 'giorno', 'settimana'] as const).find((f) => f === x.frequenza) ?? letta.frequenza;
  const ora = Number.isInteger(x.ora) && (x.ora as number) >= 0 && (x.ora as number) <= 23 ? x.ora as number : letta.ora;
  const gs = Number.isInteger(x.giorno_sett) && (x.giorno_sett as number) >= 1 && (x.giorno_sett as number) <= 7 ? x.giorno_sett as number : letta.giorno_sett;
  return applicaSicurezza({ riassunto: str(x.riassunto, 300) || descrizione.slice(0, 200), spiegazione: str(x.spiegazione, 800), frequenza, ora,
    giorno_sett: frequenza === 'settimana' ? gs ?? 1 : null, parti: base.parti, persone, daCervello: true }, descrizione);
}

export function descriviFrequenza(f: Frequenza, ora: number, giorno: number | null): string {
  const h = `${String(ora).padStart(2, '0')}:00`;
  return f === 'giorno' ? `Ogni giorno alle ${h}` : f === 'settimana' ? `Ogni ${GIORNI[(giorno ?? 1) - 1]} alle ${h}` : 'Una volta sola, subito';
}

const giornoRoma = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Rome' });
const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

/** Avvia: salva il workflow se ricorrente (la prossima volta ci pensa il bridge), poi crea ora i task di oggi e le richieste "Da approvare". */
export async function avviaWorkflow(p: PianoWorkflow, descrizione: string, agenti: Agent[], dispositivi: Device[], source: DataSource, userId: string): Promise<string[]> {
  const oggi = giornoRoma();
  const titolo = (p.riassunto || descrizione).slice(0, 120);
  if (p.frequenza !== 'una_volta')
    await source.creaWorkflow?.({ titolo, descrizione, piano: { parti: p.parti, persone: p.persone }, frequenza: p.frequenza, ora: p.ora, giorno_sett: p.giorno_sett, ultimo_giorno: oggi });
  const righe = await creaTaskDaPiano({ daCervello: p.daCervello, parti: p.parti.map((x) => ({ ...x, titolo: `${x.titolo} · ${ddmm(oggi)}` })) }, agenti, dispositivi,
    (t) => source.creaTask(t, userId), undefined, (id, n) => source.modificaTask(id, { next_step: n }, userId));
  for (const g of p.persone) await source.richiediApprovazione({ action: `${g.titolo} · ${ddmm(oggi)}`, action_type: g.tipo, reason: `${g.motivo} Le bozze sono nei task di oggi.` }, userId);
  return righe;
}
