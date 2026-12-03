import type { Device, FinestraUtilizzo, Usage } from '../types';
import { etaSecondi } from './status';

export function telemetriaCorrente(dati: Device['telemetria'], ora = Date.now()): Device['telemetria'] {
  if (!dati?.al) return dati;
  const secondi = etaSecondi(dati.al, ora);
  return secondi !== null && secondi >= -30 && secondi < 120 ? dati : null;
}

export function ramPercentuale(dati: Device['telemetria']): number | undefined {
  const totale = dati?.ram_tot_mb;
  const usata = dati?.ram_usata_mb;
  if (typeof totale !== 'number' || typeof usata !== 'number' || !Number.isFinite(totale) ||
      !Number.isFinite(usata) || totale <= 0 || usata < 0 || usata > totale) return;
  return (100 * usata) / totale;
}

function quotaAttiva(finestra: FinestraUtilizzo | undefined, ora: number) {
  if (!finestra || !Number.isFinite(finestra.pct) || finestra.pct < 0 || finestra.pct > 100) return undefined;
  const reset = finestra.resets_at;
  const scadenza = typeof reset === 'number' ? (reset < 1e12 ? reset * 1000 : reset)
    : typeof reset === 'string' ? Date.parse(reset) : NaN;
  return Number.isFinite(scadenza) && scadenza <= ora ? undefined : finestra.pct;
}

export function quoteCorrenti(uso: Usage | null | undefined, ora: number) {
  const al = uso?.quote_al;
  if (al !== undefined && (!Number.isFinite(al) || al * 1000 > ora + 30_000 || ora - al * 1000 >= 24 * 3600_000)) return {};
  return { breve: quotaAttiva(uso?.five_hour, ora), lunga: quotaAttiva(uso?.seven_day, ora) };
}
