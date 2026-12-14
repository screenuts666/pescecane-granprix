# Pescecane Grand Prix — App Torneo MTG Commander, Limited & Campionato

Web App PWA mobile-first (con vista desktop per Regia & Maxischermo `/tv`) dedicata al torneo **Pescecane Grand Prix** (Commander Bracket 2 + Top 8 Booster/Chaos Draft), eventi **Limited / Draft** standalone e **Campionato Annuale** territoriale (nascosto di default tramite Feature Flag).

## Stack Tecnico
- **Frontend**: Ionic Framework `9` + Angular `21` (Standalone Components, Signals, Service Worker PWA)
- **Backend & Hosting**: Firebase Authentication (Google + Email/Password), Cloud Firestore (`eur3`), Firebase Hosting multi-sito
- **Test**: Vitest (`ng test --watch=false`)
- **CI/CD**: GitHub Actions (`.github/workflows/ci-deploy.yml`) + runner locale (`scripts/deploy.mjs`)

---

## Ambienti Isolati (`DEV` vs `PROD`)

Un solo progetto Firebase (`pescecane-granprix`) ospita due ambienti completamente isolati sia su Hosting che su Firestore:

| Voce | Ambiente **DEV / SANDBOX** | Ambiente **PROD (Torneo Ufficiale)** |
|---|---|---|
| **URL App** | https://pescecane-granprix-dev.web.app | https://pescecane-granprix.web.app |
| **Maxischermo TV Sala** | https://pescecane-granprix-dev.web.app/tv | https://pescecane-granprix.web.app/tv |
| **Backoffice & Regia** | https://pescecane-granprix-dev.web.app/backoffice | https://pescecane-granprix.web.app/backoffice |
| **Root Firestore** | `/environments/dev/...` | `/environments/prod/...` |
| **Configurazione Build** | `ng build --configuration staging` | `ng build --configuration production` |
| **Branch Git** | `dev` | `main` |
| **Strumenti Demo** | Generazione 17 tester & Reset evento abilitati | Bloccati a codice (ambiente pulito) |

---

## Flusso Git (`dev` → `main`)

1. **`dev`**: branch di sviluppo e collaudo live su `pescecane-granprix-dev.web.app`.
   ```bash
   git checkout dev
   # sviluppa, testa in locale o deploya su DEV
   npm run deploy:dev
   ```
2. **`main`**: branch stabile per il torneo reale su `pescecane-granprix.web.app`.
   ```bash
   git checkout main
   git merge --no-ff dev
   git push origin main
   npm run deploy:prod
   ```
   > `scripts/deploy.mjs` blocca automaticamente il deploy `prod` o `both` se sono presenti modifiche non committate nel working tree Git (a meno di passare esplicitamente `--allow-dirty`).

---

## Comandi Principali

| Comando | Descrizione |
|---|---|
| `npm start` | Avvia il dev server locale collegato all'ambiente `DEV` (`/environments/dev`) |
| `npm run start:prod` | Avvia il dev server locale puntato all'ambiente `PROD` (sola verifica) |
| `npm run test:ci` | Esegue tutti gli unit test Vitest in modalità single-run (`--watch=false`) |
| `npm run build:dev` | Compila il bundle PWA `DEV` in `dist/pescecane-gp-dev` |
| `npm run build:prod` | Compila il bundle PWA `PROD` in `dist/pescecane-gp-prod` |
| `npm run deploy:rules` | Pubblica solo `firestore.rules` e `firestore.indexes.json` |
| `npm run deploy:dev` | Esegue test + build `DEV` + deploy `firestore:rules,firestore:indexes,hosting:dev` |
| `npm run deploy:prod` | Verifica Git pulito + test + build `PROD` + deploy `firestore:rules,firestore:indexes,hosting:prod` |
| `npm run deploy:both` | Verifica Git pulito + test + build `DEV` & `PROD` + deploy completo di regole e entrambi gli Hosting |

---

## Bootstrap Iniziale Firestore (per Ambiente)
1. Apri il sito desiderato (`DEV` o `PROD`), vai su **Profilo** ed effettua il login con l'account `supermaster_dev` (`giradischi666@gmail.com`) via Google o Email/Password.
2. Apri **Regia (`/backoffice`) → Dev Console & Theme Lab**.
3. Clicca **"Inizializza / Ripristina Seed Base Firestore"**: popolerà le collection isolate dell'ambiente attivo (`config/*`, `venues/pescecane-hq`, `seasons/season-2027`, `events/pescecane-gp-2`, e la banlist/Game Changers iniziale).

---

## Deploy Automatico opzionale su GitHub Actions
Il workflow [ci-deploy.yml](.github/workflows/ci-deploy.yml) esegue automaticamente test (`npm run test:ci`) e build (`build:dev` + `build:prod`) ad ogni `push` o `pull_request` su `dev` e `main`.
Per abilitare anche il deploy automatico su Firebase Hosting al push:
1. Crea nella Console GCP/Firebase un Service Account JSON con permessi **Firebase Hosting Admin** e **Cloud Firestore Rules Admin**.
2. Aggiungilo nei Secrets del repository GitHub con nome **`FIREBASE_SERVICE_ACCOUNT_PESCECANE_GRANPRIX`**.
   - Push su `dev` → deploy automatico su `hosting:dev`.
   - Push su `main` → deploy automatico su `firestore:rules`, `firestore:indexes` e `hosting:prod`.
