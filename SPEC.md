# SPEC.md — Pescecane Grand Prix & Circuito Commander / Limited PWA

> **Stato documento**: Unica fonte di verità tecnica e architetturale.
> **Progetto Firebase**: `pescecane-granprix`
> **Ambienti Live**:
> - **PROD (Pulito)**: `https://pescecane-granprix.web.app` (namespace Firestore `/environments/prod/...`)
> - **DEV (Test Sandbox)**: `https://pescecane-granprix-dev.web.app` + `localhost:4200` (namespace Firestore `/environments/dev/...`)
> **Repository**: `https://github.com/screenuts666/pescecane-granprix.git`

---

## 1. Visione Prodotto e Principi Architetturali

1. **Immediatezza da app di calcetto**: iscrizione all'evento in 1 tap, disdetta rapida, check-in immediato, tavolo/avversari/timer visibili in meno di mezzo secondo al tavolo con una mano sola.
2. **Zero burocrazia sulle liste**: nessun caricamento delle 99 carte; il giocatore dichiara esclusivamente il proprio **Comandante** (ed eventuale Partner / Background / Companion) tramite autocomplete Scryfall.
3. **Zero tracciamento di denaro nell'app**: nessuna gestione di quote, acconti, metodi di pagamento o montepremi economici dentro l'app. Tutto il lato economico è gestito dal vivo al banco check-in il giorno dell'evento.
4. **Scalabilità nativa Multi-Negozio / Circuito Settimanale**: l'app nasce snella per il **2° Pescecane Grand Prix**, ma il modello dati lega fin dal Giorno 1 ogni evento a una sede (`venues/{venueId}`) con gerarchia territoriale (`Nazione → Città → Quartiere → Negozio`) e a un rango (`weekly` | `store_special` | `grand_prix`), consentendo di estendere la piattaforma a eventi settimanali di negozi partner con tabelloni territoriali unificati.
5. **Zero regole o banlist hardcodate**: regolamento Bracket 2, house rules, banlist WotC/custom, parametri punteggio, moltiplicatori, timer e feature flag vivono su Cloud Firestore e sono governati dal **Backoffice / Dev Console**.

---

## 2. Stack Tecnico

| Layer | Scelta | Dettagli |
| :--- | :--- | :--- |
| **Frontend Framework** | **Ionic Framework 8 + Angular** | Ultima LTS compatibile con Ionic 8, **Standalone Components**, **Angular Signals**, `strict: true` in `tsconfig.json`, SCSS modulare con CSS Custom Properties per theming dinamico live. |
| **PWA & Offline** | `@angular/pwa` + Firestore Cache | Service Worker per installazione su iOS/Android/Desktop; `persistentLocalCache` di Firestore per resilienza al tavolo in caso di rete debole nei locali. |
| **Authentication** | Firebase Auth | Provider **Google (Gmail)** ed **Email/Password**. Campo profilo opzionale `wizardsCompanionId` (email/nickname EventLink per incrocio/export manuale; nessun OAuth Wizards). |
| **Database** | Cloud Firestore | Architettura documentale real-time con Security Rules rigorose RBAC e isolamento DB dei moduli nascosti da Feature Flag. |
| **Hosting** | Firebase Hosting Multi-Site | Due target isolati: **PROD** (`pescecane-granprix.web.app` da `dist/pescecane-gp-prod/browser`) e **DEV** (`pescecane-granprix-dev.web.app` da `dist/pescecane-gp-dev/browser`) con rewrite SPA verso `index.html`. |
| **API Esterne** | Scryfall REST API (`api.scryfall.com`) | Solo chiamate pubbliche client-side (header `Accept: application/json`, debounce/rate-limit >= 100ms) per autocomplete Comandanti, `color_identity`, artwork crop e **Sync 1-Click** di `banned:commander` e `is:gamechanger`. |

### 2.1 Strategia Dual-Environment: DEV Sandbox vs PROD Pulito
- **Auth condivisa, Dati 100% separati**: entrambi gli ambienti utilizzano Firebase Authentication sul progetto `pescecane-granprix` (Gmail Auth attiva nativamente su entrambi i domini `*.web.app`), ma ogni documento e collection Firestore è isolato sotto `/environments/{env}/...` (`env = 'dev' | 'prod'`) tramite gli helper `envDoc` / `envCollection` e protetto in `firestore.rules`.
- **DEV (`pescecane-granprix-dev.web.app` + `ng serve` locale)**: mostra il badge ad alto contrasto `DEV SANDBOX`, imposta il titolo `[DEV]` e abilita in Backoffice / Campionato gli strumenti rapidi di test (generazione 17 giocatori con check-in, reset evento di test, generazione dati demo Campionato).
- **PROD (`pescecane-granprix.web.app`)**: zero badge di test e zero generatori di dati finti; database pulito dedicato esclusivamente ai tornei reali.
- **Comandi CLI**:
  - `npm run build:dev` / `npm run build:prod`
  - `npm run deploy:dev` / `npm run deploy:prod` / `npm run deploy:rules` / `npm run deploy:all`

> **Nota sulla sicurezza delle chiavi**: la `apiKey` del Web SDK Firebase è un identificativo pubblico lato client protetto da Firebase Authentication e dalle Cloud Firestore Security Rules. Nessun file di service account (`*adminsdk*.json`, `*service-account*.json`) o chiave privata deve mai essere committato nel repository.

---

## 3. Autenticazione e RBAC (3 Ruoli Gerarchici)

### 3.1 Bootstrap `supermaster_dev`
- L'account **`giradischi666@gmail.com`** (con email verificata) è riconosciuto come `supermaster_dev` primario sia a livello di bootstrap profilo applicativo sia direttamente nelle Firestore Security Rules (`isSupermaster()`), garantendo accesso totale fin dal primo login.

