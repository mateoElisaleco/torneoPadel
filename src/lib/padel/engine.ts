import { chooseFour, randomPairs, smartPairs, type Pairing } from "./matchmaking";
import {
  COURT_MS,
  type CourtId,
  type CourtState,
  type Player,
  type PlayerStatus,
  type Side,
  type Snapshot,
  emptyCourt,
  initialSnapshot,
} from "./types";

export function winPct(player: Player) {
  if (!player.played) return 0;
  return Math.round((player.wins / player.played) * 100);
}

export function rankPlayers(players: Player[]) {
  return [...players].sort((a, b) => {
    if (b.wins !== a.wins) return b.wins - a.wins;
    const rateA = a.played ? a.wins / a.played : 0;
    const rateB = b.played ? b.wins / b.played : 0;
    if (rateB !== rateA) return rateB - rateA;
    if (a.losses !== b.losses) return a.losses - b.losses;
    return a.name.localeCompare(b.name, "es");
  });
}

export function formatClock(ms: number) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const pad = (value: number) => value.toString().padStart(2, "0");
  if (hours > 0) return `${hours}:${pad(minutes)}:${pad(seconds)}`;
  return `${pad(minutes)}:${pad(seconds)}`;
}

export function globalRemaining(snapshot: Snapshot, now: number) {
  const { globalEndsAt, globalPausedRemainingMs, globalDurationMs } = snapshot.settings;
  if (globalPausedRemainingMs != null) return globalPausedRemainingMs;
  if (globalEndsAt != null) return Math.max(0, globalEndsAt - now);
  return globalDurationMs;
}

export function globalRunning(snapshot: Snapshot) {
  return snapshot.settings.globalEndsAt != null && snapshot.settings.globalPausedRemainingMs == null;
}

export function courtRemaining(court: CourtState, now: number) {
  if (court.phase !== "live") return null;
  if (court.pausedRemainingMs != null) return court.pausedRemainingMs;
  if (court.endsAt != null) return Math.max(0, court.endsAt - now);
  return COURT_MS;
}

export function clockRunning(court: CourtState) {
  return court.phase === "live" && court.endsAt != null && court.pausedRemainingMs == null;
}

export function clockExpired(court: CourtState, now: number) {
  return clockRunning(court) && court.endsAt != null && court.endsAt <= now;
}

export function courtLeader(court: CourtState): Side | null {
  if (court.setsA !== court.setsB) return court.setsA > court.setsB ? "A" : "B";
  if (court.gamesA !== court.gamesB) return court.gamesA > court.gamesB ? "A" : "B";
  return null;
}

export type FinishOffer =
  | { kind: "none" }
  | { kind: "sets"; winner: Side }
  | { kind: "partial"; winner: Side }
  | { kind: "golden" };

