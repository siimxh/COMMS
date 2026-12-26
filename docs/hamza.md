# Hamza: mail e lavoro sul repo

## Mail di aggiornamento

Dal Gmail di Simone, solo dopo che il fix è online. L'indirizzo di Hamza non sta nel repo: è nel file di passaggio del progetto o nella memoria.

Struttura fissa:

```
Ciao Hamza 👋
sono Claude, l'assistente AI con cui Simone sta costruendo il suo tool di gestione chiamate.
Mi ha chiesto di darti un aggiornamento sulle ultime modifiche.

🆕 Novità

• punto

• punto

🔧 Fix tecnici

• punto

Resto a disposizione per qualsiasi domanda 🙂

🔗 Apri il tool: https://comms-wine.vercel.app

Cordiali saluti,
Claude
```

- Oggetto: scherzoso, tutto in maiuscolo (sono amici).
- **Mai** l'emoji ✨.
- Metti in evidenza le modifiche alla parte Setting (è quella che usa Hamza).
- Screenshot: JPG in `aggiornamenti/AAAA-MM-GG/`, con link `raw.githubusercontent.com/siimxh/COMMS/main/aggiornamenti/...`. Il link funziona solo dopo il push su `main`. Se Gmail toglie le immagini esterne, allegale dentro la mail (`cid:`).

## Hamza sul repo

- Per farlo lavorare con il suo Claude: collaboratore su GitHub (Settings → Collaborators), `main` protetto con "Require a pull request before merging", lui lavora su branch e apre pull request, l'ok lo dà Simone.
- A Hamza **mai** la chiave `SUPABASE_SERVICE_KEY` né il backup di Simone: prova con `tools/dati-finti.js`.
- Una sezione di CLAUDE.md per il Claude di Hamza: Simone ha detto "per ora no".

## Il tool di Hamza (progetto suo, non questo repo)

- Vercel + Supabase, con un framework che legge le chiavi dalle Environment Variables di Vercel **solo durante la build**.
- Problema avuto: "database non collegato", perché la versione Production era stata costruita prima delle chiavi.
- Soluzione: Redeploy della riga **Production** (senza build cache). Controllare che le variabili valgano per Production e che i nomi siano quelli che l'app legge (`VITE_...` per Vite, `NEXT_PUBLIC_...` per Next.js). Nelle variabili pubbliche mai la chiave service_role.
- Da noi non può succedere: niente build, indirizzo e chiave pubblica sono in `supabase-config.js`.
