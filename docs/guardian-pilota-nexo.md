# Guardian · Pilota AI Caller e Recupero incassi

Partire da una termoidraulica nel Cagliaritano che fa installazioni, sopralluoghi e manutenzione e ha un referente che può verificare richieste e incassi. Professional Team raccoglie dal sito anche appuntamenti e manutenzioni. Airthermica descrive manutenzione programmata e assistenza. La priorità è un’ipotesi commerciale: chiedere il volume e gli esiti al titolare prima di proporre il pilota. [Professional Team](https://www.professional-team.it/contatti.php), [Airthermica](https://www.airthermica.com/).

Per un elettricista come Lughe, verificare richieste di sopralluogo, zona servita e tempi di risposta. Per uno studio come Boero, provare soltanto la segreteria e il calendario. Parti da chi può dare una misura prima e dopo e confermare la capacità di prendere nuovi appuntamenti. [Lughe Impianti](https://www.lugheimpiantielettrici.com/), [Studio Boero](https://boerodentifissi.it/contatti/).

## Prova in azienda

1. Rileva per sette giorni chiamate distinte, richieste inevase, prenotazioni mancate, preventivi fermi, fatture aperte e minuti spesi. Per riconoscere un duplicato, concorda un riferimento univoco a chiamata, richiesta o fattura.
2. Usa un numero di prova e un calendario di test. Prepara orari, aree servite, servizi prenotabili, durata e passaggio a un operatore. Verifica casella vocale, linea occupata, disconnessione, calendario occupato e urgenze. Usa riferimenti interni nei registri Guardian.
3. Esegui una prova per scenario. La chiamata in entrata può portare a una nuova prenotazione, un cambio oppure una consegna all’operatore. Una chiamata persa apre un caso da verificare. Il referente decide canale, bozza e ricontatto, poi registra l’esito verificabile.
4. Confronta i sette giorni di prova con il punto di partenza. Conta separatamente contatti effettuati, risposte, prenotazioni e pagamenti. Registra gli euro solo quando la contabilità conferma l’incasso. Misura tempo perso e tempo risparmiato sulla stessa attività.

Il riferimento per ricezione fuori orario, trasferimento a una persona e appuntamenti è il receptionist statunitense Smith.ai. [AI Receptionist](https://smith.ai/ai-receptionist), [Appuntamenti](https://smith.ai/features/appointment-scheduling-service).

## Connessioni del pilota

| Flusso | Disponibile nel branch | Cosa serve per il collegamento automatico |
|---|---|---|
| Chiamate in entrata e perse | Registro condiviso, passaggio operativo al referente e tutorial nei pianeti | Numero e tenant di test, webhook firmati, riconciliazione per identificativo chiamata e operatore di riserva. [Twilio Voice Webhooks](https://www.twilio.com/docs/usage/webhooks/voice-webhooks) |
| Appuntamenti | Bozza Google Calendar da un caso con data, durata iniziale di 30 minuti e conferma manuale | Calendario aziendale e OAuth, controllo disponibilità e scrittura idempotente. [Disponibilità](https://developers.google.com/workspace/calendar/api/v3/reference/freebusy/query), [Creazione eventi](https://developers.google.com/workspace/calendar/api/guides/create-events) |
| Incassi e recupero | Registro, fonte dell’esito e importi verificati separati dal valore rilevato | Riconciliazione con la contabilità o un export verificato dal referente |
| Contatto clienti | Area di lavoro e collegamento alle approvazioni Guardian | Associare gli account aziendali ai canali e mantenere il passaggio a una persona per l’invio. [WhatsApp Business Platform](https://developers.facebook.com/documentation/business-messaging/whatsapp/overview) |
| Squadra e cervello | Lavori e aggiornamenti dai bridge collegati, coda e specializzazione già presenti a monte | Quote disponibili secondo la telemetria di ogni dispositivo. La ripresa automatica dopo scomparsa del PC segue la finestra del bridge esistente |
| Memoria condivisa | Proposte con un voto per socio. Una nuova versione entra in uso alla terza conferma | Applicare la migrazione 017 dopo revisione. Le voci già attive restano disponibili |

Per l’iPhone, apri Guardian in Safari e consenti il microfono dal browser. Il microfono usa il dispositivo su cui hai aperto Guardian. Il Mac collegato prende i lavori del cervello quando il bridge è attivo. Il collaudo del pilota richiede una prova reale su iPhone con l’account del socio.
