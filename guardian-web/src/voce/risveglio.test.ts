import { describe, expect, it } from 'vitest';
import { contieneParola } from './risveglio';

describe('parola di risveglio', () => {
  it('riconosce Guardian anche scritto male dal riconoscitore', () => {
    for (const t of ['Guardian', 'ehi guardian ci sei', 'Guardiàn', 'gardian', 'guardia n apri']) expect(contieneParola(t)).toBe(true);
  });
  it('non scatta su parole simili', () => {
    for (const t of ['guardia', 'la guardiania', 'guarda qui', '']) expect(contieneParola(t)).toBe(false);
  });
});
