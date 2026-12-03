// Squadra adesso: i PC della squadra in tempo reale (si ricalcola ogni 5 s anche senza nuovi dati).
import { Cpu } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { appenaSpenti, sintesi, squadra, type RigaPc, type StatoPc } from '../logic/squadra';
import { useG } from '../state';
import { Scheletro, Sezione, Vuoto } from './kit';

const ETICHETTA: Record<StatoPc, [string, string]> = {
  al_lavoro: ['accent', 'Al lavoro'], libero: ['ok', 'Libero'], limite: ['warn', 'Limite raggiunto'], errore: ['crit', 'Errore'], offline: ['', 'Offline'],
};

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
                <span className="squadra-chi"><b translate="no">{r.nome}</b><span className="dim">{r.persona}{guarda.has(r.utente) && <span className="squadra-guarda"> · sta guardando la dashboard</span>}</span></span>
                <span className="squadra-cosa">{r.task ?? (r.stato === 'offline' ? `ultimo segnale ${r.ultimo}` : r.stato === 'libero' ? 'pronto a ricevere lavoro' : 'occupato: i nuovi lavori aspettano')}</span>
                <span className={`pill ${c}`}>{testo}</span>
                <span className="dim squadra-quando">{r.ultimo}</span>
                {(r.risorse.ram || r.risorse.cpuPct !== undefined) && <span className="squadra-risorse">
                  {r.risorse.ram && <span><span className="meter" aria-hidden><span className={r.risorse.ramPct! >= 90 ? 'hi' : ''} style={{ width: `${Math.min(100, r.risorse.ramPct!)}%` }} /></span>RAM {r.risorse.ram} ({r.risorse.ramPct}%)</span>}
                  {r.risorse.cpuPct !== undefined && <span><span className="meter" aria-hidden><span className={r.risorse.cpuPct >= 90 ? 'hi' : ''} style={{ width: `${Math.min(100, r.risorse.cpuPct)}%` }} /></span>CPU {r.risorse.cpuPct}%</span>}
                  {r.risorse.ollama && <span className="squadra-ollama">{r.risorse.ollama}</span>}
                </span>}
              </li>);
          })}
        </ul>
        <p className="squadra-sintesi">{sintesi(righe)}</p>
      </>)}
    </Sezione>
  );
}
