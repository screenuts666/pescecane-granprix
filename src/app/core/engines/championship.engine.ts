import { Timestamp } from 'firebase/firestore';
import {
  ChampionshipLedgerDoc,
  EventDoc,
  EventTier,
  ScoringConfigDoc,
} from '../models/firestore.models';
import { RankedRegistration } from './standings.engine';

export interface ChampionshipFilter {
  seasonId: string;
  formatTrack: 'commander' | 'limited'; // NEVER mixed!
  country?: string;
  city?: string;
  district?: string;
  venueId?: string;
}

export interface ChampionshipPlayerRow {
  rank: number;
  uid: string;
  nickname: string;
  totalPoints: number;
  eventsPlayed: number;
  tablesOrMatchesPlayed: number;
  wins: number;
  draws: number;
  losses: number;
  top8Count: number;
  eventWins: number;
  participationPointsTotal: number;
  mainCommander?: string | null;
  mainColorIdentity?: string[];
  specialBadges: string[];
}

export interface MetaStatItem {
  label: string;
  count: number;
  wins: number;
  colorIdentity?: string[];
}

export interface ChampionshipLeaderboardResult {
  rows: ChampionshipPlayerRow[];
  metaCommanders: MetaStatItem[];
  colorCounts: Record<string, number>;
  totalEventsCount: number;
}

/**
 * Generates deterministic ChampionshipLedgerDoc rows for a completed event.
 * Commander and Limited tracks remain strictly separated.
 * Participation points ensure players earn championship progress even if they lose every table.
 */
export function buildChampionshipLedgerForEvent(
  event: EventDoc,
  rankedList: RankedRegistration[],
  scoring: ScoringConfigDoc,
  championUid: string | null = null,
  finalistUids: string[] = [],
): ChampionshipLedgerDoc[] {
  const formatTrack = event.formatCategory;
  const now = Timestamp.now();

  return rankedList
    .filter((item) => item.stats.roundsPlayed > 0)
    .map((item) => {
      const reg = item.registration;
      const s = item.stats;
      const madeTop8 = s.madeTop8 || item.rank <= 8 && event.hasTop8Draft;
      const wonEvent =
        championUid != null ? item.uid === championUid : item.rank === 1;
      const isFinalist = finalistUids.includes(item.uid);

      let rawParticipation = 0;
      let rawResult = 0;
      let rawPlacement = 0;
      let multiplier = 1;

      if (formatTrack === 'commander') {
        const cfg = scoring.championshipCommander;
        multiplier = cfg.tierMultipliers[event.tier] ?? 1;
        rawParticipation = s.roundsPlayed * cfg.participationPerTablePoints;
        rawResult = s.wins * cfg.tableWinBonus + s.draws * cfg.tableDrawBonus;
        if (madeTop8) rawPlacement += cfg.top8Bonus;
        if (isFinalist) rawPlacement += cfg.finalistBonus;
        if (wonEvent) rawPlacement += cfg.winnerBonus;
      } else {
        const cfg = scoring.championshipLimited;
        multiplier = cfg.tierMultipliers[event.tier] ?? 1;
        rawParticipation = s.roundsPlayed * cfg.participationPerMatchPoints;
        rawResult = s.wins * cfg.matchWinBonus + s.draws * cfg.matchDrawBonus;
        if (wonEvent) rawPlacement += cfg.podWinnerBonus;
      }

      const totalChampionshipPoints = Math.round(
        (rawParticipation + rawResult + rawPlacement) * multiplier * 100,
      ) / 100;

      return {
        id: `${event.seasonId}_${formatTrack}_${event.id}_${item.uid}`,
        seasonId: event.seasonId,
        formatTrack,
        eventId: event.id,
        eventTitle: event.title,
        eventDate: event.scheduledAt ?? now,
        tier: event.tier,
        venueId: event.venueId,
        country: event.locationMeta.country,
        city: event.locationMeta.city,
        district: event.locationMeta.district,
        uid: item.uid,
        nickname: reg.nickname || reg.displayName,
        commanderName: reg.commander?.name ?? null,
        colorIdentity: reg.combinedColorIdentity ?? [],
        draftColors: reg.draftColorsPlayed ?? [],
        tablesOrMatchesPlayed: s.roundsPlayed,
        wins: s.wins,
        draws: s.draws,
        losses: s.losses,
        finalRank: item.rank,
        madeTop8,
        wonEvent,
        rawParticipationPoints: rawParticipation,
        rawResultPoints: rawResult,
        rawPlacementBonus: rawPlacement,
        tierMultiplier: multiplier,
        totalChampionshipPoints,
        specialBadges: reg.specialBadges ?? [],
        createdAt: now,
      };
    });
}

