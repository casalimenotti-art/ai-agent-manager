import { describe, expect, it } from 'vitest';
import { creaTaskDaPiano, pianoDiRiserva, promptPiano, validaPiano } from './pianificatore';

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

describe('creaTaskDaPiano', () => {
  const ORA = Date.parse('2026-12-01T10:00:00Z');
  const fa = (s: number) => new Date(ORA - s * 1000).toISOString();
  const pc = (id: number) => ({ id, user_id: 'x', nome: `PC${id}`, stato: 'online', limit_reached: false, last_seen: fa(10) });
  const ag = (id: string, tipo: string, device_id: number, user_id: string, pct: number) => ({ id, user_id, device_id, nome: id, tipo, capabilities: [],
    stato: 'idle' as const, last_heartbeat: fa(10), disponibile: true, usage: { five_hour: { pct }, seven_day: { pct } } });

  it('assegna per specializzazione, collega le dipendenze e mette in attesa le parti successive', async () => {
    const piano = validaPiano(buono)!;
    const creati: Record<string, unknown>[] = []; const segnati: [number, string][] = [];
    const righe = await creaTaskDaPiano(piano, [ag('menotti-claude', 'claude-code', 1, 'menotti', 30), ag('amico1-codex', 'codex', 2, 'amico1', 10)],
      [pc(1), pc(2)], async (t) => { creati.push(t as never); return { id: 100 + creati.length }; }, ORA,
      async (id, n) => { segnati.push([id, n]); });
    expect(creati.map((t) => [t.assigned_agent_id, t.stato, t.depends_on])).toEqual([
      ['amico1-codex', 'ready', []], ['menotti-claude', 'planned', [101]], ['menotti-claude', 'planned', [102]]]);
    expect(creati[0].responsabile).toBe('amico1');
    expect(segnati).toEqual([[101, 'Sblocca: #102'], [102, 'Sblocca: #103']]); // chi finisce sblocca il successivo
    expect(String(creati[1].descrizione).startsWith('Categoria: design\n')).toBe(true);
    expect(righe[1]).toMatch(/#102 Demo del sito → menotti-claude di menotti \(opus, 30%\), dopo #101/);
  });

  it('senza agenti le parti restano in coda', async () => {
    const creati: Record<string, unknown>[] = [];
    const righe = await creaTaskDaPiano(pianoDiRiserva('fai una cosa'), [], [], async (t) => { creati.push(t as never); return { id: 1 }; }, ORA);
    expect(creati[0].stato).toBe('backlog');
    expect(righe[0]).toMatch(/in coda/);
  });
});
