// Unico punto in cui Guardian risponde (chat scritta e conversazione a voce): comandi, intenti dai dati, cervello (ondata 4).
import { useCallback } from 'react';
import { comandoStanza, DOMANDE_ESEMPIO, rispondiConContesto } from '../logic/intents';
import { report } from '../logic/report';
import { creaTaskDaPiano, pianoDiRiserva, promptPiano, validaPiano } from '../logic/pianificatore';
import { cervelloOnline, statoAgente } from '../logic/status';
import { useG } from '../state';
import { segnalaRichiesta } from '../volto/segnali';

const CLASSICO = import.meta.env.VITE_GUARDIAN_CLASSICO_URL as string | undefined;
const LAVORO = /^(guardian[,:\s]+)?(fai|fammi|crea|creami|realizza|realizzami|prepara|preparami|sviluppa|costruisci)\b/;
const norm = (t: string) => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

export function useRispondi() {
  const { snap, pannello, aggiungiMessaggio, setPensa, apri, stanza, apriStanza, chiudi, source, user } = useG();
  return useCallback(async (q: string, lavoro?: { progetto?: number }): Promise<string | AsyncIterable<string>> => {
    const domanda = q.trim(); if (!domanda) return '';
    segnalaRichiesta(); // il volto si sveglia a ogni richiesta (chat o voce)
    aggiungiMessaggio({ da: 'user', testo: domanda });
    const di = (testo: string, fonte?: string) => { aggiungiMessaggio({ da: 'guardian', testo, fonte }); return testo; };
    if (!snap) return di('I dati non sono ancora caricati: riprova tra un istante.');
    const cmd = comandoStanza(domanda, snap);
    if (cmd && !lavoro) { chiudi(); apriStanza(cmd.stanza); return di(cmd.testo, 'comando'); }
    if (!lavoro && /\bapprova\b/.test(norm(domanda))) { // mai approvazioni solo vocali: apre il pannello, serve il clic
      const attese = snap.approvals.filter((a) => a.status === 'richiesta');
      const parole = norm(domanda).replace(/.*\bapprova\b/, '').split(/\W+/).filter((p) => p.length > 3);
      const a = attese.find((x) => parole.some((p) => norm(x.action).includes(p))) ?? (attese.length === 1 ? attese[0] : undefined);
      if (!a) return di(attese.length ? `Ci sono ${attese.length} approvazioni in attesa: dimmi quale, o aprile dal centro.` : 'Non ci sono approvazioni in attesa.', 'approvals');
      apri({ p: 'approvazione', id: String(a.id) });
      return di(`Ho aperto «${a.action}». Per sicurezza conferma tu con un clic su Approva o Rifiuta.`, 'approvals');
    }
    if (lavoro || LAVORO.test(norm(domanda))) { // ordine di lavoro: piano in 1-4 parti, ogni parte allo specialista più scarico, partono da sole
      setPensa(true);
      try {
        let piano = pianoDiRiserva(domanda);
        if (cervelloOnline(snap.cervello) || cervelloOnline({ ultimo_battito: await source.battitoCervello?.().catch(() => null) })) {
          let testo = '';
          try { for await (const f of source.chiediCervello(user.id, promptPiano(domanda), { tipo: 'piano' }, 150_000)) testo += f; } catch { /* riserva */ }
          piano = validaPiano(testo) ?? piano;
        }
        const righe = await creaTaskDaPiano(piano, snap.agents, snap.devices, (t) => source.creaTask(t, user.id), undefined,
          (id, n) => source.modificaTask(id, { next_step: n }, user.id), lavoro?.progetto);
        const testa = piano.daCervello ? `Ho diviso il lavoro in ${piano.parti.length} ${piano.parti.length === 1 ? 'parte' : 'parti'}:` : 'Piano automatico non disponibile, un solo task:';
        return di(`${testa}\n${righe.join('\n')}\nLe parti pronte partono da sole; le altre dopo quelle da cui dipendono.`, 'smistatore');
      } catch (e) { return di(`Non sono riuscito a creare i task: ${(e as Error).message}`, 'smistatore'); }
      finally { setPensa(false); }
    }
    setPensa(true);
    try {
      const r = rispondiConContesto(domanda, snap, pannello ?? (stanza ? { p: 'stanza', id: stanza } : null));
      if (r) { if (r.apri) apri({ p: r.apri.p, filtro: r.apri.filtro }); else if (r.stanza && r.stanza !== stanza) apriStanza(r.stanza); return di(r.testo, r.fonte); }
      // lo snapshot può avere un battito vecchio: se sembra spento, si rilegge il battito dal database prima di arrendersi
      if (cervelloOnline(snap.cervello) || cervelloOnline({ ultimo_battito: await source.battitoCervello?.().catch(() => null) })) {
        // contesto MINIMO per il cervello: numeri e stati, mai dati personali o log interi
        const rp = report(snap);
        const contesto = { stanza, pannello: pannello ? { p: pannello.p, id: pannello.id } : null, conteggi_task: rp.conteggi,
          approvazioni_in_attesa: rp.approvazioni, prossime_azioni: rp.prossime.slice(0, 5).map((a) => a.testo),
          agenti: snap.agents.map((a) => ({ id: a.id, stato: statoAgente(a) })), stanze: snap.stanze.map((x) => x.nome) };
        const flusso = source.chiediCervello(user.id, domanda, contesto);
        async function* inoltra() {
          const raccolte: string[] = [];
          try { for await (const f of flusso) { raccolte.push(f); yield f; } }
          finally {
            // lo snapshot è di quando è partita la domanda: il motore che ha risposto si rilegge ora
            const motore = (await source.modelloCervello?.().catch(() => null)) ?? snap!.cervello?.modello ?? 'Claude Code';
            di(raccolte.join(' ') || 'Nessuna risposta dal cervello.', `cervello sul PC (${motore})`);
          }
        }
        return inoltra();
      }
      return di(`Non ho una risposta dai dati per questa richiesta. Per richieste aperte serve il cervello di Guardian` +
        `${CLASSICO ? ' (o il planner nel Guardian classico)' : ''}. Prova: «${DOMANDE_ESEMPIO.slice(0, 3).join('», «')}».`, 'router di intenti');
    } finally { setPensa(false); }
  }, [snap, pannello, aggiungiMessaggio, setPensa, apri, stanza, apriStanza, chiudi, source, user.id]);
}