### 3.2 Matrice dei Permessi

| Ruolo | Scope | Capacità principali |
| :--- | :--- | :--- |
| **`supermaster_dev`** | Globale | Controllo totale; gestione ruoli utenti; creazione/gestione `venues` e assegnazione `managedVenueIds` ai Master locali; toggle Feature Flags (`annualChampionshipEnabled`, `limitedSectionEnabled`, `multiVenueDirectoryEnabled`); Dev Console (formule punteggi, moltiplicatori, timer default, **Tester Live Colori Accento & Tema**); editor Regolamento & Sync Scryfall Banlist; override totale su eventi, iscrizioni, pairing, risultati, classifiche e ledger Campionato; accesso esclusivo ai moduli protetti da flag spento. |
| **`master`** | Globale (`isGlobalMaster: true`) oppure Locale (`managedVenueIds: string[]`) | Creazione e gestione eventi delle proprie sedi; capienza e lista d'attesa; spunta dal vivo **"Check-in presente"**; verifica/lock Comandanti dichiarati; avvio/pausa/modifica timer sincronizzato; generazione e modifica manuale pod/pairing; conferma o override risultati segnalati dai tavoli; gestione fase Top 8 Draft; aggiornamento blocchi Hub Evento e annunci live; assegnazione badge/premi speciali di serata. I Global Master possono inoltre aggiornare `config/rules_commander` e `banlist_cards`. |
| **`player`** | Proprio profilo & propri match | Login Google o Email/Password; modifica profilo (`nickname`, `wizardsCompanionId`); iscrizione/disdetta eventi in 1 tap; dichiarazione/modifica Comandante (+ Partner/Background) finché `commanderLocked == false`; visualizzazione HUD tavolo assegnato, avversari e timer live; invio proposta risultato del proprio tavolo (`reportedProposal`, soggetta a conferma/override Master); consultazione regolamento, banlist, classifiche visibili e Hub Evento. |

---

## 4. Data Model Cloud Firestore

Tutte le collection applicative vivono sotto il prefisso ambiente **`/environments/{env}/...`** (dove `env` è `'dev'` oppure `'prod'`), così il database di test e quello di produzione restano fisicamente separati pur condividendo lo stesso progetto Firebase Auth. Tutte le interfacce seguenti definiscono lo schema canonico dei documenti.

### 4.1 Configurazioni Globali (`config/*`)

```typescript
// config/app
export interface AppConfigDoc {
  annualChampionshipEnabled: boolean; // default: false (visibile solo a supermaster_dev)
  limitedSectionEnabled: boolean;     // default: true (disattivabile da Backoffice)
  multiVenueDirectoryEnabled: boolean;// default: false (attivabile quando si apre il circuito negozi)
  activeFeaturedEventId: string | null;
  activeSeasonId: string;
  updatedAt: Timestamp;
  updatedBy: string;
}

// config/theme
export interface ThemePreset {
  id: string;
  name: string;
  hex: string;
  contrastTextHex: string;
}

export interface ThemeConfigDoc {
  defaultMode: 'dark' | 'light'; // default: 'dark' (Dark Mode opaca nativa)
  accentColorHex: string;        // default: '#E63946' (Rosso Segnale)
  accentPresetName: string;      // default: 'Rosso Segnale'
  presets: ThemePreset[];        // preset testabili live dal Backoffice / Dev Board
  updatedAt: Timestamp;
  updatedBy: string;
}

// config/scoring
export interface ScoringConfigDoc {
  commanderTournament: {
    winPoints: number;                    // default: 5
    drawPoints: number;                   // default: 1
    lossPoints: number;                   // default: 0
    drawReceiver: 'all_pod_players' | 'surviving_only'; // default: 'all_pod_players'
    omwFloor: number;                     // default: 0.25
    defaultRoundMinutes: number;          // default: 75
    autoScaleRoundsThreshold: number;     // default: 16 (<=16: 3 turni, >16: 4 turni)
  };
  limitedTournament: {
    matchWinPoints: number;               // default: 3
    matchDrawPoints: number;              // default: 1
    matchLossPoints: number;              // default: 0
    defaultRoundMinutes: number;          // default: 50
    defaultDraftMinutes: number;          // default: 45
    omwFloor: number;                     // default: 0.33
  };
  // Classifiche Campionato RIGOROSAMENTE SEPARATE (Commander mai sommato a Limited)
  championshipCommander: {
    participationPerTablePoints: number;  // valorizza ogni tavolo giocato anche perdendo
    tableWinBonus: number;
    tableDrawBonus: number;
    top8Bonus: number;
    finalistBonus: number;
    winnerBonus: number;
    tierMultipliers: {
      weekly: number;                     // default: 1.0
      store_special: number;              // default: 1.5
      grand_prix: number;                 // default: 3.0
    };
    bestNWeeklyPerSeason: number | null;  // tetto opzionale sui migliori N risultati Weekly
  };
  championshipLimited: {
    participationPerMatchPoints: number;
    matchWinBonus: number;
    matchDrawBonus: number;
    podWinnerBonus: number;
    tierMultipliers: {
      weekly: number;                     // default: 1.0
      store_special: number;              // default: 1.5
      grand_prix: number;                 // default: 3.0
    };
    bestNWeeklyPerSeason: number | null;
  };
  updatedAt: Timestamp;
  updatedBy: string;
}

// config/rules_commander
export interface RuleSection {
  id: string;
  order: number;
  title: string;
  bodyMarkdown: string;
}

export interface CommanderRulesConfigDoc {
  bracketTarget: number;                  // 2
  gameChangersMax: number;                // 0 (Bracket 2 puro)
  allowTwoCardInfiniteCombos: boolean;    // false
  threePlusComboMinTurn: number;          // 7
  allowChainingExtraTurns: boolean;       // false
  allowMassLandDenial: boolean;           // false
  allowHardStax: boolean;                 // false
  genericNonLandTutorsMax: number;        // 0
  scoopPolicy: 'sorcery_speed_only' | 'anytime'; // 'sorcery_speed_only'
  allowIntentionalDraws: boolean;         // false
  antiKingmaking: boolean;                // true
  startingLife: number;                   // 40
  commanderDamageThreshold: number;       // 21
  poisonThreshold: number;                // 10
  defaultProxyPolicy: 'free_color_print' | 'capped' | 'none_wpn'; // 'free_color_print'
  sections: RuleSection[];
  changelogNote: string;
  updatedAt: Timestamp;
  updatedBy: string;
}
```

