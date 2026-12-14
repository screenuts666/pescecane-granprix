import {
  CommanderTournamentScoring,
  LimitedTournamentScoring,
  MatchDoc,
  RegistrationDoc,
  RegistrationStats,
} from '../models/firestore.models';

export interface RankedRegistration {
  uid: string;
  registration: RegistrationDoc;
  rank: number;
  stats: RegistrationStats;
}

export interface StandingsComputationResult {
  ranked: RankedRegistration[];
  hasUnresolvedEighthPlaceTie: boolean;
}

function emptyStats(): RegistrationStats {
  return {
    roundsPlayed: 0,
    wins: 0,
    draws: 0,
    losses: 0,
    points: 0,
    omwPercent: 0,
    gwPercent: 0,
    ogwPercent: 0,
    finalRank: null,
    madeTop8: false,
  };
}

/**
 * Computes Commander Swiss standings:
 * 1. Total Points DESC
 * 2. OMW% (average opponent match win % with floor, default 25%) DESC
 * 3. Direct Wins DESC
 * 4. manualTieBreakRank ASC (Master override on Top 8 bubble)
 */
export function calculateCommanderStandings(
  registrations: RegistrationDoc[],
  matches: MatchDoc[],
  scoring: CommanderTournamentScoring,
  hasTop8Cut: boolean = true,
): StandingsComputationResult {
  const statsByUid = new Map<string, RegistrationStats>();
  const opponentsByUid = new Map<string, Set<string>>();

  for (const reg of registrations) {
    statsByUid.set(reg.uid, emptyStats());
    opponentsByUid.set(reg.uid, new Set<string>());
  }

  const confirmedPods = matches.filter(
    (m) => m.matchType === 'commander_pod' && m.status === 'confirmed' && m.confirmedResult,
  );

  for (const match of confirmedPods) {
    const res = match.confirmedResult!;
    for (const uid of match.playerUids) {
      const s = statsByUid.get(uid);
      if (!s) continue;
      s.roundsPlayed += 1;

      const awarded = res.pointsAwarded[uid];
      if (res.outcomeType === 'draw') {
        s.draws += 1;
        s.points += awarded ?? scoring.drawPoints;
      } else if (res.winnerUid === uid) {
        s.wins += 1;
        s.points += awarded ?? scoring.winPoints;
      } else {
        s.losses += 1;
        s.points += awarded ?? scoring.lossPoints;
      }

      const oppSet = opponentsByUid.get(uid);
      if (oppSet) {
        for (const otherUid of match.playerUids) {
          if (otherUid !== uid) oppSet.add(otherUid);
        }
      }
    }
  }

  // Individual Match Win % with floor
  const mwPercentByUid = new Map<string, number>();
  for (const [uid, s] of statsByUid.entries()) {
    if (s.roundsPlayed === 0 || scoring.winPoints <= 0) {
      mwPercentByUid.set(uid, scoring.omwFloor);
    } else {
      const raw = s.points / (s.roundsPlayed * scoring.winPoints);
      mwPercentByUid.set(uid, Math.max(scoring.omwFloor, Math.min(1, raw)));
    }
  }

  // OMW% per player
  for (const [uid, s] of statsByUid.entries()) {
    const opps = opponentsByUid.get(uid);
    if (!opps || opps.size === 0) {
      s.omwPercent = scoring.omwFloor;
      continue;
    }
    let total = 0;
    for (const oppUid of opps) {
      total += mwPercentByUid.get(oppUid) ?? scoring.omwFloor;
    }
    s.omwPercent = total / opps.size;
  }

  const sorted = [...registrations].sort((a, b) => {
    const sa = statsByUid.get(a.uid)!;
    const sb = statsByUid.get(b.uid)!;

    if (sb.points !== sa.points) return sb.points - sa.points;
    if (Math.abs(sb.omwPercent - sa.omwPercent) > 1e-6) return sb.omwPercent - sa.omwPercent;
    if (sb.wins !== sa.wins) return sb.wins - sa.wins;

    const ma = a.manualTieBreakRank ?? Number.MAX_SAFE_INTEGER;
    const mb = b.manualTieBreakRank ?? Number.MAX_SAFE_INTEGER;
    if (ma !== mb) return ma - mb;

    return a.nickname.localeCompare(b.nickname);
  });

  const ranked: RankedRegistration[] = sorted.map((reg, index) => {
    const rank = index + 1;
    const stats = statsByUid.get(reg.uid)!;
    stats.finalRank = rank;
    stats.madeTop8 = hasTop8Cut && rank <= 8;
    return { uid: reg.uid, registration: reg, rank, stats };
  });

  let hasUnresolvedEighthPlaceTie = false;
  if (hasTop8Cut && ranked.length > 8) {
    const eighth = ranked[7];
    const ninth = ranked[8];
    const tiedOnMetrics =
      eighth.stats.points === ninth.stats.points &&
      Math.abs(eighth.stats.omwPercent - ninth.stats.omwPercent) < 1e-6 &&
      eighth.stats.wins === ninth.stats.wins;
    if (
      tiedOnMetrics &&
      (eighth.registration.manualTieBreakRank == null ||
        ninth.registration.manualTieBreakRank == null)
    ) {
      hasUnresolvedEighthPlaceTie = true;
    }
  }

  return { ranked, hasUnresolvedEighthPlaceTie };
}

