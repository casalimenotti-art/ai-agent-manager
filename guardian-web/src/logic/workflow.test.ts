import { describe, expect, it } from 'vitest';
import type { DataSource } from '../data/source';
import { applicaSicurezza, avviaWorkflow, descriviFrequenza, leggiFrequenza, promptWorkflow, validaWorkflow, VINCOLO, workflowDiRiserva } from './workflow';

const cervello = JSON.stringify({ riassunto: '10 reel', spiegazione: 'Un agente prepara le bozze.', frequenza: 'giorno', ora: 8, parti: [
  { titolo: 'Idee', categoria: 'idee', prompt: 'Scrivi 10 idee. Fatto quando: elenco.', dipende_da: [] },
  { titolo: 'Bozze', categoria: 'design', prompt: 'Prepara le bozze. Fatto quando: 10 bozze.', dipende_da: [0] }],
  persone: [{ titolo: 'Pubblica su Meta Ads', tipo: 'pubblicazione', motivo: 'Serve il tuo account.' }] });

describe('workflow', () => {
  it('legge la frequenza dalle parole', () => {
    expect(leggiFrequenza('ogni giorno 10 reel per Meta Ads')).toEqual({ frequenza: 'giorno', ora: 9, giorno_sett: null });
    expect(leggiFrequenza('ogni lunedì alle 7 una newsletter')).toEqual({ frequenza: 'settimana', ora: 7, giorno_sett: 1 });
    expect(leggiFrequenza('fammi un logo').frequenza).toBe('una_volta');
    expect(descriviFrequenza('settimana', 7, 1)).toBe('Ogni lunedì alle 07:00');
  });

  it('accetta il piano del cervello e aggiunge sempre il vincolo "solo bozze"', () => {
    const p = validaWorkflow(`Ecco:\n${cervello}`, 'ogni giorno 10 reel')!;
    expect(p.frequenza).toBe('giorno'); expect(p.ora).toBe(8); expect(p.persone).toHaveLength(1);
    expect(p.parti.every((x) => x.prompt.includes(VINCOLO))).toBe(true);
    expect(validaWorkflow('non json', 'x')).toBeNull();
  });

  it('un passo esterno senza persona ne riceve una (mai pubblicare da soli); tipo sconosciuto diventa "altro"', () => {
    const p = validaWorkflow(JSON.stringify({ parti: [{ titolo: 'Post', categoria: 'idee', prompt: 'Scrivi il post.', dipende_da: [] }], persone: [{ titolo: 'x', tipo: 'boh' }] }), 'pubblica su Instagram')!;
    expect(p.persone[0].tipo).toBe('altro');
    const r = workflowDiRiserva('ogni giorno 10 reel pubblicitari per Meta Ads');
    expect(r.daCervello).toBe(false); expect(r.frequenza).toBe('giorno');
    expect(r.persone.map((g) => g.tipo)).toEqual(['spesa']);
    expect(applicaSicurezza(workflowDiRiserva('ricerca interna sui concorrenti'), 'ricerca interna').persone).toEqual([]);
  });

  it('il prompt chiede solo JSON e mette il lavoro in fondo', () => {
    expect(promptWorkflow('reel')).toMatch(/SOLO con JSON/); expect(promptWorkflow('reel').endsWith('Lavoro: reel')).toBe(true);
  });

  it('avvia: salva il ricorrente, crea i task con la data e le richieste da approvare (nessun task per i passi umani)', async () => {
    const log = { wf: [] as unknown[], task: [] as { titolo: string }[], appr: [] as { action: string; task_id?: unknown }[] };
    const src = { creaWorkflow: async (w: unknown) => { log.wf.push(w); },
      creaTask: async (t: { titolo: string }) => { log.task.push(t); return { id: log.task.length }; }, modificaTask: async () => ({}),
      richiediApprovazione: async (a: { action: string }) => { log.appr.push(a); } } as unknown as DataSource;
    const p = validaWorkflow(cervello, 'ogni giorno 10 reel')!;
    await avviaWorkflow(p, 'ogni giorno 10 reel', [], [], src, 'menotti');
    expect(log.wf).toHaveLength(1); expect(log.task).toHaveLength(2);
    expect(log.task[0].titolo).toMatch(/^Idee · \d\d\/\d\d$/);
    expect(log.appr).toHaveLength(1); expect(log.appr[0].task_id).toBeUndefined();
    await avviaWorkflow({ ...p, frequenza: 'una_volta' }, 'x', [], [], src, 'menotti');
    expect(log.wf).toHaveLength(1); // una volta sola: niente workflow salvato
  });
});
