import type { User } from '../types';

export const RUOLO_NIKO = 'Vendite, funzionale aziendale e ricerca opportunità';

export function profiloSquadra(utente: User): User {
  if (utente.id !== 'amico1') return utente;
  return { ...utente, ruolo: RUOLO_NIKO };
}
