import type { NuovoTask } from '../data/source';
import type { Agent, Device } from '../types';
import { CATEGORIE, classificaParte, scegliAgente, type Categoria } from './smistatore';
import { statoDispositivo } from './status';
import { quoteCorrenti } from './telemetria';

/** Una parte di un ordine: diventa un task con il suo prompt già pronto per l'agente. */
export interface Parte { titolo: string; categoria: Categoria; prompt: string; dipende_da: number[]; risultato_atteso: string }
export interface Piano { parti: Parte[]; daCervello: boolean }

const MAX_PAROLE_PROMPT = 150;
/** Inizio della descrizione di un lavoro grande da far dividere al cervello di un PC (bridge_prendi_da_pianificare, migrazione 015). */
export const PIANIFICA = 'Pianifica:\n';

/** PC liberi adesso, come _agenti_liberi (016): acceso, Claude Code o Codex disponibile e senza task, quota non finita. */
export function pcLiberi(agenti: Agent[], dispositivi: Device[], ora = Date.now()): number {
  const libero = (a: Agent) => {
    const { breve, lunga } = quoteCorrenti(a.usage, ora);
    return a.disponibile && ['claude-code', 'codex'].includes(a.tipo) && !['error', 'offline'].includes(a.stato)
      && !a.current_task_id && (breve ?? 0) < 95 && (lunga ?? 0) < 98;
  };
  return Math.min(4, dispositivi.filter((d) => statoDispositivo(d, ora) !== 'offline' && agenti.some((a) => a.device_id === d.id && libero(a))).length);
}

/** Prompt fisso e corto per il cervello (modello leggero): l'ordine va alla fine, così l'inizio resta in cache. */
export function promptPiano(ordine: string): string {
  return `Dividi l'ordine in 1-4 parti per agenti AI diversi (1 se banale, 3-4 se grande). Parti indipendenti quando possibile.
Ordine delle fasi: ricerca/idee/clienti → design/codice → sicurezza/revisione. Categorie ammesse: ${CATEGORIE.join(', ')}.
Per ogni parte scrivi un prompt pronto per l'agente (max ${MAX_PAROLE_PROMPT} parole): obiettivo, contesto minimo, vincoli, "Fatto quando:", rapporto finale max 5 righe. Niente ragionamenti, niente parole inutili.
Vincoli fissi per ogni prompt: nessun invio esterno, nessun dato inventato sul cliente, lavora solo nella cartella del task.
Rispondi SOLO con JSON: {"parti":[{"titolo":"...","categoria":"...","prompt":"...","dipende_da":[indici di parti precedenti],"risultato_atteso":"..."}]}
Ordine: ${ordine.slice(0, 900)}`; // il database accetta richieste fino a 2000 caratteri
}

const parole = (t: string) => t.trim().split(/\s+/).filter(Boolean).length;

/** Valida il JSON del cervello: 1-4 parti, categorie ammesse, dipendenze solo verso parti precedenti, prompt corti. */
export function validaPiano(testo: string): Piano | null {
  const inizio = testo.indexOf('{'); const fine = testo.lastIndexOf('}');
  if (inizio < 0 || fine <= inizio) return null;
  let dati: unknown;
  try { dati = JSON.parse(testo.slice(inizio, fine + 1)); } catch { return null; }
  const grezze = (dati as { parti?: unknown })?.parti;
  if (!Array.isArray(grezze) || grezze.length < 1 || grezze.length > 4) return null;
  const parti: Parte[] = [];
  for (const [i, p] of grezze.entries()) {
    if (!p || typeof p !== "object") return null;
    const x = p as Record<string, unknown>;
    const titolo = typeof x.titolo === 'string' ? x.titolo.trim().slice(0, 200) : '';
    const prompt = typeof x.prompt === 'string' ? x.prompt.trim() : '';
    const categoria = String(x.categoria ?? '').toLowerCase() as Categoria;
    const dip = Array.isArray(x.dipende_da) ? x.dipende_da : [];
    if (!titolo || !prompt || parole(prompt) > MAX_PAROLE_PROMPT * 1.3 || !CATEGORIE.includes(categoria)) return null;
    if (!dip.every((d) => Number.isInteger(d) && (d as number) >= 0 && (d as number) < i)) return null; // solo all'indietro: niente cicli
    parti.push({ titolo, categoria, prompt, dipende_da: [...new Set(dip as number[])],
      risultato_atteso: typeof x.risultato_atteso === 'string' ? x.risultato_atteso.slice(0, 300) : '' });
  }
  return { parti, daCervello: true };
}