### 4.2 Banlist Dinamica (`banlist_cards/{scryfallOracleId}`)

```typescript
export type BanCardStatus =
  | 'banned_wotc'
  | 'game_changer'
  | 'banned_pescecane'
  | 'unbanned_pescecane';

export interface BanlistCardDoc {
  oracleId: string;
  scryfallId: string;
  name: string;
  imageUrl: string;
  manaCost: string;
  typeLine: string;
  status: BanCardStatus;
  source: 'scryfall_sync' | 'custom_override';
  isNewHighlight: boolean;
  highlightUntil: Timestamp | null;
  reasonNote: string;
  addedAt: Timestamp;
  updatedAt: Timestamp;
  updatedBy: string;
}
```

### 4.3 Utenti, Sedi e Stagioni

```typescript
// users/{uid}
export type UserRole = 'supermaster_dev' | 'master' | 'player';

export interface UserDoc {
  uid: string;
  email: string;
  displayName: string;
  nickname: string;
  photoURL: string | null;
  role: UserRole;
  isGlobalMaster: boolean;
  managedVenueIds: string[];
  wizardsCompanionId?: string;
  favoriteCommanders?: string[];
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

// venues/{venueId}
export interface VenueDoc {
  id: string;
  name: string;
  slug: string;
  type: 'pescecane_hq' | 'partner_store' | 'independent';
  country: string;    // es. 'IT'
  city: string;       // es. 'Milano'
  district: string;   // quartiere, es. 'Isola'
  address: string;
  mapsUrl: string;
  masterUids: string[];
  active: boolean;
  createdAt: Timestamp;
}

// seasons/{seasonId}
export interface SeasonDoc {
  id: string;
  name: string;       // es. 'Stagione 2027'
  year: number;
  status: 'draft' | 'active' | 'archived';
  startDate: Timestamp;
  endDate: Timestamp;
}
```

### 4.4 Eventi e Subcollections (`events/{eventId}`)

> **Vincolo esplicito**: nessun campo relativo a quote, prezzi, pagamenti o metodi di incasso è presente in `events` o `registrations`.

```typescript
export type EventStatus =
  | 'draft'
  | 'registration_open'
  | 'check_in'
  | 'swiss_active'
  | 'top8_draft_seating'
  | 'top8_active'
  | 'completed'
  | 'cancelled';

export interface EventTimerState {
  status: 'idle' | 'running' | 'paused' | 'expired_active_turn';
  durationSeconds: number;
  remainingSecondsAtPause: number;
  targetEndAt: Timestamp | null;
  updatedBy: string;
}

export interface EventDoc {
  id: string;
  title: string;
  slug: string;
  seasonId: string;
  venueId: string;
  locationMeta: {
    country: string;
    city: string;
    district: string;
    venueName: string;
    address: string;
    mapsUrl: string;
  };
  formatCategory: 'commander' | 'limited';
  limitedSubformat?: 'booster_draft' | 'chaos_draft';
  limitedStructure?: 'swiss_bo3' | 'single_elim_bo3';
  tier: 'weekly' | 'store_special' | 'grand_prix';
  status: EventStatus;
  scheduledAt: Timestamp;
  maxCapacity: number | null;
  countsForChampionship: boolean;
  hasTop8Draft: boolean; // true su Grand Prix, false di default su Weekly (toggleabile)
  top8DraftSubformat?: 'booster_draft' | 'chaos_draft';
  proxyPolicy: 'free_color_print' | 'capped' | 'none_wpn';
  proxyCap?: number | null;
  plannedSwissRounds: number;
  currentRoundNumber: number;
  scoringSnapshot: ScoringConfigDoc['commanderTournament'] | ScoringConfigDoc['limitedTournament'];
  timer: EventTimerState;
  hubInfo: {
    scheduleMarkdown: string;
    foodDrinksMarkdown: string;
    musicUrl: string;
    musicLabel: string;
    prizesMarkdown: string;
    venueNotesMarkdown: string;
  };
  registeredCount: number;
  waitlistedCount: number;
  checkedInCount: number;
  createdBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}
```

#### Subcollections di `events/{eventId}`

