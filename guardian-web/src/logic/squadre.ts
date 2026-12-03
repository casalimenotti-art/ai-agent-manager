// Squadre: ruoli di lavoro sopra i motori veri (Claude, Codex dei PC). Non sono agenti finti: dicono chi copre cosa adesso.
import type { Agent, Device, Task } from '../types';
import { AFFINITA, CATEGORIE, type Categoria, agentiPronti, classificaParte, motoreDi } from './smistatore';
import { TASK_TERMINALI } from '../types';

export const NOMI_SQUADRA: Record<Categoria, string> = {
  design: 'Siti e design', codice: 'Software', sicurezza: 'Sicurezza', revisione: 'Revisione codice', ricerca: 'Ricerca e skill',
  idee: 'Idee', clienti: 'Clienti', vendite: 'Vendite', semplice: 'Lavori leggeri',
};

export interface Squadra { categoria: Categoria; nome: string; attivi: number; inCorso: number; pronti: string[]; specialisti: string[] }

export function squadre(d: { agents: Agent[]; devices: Device[]; tasks: Task[] }, ora: number = Date.now()): Squadra[] {
  const pronti = agentiPronti(d.agents, d.devices, ora);
  const aperti = d.tasks.filter((t) => !TASK_TERMINALI.includes(t.stato)).map((t) => ({ t, c: classificaParte(`${t.titolo} ${t.descrizione ?? ''}`) }));
  return CATEGORIE.map((categoria) => {
    const spec = d.agents.filter((a) => { const m = motoreDi(a); return m && AFFINITA[m].includes(categoria); });
    const miei = aperti.filter((x) => x.c === categoria);
    return {
      categoria, nome: NOMI_SQUADRA[categoria], attivi: miei.length, inCorso: miei.filter((x) => x.t.stato === 'running').length,
      specialisti: spec.map((a) => a.nome),
      // chi può prendere un lavoro di questa squadra adesso: gli specialisti pronti, altrimenti chiunque sia pronto (come lo smistatore)
      pronti: (pronti.filter((a) => spec.includes(a)).length ? pronti.filter((a) => spec.includes(a)) : pronti).map((a) => (motoreDi(a) === 'ollama' && !/IA locale/i.test(a.nome) ? `${a.nome} (IA locale)` : a.nome)),
    };
  });
}
