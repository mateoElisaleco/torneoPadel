import type { Player } from "./types";

export function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const swap = copy[i];
    copy[i] = copy[j] as T;
    copy[j] = swap as T;
  }
  return copy;
}

function rate(player: Player) {
  return player.played === 0 ? 0.5 : player.wins / player.played;
}

function recordDistance(a: Player, b: Player) {
  return (
    Math.abs(rate(a) - rate(b)) * 10 +
    Math.abs(a.wins - b.wins) * 0.2 +
    Math.abs(a.losses - b.losses) * 0.2 +
    Math.abs(a.played - b.played)
  );
}

function byQueue(a: Player, b: Player) {
  if (a.played !== b.played) return a.played - b.played;
  if (a.waitingSince !== b.waitingSince) return a.waitingSince - b.waitingSince;
  return a.createdAt - b.createdAt;
}

/** Menos partidos, más tiempo esperando, y records parecidos entre sí. */
export function pickFair(waiting: Player[], need: number): Player[] {
  if (need <= 0) return [];
  if (waiting.length <= need) return [...waiting];
  const sorted = [...waiting].sort(byQueue);
  const levels = [...new Set(sorted.map((player) => player.played))];
  let pool = sorted.filter((player) => player.played === levels[0]);
  for (const level of levels) {
    pool = sorted.filter((player) => player.played <= level);
    if (pool.length >= need) break;
  }
  if (pool.length <= need) return pool.slice(0, need);
  const seed = [...pool].sort((a, b) => a.waitingSince - b.waitingSince)[0];
  if (!seed) return pool.slice(0, need);
  const others = pool
    .filter((player) => player.id !== seed.id)
    .sort(
      (a, b) =>
        recordDistance(seed, a) - recordDistance(seed, b) || a.waitingSince - b.waitingSince,
    );
  return [seed, ...others.slice(0, need - 1)];
}

export interface Pairing {
  teamA: [Player, Player];
  teamB: [Player, Player];
}

function samePair(a: Player, b: Player) {
  return a.lastPartnerId === b.id || b.lastPartnerId === a.id;
}

function schemes(four: Player[]): Pairing[] {
  const [a, b, c, d] = four;
  if (!a || !b || !c || !d) return [];
  return [
    { teamA: [a, b], teamB: [c, d] },
    { teamA: [a, c], teamB: [b, d] },
    { teamA: [a, d], teamB: [b, c] },
  ];
}

function pairCost(pairing: Pairing) {
  return (
    (samePair(pairing.teamA[0], pairing.teamA[1]) ? 1 : 0) +
    (samePair(pairing.teamB[0], pairing.teamB[1]) ? 1 : 0)
  );
}

/** Evita repetir el compañero del partido anterior. Si hay empate, elige al azar. */
export function smartPairs(four: Player[]): Pairing | null {
  const options = schemes(four);
  if (!options.length) return null;
  const best = Math.min(...options.map(pairCost));
  const tied = options.filter((option) => pairCost(option) === best);
  return tied[Math.floor(Math.random() * tied.length)] ?? null;
}

export function randomPairs(four: Player[]): Pairing | null {
  return smartPairs(shuffle(four));
}

export function chooseFour(waiting: Player[], preferIds: string[], fresh: boolean): Player[] {
  if (waiting.length < 4) return [];
  const preferred = waiting.filter((player) => preferIds.includes(player.id));
  const rest = waiting.filter((player) => !preferIds.includes(player.id));
  const locked = preferred.slice(0, 4);
  const need = 4 - locked.length;
  if (need === 0) return shuffle(locked);
  const more = fresh ? shuffle(rest).slice(0, need) : pickFair(rest, need);
  if (locked.length + more.length < 4) return [];
  return [...locked, ...more];
}
