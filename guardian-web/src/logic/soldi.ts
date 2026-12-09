// Clienti e soldi dell'HUD, solo dai dati già presenti: pipeline vendite (fase «vinto» = cliente) e costi.
// «Vinto nel mese» è il valore dei contratti chiusi nel mese, non l'incassato in banca: l'etichetta lo dice.
import type { Costo, Vendita } from '../types';

export interface Soldi { clienti: number; vintoMese: number; pipeline: number; costiMese: number }

const stessoMese = (iso: string, ora: Date) => { const d = new Date(iso); return d.getFullYear() === ora.getFullYear() && d.getMonth() === ora.getMonth(); };

export function soldi(vendite: Vendita[], costi: Costo[], ora = new Date()): Soldi {
  const vinte = vendite.filter((v) => v.fase === 'vinto');
  return {
    clienti: vinte.length,
    // shortcut: usa updated_at (manca la data di chiusura): una vendita vinta ritoccata il mese dopo cambia mese; aggiungere vinta_il se serve precisione
    vintoMese: vinte.filter((v) => stessoMese(v.updated_at, ora)).reduce((s, v) => s + (v.valore_eur ?? 0), 0),
    pipeline: vendite.filter((v) => v.fase !== 'vinto' && v.fase !== 'perso').reduce((s, v) => s + (v.valore_eur ?? 0), 0),
    // costi del mese: quelli con data nel mese + i mensili già iniziati (gli annuali e le una tantum contano solo nel loro mese)
    costiMese: costi.filter((c) => stessoMese(c.data, ora) || (c.ricorrenza === 'mensile' && new Date(c.data) <= ora)).reduce((s, c) => s + c.importo_eur, 0),
  };
}

/** Vinto per mese, gli ultimi n mesi fino a quello di `ora` compreso (stessa scorciatoia su updated_at). */
export function vintoPerMese(vendite: Vendita[], ora = new Date(), n = 6): { mese: string; eur: number }[] {
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(ora.getFullYear(), ora.getMonth() - (n - 1 - i), 1);
    return { mese: d.toLocaleString('it-IT', { month: 'short' }),
      eur: vendite.filter((v) => v.fase === 'vinto' && stessoMese(v.updated_at, d)).reduce((s, v) => s + (v.valore_eur ?? 0), 0) };
  });
}

/** Mesi per arrivare all'obiettivo al ritmo degli ultimi 90 giorni (vendite vinte); null se il ritmo è zero o l'obiettivo è già preso. */
export function mesiAllObiettivo(vendite: Vendita[], obiettivo: number, ora = new Date()): number | null {
  const vinte = vendite.filter((v) => v.fase === 'vinto');
  const recenti = vinte.filter((v) => ora.getTime() - new Date(v.updated_at).getTime() <= 90 * 86_400_000).length;
  if (!recenti || vinte.length >= obiettivo) return null;
  return Math.ceil((obiettivo - vinte.length) / (recenti / 3));
}

/** Evento «vendita passata a vinto» (messaggio scritto da demo e Supabase: «Pipeline: X … → vinto»). */
export const eVinta = (e: { event_type: string; message: string }) => e.event_type === 'vendita_fase' && /→ vinto$/.test(e.message);

export const euro = (n: number) => n.toLocaleString('it-IT', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
