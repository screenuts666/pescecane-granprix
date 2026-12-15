import { Timestamp } from 'firebase/firestore';
import {
  AppConfigDoc,
  BanlistCardDoc,
  CommanderRulesConfigDoc,
  EventDoc,
  ScoringConfigDoc,
  SeasonDoc,
  ThemeConfigDoc,
  ThemePreset,
  VenueDoc,
} from '../models/firestore.models';

export const THEME_PRESETS: ThemePreset[] = [
  { id: 'pelagic-sky', name: 'Azzurro Oceano', hex: '#2196F3', contrastTextHex: '#FFFFFF' },
  { id: 'trophy-gold', name: 'Oro Trofeo', hex: '#E2B04A', contrastTextHex: '#08111E' },
  { id: 'royal-cobalt', name: 'Blu Cobalto', hex: '#0B5CAD', contrastTextHex: '#FFFFFF' },
  { id: 'emerald-table', name: 'Verde Tavolo', hex: '#10B981', contrastTextHex: '#06281E' },
  { id: 'teal-circolo', name: 'Ottanio Circolo', hex: '#123C52', contrastTextHex: '#FFFFFF' },
  { id: 'amber-flare', name: 'Ambra Calda', hex: '#D97706', contrastTextHex: '#FFFFFF' },
];

export const DEFAULT_APP_CONFIG: AppConfigDoc = {
  annualChampionshipEnabled: false,
  limitedSectionEnabled: true,
  multiVenueDirectoryEnabled: false,
  activeFeaturedEventId: 'pescecane-gp-2',
  activeSeasonId: 'season-2027',
};

export const DEFAULT_THEME_CONFIG: ThemeConfigDoc = {
  schemaVersion: 4,
  visualStyle: 'pub_dark',
  defaultMode: 'dark',
  accentColorHex: '#2196F3',
  accentPresetName: 'Azzurro Oceano',
  presets: THEME_PRESETS,
};

export const DEFAULT_SCORING_CONFIG: ScoringConfigDoc = {
  commanderTournament: {
    winPoints: 5,
    drawPoints: 1,
    lossPoints: 0,
    drawReceiver: 'all_pod_players',
    omwFloor: 0.25,
    defaultRoundMinutes: 75,
    autoScaleRoundsThreshold: 16,
  },
  limitedTournament: {
    matchWinPoints: 3,
    matchDrawPoints: 1,
    matchLossPoints: 0,
    defaultRoundMinutes: 50,
    defaultDraftMinutes: 45,
    omwFloor: 0.33,
  },
  championshipCommander: {
    participationPerTablePoints: 2,
    tableWinBonus: 5,
    tableDrawBonus: 1,
    top8Bonus: 4,
    finalistBonus: 3,
    winnerBonus: 5,
    tierMultipliers: {
      weekly: 1.0,
      store_special: 1.5,
      grand_prix: 3.0,
    },
    bestNWeeklyPerSeason: 8,
  },
  championshipLimited: {
    participationPerMatchPoints: 2,
    matchWinBonus: 3,
    matchDrawBonus: 1,
    podWinnerBonus: 4,
    tierMultipliers: {
      weekly: 1.0,
      store_special: 1.5,
      grand_prix: 3.0,
    },
    bestNWeeklyPerSeason: 8,
  },
};

