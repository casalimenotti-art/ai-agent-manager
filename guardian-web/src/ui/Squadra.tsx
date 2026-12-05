// Squadra adesso: i PC della squadra in tempo reale (si ricalcola ogni 5 s anche senza nuovi dati).
import { Cpu } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { appenaSpenti, sintesi, squadra, type RigaPc, type StatoPc } from '../logic/squadra';
import { useG } from '../state';
import { Scheletro, Sezione, Vuoto } from './kit';

const ETICHETTA: Record<StatoPc, [string, string]> = {
  al_lavoro: ['accent', 'Al lavoro'], libero: ['ok', 'Libero'], limite: ['warn', 'Limite raggiunto'], errore: ['crit', 'Errore'], offline: ['', 'Offline'],
};
const DISPONIBILITA: Record<Exclude<StatoPc, 'offline'>, string> = {
  libero: 'Pronto a ricevere lavoro', al_lavoro: 'Occupato', limite: 'Al limite di utilizzo', errore: 'Segnala un errore',
};
const NUMERI = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 1 });
function durata(minuti: number) {
  if (minuti % 1440 === 0) return `${minuti / 1440} g`;
  if (minuti % 60 === 0) return `${minuti / 60} h`;
  return `${minuti} min`;
}

export function SquadraAdesso() {
  const { snap, apri, toast, presenti } = useG();
  const guarda = new Set(presenti.map((p) => p.id));
  const [ora, setOra] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setOra(Date.now()), 5000); return () => clearInterval(t); }, []);
  const righe = useMemo(() => (snap ? squadra(snap, ora) : []), [snap, ora]);
  const prima = useRef<RigaPc[] | null>(null);
  useEffect(() => {
    if (!snap) return;
    if (prima.current) for (const r of appenaSpenti(prima.current, righe)) toast(`${r.nome} (${r.persona}) si è spento o ha chiuso il bridge.`, true);
    prima.current = righe;
  }, [righe, snap, toast]);

  return (
    <Sezione titolo="Squadra adesso" icona={Cpu} conta={righe.filter((r) => r.stato !== 'offline').length} className="squadra"
      azione={<button type="button" className="btn ghost sm" onClick={() => apri({ p: 'dispositivi' })}>Dispositivi</button>}>
      {!snap ? <Scheletro righe={3} /> : righe.length === 0 ? <Vuoto icona={Cpu}>{sintesi(righe)}</Vuoto> : (<>
        <ul className="squadra-lista">
          {righe.map((r) => {
            const [c, testo] = ETICHETTA[r.stato];
            return (
              <li key={r.id} className={`squadra-riga ${r.stato}`}>
                <span className={`dot ${r.stato === 'offline' ? 'offline' : r.stato === 'al_lavoro' ? 'working' : r.stato === 'libero' ? 'online' : 'error'}`} aria-hidden />
                <span className="squadra-chi"><b translate="no">{r.nome}</b><span className="dim">{r.persona}{guarda.has(r.utente) && <span className="squadra-guarda"> · sta guardando la dashboard</span>}</span>
                  {r.ruolo && <small className="dim squadra-chi-copre">{r.ruolo}</small>}</span>
                <span className="squadra-cosa">{r.task ?? (r.stato === 'offline' ? `Ultimo segnale ${r.ultimo}` : DISPONIBILITA[r.stato])}</span>
                <span className={`pill ${c}`}>{testo}</span>
                <span className="dim squadra-quando">{r.ultimo}</span>
                {r.stato !== 'offline' && <span className="squadra-risorse">
                  {r.risorse.ram && r.risorse.ramPct !== undefined
                    ? <span><span className="meter" aria-hidden><span className={r.risorse.ramPct >= 90 ? 'hi' : ''} style={{ width: `${r.risorse.ramPct}%` }} /></span>RAM {r.risorse.ram} ({r.risorse.ramPct}%)</span>
                    : <span>RAM in attesa di dati</span>}
                  {r.risorse.cpuPct !== undefined && <span><span className="meter" aria-hidden><span className={r.risorse.cpuPct >= 90 ? 'hi' : ''} style={{ width: `${Math.min(100, r.risorse.cpuPct)}%` }} /></span>CPU {r.risorse.cpuPct}%</span>}
                  {r.risorse.ollama && <span className="squadra-ollama">{r.risorse.ollama}</span>}
                  {r.codex && <span className="squadra-codex">
                    <b>Codex</b>
                    {[r.codex.breve, r.codex.lunga].filter((quota) => quota !== undefined)
                      .map((quota, i) => <span key={i}>Quota {durata(quota.minuti)} {NUMERI.format(100 - quota.pct)}% residua</span>)}
                    {!r.codex.breve && !r.codex.lunga && <span>Quote in attesa di dati</span>}
                    {r.codex.tokens !== undefined && <span>{NUMERI.format(r.codex.tokens)} token ultima sessione</span>}
                  </span>}
                </span>}
              </li>);
          })}
        </ul>
        <p className="squadra-sintesi">{sintesi(righe)}</p>
      </>)}
    </Sezione>
  );
}
