export type PlayerStatus = "waiting" | "playing" | "resting";
export type CourtId = "1" | "2";
export type Side = "A" | "B";

export interface Player {
  id: string;
  name: string;
  photo: string;
  status: PlayerStatus;
  pauseRounds: number;
  wins: number;
  losses: number;
  played: number;
  lastPartnerId: string | null;
  waitingSince: number;
  courtId: CourtId | null;
  createdAt: number;
}

export interface CourtState {
  id: CourtId;
  phase: "idle" | "live";
  teamA: [string, string] | null;
  teamB: [string, string] | null;
  setsA: number;
  setsB: number;
  gamesA: number;
  gamesB: number;
  endsAt: number | null;
  pausedRemainingMs: number | null;
  startedAt: number | null;
}

export interface Settings {
  pin: string;
  globalEndsAt: number | null;
  globalPausedRemainingMs: number | null;
  globalDurationMs: number;
  matchesPlayed: number;
}

export interface Snapshot {
  settings: Settings;
  players: Player[];
  courts: Record<CourtId, CourtState>;
}

export interface FirebaseConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
}

export const COURT_MS = 10 * 60 * 1000;
export const TWO_HOURS = 2 * 60 * 60 * 1000;
export const THREE_HOURS = 3 * 60 * 60 * 1000;
export const COURT_IDS: CourtId[] = ["1", "2"];

export function emptyCourt(id: CourtId): CourtState {
  return {
    id,
    phase: "idle",
    teamA: null,
    teamB: null,
    setsA: 0,
    setsB: 0,
    gamesA: 0,
    gamesB: 0,
    endsAt: null,
    pausedRemainingMs: null,
    startedAt: null,
  };
}

export function initialSnapshot(): Snapshot {
  return {
    settings: {
      pin: "1234",
      globalEndsAt: null,
      globalPausedRemainingMs: null,
      globalDurationMs: TWO_HOURS,
      matchesPlayed: 0,
    },
    players: [],
    courts: { "1": emptyCourt("1"), "2": emptyCourt("2") },
  };
}
