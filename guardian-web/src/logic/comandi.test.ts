import { describe, expect, it } from 'vitest';
import { comandiPer, eseguiComando } from './comandi';

describe('comandi con / (proposta 5)', () => {
  it('filtra mentre scrivi e esegue', () => {
    expect(comandiPer('/').length).toBe(6);
    expect(comandiPer('/a').map((c) => c.nome)).toEqual(['/approva', '/assegna']);
    expect(comandiPer('ciao')).toEqual([]);
    expect(eseguiComando('/ferma #12')).toEqual({ apri: { p: 'task', id: '12' } });
    expect(eseguiComando('/assegna')).toEqual({ apri: { p: 'tasks' } });
    expect(eseguiComando('/stato')).toEqual({ chiedi: 'Riassunto della situazione' });
    expect(eseguiComando('/boh')).toBeNull();
  });
});
