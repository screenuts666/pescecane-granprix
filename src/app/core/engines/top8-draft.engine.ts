import { MatchDoc, MatchPlayerSlot } from '../models/firestore.models';

export interface Top8SeedPlayer {
  uid: string;
  nickname: string;
  swissSeed: number; // 1..8
  commanderName?: string;
  colorIdentity?: string[];
}

export interface SeatedDraftPlayer extends Top8SeedPlayer {
  draftSeat: number; // 1..8
}

/**
 * Randomly assigns Draft Seats 1..N (standard 8) while preserving Swiss Commander seed.
 */
export function generateDraftSeating(
  topPlayers: Top8SeedPlayer[],
  randomFn: () => number = Math.random,
): SeatedDraftPlayer[] {
  const pool = [...topPlayers];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(randomFn() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.map((p, idx) => ({
    ...p,
    draftSeat: idx + 1,
  }));
}

export interface BracketMatchTemplate {
  tableNumber: number;
  roundNumber: number;
  phase: 'top8_quarterfinals' | 'top8_semifinals' | 'top8_final';
  bracketSlot: 'QF1' | 'QF2' | 'QF3' | 'QF4' | 'SF1' | 'SF2' | 'FINAL';
  nextMatchSlot: 'SF1' | 'SF2' | 'FINAL' | null;
  players: MatchPlayerSlot[];
  higherSeedUid: string | null;
}

/**
 * Official Cross-Pod Draft Bracket:
 * Side A: QF1 (Seat 1 vs Seat 5) + QF2 (Seat 3 vs Seat 7) -> SF1
 * Side B: QF3 (Seat 2 vs Seat 6) + QF4 (Seat 4 vs Seat 8) -> SF2
 * Final: SF1 vs SF2 -> FINAL
 * Higher Commander Swiss Seed (lower swissSeed number) chooses Play/Draw in Game 1.
 */
export function generateCrossPodQuarterfinals(
  seatedPlayers: SeatedDraftPlayer[],
): BracketMatchTemplate[] {
  const bySeat = new Map<number, SeatedDraftPlayer>();
  for (const p of seatedPlayers) {
    bySeat.set(p.draftSeat, p);
  }

  const pairDefs: Array<{
    slot: 'QF1' | 'QF2' | 'QF3' | 'QF4';
    next: 'SF1' | 'SF2';
    seatA: number;
    seatB: number;
    tableNumber: number;
  }> = [
    { slot: 'QF1', next: 'SF1', seatA: 1, seatB: 5, tableNumber: 1 },
    { slot: 'QF2', next: 'SF1', seatA: 3, seatB: 7, tableNumber: 2 },
    { slot: 'QF3', next: 'SF2', seatA: 2, seatB: 6, tableNumber: 3 },
    { slot: 'QF4', next: 'SF2', seatA: 4, seatB: 8, tableNumber: 4 },
  ];

  const templates: BracketMatchTemplate[] = [];
  for (const def of pairDefs) {
    const a = bySeat.get(def.seatA);
    const b = bySeat.get(def.seatB);
    if (!a || !b) continue;

    const higher = a.swissSeed <= b.swissSeed ? a : b;
    templates.push({
      tableNumber: def.tableNumber,
      roundNumber: 1,
      phase: 'top8_quarterfinals',
      bracketSlot: def.slot,
      nextMatchSlot: def.next,
      players: [a, b].map((p) => ({
        uid: p.uid,
        nickname: p.nickname,
        swissSeed: p.swissSeed,
        draftSeat: p.draftSeat,
        commanderName: p.commanderName,
        colorIdentity: p.colorIdentity,
      })),
      higherSeedUid: higher.uid,
    });
  }

  return templates;
}

export function buildNextBracketRoundMatches(
  allBracketMatches: MatchDoc[],
  targetSlotPhase: 'top8_semifinals' | 'top8_final',
): BracketMatchTemplate[] {
  const bySlot = new Map<string, MatchDoc>();
  for (const m of allBracketMatches) {
    if (m.bracketSlot) {
      bySlot.set(m.bracketSlot, m);
    }
  }

  const winnerSlotOf = (slotName: string): MatchPlayerSlot | null => {
    const m = bySlot.get(slotName);
    const winnerUid = m?.confirmedResult?.winnerUid;
    if (!m || !winnerUid) return null;
    return m.players.find((p) => p.uid === winnerUid) ?? null;
  };

  if (targetSlotPhase === 'top8_semifinals') {
    const sfDefs: Array<{
      slot: 'SF1' | 'SF2';
      fromA: 'QF1' | 'QF3';
      fromB: 'QF2' | 'QF4';
      tableNumber: number;
    }> = [
      { slot: 'SF1', fromA: 'QF1', fromB: 'QF2', tableNumber: 1 },
      { slot: 'SF2', fromA: 'QF3', fromB: 'QF4', tableNumber: 2 },
    ];

    const out: BracketMatchTemplate[] = [];
    for (const def of sfDefs) {
      const a = winnerSlotOf(def.fromA);
      const b = winnerSlotOf(def.fromB);
      if (!a || !b) continue;
      const higherSeedUid =
        (a.swissSeed ?? 99) <= (b.swissSeed ?? 99) ? a.uid : b.uid;
      out.push({
        tableNumber: def.tableNumber,
        roundNumber: 2,
        phase: 'top8_semifinals',
        bracketSlot: def.slot,
        nextMatchSlot: 'FINAL',
        players: [a, b],
        higherSeedUid,
      });
    }
    return out;
  }

  const sf1Winner = winnerSlotOf('SF1');
  const sf2Winner = winnerSlotOf('SF2');
  if (!sf1Winner || !sf2Winner) return [];

  const higherSeedUid =
    (sf1Winner.swissSeed ?? 99) <= (sf2Winner.swissSeed ?? 99)
      ? sf1Winner.uid
      : sf2Winner.uid;

  return [
    {
      tableNumber: 1,
      roundNumber: 3,
      phase: 'top8_final',
      bracketSlot: 'FINAL',
      nextMatchSlot: null,
      players: [sf1Winner, sf2Winner],
      higherSeedUid,
    },
  ];
}
