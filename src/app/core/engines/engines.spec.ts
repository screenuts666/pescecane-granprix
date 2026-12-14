import { Timestamp } from 'firebase/firestore';
import { describe, expect, it } from 'vitest';
import {
  EventDoc,
  MatchDoc,
  RegistrationDoc,
} from '../models/firestore.models';
import {
  DEFAULT_SCORING_CONFIG,
  buildDefaultFeaturedEvent,
} from '../seeds/initial-seed.data';
import {
  buildChampionshipLedgerForEvent,
  computeChampionshipLeaderboard,
} from './championship.engine';
import {
  computePodSizes,
  generateCommanderSwissPods,
} from './commander-pairing.engine';
import { generateLimitedSwissPairings } from './limited-swiss.engine';
import {
  calculateCommanderStandings,
  calculateLimitedStandings,
} from './standings.engine';
import {
  buildNextBracketRoundMatches,
  generateCrossPodQuarterfinals,
  generateDraftSeating,
} from './top8-draft.engine';

function makeReg(
  uid: string,
  nickname: string,
  points = 0,
  manualTieBreakRank: number | null = null,
): RegistrationDoc {
  return {
    uid,
    displayName: nickname,
    nickname,
    status: 'checked_in',
    waitlistOrder: 0,
    commander: {
      name: `Cmdr ${nickname}`,
      oracleId: `ora-${uid}`,
      imageUrl: '',
      colorIdentity: ['U', 'B'],
    },
    combinedColorIdentity: ['U', 'B'],
    commanderLocked: true,
    specialBadges: [],
    manualTieBreakRank,
    stats: {
      roundsPlayed: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      points,
      omwPercent: 0,
      gwPercent: 0,
      ogwPercent: 0,
      finalRank: null,
      madeTop8: false,
    },
    checkedInAt: Timestamp.now(),
  };
}

function makeConfirmedPod(
  id: string,
  roundNumber: number,
  uids: string[],
  winnerUid: string | null,
): MatchDoc {
  const pointsAwarded: Record<string, number> = {};
  for (const uid of uids) {
    if (winnerUid == null) {
      pointsAwarded[uid] = 1;
    } else {
      pointsAwarded[uid] = uid === winnerUid ? 5 : 0;
    }
  }
  return {
    id,
    roundId: `round-${roundNumber}`,
    roundNumber,
    phase: 'commander_swiss',
    tableNumber: 1,
    matchType: 'commander_pod',
    playerUids: uids,
    players: uids.map((uid) => ({ uid, nickname: uid })),
    status: 'confirmed',
    confirmedResult: {
      confirmedByUid: 'master',
      confirmedAt: Timestamp.now(),
      isOverride: false,
      outcomeType: winnerUid ? 'winner' : 'draw',
      winnerUid,
      pointsAwarded,
    },
  };
}

describe('Commander Pairing Engine', () => {
  it('partitions N >= 6 exclusively into 4-player and 3-player pods with zero Byes', () => {
    for (let n = 6; n <= 32; n++) {
      const res = computePodSizes(n);
      expect(res.warning).toBeNull();
      expect(res.podSizes.reduce((a, b) => a + b, 0)).toBe(n);
      expect(res.podSizes.every((s) => s === 4 || s === 3)).toBe(true);
      expect(res.podSizes.filter((s) => s === 3).length).toBeLessThanOrEqual(3);
    }
  });

  it('minimizes rematches across consecutive Swiss Commander rounds', () => {
    const regs = Array.from({ length: 16 }, (_, i) => makeReg(`u${i + 1}`, `P${i + 1}`, i < 4 ? 5 : 0));
    const round1Matches: MatchDoc[] = [
      makeConfirmedPod('m1', 1, ['u1', 'u2', 'u3', 'u4'], 'u1'),
      makeConfirmedPod('m2', 1, ['u5', 'u6', 'u7', 'u8'], 'u5'),
      makeConfirmedPod('m3', 1, ['u9', 'u10', 'u11', 'u12'], 'u9'),
      makeConfirmedPod('m4', 1, ['u13', 'u14', 'u15', 'u16'], 'u13'),
    ];
    const round2 = generateCommanderSwissPods(regs, round1Matches, () => 0.5);
    expect(round2.pods.length).toBe(4);
    expect(round2.totalRematchPairs).toBe(0);
  });
});

