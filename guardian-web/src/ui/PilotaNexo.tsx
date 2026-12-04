import { useState } from 'react';
import { ArrowLeft, ArrowRight, CalendarCheck, CircleDollarSign, Headphones, PhoneIncoming } from 'lucide-react';

const GUIDA = {
  icaller: [
    { titolo: 'Prepara le chiamate', testo: 'Usa un numero di prova o una deviazione per fuori orario. Raccogli orari, zone servite e domande frequenti dal titolare. Le urgenze passano direttamente a una persona.', icona: PhoneIncoming },
    { titolo: 'Prova chiamata e prenotazione', testo: 'Da un telefono di prova chiedi una manutenzione. Verifica uno slot sul calendario di test, apri la bozza, salvala e controlla che risulti una sola volta. Ripeti con uno slot già occupato.', icona: CalendarCheck },
    { titolo: 'Recupera una chiamata persa', testo: 'Lascia squillare e registra il caso. Con il titolare scegli quando richiamare e chi lo fa. Chiudi il caso come appuntamento confermato soltanto dopo averlo ritrovato in agenda.', icona: Headphones },
    { titolo: 'Avvia il pilota', testo: 'Per sette giorni misura chiamate, richieste perse e prenotazioni confermate. Fai provare anche il passaggio a un operatore e la risposta quando il calendario è irraggiungibile.', icona: CircleDollarSign },
  ],
  'recupero-incassi': [
    { titolo: 'Misura il punto di partenza', testo: 'Rileva per sette giorni chiamate senza risposta, preventivi fermi, appuntamenti mancati, fatture aperte e minuti persi. Usa un codice interno per ogni caso e annota la fonte.', icona: PhoneIncoming },
    { titolo: 'Priorità e responsabilità', testo: 'Parti dalle richieste recenti e dalle fatture con scadenza verificata. Per ogni caso scegli il prossimo passo, il responsabile e il riferimento interno.', icona: CalendarCheck },
    { titolo: 'Verifica il ricontatto', testo: 'Prepara la bozza, scegli il canale con il titolare e chiedi conferma. Segna il contatto quando è avvenuto e la risposta quando c’è una prova.', icona: Headphones },
    { titolo: 'Riconcilia gli incassi', testo: 'Registra l’importo ricevuto quando trovi la transazione. Una nuova prenotazione resta un appuntamento fino al pagamento. Confronta il consuntivo del pilota con il punto di partenza.', icona: CircleDollarSign },
  ],
} as const;

export function PilotaNexo({ pianeta }: { pianeta: keyof typeof GUIDA }) {
  const [indice, setIndice] = useState(0);
  const passi = GUIDA[pianeta];
  const passo = passi[indice];
  const Icona = passo.icona;
  return <details className="nexo-pilota">
    <summary>Tutorial per l’azienda</summary>
    <ol className="nexo-pilota-passi" aria-label="Passi del tutorial">
      {passi.map((p, i) => <li key={p.titolo}><button className="btn sm" type="button" aria-current={i === indice ? 'step' : undefined}
        onClick={() => setIndice(i)} aria-label={p.titolo}>{i + 1}</button></li>)}
    </ol>
    <div key={passo.titolo} className="nexo-pilota-passo" aria-live="polite">
      <Icona aria-hidden size={24} /><div><h3>{passo.titolo}</h3><p>{passo.testo}</p></div>
    </div>
    <div className="row">
      <button className="btn sm" type="button" disabled={indice === 0} onClick={() => setIndice(indice - 1)}><ArrowLeft size={14} aria-hidden /> Indietro</button>
      <button className="btn sm" type="button" disabled={indice === passi.length - 1} onClick={() => setIndice(indice + 1)}>Avanti <ArrowRight size={14} aria-hidden /></button>
    </div>
  </details>;
}