export const DEFAULT_COMMANDER_RULES: CommanderRulesConfigDoc = {
  bracketTarget: 2,
  gameChangersMax: 0,
  allowTwoCardInfiniteCombos: false,
  threePlusComboMinTurn: 7,
  allowChainingExtraTurns: false,
  allowMassLandDenial: false,
  allowHardStax: false,
  genericNonLandTutorsMax: 0,
  scoopPolicy: 'sorcery_speed_only',
  allowIntentionalDraws: false,
  antiKingmaking: true,
  startingLife: 40,
  commanderDamageThreshold: 21,
  poisonThreshold: 10,
  defaultProxyPolicy: 'free_color_print',
  changelogNote:
    'Seed iniziale Bracket 2 Pescecane + Banlist WotC aggiornata al 14/12/2026 (49 ban WotC + 53 Game Changers esclusi).',
  sections: [
    {
      id: 'sec-structure',
      order: 1,
      title: '1. Struttura Torneo & Check-in',
      bodyMarkdown:
        '- Dichiarazione del solo Comandante (+ Partner/Background) in 1 tap, zero liste da 99 carte.\n- Nessun pagamento gestito in app: quota e contributo si regolano al banco check-in.\n- Solo i giocatori spuntati come "Check-in presente" entrano nei pod del Turno 1.\n- Turni Svizzera Commander scalabili (<=16 giocatori: 3 turni, >16 giocatori: 4 turni), pod da 4 giocatori e ultimi tavoli da 3 se non multipli di 4 (mai pod da 5, nessun Bye).\n- Ordine di partenza al tavolo deciso col tiro di dado.',
    },
    {
      id: 'sec-scoring',
      order: 2,
      title: '2. Punteggi, Timer & Tie-Breaker',
      bodyMarkdown:
        '- Vittoria: 5 pt | Pareggio: 1 pt a tutto il tavolo | Sconfitta: 0 pt.\n- Timer turno Commander: 75 minuti. Allo scadere (00:00) finisce solo il turno del giocatore attivo, poi se nessuno ha vinto è Pareggio.\n- Tie-breaker: 1° Punti totali -> 2° OMW% (floor 25%) -> 3° Vittorie secche -> 4° Spareggio Master per l\'8° posto.',
    },
    {
      id: 'sec-fairplay',
      order: 3,
      title: '3. Condotta al Tavolo & Fair Play',
      bodyMarkdown:
        '- Divieto di Patte Intenzionali (No ID).\n- Concessione (Scoop) consentita solo nel proprio turno a velocità stregoneria (pila vuota), salvo reali emergenze personali.\n- Regola Anti-Kingmaking: gioca sempre per massimizzare le tue chance di vittoria o sopravvivenza.',
    },
    {
      id: 'sec-bracket2',
      order: 4,
      title: '4. Deckbuilding Bracket 2 & House Rules',
      bodyMarkdown:
        '- Bracket 2 puro: ZERO carte dalla lista Game Changers.\n- Vietate combo infinite a 2 carte; combo/sinergie risolutive a 3+ carte ammesse solo dal Turno 7+.\n- Vietato concatenare/riciclare turni extra.\n- Vietato ogni Mass Land Denial, hard-lock Stax e qualsiasi tutore generico non-terra (ramp terre ammesso).\n- Proxy libere sul Grand Prix solo con stampe a colori nitide, leggibili e indistinguibili nelle bustine (disattivabile per singolo evento/negozio).',
    },
    {
      id: 'sec-top8',
      order: 5,
      title: '5. Top 8 Booster / Chaos Draft',
      bodyMarkdown:
        '- I migliori 8 accedono al tavolo Draft unico (ciascuno tiene le carte draftate).\n- Seating casuale 1-8 + timer pick/deckbuilding (min 40 carte).\n- Eliminazione diretta 1v1 Bo3 incrociata sul tavolo: Seat 1v5, 3v7, 2v6, 4v8.\n- Il giocatore con il piazzamento Svizzera migliore sceglie Play/Draw in Gara 1.',
    },
  ],
};

export const WOTC_BANNED_COMMANDER_NAMES: string[] = [
  'Ancestral Recall',
  'Balance',
  'Black Lotus',
  'Channel',
  'Chaos Orb',
  'Cleanse',
  'Crusade',
  'Dockside Extortionist',
  'Emrakul, the Aeons Torn',
  "Erayo, Soratami Ascendant // Erayo's Essence",
  'Falling Star',
  'Fastbond',
  'Flash',
  'Golos, Tireless Pilgrim',
  'Griselbrand',
  'Hullbreacher',
  'Imprison',
  'Invoke Prejudice',
  'Iona, Shield of Emeria',
  'Jeweled Lotus',
  'Jihad',
  'Karakas',
  'Leovold, Emissary of Trest',
  'Library of Alexandria',
  'Limited Resources',
  'Mana Crypt',
  'Mox Emerald',
  'Mox Jet',
  'Mox Pearl',
  'Mox Ruby',
  'Mox Sapphire',
  'Nadu, Winged Wisdom',
  'Paradox Engine',
  'Pradesh Gypsies',
  'Primeval Titan',
  'Prophet of Kruphix',
  'Recurring Nightmare',
  'Rofellos, Llanowar Emissary',
  'Shahrazad',
  'Stone-Throwing Devils',
  'Sundering Titan',
  'Sylvan Primordial',
  'Time Vault',
  'Time Walk',
  'Tinker',
  'Tolarian Academy',
  'Trade Secrets',
  'Upheaval',
  "Yawgmoth's Bargain",
];

export const GAME_CHANGER_NAMES: string[] = [
  'Ad Nauseam',
  'Ancient Tomb',
  'Aura Shards',
  'Biorhythm',
  "Bolas's Citadel",
  'Braids, Cabal Minion',
  'Chrome Mox',
  'Coalition Victory',
  'Consecrated Sphinx',
  'Crop Rotation',
  'Cyclonic Rift',
  'Demonic Tutor',
  'Drannith Magistrate',
  'Enlightened Tutor',
  'Farewell',
  'Field of the Dead',
  'Fierce Guardianship',
  'Force of Will',
  "Gaea's Cradle",
  'Gamble',
  'Gifts Ungiven',
  'Glacial Chasm',
  'Grand Arbiter Augustin IV',
  'Grim Monolith',
  'Humility',
  'Imperial Seal',
  'Intuition',
  "Jeska's Will",
  "Lion's Eye Diamond",
  'Mana Vault',
  "Mishra's Workshop",
  'Mox Diamond',
  'Mystical Tutor',
  'Narset, Parter of Veils',
  'Natural Order',
  'Necropotence',
  'Notion Thief',
  'Opposition Agent',
  'Orcish Bowmasters',
  'Panoptic Mirror',
  'Rhystic Study',
  'Seedborn Muse',
  "Serra's Sanctum",
  'Smothering Tithe',
  'Survival of the Fittest',
  "Teferi's Protection",
  "Tergrid, God of Fright // Tergrid's Lantern",
  "Thassa's Oracle",
  'The One Ring',
  'The Tabernacle at Pendrell Vale',
  'Underworld Breach',
  'Vampiric Tutor',
  'Worldly Tutor',
];

