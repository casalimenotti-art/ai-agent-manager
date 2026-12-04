// Markdown minimo per le risposte di Guardian (proposta 4): **grassetto**, `codice`, elenchi con "- " o "1. ". Niente HTML: solo nodi React.
import { Fragment, type ReactNode } from 'react';

function inline(t: string): ReactNode[] {
  return t.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).filter(Boolean).map((p, i) =>
    p.startsWith('**') && p.endsWith('**') && p.length > 4 ? <b key={i}>{p.slice(2, -2)}</b>
      : p.startsWith('`') && p.endsWith('`') && p.length > 2 ? <code key={i}>{p.slice(1, -1)}</code> : <Fragment key={i}>{p}</Fragment>);
}

export function Md({ testo }: { testo: string }) {
  const blocchi: ReactNode[] = []; let lista: { ordinata: boolean; voci: string[] } | null = null;
  const chiudiLista = () => {
    if (!lista) return;
    const voci = lista.voci.map((v, i) => <li key={i}>{inline(v)}</li>);
    blocchi.push(lista.ordinata ? <ol key={blocchi.length}>{voci}</ol> : <ul key={blocchi.length}>{voci}</ul>); lista = null;
  };
  for (const riga of testo.split('\n')) {
    const m = /^\s*(?:([-*•])|(\d+)[.)])\s+(.*)$/.exec(riga);
    if (m) { const ordinata = !!m[2]; if (lista && lista.ordinata !== ordinata) chiudiLista(); (lista ??= { ordinata, voci: [] }).voci.push(m[3]); continue; }
    chiudiLista();
    if (riga.trim()) blocchi.push(<p key={blocchi.length}>{inline(riga)}</p>);
  }
  chiudiLista();
  return <span className="md">{blocchi}</span>;
}
