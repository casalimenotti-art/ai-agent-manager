import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FintoMicrofono } from './adattatori';
import { motore, SILENZIO_FINE_MS } from './motore';

vi.mock('./adattatori', async (importOriginal) => ({
  ...await importOriginal<typeof import('./adattatori')>(),
  vocaFintaAttiva: () => true,
}));

describe('motore della conversazione', () => {
  let prossimoFrame: FrameRequestCallback | undefined;
  const setProperty = vi.fn();

  function frame() {
    const callback = prossimoFrame;
    prossimoFrame = undefined;
    callback?.(0);
  }

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(0);
    setProperty.mockClear();
    vi.stubGlobal('document', { documentElement: { style: { setProperty } } });
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      prossimoFrame = callback;
      return 1;
    });
    vi.stubGlobal('cancelAnimationFrame', () => { prossimoFrame = undefined; });
  });

  afterEach(() => {
    motore.ferma();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('pubblica il sottotitolo di inattività prima di chiudere la conversazione', async () => {
    const chiudiMicrofono = vi.spyOn(FintoMicrofono.prototype, 'chiudi');
    await motore.avvia(async () => '');

    vi.setSystemTime(SILENZIO_FINE_MS - 1);
    frame();
    expect(motore.stato.fraseGuardian).toBe('');

    vi.setSystemTime(SILENZIO_FINE_MS);
    frame();
    expect(motore.stato.fase).toBe('ascolto');
    expect(motore.stato.fraseGuardian).toBe('Chiudo: dimmi Guardian o premi F2 per riprendere');
    expect(chiudiMicrofono).not.toHaveBeenCalled();

    vi.setSystemTime(SILENZIO_FINE_MS + 2_000);
    frame();
    expect(motore.stato.fase).toBe('spento');
    expect(chiudiMicrofono).toHaveBeenCalledOnce();
  });

  it('aggiorna il volto a ogni frame e riscrive il CSS solo oltre la soglia', async () => {
    const microfono = vi.spyOn(FintoMicrofono.prototype, 'livello').mockReturnValue(0);
    await motore.avvia(async () => '');

    microfono.mockReturnValue(0.0025);
    frame();
    expect(motore.stato.livello).toBe(0.0025);
    expect(setProperty).not.toHaveBeenCalled();

    microfono.mockReturnValue(0.005);
    frame();
    expect(setProperty).toHaveBeenLastCalledWith('--livello', '0.04');
    microfono.mockReturnValue(0.007);
    frame();
    expect(motore.stato.livello).toBe(0.007);
    expect(setProperty).toHaveBeenCalledOnce();

    motore.ferma();
    expect(setProperty).toHaveBeenLastCalledWith('--livello', '0');
  });
});