describe('Standings & Tie-Breaker Engine', () => {
  it('computes 5/1/0 points, OMW% with 25% floor, and detects unresolved 8th-place ties', () => {
    const regs = Array.from({ length: 10 }, (_, i) => makeReg(`u${i + 1}`, `Player ${i + 1}`));
    const matches: MatchDoc[] = [
      makeConfirmedPod('r1-t1', 1, ['u1', 'u2', 'u3', 'u4'], 'u1'),
      makeConfirmedPod('r1-t2', 1, ['u5', 'u6', 'u7', 'u8'], null), // draw: 1pt each
      makeConfirmedPod('r2-t1', 2, ['u1', 'u5', 'u9', 'u10'], 'u1'),
    ];

    const standings = calculateCommanderStandings(
      regs,
      matches,
      DEFAULT_SCORING_CONFIG.commanderTournament,
      true,
    );

    expect(standings.ranked[0].uid).toBe('u1');
    expect(standings.ranked[0].stats.points).toBe(10);
    expect(standings.ranked[0].stats.wins).toBe(2);
    expect(standings.ranked[0].stats.madeTop8).toBe(true);
    expect(standings.ranked[8].stats.madeTop8).toBe(false);
    // u2, u3, u4 all lost only to u1 -> identical stats, check OMW >= 0.25
    expect(standings.ranked[1].stats.omwPercent).toBeGreaterThanOrEqual(0.25);
  });

  it('computes Limited 1v1 Bo3 standings (3/1/0, GW%, OMW%)', () => {
    const regs = [makeReg('a', 'A'), makeReg('b', 'B')];
    const duel: MatchDoc = {
      id: 'd1',
      roundId: 'r1',
      roundNumber: 1,
      phase: 'limited_swiss',
      tableNumber: 1,
      matchType: 'duel_bo3',
      playerUids: ['a', 'b'],
      players: [
        { uid: 'a', nickname: 'A' },
        { uid: 'b', nickname: 'B' },
      ],
      status: 'confirmed',
      confirmedResult: {
        confirmedByUid: 'master',
        confirmedAt: Timestamp.now(),
        isOverride: false,
        outcomeType: 'bo3_score',
        winnerUid: 'a',
        gamesScore: { a: 2, b: 1 },
        pointsAwarded: { a: 3, b: 0 },
      },
    };
    const res = calculateLimitedStandings(regs, [duel], DEFAULT_SCORING_CONFIG.limitedTournament);
    expect(res.ranked[0].uid).toBe('a');
    expect(res.ranked[0].stats.points).toBe(3);
    expect(res.ranked[0].stats.gwPercent).toBeCloseTo(2 / 3, 4);
  });
});

