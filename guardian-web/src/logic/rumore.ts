// Eventi che contano: via i cambi di stato automatici degli agenti (arrivano a ogni giro del bridge) e i doppioni ravvicinati.
const RUMORE = new Set(['agent_state', 'agent_connected', 'agent_disconnected']);
const DOPPIONE_MS = 60_000;

type Ev = { event_type: string; message: string; timestamp: string };

/** Eventi importanti, in ordine (dal più recente): lo stesso messaggio ripetuto entro 60 s conta una volta. */
export function eventiImportanti<T extends Ev>(eventi: T[]): T[] {
  const ultimo = new Map<string, number>();
  return eventi.filter((e) => {
    if (RUMORE.has(e.event_type)) return false;
    const t = Date.parse(e.timestamp), k = `${e.event_type}|${e.message}`, prima = ultimo.get(k);
    ultimo.set(k, t);
    return prima === undefined || Number.isNaN(t) || Math.abs(prima - t) > DOPPIONE_MS;
  });
}
