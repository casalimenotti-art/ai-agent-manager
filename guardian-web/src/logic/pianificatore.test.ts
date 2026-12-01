import { describe, expect, it } from 'vitest';
import { pianoDiRiserva, promptPiano, validaPiano } from './pianificatore';

const buono = JSON.stringify({ parti: [
  { titolo: 'Ricerca pizzeria', categoria: 'ricerca', prompt: 'Trova menu, orari e foto pubbliche. Fatto quando: elenco con fonti.', dipende_da: [], risultato_atteso: 'scheda' },
  { titolo: 'Demo del sito', categoria: 'design', prompt: 'Crea index.html moderno. Fatto quando: si apre senza errori.', dipende_da: [0], risultato_atteso: 'index.html' },
  { titolo: 'Revisione', categoria: 'sicurezza', prompt: 'Controlla form e link. Fatto quando: elenco problemi.', dipende_da: [1], risultato_atteso: 'rapporto' },
] });

describe('pianificatore', () => {
  it('accetta un piano valido anche con testo intorno', () => {
    const p = validaPiano(`Ecco il piano:\n${buono}\nfine`)!;
    expect(p.parti.map((x) => x.categoria)).toEqual(['ricerca', 'design', 'sicurezza']);
    expect(p.parti[2].dipende_da).toEqual([1]);
    expect(p.daCervello).toBe(true);
  });

  it('rifiuta piani non validi', () => {
    const conParti = (parti: unknown[]) => JSON.stringify({ parti });
    const base = { titolo: 't', categoria: 'codice', prompt: 'fai', dipende_da: [] };
    expect(validaPiano('niente json')).toBeNull();
    expect(validaPiano(conParti([]))).toBeNull();
    expect(validaPiano(conParti([base, base, base, base, base]))).toBeNull(); // più di 4
    expect(validaPiano(conParti([{ ...base, categoria: 'magia' }]))).toBeNull();
    expect(validaPiano(conParti([base, { ...base, dipende_da: [1] }]))).toBeNull(); // dipende da se stessa
    expect(validaPiano(conParti([{ ...base, prompt: 'parola '.repeat(400) }]))).toBeNull(); // prompt troppo lungo
  });

  it('riserva: un solo task con la categoria a parole chiave', () => {
    const p = pianoDiRiserva('Realizza un sito per Bar Sole');
    expect(p.parti).toHaveLength(1);
    expect([p.parti[0].categoria, p.daCervello]).toEqual(['design', false]);
  });

  it("il prompt del cervello chiede solo JSON e mette l'ordine in fondo", () => {
    const t = promptPiano('Sito per pizzeria');
    expect(t).toMatch(/SOLO con JSON/);
    expect(t.endsWith('Ordine: Sito per pizzeria')).toBe(true);
  });
});