export function computeChampionshipLeaderboard(
  entries: ChampionshipLedgerDoc[],
  filter: ChampionshipFilter,
  bestNWeeklyLimit: number | null,
): ChampionshipLeaderboardResult {
  const filtered = entries.filter((e) => {
    if (e.seasonId !== filter.seasonId) return false;
    if (e.formatTrack !== filter.formatTrack) return false;
    if (filter.country && e.country !== filter.country) return false;
    if (filter.city && e.city !== filter.city) return false;
    if (filter.district && e.district !== filter.district) return false;
    if (filter.venueId && e.venueId !== filter.venueId) return false;
    return true;
  });

  const byPlayer = new Map<string, ChampionshipLedgerDoc[]>();
  const distinctEvents = new Set<string>();
  const commanderStats = new Map<string, MetaStatItem>();
  const colorCounts: Record<string, number> = { W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 };

  for (const entry of filtered) {
    distinctEvents.add(entry.eventId);
    const list = byPlayer.get(entry.uid) ?? [];
    list.push(entry);
    byPlayer.set(entry.uid, list);

    if (entry.formatTrack === 'commander' && entry.commanderName) {
      const existing = commanderStats.get(entry.commanderName) ?? {
        label: entry.commanderName,
        count: 0,
        wins: 0,
        colorIdentity: entry.colorIdentity ?? [],
      };
      existing.count += 1;
      existing.wins += entry.wins;
      commanderStats.set(entry.commanderName, existing);
    }

    const colors =
      entry.formatTrack === 'commander'
        ? entry.colorIdentity ?? []
        : entry.draftColors ?? [];
    if (colors.length === 0 && entry.formatTrack === 'commander' && entry.commanderName) {
      colorCounts['C'] += 1;
    } else {
      for (const c of colors) {
        colorCounts[c] = (colorCounts[c] ?? 0) + 1;
      }
    }
  }

  const rows: ChampionshipPlayerRow[] = [];

  for (const [uid, playerEntries] of byPlayer.entries()) {
    const weeklyEntries = playerEntries
      .filter((e) => e.tier === 'weekly')
      .sort((a, b) => b.totalChampionshipPoints - a.totalChampionshipPoints);
    const nonWeeklyEntries = playerEntries.filter((e) => e.tier !== 'weekly');

    const countedWeekly =
      bestNWeeklyLimit != null && bestNWeeklyLimit > 0
        ? weeklyEntries.slice(0, bestNWeeklyLimit)
        : weeklyEntries;

    const counted = [...countedWeekly, ...nonWeeklyEntries];
    const totalPoints =
      Math.round(
        counted.reduce((acc, e) => acc + e.totalChampionshipPoints, 0) * 100,
      ) / 100;

    let tablesOrMatchesPlayed = 0;
    let wins = 0;
    let draws = 0;
    let losses = 0;
    let top8Count = 0;
    let eventWins = 0;
    let participationPointsTotal = 0;
    const badgeSet = new Set<string>();
    const cmdFreq = new Map<string, { count: number; colors: string[] }>();

    for (const e of playerEntries) {
      tablesOrMatchesPlayed += e.tablesOrMatchesPlayed;
      wins += e.wins;
      draws += e.draws;
      losses += e.losses;
      if (e.madeTop8) top8Count += 1;
      if (e.wonEvent) eventWins += 1;
      participationPointsTotal += e.rawParticipationPoints * e.tierMultiplier;
      for (const b of e.specialBadges) badgeSet.add(b);
      if (e.commanderName) {
        const cur = cmdFreq.get(e.commanderName) ?? {
          count: 0,
          colors: e.colorIdentity ?? [],
        };
        cur.count += 1;
        cmdFreq.set(e.commanderName, cur);
      }
    }

    let mainCommander: string | null = null;
    let mainColorIdentity: string[] = [];
    let maxCmdCount = -1;
    for (const [cmd, info] of cmdFreq.entries()) {
      if (info.count > maxCmdCount) {
        maxCmdCount = info.count;
        mainCommander = cmd;
        mainColorIdentity = info.colors;
      }
    }

    const latestNickname = playerEntries[playerEntries.length - 1].nickname;
    rows.push({
      rank: 0,
      uid,
      nickname: latestNickname,
      totalPoints,
      eventsPlayed: playerEntries.length,
      tablesOrMatchesPlayed,
      wins,
      draws,
      losses,
      top8Count,
      eventWins,
      participationPointsTotal: Math.round(participationPointsTotal * 100) / 100,
      mainCommander,
      mainColorIdentity,
      specialBadges: [...badgeSet],
    });
  }

  rows.sort((a, b) => {
    if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
    if (b.eventWins !== a.eventWins) return b.eventWins - a.eventWins;
    if (b.wins !== a.wins) return b.wins - a.wins;
    return a.nickname.localeCompare(b.nickname);
  });

  rows.forEach((r, idx) => {
    r.rank = idx + 1;
  });

  const metaCommanders = [...commanderStats.values()].sort(
    (a, b) => b.count - a.count || b.wins - a.wins,
  );

  return {
    rows,
    metaCommanders,
    colorCounts,
    totalEventsCount: distinctEvents.size,
  };
}
