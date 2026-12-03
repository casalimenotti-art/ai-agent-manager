// Logica pura della stazione spaziale: nomi veri dei PC, quattro posti fissi e settore del robot.
import type { Agent, Device } from '../types';
import { statoDispositivo } from './status';
import { agentiSuDispositivo, type MacchinaScena } from './spazio';

export type Settore = 'software' | 'siti' | 'design' | 'vendite';
export const SETTORI: { id: Settore; nome: string }[] = [
  { id: 'software', nome: 'Software' }, { id: 'siti', nome: 'Siti' }, { id: 'design', nome: 'Design' }, { id: 'vendite', nome: 'Vendite e ricerca' },
];

/** Parole semplici, in ordine di priorità: il testo del lavoro vince sulle capacità del PC. */
const PAROLE: [Settore, RegExp][] = [
  ['siti', /\b(sit[oi]|landing|html|css|web)/],
  ['design', /\b(design|grafic|logo|brand|ux)|\bui\b/],
  ['vendite', /\b(vendit|client|lead|ricerc|prospect|preventiv)/],
  ['software', /\b(codic|code|bug|python|script|refactor|software)|\btest(s|are|ing)?\b/],
];

/** Settore in cui lavora il robot; null se fermo o se nulla è riconoscibile (il robot resta al centro). */
export function settoreRobot(inLavoro: boolean, testo: string, capacita: string[] = []): Settore | null {
  if (!inLavoro) return null;
  for (const fonte of [testo, capacita.join(' ')]) {
    const t = fonte.toLowerCase();
    const trovato = PAROLE.find(([, re]) => re.test(t));
    if (trovato) return trovato[0];
  }
  return null;
}

export interface PostoPC extends MacchinaScena { nomeOriginale: string | null; iniziale: string; colore: string; daCollegare: boolean }

// Titolare di ogni posto: il nome vero e un colore chiaro (contrasto AA su fondo nero).
const TITOLARI = [
  { nome: 'Niko', chiavi: ['pc-nico', 'nico', 'niko', 'amico1'], colore: '#67e8f9' },
  { nome: 'Francesco', chiavi: ['pc-francesco', 'francesco', 'amico2'], colore: '#c4b5fd' },
  { nome: 'Menotti', chiavi: ['pc-menotti', 'menotti'], colore: '#fcd34d' },
  { nome: 'Pessotto', chiavi: ['amico3', 'pessotto'], colore: '#86efac' },
] as const;

const titolareDi = (d: Device) => {
  const id = `${d.nome} ${d.user_id}`.toLowerCase();
  return TITOLARI.findIndex((t) => t.chiavi.some((c) => id.includes(c)));
};

/** Quattro posti fissi (Niko, Francesco, Menotti, Pessotto). PC sconosciuti prendono un posto libero col nome originale. */
export function postiPC(dispositivi: Device[], agenti: Agent[]): PostoPC[] {
  const posti: (Device | null)[] = [null, null, null, null];
  const altri: Device[] = [];
  for (const d of dispositivi) { const i = titolareDi(d); if (i >= 0 && !posti[i]) posti[i] = d; else altri.push(d); }
  for (const d of altri) { const i = posti.indexOf(null); if (i >= 0) posti[i] = d; }
  return posti.map((d, i) => {
    const t = TITOLARI[i];
    const nome = d && titolareDi(d) === i ? t.nome : d ? d.nome : t.nome;
    return {
      id: d?.id ?? null, nome, nomeOriginale: d?.nome ?? null, iniziale: nome.charAt(0).toUpperCase(), colore: t.colore, daCollegare: !d,
      stato: d ? statoDispositivo(d) : 'offline', agenti: d ? agentiSuDispositivo(dispositivi, agenti, d) : [],
    };
  });
}
