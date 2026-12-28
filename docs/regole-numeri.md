# Regole sui numeri e sugli esiti (decise da Simone)

Prima di cambiarne una, chiedi a Simone.

## Lead e chiamate

- Un lead chiamato più volte nello stesso giorno conta **1 volta**, con l'**ultimo** esito (per orario). Più chiamate con lo stesso `groupId` = un solo lead.
- "Senza risposta" solo se nessun tentativo ha avuto risposta.
- "Da richiamare" richiamato lo stesso giorno = stesso lead. Un altro giorno = lead nuovo.
- Conferme e Round Recupero: stesso lead lo stesso giorno = 1; un altro giorno = lead nuovo.
- Contano come chiamate di Setting anche quelle di Round Conferme, Da richiamare e Round Recupero. Vanno nella sessione aperta; se non c'è, in una sessione automatica del giorno.
- Una sessione dimenticata aperta da un altro giorno si chiude all'ora dell'ultima chiamata, non adesso.
- Un solo "Non risp" per sessione: i "Non risposto" dei round si contano sotto l'esito senza risposta della pipeline. Lo stesso per "Appuntamento fissato", ma mai dentro un altro esito di conversione come "conferma appuntamento".
- Chiamate all'ora: tempo di sessione **senza le pause**.
- Squilli: sessioni e Da richiamare 3, Round Conferme 2.

**Lead nuovo / Lead vecchio** (in sessione)
- "Lead vecchio" riprende un lead di oggi rimasto senza risposta: prima nella sessione aperta, poi nelle altre, dal più vecchio. Salgono le chiamate, non i lead contattati, e vale l'esito nuovo.
- Finito un lead, il selettore torna su "Nuovo". Simone può chiedere che resti su "Vecchio": non l'ha ancora deciso.

## Appuntamenti Setter

- Fissati: per **data di inserimento** (`createdAt`). Gli spostati non contano come nuovi.
- Show rate = Presentati / (Presentati + No show + Annullati), solo appuntamenti già passati. Spostati, "No" e "Confermato 24h" restano fuori.

## Appuntamenti Venditore

- Assegnati: per **data dell'appuntamento** (`scheduledAt`), spostati esclusi.
- Show rate = Presentati / (Presentati + No show + Annullati), solo appuntamenti già passati. Spostati fuori. Stessa regola del Setter.
- Closing rate = Chiusi / Presentati in target.
- Chiusi = Contratto firmato + Chiuso.
- Non in target: conta come presentato, fuori dal closing rate.

## Commissioni

- Setter: 40 € per ogni presentato + 3% dell'incassato sui chiusi.
- Venditore: 10% dell'**incassato**: acconto + rate spuntate come pagate. Le rate future contano solo quando vengono spuntate.
- Data: l'acconto va al giorno della presentazione, ogni rata al giorno in cui è stata pagata. Mai al giorno in cui la riga viene segnata "chiuso".
- "Totale venduto" in Dashboard somma Setter + Venditore: va bene così.

## Dashboard

- Ciambelle "Appuntamenti per esito": per data dell'appuntamento e solo quelli già passati. Quindi il centro della ciambella Venditore può essere più basso di "Assegnati" delle Stats.
- Ciambella commissioni Venditore: acconti + rate pagate + rate future. Al centro il totale, e "di cui X € incassati" = le commissioni delle Stats.
- Prossimi pagamenti: tutte le rate non pagate di tutti gli appuntamenti chiusi, anche più chiusure dello stesso lead.
- Un appuntamento futuro non è mai "da esitare".
- Pace del mese: solo giorni lun-ven.

## Checklist

- % = voci spuntate / 8. Si salva quando si fissa l'appuntamento, e con la conferma solo se almeno una voce è spuntata.
- In conferma si unisce a quella già salvata: una voce presa resta presa.
- Appuntamento spostato: la checklist passa anche al nuovo.
- Grafico in Sessioni: una barra per giorno di inserimento, media delle % (spostati esclusi). Legenda = le 3 voci prese meno spesso.

## Round Recupero

- Entrano No show e Annullato, Setter e Venditore. È l'unico posto dove si richiamano: i no show Venditore non compaiono nelle Task.
- Un No show su un appuntamento futuro si vede solo quando l'ora è passata. Un Annullato futuro entra subito.
- Se l'esito cambia, o l'appuntamento viene spostato o cancellato, la voce si chiude da sola. Se torna No show riprende da dov'era, con tentativi e note. Le voci chiuse dall'utente non tornano.
- "Non risposto" e "Posticipato" restano nel round. "Posticipato" e "Rimuovi" non sono chiamate.
- "Appuntamento fissato" crea un appuntamento Setter "Recuperato". Se era un no show Venditore, crea un appuntamento Venditore dello stesso lead.
- "Non più interessato" su un no show Venditore: il lead diventa Perso. Quante volte non risponde non cambia lo stato del lead.

## Stato del lead Venditore

- Segue gli esiti: Chiuso o Contratto firmato → Cliente (chiede il nome del centro); Perso o Non in target → Perso; No show o Annullato riaprono un lead Perso o Freddo. Un lead Cliente che salta un appuntamento resta Cliente.
- Esito messo per errore e corretto: il lead torna com'era. Se l'esito giusto è Spostato, il lead resta aperto perché ha un appuntamento nuovo.
- Nuovo appuntamento su un lead Perso o Freddo: torna In trattativa.
- Numero dell'appuntamento (1°, 2°…): solo appuntamenti svolti, anche non in target.
- Cancellato l'unico appuntamento chiuso di un lead Cliente: torna In trattativa.
- Lead rimasto senza appuntamenti perché cancellati: sparisce.

## Notifiche

Funzionano solo con il tool aperto in una scheda. Ognuno vede solo gli appuntamenti del suo account.

- Da richiamare: all'ora del richiamo.
- Task: dal minuto dopo la scadenza (14:00 → 14:01). Senza ora, dalla mezzanotte del giorno dopo.
- Link da mandare: 15 minuti prima, solo appuntamenti **Setter di oggi**, da confermare o confermati 24h.
- Task e link non se ne vanno da soli: solo con la X o con il tasto.
- Conferme: il Round guarda il giorno lavorativo dopo. Il venerdì prende sabato, domenica e lunedì. L'avviso compare dalle 18.
