import { describe, expect, it } from 'vitest';
import type { Costo, Vendita } from '../types';
import { eVinta, mesiAllObiettivo, soldi, vintoPerMese } from './soldi';

const v = (fase: Vendita['fase'], valore: number | null, quando: string): Vendita => ({ id: 1, azienda: 'x', fase, valore_eur: valore, fonte: 'f', created_by: 'm', created_at: quando, updated_at: quando });
const c = (importo: number, data: string, ricorrenza: Costo['ricorrenza']): Costo => ({ id: 1, descrizione: 'x', importo_eur: importo, data, categoria: 'software', ricorrenza, fonte: 'f', created_by: 'm', created_at: data });
const ora = new Date('2026-12-09T20:00:00');

describe('soldi', () => {
  it('clienti = vendite vinte; vinto del mese; pipeline senza vinte e perse', () => {
    const s = soldi([v('vinto', 1490, '2026-12-03T10:00:00'), v('vinto', 990, '2026-11-20T10:00:00'), v('proposta', 1790, '2026-12-01T10:00:00'), v('perso', 500, '2026-12-02T10:00:00'), v('visita', null, '2026-12-02T10:00:00')], [], ora);
    expect(s).toEqual({ clienti: 2, vintoMese: 1490, pipeline: 1790, costiMese: 0 });
  });
  it('costi: del mese + mensili già iniziati, niente annuali di altri mesi né mensili futuri', () => {
    const s = soldi([], [c(100, '2026-10-01', 'mensile'), c(25, '2026-12-05', 'una_tantum'), c(300, '2026-03-01', 'annuale'), c(50, '2027-01-01', 'mensile')], ora);
    expect(s.costiMese).toBe(125);
    // l'annuale si paga ogni anno nel suo mese, non solo il primo anno
    expect(soldi([], [c(300, '2025-12-01', 'annuale')], ora).costiMese).toBe(300);
  });
  it('vinto per mese: 6 mesi fino a quello attuale, anche a cavallo di capodanno', () => {
    const m = vintoPerMese([v('vinto', 1490, '2026-12-03T10:00:00'), v('vinto', 990, '2026-07-20T10:00:00'), v('proposta', 500, '2026-12-01T10:00:00')], new Date('2027-01-05T10:00:00'));
    expect(m.map((x) => x.eur)).toEqual([0, 0, 0, 0, 1490, 0]); // ago-gen: luglio resta fuori
    expect(m[0].mese).toBe('ago');
  });
  it('mesi per l obiettivo: ritmo degli ultimi 90 giorni, null se fermo o già raggiunto', () => {
    const vinte = [v('vinto', 1, '2026-11-20T10:00:00'), v('vinto', 1, '2026-10-01T10:00:00'), v('vinto', 1, '2026-12-01T10:00:00'), v('vinto', 1, '2026-01-01T10:00:00')];
    expect(mesiAllObiettivo(vinte, 30, ora)).toBe(26); // 3 in 90 g = 1 al mese, mancano 26
    expect(mesiAllObiettivo([v('vinto', 1, '2026-01-01T10:00:00')], 30, ora)).toBeNull();
    expect(mesiAllObiettivo(vinte, 4, ora)).toBeNull();
  });
  it('riconosce la vendita vinta dai messaggi di demo e Supabase', () => {
    expect(eVinta({ event_type: 'vendita_fase', message: 'Pipeline: Bar trattativa → vinto' })).toBe(true);
    expect(eVinta({ event_type: 'vendita_fase', message: 'Pipeline: Bar → vinto' })).toBe(true);
    expect(eVinta({ event_type: 'vendita_fase', message: 'Pipeline: Bar vinto → perso' })).toBe(false);
  });
});
