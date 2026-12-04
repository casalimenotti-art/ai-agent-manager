import { describe, expect, it } from 'vitest';
import type { Snapshot } from '../types';
import { suggerimenti } from './suggerimenti';

describe('suggerimenti (proposta 18)', () => {
  it('parte da quello che succede e si ferma a 3', () => {
    const s = { tasks: [{ id: 1, stato: 'blocked' }, { id: 2, stato: 'running' }], approvals: [{ status: 'richiesta' }] } as unknown as Snapshot;
    expect(suggerimenti(s, { p: 'task', id: '7' })).toEqual(['Perché il task #7 è a questo punto?', 'Cosa è bloccato?', '/approva']);
    expect(suggerimenti({ tasks: [], approvals: [] } as unknown as Snapshot)).toEqual(['Riassunto della situazione', '/lavoro']);
  });
});
