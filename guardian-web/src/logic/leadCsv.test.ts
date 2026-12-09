import { describe, expect, it } from 'vitest';
import type { Vendita } from '../types';
import { leadNuovi, leggiCsv } from './leadCsv';

const CSV = 'n,azienda,categoria,zona,telefono,email\n1,Bar Uno,bar,Cagliari,070 123456,a@b.it\n2,"Trattoria ""Due""",ristorante,Quartu,"366\n111",\n3,bar uno ,bar,Cagliari,,\n';

describe('lead dal CSV', () => {
  it('legge virgolette doppie e a capo dentro i campi', () => {
    expect(leggiCsv(CSV)[2]).toEqual(['2', 'Trattoria "Due"', 'ristorante', 'Quartu', '366\n111', '']);
  });
  it('solo azienda, categoria e zona; salta i doppioni e quelli già in pipeline', () => {
    const v = { azienda: 'Trattoria "Due"' } as Vendita;
    const r = leadNuovi(CSV, [v], 'leads.csv');
    expect(r.gia).toBe(2); // uno già in pipeline + «bar uno » ripetuto nel file
    expect(r.nuovi).toEqual([{ azienda: 'Bar Uno', prossimo_passo: 'Primo contatto · bar · Cagliari', fonte: 'leads.csv riga 1' }]);
    expect(JSON.stringify(r)).not.toMatch(/070|366|@/);
  });
  it('senza colonna azienda dice cosa manca', () => expect(() => leadNuovi('nome\nx', [])).toThrow(/azienda/));
});
