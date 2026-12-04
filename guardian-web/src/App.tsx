import { useCallback, useEffect, useState } from 'react';
import { creaFonte } from './data';
import type { DataSource } from './data/source';
import { GuardianProvider } from './state';
import type { User } from './types';
import { Shell } from './ui/Shell';

// letto prima che il client Supabase consumi l'hash del link di recupero
const RECUPERO = window.location.hash.includes('type=recovery');
const conf = creaFonte();

function Login({ source, onEntra }: { source: DataSource; onEntra: (u: User) => void }) {
  const [email, setEmail] = useState(''); const [pw, setPw] = useState(''); const [err, setErr] = useState(''); const [occupato, setOccupato] = useState(false);
  const [avviso, setAvviso] = useState('');
  return (
    <div className="login"><form className="card" onSubmit={async (e) => {
      e.preventDefault(); setOccupato(true); setErr('');
      try { onEntra(await source.accedi(email, pw)); } catch (x) { setErr(x instanceof Error ? x.message : 'Accesso non riuscito'); } finally { setOccupato(false); }
    }}>
      <div className="brand" style={{ fontSize: 17 }}>Guardian <small>Nova Command Center</small></div>
      <p className="muted" style={{ margin: 0 }}>Accesso riservato ai collaboratori di Nova.</p>
      {source.modo === 'demo' && <p className="note">Modalità dati di esempio (solo locale): entra con qualsiasi email, es. «menotti».</p>}
      <label className="field">Email<input className="input" type={source.modo === 'demo' ? 'text' : 'email'} autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
      {source.modo !== 'demo' && <label className="field">Password<input className="input" type="password" autoComplete="current-password" required value={pw} onChange={(e) => setPw(e.target.value)} /></label>}
      {err && <div className="err" role="alert">{err}</div>}
      <button className="btn primary" type="submit" disabled={occupato}>{occupato ? 'Accesso…' : 'Entra'}</button>
      {source.modo !== 'demo' && <button className="btn" type="button" disabled={occupato} onClick={async () => {
        if (!email.trim()) { setErr('Scrivi prima la tua email, poi tocca «Password dimenticata?».'); return; }
        setOccupato(true); setErr(''); setAvviso('');
        try { await source.recuperaPassword(email); setAvviso('Se l’email è di un collaboratore ti arriva un link: aprilo da questo dispositivo per scegliere la nuova password.'); }
        catch (x) { setErr(x instanceof Error ? x.message : 'Invio non riuscito'); } finally { setOccupato(false); }
      }}>Password dimenticata?</button>}
      <p className="muted" aria-live="polite" style={{ margin: 0 }}>{avviso}</p>
    </form></div>
  );
}

function NuovaPassword({ source, onFatto }: { source: DataSource; onFatto: () => void }) {
  const [pw, setPw] = useState(''); const [pw2, setPw2] = useState(''); const [err, setErr] = useState(''); const [occupato, setOccupato] = useState(false);
  return (
    <div className="login"><form className="card" onSubmit={async (e) => {
      e.preventDefault(); setErr('');
      if (pw.length < 8) { setErr('Usa almeno 8 caratteri.'); return; }
      if (pw !== pw2) { setErr('Le due password non coincidono.'); return; }
      setOccupato(true);
      try { await source.nuovaPassword(pw); onFatto(); } catch (x) { setErr(x instanceof Error ? x.message : 'Password non salvata'); } finally { setOccupato(false); }
    }}>
      <div className="brand" style={{ fontSize: 17 }}>Guardian <small>Nuova password</small></div>
      <label className="field">Nuova password<input className="input" type="password" autoComplete="new-password" required minLength={8} value={pw} onChange={(e) => setPw(e.target.value)} /></label>
      <label className="field">Ripeti la password<input className="input" type="password" autoComplete="new-password" required minLength={8} value={pw2} onChange={(e) => setPw2(e.target.value)} /></label>
      {err && <div className="err" role="alert">{err}</div>}
      <button className="btn primary" type="submit" disabled={occupato}>{occupato ? 'Salvataggio…' : 'Salva e entra'}</button>
    </form></div>
  );
}

export function App() {
  const [user, setUser] = useState<User | null>(null);
  const [pronto, setPronto] = useState(false);
  const [recupero, setRecupero] = useState(RECUPERO);
  useEffect(() => {
    if ('errore' in conf) { setPronto(true); return; }
    conf.source.utente().then(setUser).catch(() => setUser(null)).finally(() => setPronto(true));
  }, []);
  const esci = useCallback(() => { if ('source' in conf) void conf.source.esci(); setUser(null); }, []);
  if ('errore' in conf) return <div className="login"><div className="card"><b>Guardian non configurato</b><p className="err">{conf.errore}</p></div></div>;
  if (!pronto) return <div className="login" aria-busy="true"><div className="skeleton" style={{ width: 200 }} /></div>;
  if (!user) return <Login source={conf.source} onEntra={setUser} />;
  if (recupero) return <NuovaPassword source={conf.source} onFatto={() => { history.replaceState(null, '', window.location.pathname); setRecupero(false); }} />;
  return <GuardianProvider source={conf.source} user={user} onEsci={esci}><Shell /></GuardianProvider>;
}
