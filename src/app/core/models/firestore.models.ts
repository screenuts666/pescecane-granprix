import { Timestamp } from 'firebase/firestore';

export type UserRole = 'supermaster_dev' | 'master' | 'player';

export type EventTier = 'weekly' | 'store_special' | 'grand_prix';

export type EventStatus =
  | 'draft'
  | 'registration_open'
  | 'check_in'
  | 'swiss_active'
  | 'top8_draft_seating'
  | 'top8_active'
  | 'completed'
  | 'cancelled';

export type RoundPhase =
  | 'commander_swiss'
  | 'draft_seating'
  | 'top8_quarterfinals'
  | 'top8_semifinals'
  | 'top8_final'
  | 'limited_swiss'
  | 'limited_elim';

export type BanCardStatus =
  | 'banned_wotc'
  | 'game_changer'
  | 'banned_pescecane'
  | 'unbanned_pescecane';

export interface AppConfigDoc {
  annualChampionshipEnabled: boolean;
  limitedSectionEnabled: boolean;
  multiVenueDirectoryEnabled: boolean;
  activeFeaturedEventId: string | null;
  activeSeasonId: string;
  updatedAt?: Timestamp;
  updatedBy?: string;
}

export type VisualStyleId = 'club_sport' | 'pub_dark' | 'editorial_warm';

export interface ThemePreset {
  id: string;
  name: string;
  hex: string;
  contrastTextHex: string;
}

export interface ThemeConfigDoc {
  schemaVersion?: number;
  visualStyle?: VisualStyleId;
  defaultMode: 'dark' | 'light';
  accentColorHex: string;
  accentPresetName: string;
  presets: ThemePreset[];
  updatedAt?: Timestamp;
  updatedBy?: string;
}

export interface CommanderTournamentScoring {
  winPoints: number;
  drawPoints: number;
  lossPoints: number;
  drawReceiver: 'all_pod_players' | 'surviving_only';
  omwFloor: number;
  defaultRoundMinutes: number;
  autoScaleRoundsThreshold: number;
}

export interface LimitedTournamentScoring {
  matchWinPoints: number;
  matchDrawPoints: number;
  matchLossPoints: number;
  defaultRoundMinutes: number;
  defaultDraftMinutes: number;
  omwFloor: number;
}

export interface ScoringConfigDoc {
  commanderTournament: CommanderTournamentScoring;
  limitedTournament: LimitedTournamentScoring;
  championshipCommander: {
    participationPerTablePoints: number;
    tableWinBonus: number;
    tableDrawBonus: number;
    top8Bonus: number;
    finalistBonus: number;
    winnerBonus: number;
    tierMultipliers: Record<EventTier, number>;
    bestNWeeklyPerSeason: number | null;
  };
  championshipLimited: {
    participationPerMatchPoints: number;
    matchWinBonus: number;
    matchDrawBonus: number;
    podWinnerBonus: number;
    tierMultipliers: Record<EventTier, number>;
    bestNWeeklyPerSeason: number | null;
  };
  updatedAt?: Timestamp;
  updatedBy?: string;
}

export interface RuleSection {
  id: string;
  order: number;
  title: string;
  bodyMarkdown: string;
}

export interface CommanderRulesConfigDoc {
  bracketTarget: number;
  gameChangersMax: number;
  allowTwoCardInfiniteCombos: boolean;
  threePlusComboMinTurn: number;
  allowChainingExtraTurns: boolean;
  allowMassLandDenial: boolean;
  allowHardStax: boolean;
  genericNonLandTutorsMax: number;
  scoopPolicy: 'sorcery_speed_only' | 'anytime';
  allowIntentionalDraws: boolean;
  antiKingmaking: boolean;
  startingLife: number;
  commanderDamageThreshold: number;
  poisonThreshold: number;
  defaultProxyPolicy: 'free_color_print' | 'capped' | 'none_wpn';
  sections: RuleSection[];
  changelogNote: string;
  updatedAt?: Timestamp;
  updatedBy?: string;
}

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
  addedAt?: Timestamp;
  updatedAt?: Timestamp;
  updatedBy?: string;
}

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
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface VenueDoc {
  id: string;
  name: string;
  slug: string;
  type: 'pescecane_hq' | 'partner_store' | 'independent';
  country: string;
  city: string;
  district: string;
  address: string;
  mapsUrl: string;
  masterUids: string[];
  active: boolean;
  createdAt?: Timestamp;
}

