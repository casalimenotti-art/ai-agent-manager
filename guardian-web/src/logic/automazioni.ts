// Automazioni della scena: riassunto vocale, modalità notte, "segue l'azione". Solo dati veri, nessun modello AI.
import type { ActivityEvent, Snapshot } from '../types';
import { completatiOggi } from './metrics';
import { report } from './report';
import { AGENTI_AL_LAVORO, statoAgente } from './status';

/** Testo per il pulsante "Riassunto": conti veri e la prima cosa da fare, in poche frasi da ascoltare. */
export function testoRiassunto(s: Snapshot, ora: number = Date.now()): string {
  const r = report(s, ora);
  const fermi = r.conteggi.blocked + r.conteggi.failed;
  const lavorano = s.agents.filter((a) => AGENTI_AL_LAVORO.includes(statoAgente(a, ora))).map((a) => a.nome);
  return [
    `${r.aperti} lavori aperti, ${r.conteggi.running} in esecuzione, ${completatiOggi(s, ora)} completati oggi`,
    r.approvazioni ? `${r.approvazioni} da approvare` : 'Niente da approvare',
    fermi ? `${fermi} bloccati o falliti` : '',
    lavorano.length ? `Al lavoro: ${lavorano.join(', ')}` : 'Nessun agente al lavoro',
    s.vendite?.length ? `Clienti ${s.vendite.filter((v) => v.fase === 'vinto').length} su 30` : '',
    r.prossime[0] ? `Prima cosa da fare: ${r.prossime[0].testo.slice(0, 140)}` : '', // parla() legge al massimo 400 caratteri
  ].filter(Boolean).join('. ') + '.';
}

/** Notte 01:00–07:30 (scena più scura, bot notturno), mattina fino alle 12 (link "da approvare"), poi giorno. */
export function faseGiorno(d: Date): 'notte' | 'mattina' | 'giorno' {
  const m = d.getHours() * 60 + d.getMinutes();
  return m >= 60 && m < 450 ? 'notte' : m >= 450 && m < 720 ? 'mattina' : 'giorno';
}

/** Eventi nuovi da mettere in evidenza per qualche secondo: lavoro finito, lavoro fallito, errori. */
export function daSeguire(visti: Set<number>, eventi: ActivityEvent[]): ActivityEvent[] {
  return eventi.filter((e) => !visti.has(e.id) && (['task_completed', 'task_failed'].includes(e.event_type) || e.severity === 'error' || e.severity === 'critical'));
}
