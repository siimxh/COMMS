# Dati e salvataggio online

La struttura di `db` è commentata in `storage.js` (`defaultData`). Come funziona il salvataggio è scritto in testa a `cloud-sync.js`. Qui c'è quello che serve per non fare danni.

## Dove stanno i dati

| Tabella Supabase | Contenuto |
|---|---|
| `appuntamenti` | una riga per appuntamento |
| `sessioni` | una riga per sessione, con le chiamate dentro |
| `lead` | una riga per lead Venditore |
| `stato` | tutto il resto, una riga per utente (Da richiamare, Round Recupero, task, lead di Chatting, sessione in corso, impostazioni) |

- Copia nel browser, una per utente: `chiamateTrackerData_v1__<id utente>`.
- La chiave vecchia `chiamateTrackerData_v1` (versione senza login) non si tocca: al primo login il tool la legge, scarica un backup e la carica online.
- `scheduledAt` e `presentedAt` nel tool sono ore locali senza fuso (`2026-10-14T15:30`). Diventano orari con fuso solo in `cloud-sync.js`, lette come ora italiana.

## Aggiungere un campo

- Campo globale nuovo: in `defaultData()` e `mergeWithDefaults()`. Finisce nella riga `stato`.
- Campo nuovo di un appuntamento, una sessione o un lead: passa online da solo.
- Se contiene dati di persone: aggiungilo anche a `tools/anonimizza-backup.js`.

## Due dispositivi

- Ogni invio cambia il numero di versione `_rev` dentro `stato`: è l'unico modo in cui l'altro dispositivo capisce che qualcosa è cambiato. Prima le righe, poi `_rev`.
- L'unione aggiorna gli oggetti di `db` senza sostituirli: le finestre aperte lavorano su quelli.
- Due schede dello stesso browser: resta attiva solo l'ultima aperta.

## Lavorare sui dati con la chiave admin

Prima leggi le regole 3, 4 e 5 di `CLAUDE.md`.

- REST: `https://<progetto>.supabase.co/rest/v1/<tabella>` con header `apikey` e `Authorization: Bearer`. Filtri su `user_id` sempre con `eq.<uuid completo>`.
- Supabase dà al massimo 1000 righe per richiesta, senza avvisare: leggi a pagine.
- Dopo ogni modifica cambia anche `data._rev` della riga `stato` di quell'utente (un testo nuovo qualsiasi). Se no il tool aperto non se ne accorge e può rimandare la versione vecchia.
- Poi chiedi a chi ha il tool aperto di **ricaricarlo**.
- Per tornare indietro: `storico_modifiche` tiene 60 giorni di righe modificate o cancellate, ma solo di `appuntamenti` e `lead` (le modifiche fatte con la chiave hanno `origine = 'admin'`). Per `sessioni` e `stato` ci sono solo le foto notturne (`foto_giornaliere`, 14 giorni): salva una copia prima di toccarle.
- La chiave non può cambiare lo schema. Per quello dai il codice a Simone, che lo lancia in Supabase → SQL Editor. `supabase/schema.sql` si può rilanciare: crea solo quello che manca.