/**
 * Computes 1v1 Bo3 Limited Swiss standings (OMW% floor 33%, GW%, OGW%).
 */
export function calculateLimitedStandings(
  registrations: RegistrationDoc[],
  matches: MatchDoc[],
  scoring: LimitedTournamentScoring,
): StandingsComputationResult {
  const statsByUid = new Map<string, RegistrationStats>();
  const opponentsByUid = new Map<string, string[]>();
  const gameCountsByUid = new Map<string, { won: number; played: number }>();

  for (const reg of registrations) {
    statsByUid.set(reg.uid, emptyStats());
    opponentsByUid.set(reg.uid, []);
    gameCountsByUid.set(reg.uid, { won: 0, played: 0 });
  }

  const confirmedDuels = matches.filter(
    (m) => m.matchType === 'duel_bo3' && m.status === 'confirmed' && m.confirmedResult,
  );

  for (const match of confirmedDuels) {
    const res = match.confirmedResult!;
    const gamesScore = res.gamesScore ?? {};
    const totalGamesInMatch = Object.values(gamesScore).reduce((acc, g) => acc + g, 0);

    for (const uid of match.playerUids) {
      const s = statsByUid.get(uid);
      const gc = gameCountsByUid.get(uid);
      if (!s || !gc) continue;

      s.roundsPlayed += 1;
      const gWon = gamesScore[uid] ?? (res.winnerUid === uid ? 2 : 0);
      const gPlayed = totalGamesInMatch > 0 ? totalGamesInMatch : 2;
      gc.won += gWon;
      gc.played += gPlayed;

      if (res.outcomeType === 'draw') {
        s.draws += 1;
        s.points += res.pointsAwarded[uid] ?? scoring.matchDrawPoints;
      } else if (res.winnerUid === uid) {
        s.wins += 1;
        s.points += res.pointsAwarded[uid] ?? scoring.matchWinPoints;
      } else {
        s.losses += 1;
        s.points += res.pointsAwarded[uid] ?? scoring.matchLossPoints;
      }

      const oppList = opponentsByUid.get(uid);
      if (oppList) {
        for (const otherUid of match.playerUids) {
          if (otherUid !== uid) oppList.push(otherUid);
        }
      }
    }
  }

  const mwByUid = new Map<string, number>();
  const gwByUid = new Map<string, number>();

  for (const [uid, s] of statsByUid.entries()) {
    const mw =
      s.roundsPlayed > 0 && scoring.matchWinPoints > 0
        ? Math.max(scoring.omwFloor, Math.min(1, s.points / (s.roundsPlayed * scoring.matchWinPoints)))
        : scoring.omwFloor;
    mwByUid.set(uid, mw);

    const gc = gameCountsByUid.get(uid)!;
    const gw = gc.played > 0 ? Math.max(scoring.omwFloor, Math.min(1, gc.won / gc.played)) : scoring.omwFloor;
    gwByUid.set(uid, gw);
    s.gwPercent = gw;
  }

  for (const [uid, s] of statsByUid.entries()) {
    const opps = opponentsByUid.get(uid) ?? [];
    if (opps.length === 0) {
      s.omwPercent = scoring.omwFloor;
      s.ogwPercent = scoring.omwFloor;
      continue;
    }
    let sumMw = 0;
    let sumGw = 0;
    for (const oppUid of opps) {
      sumMw += mwByUid.get(oppUid) ?? scoring.omwFloor;
      sumGw += gwByUid.get(oppUid) ?? scoring.omwFloor;
    }
    s.omwPercent = sumMw / opps.length;
    s.ogwPercent = sumGw / opps.length;
  }

  const sorted = [...registrations].sort((a, b) => {
    const sa = statsByUid.get(a.uid)!;
    const sb = statsByUid.get(b.uid)!;
    if (sb.points !== sa.points) return sb.points - sa.points;
    if (Math.abs(sb.omwPercent - sa.omwPercent) > 1e-6) return sb.omwPercent - sa.omwPercent;
    if (Math.abs(sb.gwPercent - sa.gwPercent) > 1e-6) return sb.gwPercent - sa.gwPercent;
    if (Math.abs(sb.ogwPercent - sa.ogwPercent) > 1e-6) return sb.ogwPercent - sa.ogwPercent;
    return a.nickname.localeCompare(b.nickname);
  });

  const ranked: RankedRegistration[] = sorted.map((reg, idx) => {
    const stats = statsByUid.get(reg.uid)!;
    stats.finalRank = idx + 1;
    return { uid: reg.uid, registration: reg, rank: idx + 1, stats };
  });

  return { ranked, hasUnresolvedEighthPlaceTie: false };
}
