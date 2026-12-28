# Chiamate Tracker: guida per Claude

Leggi tutto prima di toccare il codice. È corto: il resto sta in tre documenti, da aprire solo quando servono.

| Prima di... | Apri |
|---|---|
| toccare statistiche, commissioni, conteggio dei lead, esiti, round, notifiche | `docs/regole-numeri.md` |
| toccare `cloud-sync.js`, `storage.js`, `supabase/schema.sql`, o i dati nel database | `docs/dati-e-sync.md` |
| scrivere a Hamza, o parlare del suo lavoro sul repo | `docs/hamza.md` |

---

## 1. Cos'è

Web app statica (HTML, CSS e JavaScript puro: niente build, niente dipendenze npm) per chi fa chiamate di vendita in un'agenzia per centri estetici. I dati stanno su Supabase.

- **Setter**: chiama i lead in sessioni, fissa appuntamenti, fa il giro di conferme del giorno prima.
- **Venditore** (closer): gestisce gli appuntamenti ricevuti, lo stato della trattativa, incassi e rate.
- **Chatting**: lead contattati in chat su Instagram. Solo per Hamza, spenta di default.

Utenti: Simone (proprietario del tool, fa setter e venditore) e Hamza (collega setter, usa soprattutto la parte Setting e propone fix).

