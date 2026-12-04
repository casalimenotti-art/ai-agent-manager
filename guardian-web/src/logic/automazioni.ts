// Automazioni della scena: riassunto vocale, modalità notte, "segue l'azione". Solo dati veri, nessun modello AI.
import type { ActivityEvent, Snapshot } from '../types';
import { completatiOggi } from './metrics';
import { report } from './report';
import { AGENTI_AL_LAVORO, statoAgente } from './status';
import { squadra } from './squadra';
import { giorniA, scadenzeDaGuardare } from './amministrazione';
import { eventiImportanti } from './rumore';

export function chiedePuntoSituazione(testo: string): boolean {
  return /^(?:guardian[,:\s]+)?(?:(?:fammi|dammi|fai|dimmi) (?:il |un )?)?(?:(?:punto|riassunto) (?:della|sulla) situazione|aggiornami)[.!?\s]*$/i.test(testo.trim());
}

export function puntoSituazione(s: Snapshot, ora = Date.now()): string {
  const righe = squadra(s, ora);
  const recenti = eventiImportanti(s.events)
    .filter((e) => Date.parse(e.timestamp) > ora - 864e5)
    .sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp));
  const r = report(s, ora);
  const daPagare = scadenzeDaGuardare(s.scadenze, 2, new Date(ora));
  const arrivi = s.notifications.filter((n) => !n.read_at &&
    /appuntament|opportunit|nuov[oa] (?:client|lead)|pagament/i.test(n.kind + ' ' + n.message));
  const righeSoci = s.users.map((u) => {
    const pc = righe.filter((d) => d.utente === u.id && d.stato !== 'offline');
    const inCorso = pc.find((d) => d.task)?.task;
    const e = recenti.find((ev) => (ev.user_id ?? s.agents.find((a) => a.id === ev.agent_id)?.user_id ??
      s.devices.find((d) => d.id === ev.device_id)?.user_id) === u.id);
    const lavoro = e?.task_id && s.tasks.find((t) => t.id === e.task_id);
    const stato = inCorso ? `Lavora a ${inCorso.slice(0, 100)}.` : pc.length
      ? `${pc.length} ${pc.length === 1 ? 'PC collegato' : 'PC collegati'}.` : 'Nessun PC collegato.';
    const fatto = e ? (lavoro && ['task_completed', 'task_failed'].includes(e.event_type)
      ? `${e.event_type === 'task_completed' ? 'Completato' : 'Fallito'}: ${lavoro.titolo}` : e.message) : '';
    return `${u.nome}. ${stato} ${fatto ? `Ultimo fatto: ${fatto.slice(0, 120)}.` : 'Nessun aggiornamento recente registrato.'}`;
  });
  return [
    r.approvazioni ? `${r.approvazioni} decisioni in attesa di conferma.` : '',
    ...daPagare.slice(0, 2).map((sc) => `Scadenza ${giorniA(sc.data, new Date(ora)) < 0 ? 'superata' : sc.data}: ${sc.titolo.slice(0, 100)}.`),
    ...arrivi.slice(0, 2).map((n) => n.message.slice(0, 115)),
    `${completatiOggi(s, ora)} lavori completati oggi, ${r.conteggi.running} in esecuzione.`,
    ...righeSoci,
    r.prossime[0] ? `Ti propongo di guardare questo per primo: ${r.prossime[0].testo.slice(0, 130)}.` : '',
  ].filter(Boolean).join('\n');
}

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