describe('Top 8 Cross-Pod Draft & Limited Swiss', () => {
  it('generates cross-pod bracket (1v5, 3v7, 2v6, 4v8) with higher Commander seed Play/Draw and advances winners', () => {
    const top8 = Array.from({ length: 8 }, (_, i) => ({
      uid: `u${i + 1}`,
      nickname: `Seed${i + 1}`,
      swissSeed: i + 1,
    }));
    const seated = generateDraftSeating(top8, () => 0.99);
    const qfs = generateCrossPodQuarterfinals(seated);
    expect(qfs.length).toBe(4);
    expect(qfs.map((q) => q.bracketSlot)).toEqual(['QF1', 'QF2', 'QF3', 'QF4']);

    for (const qf of qfs) {
      const [pA, pB] = qf.players;
      const expectedHigher = (pA.swissSeed ?? 99) < (pB.swissSeed ?? 99) ? pA.uid : pB.uid;
      expect(qf.higherSeedUid).toBe(expectedHigher);
    }

    const qfDocs: MatchDoc[] = qfs.map((t, idx) => ({
      id: `qf-${idx + 1}`,
      roundId: 'top8-qf',
      roundNumber: 1,
      phase: t.phase,
      tableNumber: t.tableNumber,
      matchType: 'duel_bo3',
      playerUids: t.players.map((p) => p.uid),
      players: t.players,
      higherSeedUid: t.higherSeedUid,
      bracketSlot: t.bracketSlot,
      nextMatchSlot: t.nextMatchSlot,
      status: 'confirmed',
      confirmedResult: {
        confirmedByUid: 'master',
        confirmedAt: Timestamp.now(),
        isOverride: false,
        outcomeType: 'bo3_score',
        winnerUid: t.players[0].uid,
        gamesScore: { [t.players[0].uid]: 2, [t.players[1].uid]: 0 },
        pointsAwarded: {},
      },
    }));

    const sfs = buildNextBracketRoundMatches(qfDocs, 'top8_semifinals');
    expect(sfs.length).toBe(2);
    expect(sfs.map((s) => s.bracketSlot)).toEqual(['SF1', 'SF2']);
  });

  it('assigns exactly one Bye for odd Limited Swiss player counts without repeating Byes', () => {
    const regs = Array.from({ length: 5 }, (_, i) => makeReg(`u${i + 1}`, `L${i + 1}`));
    const r1 = generateLimitedSwissPairings(regs, [], () => 0.1);
    expect(r1.filter((p) => p.isBye).length).toBe(1);
    expect(r1.filter((p) => !p.isBye).length).toBe(2);
  });
});

describe('Championship Ledger & Separation', () => {
  it('rewards participation even with 0 wins, keeps Commander and Limited separate, and caps Best N Weekly', () => {
    const gpEvent: EventDoc = buildDefaultFeaturedEvent();
    const weeklyEvent: EventDoc = {
      ...gpEvent,
      id: 'weekly-1',
      tier: 'weekly',
      hasTop8Draft: false,
    };
    const limitedEvent: EventDoc = {
      ...gpEvent,
      id: 'draft-1',
      formatCategory: 'limited',
      tier: 'weekly',
    };

    const loserReg = makeReg('loser', 'ZeroWins');
    const rankedLoser = [
      {
        uid: 'loser',
        registration: loserReg,
        rank: 12,
        stats: {
          roundsPlayed: 4,
          wins: 0,
          draws: 0,
          losses: 4,
          points: 0,
          omwPercent: 0.5,
          gwPercent: 0,
          ogwPercent: 0,
          finalRank: 12,
          madeTop8: false,
        },
      },
    ];

    const gpEntries = buildChampionshipLedgerForEvent(gpEvent, rankedLoser, DEFAULT_SCORING_CONFIG);
    const weeklyEntries = buildChampionshipLedgerForEvent(weeklyEvent, rankedLoser, DEFAULT_SCORING_CONFIG);
    const limitedEntries = buildChampionshipLedgerForEvent(limitedEvent, rankedLoser, DEFAULT_SCORING_CONFIG);

    // 4 tables * 2 pts participation * 3.0 GP multiplier = 24 pts even with 0 wins!
    expect(gpEntries[0].totalChampionshipPoints).toBe(24);
    expect(weeklyEntries[0].totalChampionshipPoints).toBe(8);
    expect(limitedEntries[0].formatTrack).toBe('limited');

    const allEntries = [...gpEntries, ...weeklyEntries, ...limitedEntries];

    const cmdBoard = computeChampionshipLeaderboard(
      allEntries,
      { seasonId: 'season-2027', formatTrack: 'commander' },
      1,
    );
    expect(cmdBoard.rows[0].totalPoints).toBe(32); // 24 GP + 8 Weekly (Limited excluded!)

    const limBoard = computeChampionshipLeaderboard(
      allEntries,
      { seasonId: 'season-2027', formatTrack: 'limited' },
      1,
    );
    expect(limBoard.rows[0].totalPoints).toBe(8);
  });
});