export interface SeasonDoc {
  id: string;
  name: string;
  year: number;
  status: 'draft' | 'active' | 'archived';
  startDate: Timestamp;
  endDate: Timestamp;
}

export interface EventTimerState {
  status: 'idle' | 'running' | 'paused' | 'expired_active_turn';
  durationSeconds: number;
  remainingSecondsAtPause: number;
  targetEndAt: Timestamp | null;
  updatedBy: string;
}

export interface EventHubInfo {
  scheduleMarkdown: string;
  foodDrinksMarkdown: string;
  musicUrl: string;
  musicLabel: string;
  prizesMarkdown: string;
  venueNotesMarkdown: string;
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
  tier: EventTier;
  status: EventStatus;
  scheduledAt: Timestamp;
  maxCapacity: number | null;
  countsForChampionship: boolean;
  hasTop8Draft: boolean;
  top8DraftSubformat?: 'booster_draft' | 'chaos_draft';
  proxyPolicy: 'free_color_print' | 'capped' | 'none_wpn';
  proxyCap?: number | null;
  plannedSwissRounds: number;
  currentRoundNumber: number;
  scoringSnapshot: CommanderTournamentScoring | LimitedTournamentScoring;
  timer: EventTimerState;
  hubInfo: EventHubInfo;
  registeredCount: number;
  waitlistedCount: number;
  checkedInCount: number;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface CommanderSelection {
  name: string;
  oracleId: string;
  imageUrl: string;
  colorIdentity: string[];
}

export interface RegistrationStats {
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
}

export interface RegistrationDoc {
  uid: string;
  displayName: string;
  nickname: string;
  wizardsCompanionId?: string;
  status: 'registered' | 'waitlisted' | 'checked_in' | 'dropped';
  waitlistOrder: number;
  commander?: CommanderSelection | null;
  partnerCommander?: CommanderSelection | null;
  combinedColorIdentity: string[];
  commanderLegalityWarning?: string | null;
  draftColorsPlayed?: string[];
  commanderLocked: boolean;
  specialBadges: string[];
  droppedAtRound?: number | null;
  manualTieBreakRank?: number | null;
  stats: RegistrationStats;
  createdAt?: Timestamp;
  checkedInAt: Timestamp | null;
  updatedAt?: Timestamp;
}

export interface RoundDoc {
  id: string;
  roundNumber: number;
  phase: RoundPhase;
  status: 'pending' | 'active' | 'completed';
  startedAt: Timestamp | null;
  completedAt: Timestamp | null;
}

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
  gamesScore?: Record<string, number>;
}

export interface MatchDoc {
  id: string;
  roundId: string;
  roundNumber: number;
  phase: RoundPhase;
  tableNumber: number;
  matchType: 'commander_pod' | 'duel_bo3';
  playerUids: string[];
  players: MatchPlayerSlot[];
  higherSeedUid?: string | null;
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

export interface AnnouncementDoc {
  id: string;
  message: string;
  pinned: boolean;
  priority: 'info' | 'alert';
  authorName: string;
  createdAt?: Timestamp;
}

export interface ChampionshipLedgerDoc {
  id: string;
  seasonId: string;
  formatTrack: 'commander' | 'limited';
  eventId: string;
  eventTitle: string;
  eventDate: Timestamp;
  tier: EventTier;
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
  rawParticipationPoints: number;
  rawResultPoints: number;
  rawPlacementBonus: number;
  tierMultiplier: number;
  totalChampionshipPoints: number;
  specialBadges: string[];
  createdAt?: Timestamp;
}
