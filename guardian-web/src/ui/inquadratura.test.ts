import { describe, expect, it } from 'vitest';
import { raggioEntrataPx, scalaPerRaggioPx } from './inquadratura';

const TAN = Math.tan((21 * Math.PI) / 180);
const pxDi = (r: number, d: number, h: number) => ((h / 2) * Math.tan(Math.asin(r / d))) / TAN;

describe('inquadratura', () => {
  it('entrata a 1512×860: raggio medio di circa 676 px di diametro (bordo esterno misurato: 704)', () => {
    expect(raggioEntrataPx(1512, 860) * 2).toBeGreaterThan(660);
    expect(raggioEntrataPx(1512, 860) * 2).toBeLessThan(700);
  });
  it('la scala del Centro ridà lo stesso raggio in px, anche in verticale', () => {
    for (const [w, h] of [[1512, 860], [1100, 760], [390, 844]]) {
      const px = raggioEntrataPx(w, h);
      const s = scalaPerRaggioPx(px, h, 0.905, 7.2);
      expect(pxDi(0.905 * s, 7.2, h)).toBeCloseTo(px, 3);
    }
  });
});