/** Senza cervello o con un piano non valido: un solo task come prima (mai bloccare un ordine). */
export function pianoDiRiserva(ordine: string): Piano {
  return { daCervello: false, parti: [{ titolo: ordine.slice(0, 200), categoria: classificaParte(ordine), prompt: ordine, dipende_da: [], risultato_atteso: '' }] };
}

/** Task creato e smistato da creaTaskDaPiano (le sue parti iniziano con "Categoria:"), non scelto a mano. */
export const assegnatoAuto = (t: { descrizione?: string | null; assigned_agent_id?: string | null }) =>
  !!t.assigned_agent_id && /^Categoria: \w+/.test(t.descrizione ?? '');

/** Crea un task per ogni parte: specialista più scarico, dipendenze con gli id veri, carico sparso tra agenti. */
export async function creaTaskDaPiano(piano: Piano, agenti: Agent[], dispositivi: Device[],
  crea: (t: NuovoTask) => Promise<{ id: number }>, ora?: number,
  segna: (id: number, nextStep: string) => Promise<unknown> = async () => undefined,
  progetto?: number): Promise<string[]> {
  const ids: number[] = []; const carico: Record<string, number> = {}; const righe: string[] = [];
  const figli: Record<number, number[]> = {};
  for (const [i, p] of piano.parti.entries()) {
    const s = scegliAgente(p.categoria, agenti, dispositivi, ora, carico);
    const a = s ? agenti.find((x) => x.id === s.agent_id) : undefined;
    // catena: ogni parte aspetta solo l'ultima da cui dipende (i PC non vedono i task degli altri, chi finisce sblocca il successivo)
    const genitore = p.dipende_da.length ? Math.max(...p.dipende_da) : -1;
    const dipende = genitore >= 0 && ids[genitore] !== undefined ? [ids[genitore]] : [];
    const t = await crea({ titolo: p.titolo, descrizione: `Categoria: ${p.categoria}\n${p.prompt}`, priorita: 'media',
      stato: !a ? 'backlog' : dipende.length ? 'planned' : 'ready', responsabile: a?.user_id ?? null, assigned_agent_id: a?.id ?? null,
      depends_on: dipende, project_id: progetto, expected_result: p.risultato_atteso || undefined });
    ids[i] = t.id;
    if (dipende.length) (figli[dipende[0]] ??= []).push(t.id);
    if (s && a) carico[a.id] = (carico[a.id] ?? 0) + 1;
    righe.push(`${i + 1}. #${t.id} ${p.titolo} → ${s && a ? `${a.nome} di ${a.user_id} (${s.modello}, ${s.utilizzo}%)${dipende.length ? `, dopo #${dipende.join(', #')}` : ''}` : 'nessun agente libero: in coda'}`);
    if (s?.motore === 'ollama' && p.categoria !== 'revisione') { // ogni lavoro dell'IA locale lo ricontrolla un motore forte
      const r = scegliAgente('revisione', agenti.filter((x) => x.id !== s.agent_id), dispositivi, ora, carico);
      const ra = r ? agenti.find((x) => x.id === r.agent_id) : undefined;
      const rev = await crea({ titolo: `Revisione di #${t.id}`, descrizione: `Categoria: revisione
Ricontrolla il RISULTATO.md del task #${t.id}, fatto dall'IA locale: errori, sicurezza, fatti inventati. Correggi o segnala.`,
        priorita: 'media', stato: ra ? 'planned' : 'backlog', responsabile: ra?.user_id ?? null, assigned_agent_id: ra?.id ?? null,
        depends_on: [t.id], project_id: progetto });
      (figli[t.id] ??= []).push(rev.id);
      if (ra) carico[ra.id] = (carico[ra.id] ?? 0) + 1;
      righe.push(`   ↳ #${rev.id} revisione → ${ra ? ra.nome : 'nessun agente libero: in coda'}`);
    }
  }
  for (const [padre, lista] of Object.entries(figli)) await segna(Number(padre), `Sblocca: ${lista.map((x) => `#${x}`).join(', ')}`);
  return righe;
}
