// Riga di stato del Centro: gli stessi conti dei vecchi 4 riquadri (agentiAlLavoro, report().approvazioni, completatiOggi), in una frase.
import type { Snapshot } from '../types';
import { agentiAlLavoro, completatiOggi } from './metrics';
import { report } from './report';
import { AGENTI_AL_LAVORO, statoAgente, statoDispositivo } from './status';

export interface PezzoRiga { chiave: 'agenti' | 'approvazioni' | 'attivita'; testo: string; attenzione: boolean }

export function rigaStato(s: Snapshot, ora?: number): PezzoRiga[] {
  const n = agentiAlLavoro(s, ora);
  const a = s.agents.find((x) => AGENTI_AL_LAVORO.includes(statoAgente(x, ora)));
  const pcAcceso = s.devices.some((d) => statoDispositivo(d, ora) !== 'offline');
  const lavoro = !pcAcceso ? 'Nessun PC acceso: i lavori aspettano'
    : n === 0 ? 'Nessun agente al lavoro'
    : n > 1 ? `${n} agenti al lavoro`
      : `${a!.nome} ${a!.current_task_id ? `lavora a #${a!.current_task_id}` : 'è al lavoro'}`;
  const dec = report(s).approvazioni;
  const fatti = completatiOggi(s, ora);
  return [
    { chiave: 'agenti', testo: lavoro, attenzione: !pcAcceso },
    { chiave: 'approvazioni', testo: dec === 0 ? 'Niente da approvare' : `${dec} ${dec === 1 ? 'decisione' : 'decisioni'} per te`, attenzione: dec > 0 },
    { chiave: 'attivita', testo: fatti === 0 ? 'Nessun fatto oggi' : `${fatti} ${fatti === 1 ? 'fatto' : 'fatti'} oggi`, attenzione: false },
  ];
}
