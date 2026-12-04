import { describe, expect, it } from 'vitest';
import { chiedePuntoSituazione } from './automazioni';
import { conteggiCasi, leggiCasoNexo, linkCalendar, serializzaCasoNexo, type CasoNexo } from './casiNexo';
import { pianetaNexo, taskDelPianeta } from './pianetiNexo';
import type { Task } from '../types';

const caso: CasoNexo = { tipo: 'Fattura aperta', fase: 'Da verificare', prova: '', valore: 25000, incassato: 0, minutiPersi: 20, appuntamento: '' };
const task = (id: number, titolo: string, descrizione?: string): Task => ({
  id, titolo, descrizione, priorita: 'media', stato: 'backlog', created_at: '', updated_at: '', depends_on: [], files_changed: [],
});

describe('Flussi NEXO', () => {
  it('richiede una prova e un importo per confermare un incasso e mantiene separato il potenziale', () => {
    expect(() => serializzaCasoNexo({ ...caso, fase: 'Pagamento verificato' })).toThrow(/riferimento/);
    expect(() => serializzaCasoNexo({ ...caso, fase: 'Pagamento verificato', prova: 'MOV-10' })).toThrow(/ricevuto/);
    const incasso = { ...caso, fase: 'Pagamento verificato', prova: 'MOV-10', incassato: 20000 } as const;
    expect(leggiCasoNexo(task(1, 'PR-01', serializzaCasoNexo(incasso)))).toEqual(incasso);
    expect(conteggiCasi([caso, incasso])).toMatchObject({ valore: 500, incassato: 200, minuti: 40, aperti: 1 });
  });

  it('precompila il calendario con istanti UTC e durata di 30 minuti', () => {
    expect(new URL(linkCalendar(7, '2026-12-10T09:00:00+01:00')).searchParams.get('dates')).toBe('20261210T080000Z/20261210T083000Z');
  });

  it('mantiene lavori storici e ricollega le parti del piano', () => {
    expect(taskDelPianeta(pianetaNexo('icaller')!, [task(1, '[iCaller] Piano'), task(2, 'Parte · #1'), task(3, 'Altro')], [])
      .map((t) => t.id)).toEqual([1, 2]);
    expect(pianetaNexo('problem-solving')?.id).toBe('recupero-incassi');
  });

  it('riconosce una richiesta parlata di stato e lascia distinti i nuovi lavori', () => {
    expect(chiedePuntoSituazione('Guardian, fammi il punto della situazione!')).toBe(true);
    expect(chiedePuntoSituazione('Fammi una dashboard con il punto della situazione')).toBe(false);
  });
});
