// Import dei lead nella pipeline: dal CSV prende SOLO azienda, categoria e zona (telefoni, email e indirizzi restano nel file).
import type { Vendita } from '../types';

/** CSV con virgolette e a capo dentro i campi (RFC 4180). */
export function leggiCsv(testo: string): string[][] {
  const righe: string[][] = []; let riga: string[] = []; let campo = ''; let tra = false;
  for (let i = 0; i < testo.length; i++) {
    const c = testo[i];
    if (tra) {
      if (c === '"' && testo[i + 1] === '"') { campo += '"'; i++; } else if (c === '"') tra = false; else campo += c;
    } else if (c === '"') tra = true;
    else if (c === ',') { riga.push(campo); campo = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && testo[i + 1] === '\n') i++; riga.push(campo); campo = ''; if (riga.some((x) => x.trim())) righe.push(riga); riga = []; }
    else campo += c;
  }
  riga.push(campo); if (riga.some((x) => x.trim())) righe.push(riga);
  return righe;
}

export interface LeadNuovo { azienda: string; prossimo_passo: string; fonte: string }

/** Lead del CSV non ancora in pipeline (stesso nome, maiuscole e spazi ignorati). */
export function leadNuovi(testo: string, vendite: Vendita[], file = 'leads CSV'): { nuovi: LeadNuovo[]; gia: number } {
  const [testa, ...righe] = leggiCsv(testo.replace(/^﻿/, ''));
  const col = (n: string) => testa?.findIndex((h) => h.trim().toLowerCase() === n) ?? -1;
  const [iN, iAz, iCat, iZona] = ['n', 'azienda', 'categoria', 'zona'].map(col);
  if (iAz < 0) throw new Error('Nel CSV manca la colonna «azienda».');
  const norma = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');
  const presenti = new Set(vendite.map((v) => norma(v.azienda)));
  const nuovi: LeadNuovo[] = []; let gia = 0;
  righe.forEach((r, k) => {
    const azienda = (r[iAz] ?? '').trim(); if (!azienda) return;
    if (presenti.has(norma(azienda))) { gia++; return; }
    presenti.add(norma(azienda));
    nuovi.push({ azienda, prossimo_passo: ['Primo contatto', r[iCat]?.trim(), r[iZona]?.trim()].filter(Boolean).join(' · '),
      fonte: `${file} riga ${(iN >= 0 && r[iN]?.trim()) || k + 1}` });
  });
  return { nuovi, gia };
}