```typescript
// events/{eventId}/registrations/{uid}
export interface CommanderSelection {
  name: string;
  oracleId: string;
  imageUrl: string;
  colorIdentity: string[]; // es. ['U', 'B']
}

export interface RegistrationDoc {
  uid: string;
  displayName: string;
  nickname: string;
  wizardsCompanionId?: string;
  status: 'registered' | 'waitlisted' | 'checked_in' | 'dropped';
  waitlistOrder: number;
  commander?: CommanderSelection;
  partnerCommander?: CommanderSelection;
  combinedColorIdentity: string[];
  commanderLegalityWarning?: string | null;
  draftColorsPlayed?: string[]; // tap opzionale per statistiche Limited/Top 8
  commanderLocked: boolean;
  specialBadges: string[];      // badge/premi speciali assegnati dal Master
  droppedAtRound?: number | null;
  manualTieBreakRank?: number | null;
  stats: {
    roundsPlayed: number;
    wins: number;
    draws: number;
    losses: number;
    points: number;
    omwPercent: number;
    gwPercent: number;
    ogwPercent: number;
    finalRank: number | null;
    madeTop8: boolean;
  };
  createdAt: Timestamp;
  checkedInAt: Timestamp | null;
  updatedAt: Timestamp;
}

// events/{eventId}/rounds/{roundId}
export interface RoundDoc {
  id: string;
  roundNumber: number;
  phase:
    | 'commander_swiss'
    | 'draft_seating'
    | 'top8_quarterfinals'
    | 'top8_semifinals'
    | 'top8_final'
    | 'limited_swiss'
    | 'limited_elim';
  status: 'pending' | 'active' | 'completed';
  startedAt: Timestamp | null;
  completedAt: Timestamp | null;
}

// events/{eventId}/matches/{matchId}
export interface MatchPlayerSlot {
  uid: string;
  nickname: string;
  commanderName?: string;
  colorIdentity?: string[];
  swissSeed?: number;
  draftSeat?: number;
}

export interface MatchOutcome {
  outcomeType: 'winner' | 'draw' | 'bo3_score';
  winnerUid?: string | null;
  gamesScore?: Record<string, number>; // es. { uidA: 2, uidB: 1 }
}

export interface MatchDoc {
  id: string;
  roundId: string;
  roundNumber: number;
  phase: RoundDoc['phase'];
  tableNumber: number;
  matchType: 'commander_pod' | 'duel_bo3';
  playerUids: string[];
  players: MatchPlayerSlot[];
  higherSeedUid?: string | null; // chi sceglie Play/Draw nei match 1v1 Top 8
  bracketSlot?: 'QF1' | 'QF2' | 'QF3' | 'QF4' | 'SF1' | 'SF2' | 'FINAL' | null;
  nextMatchSlot?: 'SF1' | 'SF2' | 'FINAL' | null;
  reportedProposal?: (MatchOutcome & {
    submittedByUid: string;
    submittedAt: Timestamp;
  }) | null;
  confirmedResult?: (MatchOutcome & {
    confirmedByUid: string;
    confirmedAt: Timestamp;
    isOverride: boolean;
    pointsAwarded: Record<string, number>;
  }) | null;
  status: 'open' | 'reported_pending' | 'confirmed';
}

// events/{eventId}/announcements/{announcementId}
export interface AnnouncementDoc {
  id: string;
  message: string;
  pinned: boolean;
  priority: 'info' | 'alert';
  authorName: string;
  createdAt: Timestamp;
}
```

### 4.5 Ledger Campionato Annuale (`championship_ledger/{ledgerId}`)

ID deterministico: `${seasonId}_${formatTrack}_${eventId}_${uid}`.
Le tracce `commander` e `limited` generano classifiche **completamente separate** e non vengono mai sommate tra loro.

```typescript
export interface ChampionshipLedgerDoc {
  id: string;
  seasonId: string;
  formatTrack: 'commander' | 'limited';
  eventId: string;
  eventTitle: string;
  eventDate: Timestamp;
  tier: 'weekly' | 'store_special' | 'grand_prix';
  venueId: string;
  country: string;
  city: string;
  district: string;
  uid: string;
  nickname: string;
  commanderName?: string | null;
  colorIdentity?: string[];
  draftColors?: string[];
  tablesOrMatchesPlayed: number;
  wins: number;
  draws: number;
  losses: number;
  finalRank: number;
  madeTop8: boolean;
  wonEvent: boolean;
  rawParticipationPoints: number; // valorizza ogni tavolo giocato anche perdendo
  rawResultPoints: number;
  rawPlacementBonus: number;
  tierMultiplier: number;
  totalChampionshipPoints: number;
  specialBadges: string[];
  createdAt: Timestamp;
}
```

---

## 5. Algoritmi Core

### 5.1 Composizione Pod Commander (4p / 3p senza Bye)
Per $N$ giocatori attivi (`status == 'checked_in'`):
- Se $N \in \{3, 4\}$: 1 singolo tavolo da $N$ giocatori.
- Se $N = 5$: stato di avviso verso il Master con possibilità di split manuale o conferma tavolo singolo.
- Per $N \ge 6$: decomposizione esatta $N = 4a + 3b$ con:
  - $b = (4 - (N \bmod 4)) \bmod 4 \in \{0, 1, 2, 3\}$
  - $a = (N - 3b) / 4$
  - Vengono generati $a$ pod da 4 giocatori e al massimo $b \le 3$ pod da 3 giocatori posizionati nelle fasce punti più basse. **Mai pod da 5, zero Bye**.
- Nessun ordine di partenza pre-assegnato: i giocatori tirano il dado al tavolo.

### 5.2 Pairing Svizzero Anti-Rematch (Commander)
1. Ordinare i giocatori `checked_in` per `stats.points DESC`, applicando shuffle casuale controllato all'interno delle fasce a pari punti (nel Turno 1 tutti sono a 0 punti → shuffle totale).
2. Calcolare la matrice degli scontri precedenti $\text{encounters}(i, j)$ dai `matches` dei turni precedenti.
3. Creare i pod sequenziali seguendo le partizioni `[4...4, 3...3]` e applicare un'euristica di ottimizzazione locale (*2-opt swap* con finestra di fascia adiacente) che minimizza:
   $$\text{Cost} = \sum_{\text{pod}} \sum_{i < j \in \text{pod}} \text{encounters}(i, j)^2 \cdot 100 + \Delta_{\text{points}}(i, j)$$
   riducendo drasticamente i rematch senza rompere l'equilibrio di classifica; il Master conserva sempre l'override manuale drag/swap prima di pubblicare il turno.