- Repo: `siimxh/COMMS`, branch `main`.
- Versione in uso: https://comms-wine.vercel.app. Vercel (progetto "comms") pubblica `main`: push su `main` = online in 1-2 minuti.
- GitHub Pages pubblica anche lui `main` (https://siimxh.github.io/COMMS/), ma non lo usa nessuno: il link da dare è quello di Vercel.
- `siimxh/TRACKER-OUTBOUND` è una versione vecchia: non toccarla.

---

## 2. Regole che non si rompono

1. Niente push su `main` senza l'ok di Simone in chat. Se scrive "deploya", vale come ok.
2. Il repo è **pubblico**: niente dati dei lead (backup, nomi, telefoni), indirizzi email o dati personali nei file.
3. Mettere online i dati dei lead (database) richiede l'ok di Giada, la direttrice commerciale.
4. I dati di un utente nel database si toccano solo con il suo ok. Quelli di Hamza: mai senza l'ok esplicito di Simone.
5. Chiave `SUPABASE_SERVICE_KEY` (accesso admin al database, variabile d'ambiente): **mai** stamparla, metterla nel repo o scriverla in chat. Nel codice c'è solo la chiave pubblica (anon), protetta dalle regole RLS.
6. Calendari: si toccano solo "Simo Privato" (personale) e "Calendario Simone" (delicato: lo vede tutto il team commerciale). Mai "Holidays", mai calendari di altre persone.
7. Mail a Hamza solo dopo che il fix è online. Mai l'emoji ✨.
8. Le regole sui numeri (`docs/regole-numeri.md`) non si cambiano senza chiedere.

---

## 3. Come vuole lavorare Simone

- Scrive in italiano, spesso detta a voce. Rispondi in italiano.
- Vista non ottima: frasi brevi, molta spaziatura, niente muri di testo.
- Non scrive codice. Detta il comportamento, dà regole sui casi limite, manda screenshot.
- Ragiona per regole esatte: se una regola è ambigua, chiedi prima di decidere i numeri.
- Dettatura: "Anza", "Hansa" o "Amazon" = Hamza. "Sala/Sonnet di Vincente" = Salone Vincente (l'agenzia).

### Procedura per ogni modifica

1. Prepari la modifica su un branch e la provi nel browser (sezione 6).
2. Mandi a Simone in chat lo schema di cosa cambia, con screenshot, e chiedi l'ok.
3. **Solo dopo il suo ok**: merge e push su `main`.
4. Controlli il deploy: sul commit giusto, il context "Vercel" di GitHub deve essere `success`. Il sito dal cloud può non essere raggiungibile: in quel caso chiedi a Simone di aprirlo.
5. Mail di aggiornamento a Hamza, a meno che Simone dica "no mail" o "senza email".

Se la richiesta viene da Hamza: stessa procedura, l'ok lo dà sempre Simone. A Hamza si risponde solo dopo che il fix è online.

Messaggi di commit in italiano, con quello che vede l'utente: `Sessione: tasto Annulla ultimo esito (richiesta di Hamza)`.

---

## 4. File

Ordine di caricamento in `index.html`: `storage.js` → `utils.js` → `supabase-config.js` → `cloud-sync.js` → `lead.js` → `chatting.js` → `app.js`. Niente moduli: tutto è globale.

| File | Cosa contiene |
|---|---|
| `index.html` | Guscio della pagina: barra laterale, barra della pagina, contenitore `#app` |
| `storage.js` | Struttura commentata di tutti i dati (`defaultData`), esiti di default, voci della checklist, migrazioni, copia locale |
| `utils.js` | Date, periodi, statistiche, commissioni, pace |
| `supabase-config.js` | Indirizzo e chiave pubblica di Supabase |
| `cloud-sync.js` | Login, salvataggio online, unione tra dispositivi |
| `lead.js` | Parte Venditore a lead, tutto dentro `LeadCRM` |
| `chatting.js` | Ala Chatting, tutto dentro `Chatting`. Le sue regole sono in testa al file |
| `app.js` | Il resto dell'interfaccia: route, schermate, eventi, finestre. È lungo: cerca per nome di funzione |
| `style.css` | Stile. In testa i colori della guida |
| `supabase/schema.sql` | Tabelle, regole RLS, foto notturna, storico modifiche |
| `tools/` | Prove nel browser, dati finti, copia anonima di un backup, numeri della mail di fine giornata |
| `aggiornamenti/` | Screenshot delle mail a Hamza. Non cancellarli: le mail già spedite li usano |

I commenti spiegano spesso il **perché** di una regola ("Simone, 24/10", "CORREZIONE"). Leggili prima di cambiarla: di solito è una decisione di Simone.

---

## 5. Cose che dal codice non si capiscono

**Salvare e disegnare**
- Dopo ogni modifica a `db` chiama `persist()`: salva nel browser e manda online.
- Finestre: sempre `openModal(html)` / `closeModal()`. Se Annulla fa qualcosa di più che chiudere, metti `data-dismiss` sul tasto: vale anche per Esc e clic fuori.
- Campi data: `wireDateInput`, non l'evento `change` da solo. Chi scrive da tastiera genera una data valida già alla prima cifra.
- Le schermate a tutto schermo (richiamata, sessione, Round Conferme, Round Recupero) vincono sulla route: se una è attiva, `renderRoute` mostra quella.
- Date di default sempre in ora locale: `localDateTimeValue(new Date())` e `dateInputValue(new Date())`. Con `toISOString().slice(...)` si ottiene l'ora UTC, 1 o 2 ore indietro in Italia (bug del 13/10).

**Interfaccia**
- Un solo pulsante nero (`.btn-primary`) per vista.
- Dashboard, Sessioni e Stats usano lo stesso periodo, scelto una volta sola (`getPeriod`).
- Colori e raggi dai token in testa a `style.css`, non scritti a mano nei componenti.
- Nei Prossimi pagamenti si mostra il nome del centro, mai la persona.

**Cose tolte da Simone, da non rimettere**
- In Dashboard: funnel, obiettivi a barre, tassi. In Stats: "Esiti nel periodo". Le pagine Oggi e Tabella Venditore.
- I follow-up dei lead Venditore e la "prossima azione" (30/10): li gestisce fuori dal tool. Resta solo lo stato del lead.

**Fili nascosti**
- `tools/eod-report.js` alimenta la mail automatica delle 19. Prende `DEAL_STAGES`, `dealStageDef`, `apptTotalSold` e `getEffectiveInstallments` da `app.js` cercandoli per nome, e legge le colonne di Supabase: se li rinomini o li sposti, la mail si rompe.
- Gli `id` di `CHECKLIST_ITEMS` (storage.js) e `STAGES` (chatting.js) sono salvati nei dati: cambia l'etichetta, mai l'id.
- Un lead Venditore = stesso nome o stesso telefono. Due persone con lo stesso nome identico finiscono in un lead solo e il tool non se ne accorge. Se lo noti, **dillo a Simone** prima di toccare qualcosa: decide lui se separarli.
- "Importa backup" sostituisce tutto, anche online.

---

## 6. Come provare

Non ci sono test automatici: si prova nel browser vero (Playwright), con un database finto in memoria. I dati veri non si toccano.

```bash
node tools/dati-finti.js 2026-10-16 > /tmp/finti.json
```

```bash
node tools/prova-tracker.js /tmp/finti.json 2026-10-16T11:00
```

- La prova passa per tutte le pagine e deve finire con "Nessun errore JavaScript". Le opzioni (telefono, tabella lead assente, cartella degli screenshot) sono in testa al file.
- Usa la stessa data nei due comandi. Per provare a un'altra ora, per esempio il Round Conferme alle 18, cambia l'ora del secondo.
- Se scrivi una prova tua: `timezoneId: 'Europe/Rome'`.
- Con il backup vero di Simone (è nei file del progetto, non nel repo) usa la copia anonima: `tools/anonimizza-backup.js`.
- Screenshot per Simone: 1440×900, PNG, salvati fuori dal repo.

---

## 7. Prossimo progetto

Gestione degli appuntamenti del venditore via chat: Simone scrive cosa è successo, Claude aggiorna esito, nota, calendario e promemoria. Dettagli e domande aperte nel file di passaggio del progetto.
