// Unico punto in cui Guardian risponde (chat scritta e conversazione a voce): comandi, intenti dai dati, cervello (ondata 4).
import { useCallback } from 'react';
import { comandoStanza, DOMANDE_ESEMPIO, rispondiConContesto } from '../logic/intents';
import { report } from '../logic/report';
import { creaTaskDaPiano, pcLiberi, PIANIFICA, pianoDiRiserva, promptPiano, validaPiano } from '../logic/pianificatore';
import { cervelloOnline, statoAgente, statoDispositivo } from '../logic/status';
import { quotaAttiva } from '../logic/smistatore';
import { useG } from '../state';
import { segnalaRichiesta } from '../volto/segnali';
import { STATO } from '../data/source';

const CLASSICO = import.meta.env.VITE_GUARDIAN_CLASSICO_URL as string | undefined;
const LAVORO = /^(guardian[,:\s]+)?(fai|fammi|crea|creami|realizza|realizzami|prepara|preparami|sviluppa|costruisci)\b/;
const norm = (t: string) => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

export function useRispondi() {
  const { snap, pannello, aggiungiMessaggio, aggiornaMessaggio, setPensa, apri, stanza, apriStanza, chiudi, source, user } = useG();
  return useCallback(async (q: string, lavoro?: { progetto?: number }): Promise<string | AsyncIterable<string>> => {
    const domanda = q.trim(); if (!domanda) return '';
    segnalaRichiesta(); // il volto si sveglia a ogni richiesta (chat o voce)
    aggiungiMessaggio({ da: 'user', testo: domanda });
    const di = (testo: string, fonte?: string) => { aggiungiMessaggio({ id: Date.now(), da: 'guardian', testo, fonte }); return testo; };
    // bolla che si aggiorna mentre Guardian lavora: prima gli stati veri, poi il testo che arriva
    const bolla = (stato: string) => {
      const id = Date.now() + Math.random();
      aggiungiMessaggio({ id, da: 'guardian', testo: '', inCorso: true, stato });
      return { id, stato: (s: string) => aggiornaMessaggio(id, { stato: s }), fine: (testo: string, fonte?: string) => { aggiornaMessaggio(id, { testo, fonte, inCorso: false, stato: undefined }); return testo; } };
    };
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
      const b = bolla('Preparo un piano di lavoro…');
      try {
        if (source.modo === 'supabase') { // lo divide il cervello di un PC acceso (migrazione 015): la pagina si può chiudere
          // il prompt del piano lo scrive il cervello del PC (016), quando sa quanti PC sono liberi
          const t = await source.creaTask({ titolo: domanda.slice(0, 200), descrizione: `${PIANIFICA}${domanda}`, priorita: 'media',
            stato: 'backlog', project_id: lavoro?.progetto }, user.id);
          const n = pcLiberi(snap.agents, snap.devices);
          return b.fine(n ? `Lavoro #${t.id} in coda. Lo divido tra ${n === 1 ? 'il PC libero' : `i ${n} PC liberi`} adesso, anche se chiudi la pagina; ogni parte si ferma a «da approvare».`
            : `Lavoro #${t.id} in coda. Nessun PC libero adesso: lo divido appena se ne libera uno.`, 'smistatore');
        }
        let piano = pianoDiRiserva(domanda);
        if (cervelloOnline(snap.cervello) || cervelloOnline({ ultimo_battito: await source.battitoCervello?.().catch(() => null) })) {
          let testo = '';
          b.stato('Chiedo al cervello come dividere il lavoro…');
          try {
            for await (const f of source.chiediCervello(user.id, promptPiano(domanda), { tipo: 'piano' }, 150_000)) {
              if (f.startsWith(STATO)) b.stato(f.slice(STATO.length)); else { testo += f; b.stato('Scrivo il piano…'); }
            }
          } catch { /* riserva */ }
          piano = validaPiano(testo) ?? piano;
        }
        b.stato(`Creo ${piano.parti.length === 1 ? 'il task' : `${piano.parti.length} task`} e li assegno agli specialisti…`);
        const righe = await creaTaskDaPiano(piano, snap.agents, snap.devices, (t) => source.creaTask(t, user.id), undefined,
          (id, n) => source.modificaTask(id, { next_step: n }, user.id), lavoro?.progetto);
        const testa = piano.daCervello ? `Ho diviso il lavoro in ${piano.parti.length} ${piano.parti.length === 1 ? 'parte' : 'parti'}:` : 'Piano automatico non disponibile, un solo task:';
        return b.fine(`${testa}\n${righe.join('\n')}\nLe parti pronte partono da sole; le altre dopo quelle da cui dipendono.`, 'smistatore');
      } catch (e) { return b.fine(`Non sono riuscito a creare i task: ${(e as Error).message}`, 'smistatore'); }
      finally { setPensa(false); }
    }
    setPensa(true);
    try {
      // con il cervello acceso le regole fisse rispondono solo alle domande brevi sui dati: quelle aperte vanno all'IA
      const breve = domanda.split(/\s+/).length <= 8;
      const r = breve || !cervelloOnline(snap.cervello) ? rispondiConContesto(domanda, snap, pannello ?? (stanza ? { p: 'stanza', id: stanza } : null)) : null;
      if (r) { if (r.apri) apri({ p: r.apri.p, filtro: r.apri.filtro }); else if (r.stanza && r.stanza !== stanza) apriStanza(r.stanza); return di(r.testo, r.fonte); }
      // lo snapshot può avere un battito vecchio: se sembra spento, si rilegge il battito dal database prima di arrendersi
      if (cervelloOnline(snap.cervello) || cervelloOnline({ ultimo_battito: await source.battitoCervello?.().catch(() => null) })) {
        // contesto MINIMO per il cervello: numeri e stati, mai dati personali o log interi
        const rp = report(snap);
        const contesto = { stanza, pannello: pannello ? { p: pannello.p, id: pannello.id } : null, conteggi_task: rp.conteggi,
          approvazioni_in_attesa: rp.approvazioni, prossime_azioni: rp.prossime.slice(0, 5).map((a) => a.testo),
          agenti: snap.agents.map((a) => ({ id: a.id, stato: statoAgente(a), pc: snap.devices.find((d) => d.id === a.device_id)?.nome ?? null,
            uso_5h: quotaAttiva(a.usage?.five_hour) ?? null, uso_settimana: quotaAttiva(a.usage?.seven_day) ?? null })),
          pc: snap.devices.map((d) => ({ nome: d.nome, persona: snap.users.find((u) => u.id === d.user_id)?.nome ?? d.user_id, stato: statoDispositivo(d), ultimo_segnale: d.last_seen })),
          ora: new Date().toLocaleString('it-IT', { timeZone: 'Europe/Rome' }), stanze: snap.stanze.map((x) => x.nome) };
        const b = bolla('Invio la domanda al cervello…');
        const flusso = source.chiediCervello(user.id, domanda, contesto);
        async function* inoltra() {
          const raccolte: string[] = [];
          try {
            for await (const f of flusso) {
              if (f.startsWith(STATO)) { b.stato(f.slice(STATO.length)); continue; }
              raccolte.push(f); aggiornaMessaggio(b.id, { testo: raccolte.join(' '), stato: 'Sto scrivendo…' }); yield f;
            }
          } finally {
            // lo snapshot è di quando è partita la domanda: il motore che ha risposto si rilegge ora
            const motore = (await source.modelloCervello?.().catch(() => null)) ?? snap!.cervello?.modello ?? 'Claude Code';
            b.fine(raccolte.join(' ') || 'Nessuna risposta dal cervello.', `cervello sul PC (${motore})`);
          }
        }
        return inoltra();
      }
      return di(`Non ho una risposta dai dati per questa richiesta. Per richieste aperte serve il cervello di Guardian` +
        `${CLASSICO ? ' (o il planner nel Guardian classico)' : ''}. Prova: «${DOMANDE_ESEMPIO.slice(0, 3).join('», «')}».`, 'router di intenti');
    } finally { setPensa(false); }
  }, [snap, pannello, aggiungiMessaggio, aggiornaMessaggio, setPensa, apri, stanza, apriStanza, chiudi, source, user.id]);
}