### 5.3 Classifica e Tie-Breaker Commander
Ordine di spareggio:
1. **`points` DESC** (es. Vittoria = 5, Pareggio = 1, Sconfitta = 0, configurabile da `config/scoring`).
2. **`omwPercent` DESC**: media della percentuale punti ottenuti su punti massimi ottenibili di tutti gli avversari affrontati nei pod precedenti, applicando un **floor minimo del 25% (`0.25`)** per ciascun avversario:
   $$\text{MW\%}_k = \max\left(0.25,\ \frac{\text{points}_k}{\text{roundsPlayed}_k \cdot \text{winPoints}}\right)$$
3. **`wins` DESC**: numero di vittorie secche.
4. **`manualTieBreakRank` ASC**: override / spareggio deciso dal Master sul filo dell'8° posto.

### 5.4 Cut & Regia Top 8 Draft (Cross-Pod Single Elimination)
Quando `event.hasTop8Draft == true`:
1. Al termine dell'ultimo turno di Svizzera Commander, i primi 8 in classifica accedono alla fase `top8_draft_seating`.
2. L'app assegna casualmente gli 8 posti al tavolo di draft (`Draft Seat 1..8`).
3. Il Master avvia il Timer dedicato a Pick + Deckbuilding.
4. Avvio fase `top8_active` (Eliminazione Diretta 1v1 Best-of-3 incrociata sul tavolo secondo la regola ufficiale Draft per evitare di affrontare subito i vicini di pick):
   - **Quarti Lato A**: `QF1 (Seat 1 vs Seat 5)` · `QF2 (Seat 3 vs Seat 7)` → vincitori in `SF1`
   - **Quarti Lato B**: `QF3 (Seat 2 vs Seat 6)` · `QF4 (Seat 4 vs Seat 8)` → vincitori in `SF2`
   - **Finale**: `SF1` vs `SF2` → `FINAL`
5. In ogni match Bo3 della Top 8, il giocatore con il **piazzamento migliore nella Svizzera Commander** (`swissSeed` minore) viene marcato come `higherSeedUid` e ottiene il badge UI **"Sceglie Play/Draw (Gara 1)"**.

### 5.5 Modulo Limited Standalone (Svizzera Bo3 o Eliminazione Diretta)
Quando un evento ha `formatCategory == 'limited'` (`booster_draft` o `chaos_draft`):
- Seating casuale al tavolo + Timer Draft/Deckbuilding configurabile.
- Se `limitedStructure == 'swiss_bo3'`: pairing 1v1 Svizzera (3 turni, 50 min, punti 3/1/0, Bye automatico da 3 punti in caso di numero dispari, tie-breaker `OMW%` floor 33%, `GW%`, `OGW%`).
- Se `limitedStructure == 'single_elim_bo3'`: tabellone eliminazione diretta 1v1 Bo3 con accoppiamento incrociato sul tavolo.

### 5.6 Timer Sincronizzato Real-Time
- Il documento evento salva `timer.targetEndAt` (Server Timestamp futuro = `now + remainingSeconds`).
- Ogni client calcola il countdown localmente rispetto al delta orario stimato, evitando drift e consumi di scritture su Firestore.
- Quando il countdown raggiunge `00:00`, lo stato visivo passa ad avviso ad alto contrasto: **`00:00 — TEMPO SCADUTO · FINISCE IL TURNO ATTIVO`**.

