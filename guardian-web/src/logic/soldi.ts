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

export const euro = (n: number) => n.toLocaleString('it-IT', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
