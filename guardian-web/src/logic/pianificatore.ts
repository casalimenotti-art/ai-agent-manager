import { CATEGORIE, classificaParte, type Categoria } from './smistatore';

/** Una parte di un ordine: diventa un task con il suo prompt già pronto per l'agente. */
export interface Parte { titolo: string; categoria: Categoria; prompt: string; dipende_da: number[]; risultato_atteso: string }
export interface Piano { parti: Parte[]; daCervello: boolean }

const MAX_PAROLE_PROMPT = 150;

/** Prompt fisso e corto per il cervello (modello leggero): l'ordine va alla fine, così l'inizio resta in cache. */
export function promptPiano(ordine: string): string {
  return `Dividi l'ordine in 1-4 parti per agenti AI diversi (1 se banale, 3-4 se grande). Parti indipendenti quando possibile.
Ordine delle fasi: ricerca/idee/clienti → design/codice → sicurezza/revisione. Categorie ammesse: ${CATEGORIE.join(', ')}.
Per ogni parte scrivi un prompt pronto per l'agente (max ${MAX_PAROLE_PROMPT} parole): obiettivo, contesto minimo, vincoli, "Fatto quando:", rapporto finale max 5 righe. Niente ragionamenti, niente parole inutili.
Vincoli fissi per ogni prompt: nessun invio esterno, nessun dato inventato sul cliente, lavora solo nella cartella del task.
Rispondi SOLO con JSON: {"parti":[{"titolo":"...","categoria":"...","prompt":"...","dipende_da":[indici di parti precedenti],"risultato_atteso":"..."}]}
Ordine: ${ordine}`;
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