### 5.7 Sync Scryfall 1-Click (Backoffice)
1. Dal Backoffice (`supermaster_dev` o `Global Master`), il pulsante **"Sincronizza Banlist & Game Changers da Scryfall"** esegue le query pubbliche:
   - `https://api.scryfall.com/cards/search?q=banned:commander+-is:digital+-t:conspiracy+-t:phenomenon+-t:plane+-t:scheme+-t:vanguard+-t:attraction+-t:contraption+-t:stickers+-o:"playing for ante"` (gestendo l'eventuale paginazione `has_more`).
   - `https://api.scryfall.com/cards/search?q=is:gamechanger`
2. Confronta i risultati con la collection `banlist_cards` esistente su Firestore e mostra una **schermata di diff preview** (`Nuove aggiunte`, `Rimosse da WotC`, `Già allineate`).
3. Gli override locali (`source == 'custom_override'`: `banned_pescecane` e `unbanned_pescecane`) vengono **sempre preservati**.
4. Alla conferma, esegue un `WriteBatch` su Firestore marcando i nuovi ingressi con `isNewHighlight: true` (badge `NEW`) e aggiornando `updatedAt`.

---

## 6. Firestore Security Rules (`firestore.rules`)

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {

    match /environments/{env} {
      function validEnv() {
        return env in ['dev', 'prod'];
      }

      function isSignedIn() {
        return request.auth != null;
      }

      function userPath(uid) {
        return /databases/$(database)/documents/environments/$(env)/users/$(uid);
      }

      function hasUserDoc() {
        return isSignedIn() && exists(userPath(request.auth.uid));
      }

      function userDoc() {
        return get(userPath(request.auth.uid)).data;
      }

      function isBootstrapSupermaster() {
        return isSignedIn()
          && 'email' in request.auth.token
          && request.auth.token.email.lower() == 'giradischi666@gmail.com';
      }

      function isSupermaster() {
        return validEnv() && (
          isBootstrapSupermaster()
          || (hasUserDoc() && userDoc().role == 'supermaster_dev')
        );
      }

      function isGlobalMaster() {
        return validEnv() && (
          isSupermaster()
          || (hasUserDoc() && userDoc().role == 'master' && userDoc().isGlobalMaster == true)
        );
      }

      function canManageVenue(venueId) {
        return isGlobalMaster()
          || (validEnv()
              && hasUserDoc()
              && userDoc().role == 'master'
              && venueId in userDoc().managedVenueIds);
      }

      function eventDoc(eventId) {
        return get(/databases/$(database)/documents/environments/$(env)/events/$(eventId)).data;
      }

      function canManageEvent(eventId) {
        return isGlobalMaster()
          || canManageVenue(eventDoc(eventId).venueId);
      }

      function annualChampionshipVisible() {
        return exists(/databases/$(database)/documents/environments/$(env)/config/app)
          && get(/databases/$(database)/documents/environments/$(env)/config/app).data.annualChampionshipEnabled == true;
      }

      // --- USERS ---
      match /users/{uid} {
        allow read: if validEnv() && isSignedIn()
          && (request.auth.uid == uid || isGlobalMaster() || isSupermaster() || hasUserDoc());

        allow create: if validEnv() && isSignedIn()
          && request.auth.uid == uid
          && (
            isBootstrapSupermaster()
            || (
              request.resource.data.role == 'player'
              && request.resource.data.isGlobalMaster == false
              && request.resource.data.managedVenueIds.size() == 0
            )
          );

        allow update: if isSupermaster()
          || (
            validEnv()
            && isSignedIn()
            && request.auth.uid == uid
            && request.resource.data.role == resource.data.role
            && request.resource.data.isGlobalMaster == resource.data.isGlobalMaster
            && request.resource.data.managedVenueIds == resource.data.managedVenueIds
          );

        allow delete: if isSupermaster();
      }

      // --- GLOBAL CONFIG ---
      match /config/app {
        allow read: if validEnv();
        allow write: if isSupermaster();
      }

      match /config/theme {
        allow read: if validEnv();
        allow write: if isSupermaster();
      }

      match /config/scoring {
        allow read: if validEnv();
        allow write: if isSupermaster();
      }

      match /config/rules_commander {
        allow read: if validEnv();
        allow write: if isGlobalMaster();
      }

      // --- BANLIST ---
      match /banlist_cards/{oracleId} {
        allow read: if validEnv();
        allow write: if isGlobalMaster();
      }

      // --- VENUES ---
      match /venues/{venueId} {
        allow read: if validEnv();
        allow write: if isSupermaster();
      }

      // --- SEASONS & CHAMPIONSHIP LEDGER (Isolato se flag spento) ---
      match /seasons/{seasonId} {
        allow read: if validEnv() && (isSupermaster() || annualChampionshipVisible());
        allow write: if isSupermaster();
      }

      match /championship_ledger/{ledgerId} {
        allow read: if validEnv() && (isSupermaster() || annualChampionshipVisible());
        allow create, update: if isSupermaster()
          || canManageEvent(request.resource.data.eventId);
        allow delete: if isSupermaster();
      }

      // --- EVENTS & SUBCOLLECTIONS ---
      match /events/{eventId} {
        allow read: if validEnv();
        allow create: if isGlobalMaster() || canManageVenue(request.resource.data.venueId);
        allow update, delete: if canManageEvent(eventId);

        match /registrations/{uid} {
          allow read: if validEnv();

          allow create: if canManageEvent(eventId)
            || (
              validEnv()
              && isSignedIn()
              && request.auth.uid == uid
              && request.resource.data.uid == uid
              && request.resource.data.status in ['registered', 'waitlisted']
              && request.resource.data.commanderLocked == false
              && request.resource.data.specialBadges.size() == 0
              && request.resource.data.manualTieBreakRank == null
            );

          allow update: if canManageEvent(eventId)
            || (
              validEnv()
              && isSignedIn()
              && request.auth.uid == uid
              && resource.data.commanderLocked == false
              && request.resource.data.status in ['registered', 'waitlisted', 'dropped']
              && request.resource.data.stats == resource.data.stats
              && request.resource.data.specialBadges == resource.data.specialBadges
              && request.resource.data.manualTieBreakRank == resource.data.manualTieBreakRank
              && request.resource.data.commanderLocked == resource.data.commanderLocked
            );

          allow delete: if canManageEvent(eventId)
            || (validEnv() && isSignedIn() && request.auth.uid == uid && resource.data.status in ['registered', 'waitlisted']);
        }

        match /rounds/{roundId} {
          allow read: if validEnv();
          allow write: if canManageEvent(eventId);
        }

        match /matches/{matchId} {
          allow read: if validEnv();
          allow create, delete: if canManageEvent(eventId);
          allow update: if canManageEvent(eventId)
            || (
              validEnv()
              && isSignedIn()
              && request.auth.uid in resource.data.playerUids
              && resource.data.status in ['open', 'reported_pending']
              && request.resource.data.status == 'reported_pending'
              && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['reportedProposal', 'status'])
              && request.resource.data.reportedProposal.submittedByUid == request.auth.uid
              && request.resource.data.confirmedResult == resource.data.confirmedResult
              && request.resource.data.players == resource.data.players
              && request.resource.data.playerUids == resource.data.playerUids
            );
        }

        match /announcements/{announcementId} {
          allow read: if validEnv();
          allow write: if canManageEvent(eventId);
        }
      }
    }
  }
}
```

---

## 7. Direzione Design e UX — Identità "Acciaio Low-Poly, Petrolio Pelagico & Targa Ottone"

Ispirata direttamente al trofeo fisico del **Pescecane Grand Prix** (scultura low-poly sfaccettata in alluminio spazzolato con targa ottone incisa su panno blu oceano), nettamente distinta da dashboard scure/rosse stile motorsport:

### 7.1 Sistema Visivo, Materiali e Tipografia
- **Modalità Default — `Acciaio Squalo` (Light Metallico Brutalista)** + Switch **`Abisso Marino`** (Blu Oceano Profondo, mai nero carbone):
  - `Acciaio Squalo` (default): fondo alluminio freddo `#DFE5EC` con micro-rigatura tecnica a 45°, superfici `#F5F7FA` / `#E7EDF3`, inchiostro e bordi spessi `2px solid #081521`, ombre nette dure `4px 4px 0 #081521`.
  - `Abisso Marino` (dark alternativo): fondo blu atlantico `#071826`, piastre petrolio `#0D2538`, bordi acciaio `#527693`, ombra netta `#030A11`.