export function slugifyCardKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function buildInitialBanlistCards(): BanlistCardDoc[] {
  const now = Timestamp.now();
  const bannedDocs: BanlistCardDoc[] = WOTC_BANNED_COMMANDER_NAMES.map((name) => ({
    oracleId: `seed-ban-${slugifyCardKey(name)}`,
    scryfallId: '',
    name,
    imageUrl: '',
    manaCost: '',
    typeLine: 'Banned in Commander (WotC)',
    status: 'banned_wotc',
    source: 'scryfall_sync',
    isNewHighlight: false,
    highlightUntil: null,
    reasonNote: 'Banlist ufficiale Commander WotC',
    addedAt: now,
    updatedAt: now,
    updatedBy: 'seed',
  }));

  const gcDocs: BanlistCardDoc[] = GAME_CHANGER_NAMES.map((name) => ({
    oracleId: `seed-gc-${slugifyCardKey(name)}`,
    scryfallId: '',
    name,
    imageUrl: '',
    manaCost: '',
    typeLine: 'Game Changer (Esclusa in Bracket 2)',
    status: 'game_changer',
    source: 'scryfall_sync',
    isNewHighlight: false,
    highlightUntil: null,
    reasonNote: 'Lista ufficiale Game Changers (0 ammessi in Bracket 2)',
    addedAt: now,
    updatedAt: now,
    updatedBy: 'seed',
  }));

  return [...bannedDocs, ...gcDocs];
}

export const DEFAULT_VENUE: VenueDoc = {
  id: 'pescecane-hq',
  name: 'Pescecane HQ — Circolo Principale',
  slug: 'pescecane-hq',
  type: 'pescecane_hq',
  country: 'IT',
  city: 'Milano',
  district: 'Centro',
  address: 'Via da definire nell\'Hub Evento',
  mapsUrl: 'https://maps.google.com',
  masterUids: [],
  active: true,
};

export function buildDefaultSeason(): SeasonDoc {
  return {
    id: 'season-2027',
    name: 'Stagione Pescecane 2027',
    year: 2027,
    status: 'active',
    startDate: Timestamp.fromDate(new Date('2026-12-01T00:00:00Z')),
    endDate: Timestamp.fromDate(new Date('2027-12-31T23:59:59Z')),
  };
}

export function buildDefaultFeaturedEvent(): EventDoc {
  const now = Timestamp.now();
  return {
    id: 'pescecane-gp-2',
    title: '2° Pescecane Grand Prix',
    slug: 'pescecane-gp-2',
    seasonId: 'season-2027',
    venueId: 'pescecane-hq',
    locationMeta: {
      country: 'IT',
      city: 'Milano',
      district: 'Centro',
      venueName: DEFAULT_VENUE.name,
      address: DEFAULT_VENUE.address,
      mapsUrl: DEFAULT_VENUE.mapsUrl,
    },
    formatCategory: 'commander',
    tier: 'grand_prix',
    status: 'registration_open',
    scheduledAt: Timestamp.fromDate(new Date('2027-01-17T10:30:00+01:00')),
    maxCapacity: 32,
    countsForChampionship: true,
    hasTop8Draft: true,
    top8DraftSubformat: 'booster_draft',
    proxyPolicy: 'free_color_print',
    proxyCap: null,
    plannedSwissRounds: 4,
    currentRoundNumber: 0,
    scoringSnapshot: DEFAULT_SCORING_CONFIG.commanderTournament,
    timer: {
      status: 'idle',
      durationSeconds: 75 * 60,
      remainingSecondsAtPause: 75 * 60,
      targetEndAt: null,
      updatedBy: 'seed',
    },
    hubInfo: {
      scheduleMarkdown:
        '10:00 Apertura porte & Check-in al banco\n10:45 Chiusura check-in & Start Turno 1\n13:15 Pausa pranzo\n17:30 Cut & Top 8 Booster Draft',
      foodDrinksMarkdown: 'Birre artigianali, bibite fredde e panini caldi disponibili in sala.',
      musicUrl: '',
      musicLabel: 'Playlist Sala Pescecane',
      prizesMarkdown:
        'Top 8 Draft con carte che restano ai giocatori + montepremi in buste/buoni per Top 8 e premi speciali di serata.',
      venueNotesMarkdown: 'Nessun pagamento in app: tutto si regola direttamente al banco check-in.',
    },
    registeredCount: 0,
    waitlistedCount: 0,
    checkedInCount: 0,
    createdBy: 'seed',
    createdAt: now,
    updatedAt: now,
  };
}