export function finishOffer(court: CourtState, now: number): FinishOffer {
  if (court.phase !== "live") return { kind: "none" };
  if (court.setsA >= 2 && court.setsA > court.setsB) return { kind: "sets", winner: "A" };
  if (court.setsB >= 2 && court.setsB > court.setsA) return { kind: "sets", winner: "B" };
  if (!clockExpired(court, now)) return { kind: "none" };
  const leader = courtLeader(court);
  if (leader) return { kind: "partial", winner: leader };
  return { kind: "golden" };
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

export function registerPlayer(
  snapshot: Snapshot,
  input: { id: string; name: string; photo: string; now: number },
): Snapshot {
  const name = input.name.trim().slice(0, 22);
  if (!name || snapshot.players.some((player) => player.id === input.id)) return snapshot;
  const player: Player = {
    id: input.id,
    name,
    photo: input.photo,
    status: "waiting",
    pauseRounds: 0,
    wins: 0,
    losses: 0,
    played: 0,
    lastPartnerId: null,
    waitingSince: input.now,
    courtId: null,
    createdAt: input.now,
  };
  return { ...snapshot, players: [...snapshot.players, player] };
}

export function updatePlayer(
  snapshot: Snapshot,
  id: string,
  patch: { name?: string; photo?: string },
): Snapshot {
  return {
    ...snapshot,
    players: snapshot.players.map((player) => {
      if (player.id !== id) return player;
      const name = patch.name?.trim().slice(0, 22);
      return {
        ...player,
        name: name || player.name,
        photo: patch.photo || player.photo,
      };
    }),
  };
}

export function setManualStatus(
  snapshot: Snapshot,
  playerId: string,
  status: Extract<PlayerStatus, "waiting" | "resting">,
  now: number,
): Snapshot {
  return {
    ...snapshot,
    players: snapshot.players.map((player) => {
      if (player.id !== playerId || player.status === "playing") return player;
      if (status === "waiting") {
        return {
          ...player,
          status,
          pauseRounds: 0,
          courtId: null,
          waitingSince: player.status === "waiting" ? player.waitingSince : now,
        };
      }
      return { ...player, status, pauseRounds: 0, courtId: null };
    }),
  };
}

export function deletePlayer(snapshot: Snapshot, id: string, now: number): Snapshot {
  const player = snapshot.players.find((item) => item.id === id);
  if (!player) return snapshot;
  let next: Snapshot = { ...snapshot, players: snapshot.players.filter((item) => item.id !== id) };
  if (player.status === "playing" && player.courtId) {
    const court = next.courts[player.courtId];
    const left = [...(court.teamA ?? []), ...(court.teamB ?? [])].filter((item) => item !== id);
    next = {
      ...next,
      players: next.players.map((item) =>
        left.includes(item.id)
          ? { ...item, status: "waiting", courtId: null, pauseRounds: 0, waitingSince: 1 }
          : item,
      ),
      courts: { ...next.courts, [player.courtId]: emptyCourt(player.courtId) },
    };
    next = fillCourt(next, player.courtId, now, left);
  }
  return next;
}

export function addSeeded(
  snapshot: Snapshot,
  seeds: { name: string; photo: string }[],
  now: number,
): Snapshot {
  const taken = new Set(snapshot.players.map((player) => player.name));
  const additions: Player[] = [];
  seeds.forEach((seed, index) => {
    if (taken.has(seed.name)) return;
    additions.push({
      id: `seed-${seed.name}-${now}-${index}`,
      name: seed.name,
      photo: seed.photo,
      status: "waiting",
      pauseRounds: 0,
      wins: 0,
      losses: 0,
      played: 0,
      lastPartnerId: null,
      waitingSince: now + index,
      courtId: null,
      createdAt: now + index,
    });
  });
  if (!additions.length) return snapshot;
  return { ...snapshot, players: [...snapshot.players, ...additions] };
}

export function resetTournament(snapshot: Snapshot, now: number): Snapshot {
  return {
    settings: {
      ...snapshot.settings,
      globalEndsAt: null,
      globalPausedRemainingMs: null,
      matchesPlayed: 0,
    },
    players: snapshot.players.map((player) => ({
      ...player,
      status: "waiting",
      pauseRounds: 0,
      wins: 0,
      losses: 0,
      played: 0,
      lastPartnerId: null,
      waitingSince: now,
      courtId: null,
    })),
    courts: { "1": emptyCourt("1"), "2": emptyCourt("2") },
  };
}

export function setPin(snapshot: Snapshot, pin: string): Snapshot {
  const clean = pin.replace(/\D/g, "").slice(0, 6);
  if (clean.length < 4) return snapshot;
  return { ...snapshot, settings: { ...snapshot.settings, pin: clean } };
}

export function setGlobalDuration(snapshot: Snapshot, ms: number): Snapshot {
  if (snapshot.settings.globalEndsAt || snapshot.settings.globalPausedRemainingMs != null) return snapshot;
  return { ...snapshot, settings: { ...snapshot.settings, globalDurationMs: ms } };
}

export function startGlobal(snapshot: Snapshot, now: number): Snapshot {
  if (globalRunning(snapshot)) return snapshot;
  const remain = snapshot.settings.globalPausedRemainingMs ?? snapshot.settings.globalDurationMs;
  return {
    ...snapshot,
    settings: {
      ...snapshot.settings,
      globalEndsAt: now + remain,
      globalPausedRemainingMs: null,
    },
  };
}

export function pauseGlobal(snapshot: Snapshot, now: number): Snapshot {
  if (!globalRunning(snapshot) || snapshot.settings.globalEndsAt == null) return snapshot;
  return {
    ...snapshot,
    settings: {
      ...snapshot.settings,
      globalPausedRemainingMs: Math.max(0, snapshot.settings.globalEndsAt - now),
      globalEndsAt: null,
    },
  };
}

export function resetGlobal(snapshot: Snapshot): Snapshot {
  return {
    ...snapshot,
    settings: { ...snapshot.settings, globalEndsAt: null, globalPausedRemainingMs: null },
  };
}

function tickRest(players: Player[], now: number) {
  return players.map((player) => {
    if (player.status !== "resting" || player.pauseRounds <= 0) return player;
    const pauseRounds = player.pauseRounds - 1;
    if (pauseRounds > 0) return { ...player, pauseRounds };
    return {
      ...player,
      pauseRounds: 0,
      status: "waiting" as const,
      courtId: null,
      waitingSince: now,
    };
  });
}

function assign(snapshot: Snapshot, courtId: CourtId, pairing: Pairing, now: number): Snapshot {
  const ids = new Set([
    pairing.teamA[0].id,
    pairing.teamA[1].id,
    pairing.teamB[0].id,
    pairing.teamB[1].id,
  ]);
  return {
    ...snapshot,
    players: snapshot.players.map((player) =>
      ids.has(player.id)
        ? { ...player, status: "playing", courtId, pauseRounds: 0 }
        : player,
    ),
    courts: {
      ...snapshot.courts,
      [courtId]: {
        id: courtId,
        phase: "live",
        teamA: [pairing.teamA[0].id, pairing.teamA[1].id],
        teamB: [pairing.teamB[0].id, pairing.teamB[1].id],
        setsA: 0,
        setsB: 0,
        gamesA: 0,
        gamesB: 0,
        endsAt: null,
        pausedRemainingMs: null,
        startedAt: now,
      },
    },
  };
}

export function fillCourt(
  snapshot: Snapshot,
  courtId: CourtId,
  now: number,
  preferIds: string[] = [],
): Snapshot {
  if (snapshot.courts[courtId].phase !== "idle") return snapshot;
  const waiting = snapshot.players.filter((player) => player.status === "waiting");
  const fresh = snapshot.settings.matchesPlayed === 0 && waiting.every((player) => player.played === 0);
  const picked = chooseFour(waiting, preferIds, fresh);
  if (picked.length < 4) return snapshot;
  const pairing = fresh ? randomPairs(picked) : smartPairs(picked);
  if (!pairing) return snapshot;
  return assign(snapshot, courtId, pairing, now);
}

export function generateInitial(snapshot: Snapshot, now: number): Snapshot {
  const first = fillCourt(snapshot, "1", now);
  return fillCourt(first, "2", now);
}

export function remakeCourt(snapshot: Snapshot, courtId: CourtId, now: number): Snapshot {
  const court = snapshot.courts[courtId];
  const ids = new Set([...(court.teamA ?? []), ...(court.teamB ?? [])]);
  const released: Snapshot = {
    ...snapshot,
    players: snapshot.players.map((player) =>
      ids.has(player.id)
        ? { ...player, status: "waiting", courtId: null, pauseRounds: 0, waitingSince: now }
        : player,
    ),
    courts: { ...snapshot.courts, [courtId]: emptyCourt(courtId) },
  };
  return fillCourt(released, courtId, now);
}

function patchCourt(snapshot: Snapshot, courtId: CourtId, court: CourtState): Snapshot {
  return { ...snapshot, courts: { ...snapshot.courts, [courtId]: court } };
}

export function startCourtClock(snapshot: Snapshot, courtId: CourtId, now: number): Snapshot {
  const court = snapshot.courts[courtId];
  if (court.phase !== "live" || clockRunning(court)) return snapshot;
  const remain = court.pausedRemainingMs ?? COURT_MS;
  return patchCourt(snapshot, courtId, { ...court, endsAt: now + remain, pausedRemainingMs: null });
}

export function pauseCourtClock(snapshot: Snapshot, courtId: CourtId, now: number): Snapshot {
  const court = snapshot.courts[courtId];
  if (!clockRunning(court) || court.endsAt == null) return snapshot;
  return patchCourt(snapshot, courtId, {
    ...court,
    pausedRemainingMs: Math.max(0, court.endsAt - now),
    endsAt: null,
  });
}

export function resetCourtClock(snapshot: Snapshot, courtId: CourtId): Snapshot {
  const court = snapshot.courts[courtId];
  if (court.phase !== "live") return snapshot;
  return patchCourt(snapshot, courtId, { ...court, endsAt: null, pausedRemainingMs: null });
}

export function bumpSet(snapshot: Snapshot, courtId: CourtId, side: Side, delta: number): Snapshot {
  const court = snapshot.courts[courtId];
  if (court.phase !== "live") return snapshot;
  const key = side === "A" ? "setsA" : "setsB";
  const next = clamp(court[key] + delta, 0, 2);
  return patchCourt(snapshot, courtId, {
    ...court,
    [key]: next,
    ...(delta > 0 ? { gamesA: 0, gamesB: 0 } : {}),
  });
}

export function bumpGame(snapshot: Snapshot, courtId: CourtId, side: Side, delta: number): Snapshot {
  const court = snapshot.courts[courtId];
  if (court.phase !== "live") return snapshot;
  const key = side === "A" ? "gamesA" : "gamesB";
  return patchCourt(snapshot, courtId, { ...court, [key]: clamp(court[key] + delta, 0, 7) });
}

export function finishMatch(snapshot: Snapshot, courtId: CourtId, winner: Side, now: number): Snapshot {
  const court = snapshot.courts[courtId];
  if (court.phase !== "live" || !court.teamA || !court.teamB) return snapshot;
  const winners = new Set(winner === "A" ? court.teamA : court.teamB);
  const losers = new Set(winner === "A" ? court.teamB : court.teamA);
  const partner = new Map<string, string>([
    [court.teamA[0], court.teamA[1]],
    [court.teamA[1], court.teamA[0]],
    [court.teamB[0], court.teamB[1]],
    [court.teamB[1], court.teamB[0]],
  ]);
  const played = snapshot.players.map((player) => {
    if (!winners.has(player.id) && !losers.has(player.id)) return player;
    const won = winners.has(player.id);
    return {
      ...player,
      status: "waiting" as const,
      courtId: null,
      pauseRounds: 0,
      wins: player.wins + (won ? 1 : 0),
      losses: player.losses + (won ? 0 : 1),
      played: player.played + 1,
      lastPartnerId: partner.get(player.id) ?? player.lastPartnerId,
      waitingSince: now,
    };
  });
  let next: Snapshot = {
    ...snapshot,
    players: tickRest(played, now),
    courts: { ...snapshot.courts, [courtId]: emptyCourt(courtId) },
    settings: { ...snapshot.settings, matchesPlayed: snapshot.settings.matchesPlayed + 1 },
  };
  next = fillCourt(next, courtId, now);
  const other: CourtId = courtId === "1" ? "2" : "1";
  return fillCourt(next, other, now);
}

export function rejectPlayer(snapshot: Snapshot, courtId: CourtId, playerId: string, now: number): Snapshot {
  const court = snapshot.courts[courtId];
  if (court.phase !== "live" || !court.teamA || !court.teamB) return snapshot;
  const all = [...court.teamA, ...court.teamB];
  if (!all.includes(playerId)) return snapshot;
  const others = all.filter((id) => id !== playerId);
  const players = snapshot.players.map((player) => {
    if (player.id === playerId) {
      return { ...player, status: "resting" as const, pauseRounds: 1, courtId: null };
    }
    if (others.includes(player.id)) {
      return { ...player, status: "waiting" as const, courtId: null, pauseRounds: 0, waitingSince: 1 };
    }
    return player;
  });
  const cleared: Snapshot = {
    ...snapshot,
    players,
    courts: { ...snapshot.courts, [courtId]: emptyCourt(courtId) },
  };
  return fillCourt(cleared, courtId, now, others);
}

export function playerOnCourt(snapshot: Snapshot, court: CourtState, side: Side, index: 0 | 1) {
  const ids = side === "A" ? court.teamA : court.teamB;
  const id = ids?.[index];
  if (!id) return null;
  return snapshot.players.find((player) => player.id === id) ?? null;
}

export function normalizeSnapshot(raw: unknown): Snapshot {
  const base = initialSnapshot();
  if (!raw || typeof raw !== "object") return base;
  const data = raw as Partial<Snapshot>;
  const settings = { ...base.settings, ...(data.settings ?? {}) };
  const courts = {
    "1": { ...emptyCourt("1"), ...(data.courts?.["1"] ?? {}) },
    "2": { ...emptyCourt("2"), ...(data.courts?.["2"] ?? {}) },
  };
  const players = Array.isArray(data.players)
    ? data.players.filter((player): player is Player => {
        return !!player && typeof player.id === "string" && typeof player.name === "string";
      })
    : [];
  return { settings, courts, players };
}