- **Accento Primario & Targa Ottone Trofeo**:
  - Primario default: **Petrolio Pelagico (`#0B3954`)** (con preset testabili live nel **Theme & Accent Lab**: `Petrolio Pelagico`, `Ottone Trofeo #C8962A`, `Blu Squalo`, `Ciano Abisso`, `Arancio Boetta`, `Ardesia Corazzata`).
  - Secondario iconico: **Ottone Targa (`#C8962A`)** con rivetti d'angolo e frazione sovrapposta `20/26` (richiamo diretto all'incisione del trofeo).
- **Tipografia**:
  - Titoli Manifesto / Poster: `Archivo Black` uppercase compatto + `Space Grotesk` / `Inter` per UI.
  - Numeri, Timer, Tavoli, OMW%, Frazione `20/26` e Punti: `JetBrains Mono` con `font-variant-numeric: tabular-nums`.
- **Divieti Assoluti**: zero effetti neon/glow/RGB, zero stili fantasy/pergamena/drago, zero estetica dark-carbon/rosso F1, zero copy motivazionale cringe o spam di emoji.

### 7.2 Architettura Schermate (Mobile One-Hand & Backoffice Desktop)
- **Bottom Tab Bar (Player)**:
  1. `Evento` (Home Live: sticky card **IL TUO TAVOLO** + timer + segnalazione risultato in 2 tap + iscritti + Hub Evento + avvisi)
  2. `Regole` (Bracket 2 + House Rules + Banlist cercabile con badge `NEW` e timestamp ultimo update)
  3. `Limited` (visibile solo se `config/app.limitedSectionEnabled == true`: Draft standalone, seating, Bo3)
  4. `Campionato` (visibile **solo** se `annualChampionshipEnabled == true` oppure `role == 'supermaster_dev'`: classifiche **Commander** e **Limited** su tab rigorosamente separati + filtri `Nazione / Città / Quartiere / Negozio`)
  5. `Profilo` (Login Google/Email, Nickname, `wizardsCompanionId`, Switch Dark/Light, accesso **Backoffice** per Master/Dev)
- **Backoffice & Dev Console (Desktop-first Split Layout, operativo anche su mobile)**:
  1. **Regia Evento Live**: Banco Check-in rapido, gestione lista d'attesa, controllo Comandanti, generatore Pod 4p/3p & override drag/swap, controlli Timer (`Start / Pause / +5m / Reset`), coda conferma/override risultati tavoli, regia Top 8 Draft Cross-Pod.
  2. **Setup Evento & Hub**: creazione Grand Prix o Weekly Negozio, toggle `hasTop8Draft`, toggle `proxyPolicy`, editor blocchi Hub (Orari, Maps, Cibo/Birre, Musica, Premi) e invio annunci live.
  3. **Regolamento & Banlist Manager**: editor clausole Bracket 2, gestione Ban/Unban Custom Pescecane, **Sync 1-Click Scryfall**.
  4. **Dev Console (`supermaster_dev`)**: Feature Flags, Editor Punteggi/Moltiplicatori Campionato, Gestione Negozi (`venues`) e Ruoli Utenti, **Theme & Accent Lab** per testare dal vivo i colori di accento.

### 7.3 Architettura di Navigazione Stateful & Origin Memory (Fase 3)
Regola vincolante di UX: **ogni volta che l'utente torna indietro (browser Back, gesture mobile, pulsante `←` o uscita dal Backoffice) l'app ricorda e ripristina esattamente da dove proveniva.**
1. **Stack di Navigazione Persistito (`NavigationHistoryService`)**: tracciamento real-time dei `NavigationStart` / `NavigationEnd` con distinzione `popstate`, persistito in `sessionStorage` (`pescecane_nav_state_v1`) così il contesto di provenienza sopravvive anche a un ricaricamento pagina (`F5`).
2. **Sotto-Viste, Filtri & Dettagli Sincronizzati via URL Query Params**:
   - `EventoPage`: `?view=tables|standings|players|hub`, `?picker=1`, `?event=...`.
   - `RegolePage`: `?tab=rules|banlist`, `?filter=...`, `?q=...`, `?card=<oracleId>`.
   - `LimitedPage`: `?event=...`.
   - `CampionatoPage`: `?track=commander|limited`, `?season=`, `?country=`, `?city=`, `?district=`, `?venue=`.
   - `BackofficePage`: `?tab=regia|evento|regole|dev`, `?event=...`.
3. **Memoria Tab & Provenienza Backoffice / Login**:
   - La bottom bar di `ShellComponent` ricorda l'ultimo URL completo (inclusi i query params) visitato per ciascun tab (`lastTabUrl`), evitando di resettare la vista quando si cambia tab.
   - `lastAppUrlBeforeBackoffice` memorizza l'ultima schermata e sotto-vista app prima di entrare in `/backoffice`, così il pulsante di uscita dal Backoffice riporta al punto esatto di origine.
   - Il flusso di accesso supporta `?returnUrl=...` (sanitizzato su path interni) con redirect automatico al completamento del login Google o Email/Password, e le Route Guards attendono `auth.whenInitialized()` prima di valutare i permessi.
