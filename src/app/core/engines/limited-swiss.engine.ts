import { MatchDoc, MatchPlayerSlot, RegistrationDoc } from '../models/firestore.models';

export interface LimitedDuelPairing {
  tableNumber: number;
  players: MatchPlayerSlot[];
  isBye: boolean;
}

function duelKey(a: string, b: string): string {
  return a < b ? `${a}::${b}` : `${b}::${a}`;
}

export function generateLimitedSwissPairings(
  checkedInPlayers: RegistrationDoc[],
  previousMatches: MatchDoc[],
  randomFn: () => number = Math.random,
): LimitedDuelPairing[] {
  const active = checkedInPlayers.filter((r) => r.status === 'checked_in');
  if (active.length === 0) return [];

  const pastPairs = new Set<string>();
  const pastByes = new Set<string>();

  for (const m of previousMatches) {
    if (m.matchType !== 'duel_bo3') continue;
    if (m.playerUids.length === 1) {
      pastByes.add(m.playerUids[0]);
    } else if (m.playerUids.length === 2) {
      pastPairs.add(duelKey(m.playerUids[0], m.playerUids[1]));
    }
  }

  const ordered = [...active]
    .map((reg) => ({ reg, jitter: randomFn() }))
    .sort((a, b) => {
      if (b.reg.stats.points !== a.reg.stats.points) {
        return b.reg.stats.points - a.reg.stats.points;
      }
      return a.jitter - b.jitter;
    })
    .map((x) => x.reg);

  const pairings: LimitedDuelPairing[] = [];
  let byePlayer: RegistrationDoc | null = null;

  if (ordered.length % 2 === 1) {
    // Assign Bye to lowest-ranked player who hasn't had a Bye yet
    for (let i = ordered.length - 1; i >= 0; i--) {
      if (!pastByes.has(ordered[i].uid)) {
        byePlayer = ordered.splice(i, 1)[0];
        break;
      }
    }
    if (!byePlayer) {
      byePlayer = ordered.pop() ?? null;
    }
  }

  const pool = [...ordered];
  let tableNumber = 1;

  while (pool.length >= 2) {
    const p1 = pool.shift()!;
    let chosenIdx = 0;
    for (let i = 0; i < pool.length; i++) {
      if (!pastPairs.has(duelKey(p1.uid, pool[i].uid))) {
        chosenIdx = i;
        break;
      }
    }
    const p2 = pool.splice(chosenIdx, 1)[0];
    pairings.push({
      tableNumber: tableNumber++,
      isBye: false,
      players: [
        { uid: p1.uid, nickname: p1.nickname || p1.displayName },
        { uid: p2.uid, nickname: p2.nickname || p2.displayName },
      ],
    });
  }

  if (byePlayer) {
    pairings.push({
      tableNumber: tableNumber,
      isBye: true,
      players: [{ uid: byePlayer.uid, nickname: byePlayer.nickname || byePlayer.displayName }],
    });
  }

  return pairings;
}
