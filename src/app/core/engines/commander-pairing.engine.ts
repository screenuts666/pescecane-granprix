import { MatchDoc, MatchPlayerSlot, RegistrationDoc } from '../models/firestore.models';

export interface PodPartitionResult {
  podSizes: number[];
  warning: string | null;
}

/**
 * Exact decomposition N = 4a + 3b for N >= 6 (no 5-player pods, zero Byes).
 * For N in {3, 4}, returns 1 pod. For N = 5, returns [5] with a Master warning.
 */
export function computePodSizes(playerCount: number): PodPartitionResult {
  if (playerCount <= 0) {
    return { podSizes: [], warning: 'Nessun giocatore con check-in confermato.' };
  }
  if (playerCount < 3) {
    return {
      podSizes: [playerCount],
      warning: `Solo ${playerCount} giocatori presenti: servono almeno 3 giocatori per formare un tavolo.`,
    };
  }
  if (playerCount === 3 || playerCount === 4) {
    return { podSizes: [playerCount], warning: null };
  }
  if (playerCount === 5) {
    return {
      podSizes: [5],
      warning:
        'Esattamente 5 giocatori presenti: è previsto un tavolo singolo da 5 oppure attesa di 1 giocatore per fare due pod da 3.',
    };
  }

  const remainder = playerCount % 4;
  const count3 = (4 - remainder) % 4;
  const count4 = (playerCount - 3 * count3) / 4;

  const podSizes: number[] = [
    ...Array.from({ length: count4 }, () => 4),
    ...Array.from({ length: count3 }, () => 3),
  ];

  return { podSizes, warning: null };
}

export interface GeneratedCommanderPod {
  tableNumber: number;
  players: MatchPlayerSlot[];
}

export interface CommanderPairingResult {
  pods: GeneratedCommanderPod[];
  warning: string | null;
  totalRematchPairs: number;
}

function pairKey(a: string, b: string): string {
  return a < b ? `${a}::${b}` : `${b}::${a}`;
}

export function buildEncounterMap(previousMatches: MatchDoc[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const m of previousMatches) {
    if (m.matchType !== 'commander_pod') continue;
    const uids = m.playerUids;
    for (let i = 0; i < uids.length; i++) {
      for (let j = i + 1; j < uids.length; j++) {
        const key = pairKey(uids[i], uids[j]);
        map.set(key, (map.get(key) ?? 0) + 1);
      }
    }
  }
  return map;
}

function shuffledWithinTies(
  registrations: RegistrationDoc[],
  randomFn: () => number,
): RegistrationDoc[] {
  const withJitter = registrations.map((r) => ({
    reg: r,
    jitter: randomFn(),
  }));
  withJitter.sort((a, b) => {
    const pointDiff = b.reg.stats.points - a.reg.stats.points;
    if (pointDiff !== 0) return pointDiff;
    return a.jitter - b.jitter;
  });
  return withJitter.map((x) => x.reg);
}

function podCost(
  pods: RegistrationDoc[][],
  encounters: Map<string, number>,
): number {
  let cost = 0;
  for (const pod of pods) {
    let minPts = Infinity;
    let maxPts = -Infinity;
    for (let i = 0; i < pod.length; i++) {
      const pts = pod[i].stats.points;
      if (pts < minPts) minPts = pts;
      if (pts > maxPts) maxPts = pts;
      for (let j = i + 1; j < pod.length; j++) {
        const enc = encounters.get(pairKey(pod[i].uid, pod[j].uid)) ?? 0;
        cost += enc * enc * 1000;
      }
    }
    const spread = maxPts - minPts;
    cost += spread * spread;
  }
  return cost;
}

export function countTotalRematchPairs(
  pods: Array<{ players: Array<{ uid: string }> }>,
  encounters: Map<string, number>,
): number {
  let rematches = 0;
  for (const pod of pods) {
    for (let i = 0; i < pod.players.length; i++) {
      for (let j = i + 1; j < pod.players.length; j++) {
        const enc = encounters.get(pairKey(pod.players[i].uid, pod.players[j].uid)) ?? 0;
        if (enc > 0) rematches += enc;
      }
    }
  }
  return rematches;
}

/**
 * Generates Swiss Commander pods (4p / 3p) minimizing rematches via 2-opt swap heuristic.
 * Seating order is NOT pre-assigned (players roll dice at the table).
 */
export function generateCommanderSwissPods(
  checkedInPlayers: RegistrationDoc[],
  previousMatches: MatchDoc[],
  randomFn: () => number = Math.random,
): CommanderPairingResult {
  const active = checkedInPlayers.filter((r) => r.status === 'checked_in');
  const partition = computePodSizes(active.length);
  if (partition.podSizes.length === 0) {
    return { pods: [], warning: partition.warning, totalRematchPairs: 0 };
  }

  const ordered = shuffledWithinTies(active, randomFn);
  const encounters = buildEncounterMap(previousMatches);

  const rawPods: RegistrationDoc[][] = [];
  let cursor = 0;
  for (const size of partition.podSizes) {
    rawPods.push(ordered.slice(cursor, cursor + size));
    cursor += size;
  }

  // Local 2-opt swap optimization across adjacent/nearby pods to avoid rematches
  if (rawPods.length > 1 && previousMatches.length > 0) {
    let improved = true;
    let iterations = 0;
    let currentCost = podCost(rawPods, encounters);

    while (improved && iterations < 250) {
      improved = false;
      iterations++;
      for (let p1 = 0; p1 < rawPods.length; p1++) {
        for (let p2 = p1 + 1; p2 < rawPods.length; p2++) {
          for (let i = 0; i < rawPods[p1].length; i++) {
            for (let j = 0; j < rawPods[p2].length; j++) {
              const a = rawPods[p1][i];
              const b = rawPods[p2][j];
              rawPods[p1][i] = b;
              rawPods[p2][j] = a;
              const nextCost = podCost(rawPods, encounters);
              if (nextCost < currentCost) {
                currentCost = nextCost;
                improved = true;
              } else {
                rawPods[p1][i] = a;
                rawPods[p2][j] = b;
              }
            }
          }
        }
      }
    }
  }

  const pods: GeneratedCommanderPod[] = rawPods.map((pod, idx) => ({
    tableNumber: idx + 1,
    players: pod.map((reg) => ({
      uid: reg.uid,
      nickname: reg.nickname || reg.displayName,
      commanderName: reg.commander?.name,
      colorIdentity: reg.combinedColorIdentity,
    })),
  }));

  return {
    pods,
    warning: partition.warning,
    totalRematchPairs: countTotalRematchPairs(pods, encounters),
  };
}