4. **Scroll Memory (`ScrollMemoryDirective`)**: salvataggio automatico di `scrollTop` per ogni URL su `<ion-content appScrollMemory>` e ripristino istantaneo al ritorno indietro.

---

## 8. Roadmap di Implementazione (FASE 2 & FASE 3)

Ogni milestone corrisponderà a uno o più commit atomici (Conventional Commits):

1. **M1 — Scaffold & Design System**: inizializzazione Ionic 8 + Angular Standalone/Signals + `@angular/pwa` + Firebase SDK (`angular/fire` o SDK modulare) + Design Tokens "Pescecanosa" + `firestore.rules` e `firebase.json`.
2. **M2 — Auth, Profilo & RBAC**: schermata Login (Google + Email/Password), onboarding Nickname + `wizardsCompanionId`, bootstrap `supermaster_dev` (`giradischi666@gmail.com`), Route Guards e service reattivo `AuthStore`.
3. **M3 — Backoffice Dev Console & Theme Lab**: Feature Flags (`config/app`), Theme & Accent Lab live (`config/theme`), Editor Punteggi & Moltiplicatori (`config/scoring`), Gestione `venues` e assegnazione ruoli.
4. **M4 — Regolamento Dinamico & Banlist Scryfall**: seed iniziale da `RULES.md`, pagina Regole & Banlist ricercabile con timestamp e badge `NEW`, Sync 1-Click Scryfall con diff preview, aggiunta/rimozione `banned_pescecane` e `unbanned_pescecane`.
5. **M5 — Evento Attivo, Iscrizioni & Hub**: iscrizione/disdetta 1-tap, capienza + lista d'attesa automatica, selettore Comandante (+ Partner) via Scryfall con check legale immediato, Banco Check-in Master (zero soldi), Hub Evento e bacheca annunci live.
6. **M6 — Motore Torneo Commander & Top 8 Draft**: algoritmo pod 4p/3p + pairing Svizzero anti-rematch con editor manuale, timer sincronizzato `targetEndAt`, flusso segnalazione/conferma risultati, classifica con OMW% (floor 25%), cut e bracket Top 8 Booster/Chaos Draft incrociato.
7. **M7 — Modulo Limited Standalone, Ledger Campionato Nascosto & Dual-Env Deploy**: gestione Draft standalone (Svizzera Bo3 o Elim. Diretta), scrittura automatica su `championship_ledger` a fine evento, UI Campionato (Commander/Limited separati + filtri territoriali) protetta da flag, test unitari sugli algoritmi di pairing/tie-breaker, build produzione e deploy dual-environment (`DEV` + `PROD`).
8. **Fase 3 — Hardening Navigazione Stateful, Test & Rilascio**: implementazione `NavigationHistoryService`, `BackButtonComponent`, `ScrollMemoryDirective`, sync query params su tutte le 6 pagine, guardie asincrone + `returnUrl` post-login, suite Vitest dedicata e rilascio su `pescecane-granprix-dev.web.app` e `pescecane-granprix.web.app`.

---

## 9. Architettura Dual-Environment, Git Flow (`dev` / `main`) & Pipeline di Deploy

### 9.1 Isolamento Ambienti (`DEV` vs `PROD`)
- **Unico progetto Firebase (`pescecane-granprix`)** con due siti Hosting dedicati (`.firebaserc`):
  - Target `dev` → `https://pescecane-granprix-dev.web.app` (config Angular `staging`, `src/environments/environment.dev.ts`, Firestore `/environments/dev/...`).
  - Target `prod` → `https://pescecane-granprix.web.app` (config Angular `production`, `src/environments/environment.ts`, Firestore `/environments/prod/...`).
- **Domini Autorizzati Firebase Auth**: `localhost`, `pescecane-granprix.web.app`, `pescecane-granprix.firebaseapp.com`, `pescecane-granprix-dev.web.app`, `pescecane-granprix-dev.firebaseapp.com`.
- **Protezione Popup OAuth & Service Worker PWA (`firebase.json` + `ngsw-config.json`)**:
  - Header `Cross-Origin-Opener-Policy: same-origin-allow-popups` su `**` (compatibile con `signInWithPopup` Google senza warning COOP, con fallback automatico a `signInWithRedirect` in `AuthStore` se il browser blocca i popup).
  - Header `Cache-Control: no-cache, no-store, must-revalidate` su `index.html`, `ngsw.json`, `ngsw-worker.js`, `safety-worker.js` e `manifest.webmanifest`, unito a `max-age=31536000, immutable` sui chunk con hash.
  - `ngsw-config.json` esclude `/__*` e file con estensione dai fallback di navigazione SPA.

### 9.2 Workflow Git & Runner di Rilascio
- **Branch `dev`**: sviluppo ordinario, test in sandbox e preview su `pescecane-granprix-dev.web.app`.
- **Branch `main`**: rilasci ufficiali verificati su `pescecane-granprix.web.app`.
- **Normalizzazione Line Ending (`.gitattributes`)**: LF forzato sui file testuali e flag `binary` per asset grafici/iconografici.
- **Script `scripts/deploy.mjs`**: gestisce `deploy:rules`, `deploy:dev`, `deploy:prod` e `deploy:both` imponendo commit puliti prima di `PROD` e rieseguendo i test Vitest prima dei build.
- **CI/CD (`.github/workflows/ci-deploy.yml`)**: esegue `test:ci`, `build:dev` e `build:prod` su ogni PR/push verso `dev` o `main`, con deploy automatico opzionale su Firebase Hosting quando è configurato il secret `FIREBASE_SERVICE_ACCOUNT_PESCECANE_GRANPRIX`.
