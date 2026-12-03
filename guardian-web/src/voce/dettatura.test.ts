import { describe, expect, it } from 'vitest';
import { passoF2 } from './dettatura';

describe('F2', () => {
  it('tenuto: registra, al rilascio lungo invia', () => {
    expect(passoF2('fermo', 'giu')).toEqual({ fase: 'tenuto', azione: 'avvia' });
    expect(passoF2('tenuto', 'su', 800)).toEqual({ fase: 'fermo', azione: 'invia' });
  });
  it('tocco breve (<300 ms): resta attiva a mano, il tocco dopo invia', () => {
    expect(passoF2('tenuto', 'su', 120)).toEqual({ fase: 'mano', azione: null });
    expect(passoF2('mano', 'giu')).toEqual({ fase: 'fermo', azione: 'invia' });
    expect(passoF2('fermo', 'su', 50)).toEqual({ fase: 'fermo', azione: null }); // rilascio del tocco che ha chiuso
  });
  it('Esc annulla da qualsiasi fase, a vuoto non fa nulla', () => {
    expect(passoF2('tenuto', 'esc').azione).toBe('annulla');
    expect(passoF2('mano', 'esc')).toEqual({ fase: 'fermo', azione: 'annulla' });
    expect(passoF2('fermo', 'esc').azione).toBeNull();
  });
});
