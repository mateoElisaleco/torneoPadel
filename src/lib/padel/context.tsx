import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  createFirebaseRepo,
  createLocalRepo,
  envFirebaseConfig,
  loadStoredConfig,
  readHashConfig,
  saveStoredConfig,
  type Repo,
} from "@/firebase";
import {
  addSeeded,
  bumpGame,
  bumpSet,
  deletePlayer,
  finishMatch,
  generateInitial,
  pauseCourtClock,
  pauseGlobal,
  registerPlayer,
  rejectPlayer,
  remakeCourt,
  resetCourtClock,
  resetGlobal,
  resetTournament,
  setGlobalDuration,
  setManualStatus,
  setPin,
  startCourtClock,
  startGlobal,
  updatePlayer,
} from "@/lib/padel/engine";
import { NINETY_MINUTES, type CourtId, type Side, type Snapshot } from "@/lib/padel/types";
import type { FirebaseConfig } from "@/firebase";

const ME_KEY = "cancha-oro-me";

interface PadelContextValue {
  snap: Snapshot | null;
  mode: "local" | "firebase";
  error: string | null;
  clearError: () => void;
  myId: string | null;
  claim: (id: string | null) => void;
  config: FirebaseConfig | null;
  act: (mutate: (snapshot: Snapshot) => Snapshot) => Promise<void>;
  connect: (config: FirebaseConfig) => Promise<void>;
  overwriteCloud: () => Promise<void>;
  disconnect: () => void;
  register: (name: string, photo: string) => Promise<void>;
  saveProfile: (name: string, photo: string) => Promise<void>;
  setStatus: (id: string, status: "waiting" | "resting") => Promise<void>;
  removePlayer: (id: string) => Promise<void>;
  seed: (rows: { name: string; photo: string }[]) => Promise<void>;
  reset: () => Promise<void>;
  changePin: (pin: string) => Promise<void>;
  duration: (ms: number) => Promise<void>;
  globalStart: () => Promise<void>;
  globalPause: () => Promise<void>;
  globalReset: () => Promise<void>;
  openCourts: () => Promise<void>;
  rebuild: (courtId: CourtId) => Promise<void>;
  clockStart: (courtId: CourtId) => Promise<void>;
  clockPause: (courtId: CourtId) => Promise<void>;
  clockReset: (courtId: CourtId) => Promise<void>;
  setPoint: (courtId: CourtId, side: Side, delta: number) => Promise<void>;
  gamePoint: (courtId: CourtId, side: Side, delta: number) => Promise<void>;
  closeMatch: (courtId: CourtId, winner: Side) => Promise<void>;
  reject: (courtId: CourtId, playerId: string) => Promise<void>;
}

const PadelContext = createContext<PadelContextValue | null>(null);

export function TournamentProvider({ children }: { children: ReactNode }) {
  const repoRef = useRef<Repo | null>(null);
  const stopRef = useRef<() => void>(() => {});
  const chain = useRef(Promise.resolve());
  const bootRef = useRef<(repo: Repo) => void>(() => {});
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [mode, setMode] = useState<"local" | "firebase">("local");
  const [error, setError] = useState<string | null>(null);
  const [config, setConfig] = useState<FirebaseConfig | null>(null);
  const [myId, setMyId] = useState<string | null>(null);

  const bootRepo = (repo: Repo) => {
    stopRef.current();
    repoRef.current?.destroy();
    repoRef.current = repo;
    setMode(repo.mode);
    stopRef.current = repo.subscribe(
      (next) => {
        setSnap(next);
        if (repo.mode === "firebase") {
          localStorage.setItem("cancha-oro-v1", JSON.stringify(next));
        }
      },
      (message) => setError(message),
    );
  };
  bootRef.current = bootRepo;

  useEffect(() => {
    const fromHash = readHashConfig();
    if (fromHash) {
      saveStoredConfig(fromHash);
      history.replaceState(null, "", location.pathname + location.search);
    }
    const nextConfig = envFirebaseConfig() ?? fromHash ?? loadStoredConfig();
    setMyId(localStorage.getItem(ME_KEY));
    let cancelled = false;
    if (nextConfig) {
      setConfig(nextConfig);
      void createFirebaseRepo(nextConfig, readBackup()).then((repo) => {
        if (cancelled) {
          repo.destroy();
          return;
        }
        bootRef.current(repo);
      }).catch((err: unknown) => {
        setError(err instanceof Error ? err.message : "No se pudo conectar Firebase.");
        if (!cancelled) bootRef.current(createLocalRepo());
      });
    } else {
      bootRef.current(createLocalRepo());
    }
    return () => {
      cancelled = true;
      stop();
      stopRef.current();
      repoRef.current?.destroy();
    };
    // boot once
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (snap && myId && !snap.players.some((player) => player.id === myId)) {
      localStorage.removeItem(ME_KEY);
      setMyId(null);
    }
  }, [snap, myId]);

  const api = useMemo<PadelContextValue>(() => {
    const act = (mutate: (snapshot: Snapshot) => Snapshot) => {
      const run = chain.current.then(async () => {
        const repo = repoRef.current;
        if (!repo) return;
        await repo.commit(mutate);
      });
      chain.current = run.then(
        () => undefined,
        (err: unknown) => {
          setError(err instanceof Error ? err.message : "No se pudo guardar.");
        },
      );
      return run;
    };
    const claim = (id: string | null) => {
      if (id) localStorage.setItem(ME_KEY, id);
      else localStorage.removeItem(ME_KEY);
      setMyId(id);
    };
    return {
      snap,
      mode,
      error,
      clearError: () => setError(null),
      myId,
      claim,
      config,
      act,
      connect: async (next) => {
        try {
          saveStoredConfig(next);
          setConfig(next);
          const repo = await createFirebaseRepo(next, snap ?? readBackup());
          bootRef.current(repo);
        } catch (err) {
          setError(err instanceof Error ? err.message : "No se pudo conectar Firebase.");
          throw err;
        }
      },
      overwriteCloud: () => act(() => snap ?? readBackup()),
      disconnect: () => {
        saveStoredConfig(null);
        setConfig(null);
        bootRef.current(createLocalRepo());
      },
      register: async (name, photo) => {
        const id = crypto.randomUUID();
        claim(id);
        await act((state) => registerPlayer(state, { id, name, photo, now: Date.now() }));
      },
      saveProfile: (name, photo) => {
        if (!myId) return Promise.resolve();
        return act((state) => updatePlayer(state, myId, { name, photo }));
      },
      setStatus: (id, status) => act((state) => setManualStatus(state, id, status, Date.now())),
      removePlayer: (id) => act((state) => deletePlayer(state, id, Date.now())),
      seed: (rows) => act((state) => addSeeded(state, rows, Date.now())),
      reset: () => act((state) => resetTournament(state, Date.now())),
      changePin: (pin) => act((state) => setPin(state, pin)),
      duration: (ms) => act((state) => setGlobalDuration(state, ms)),
      globalStart: () => act((state) => startGlobal(state, Date.now())),
      globalPause: () => act((state) => pauseGlobal(state, Date.now())),
      globalReset: () => act((state) => resetGlobal(state)),
      openCourts: () => act((state) => generateInitial(state, Date.now())),
      rebuild: (courtId) => act((state) => remakeCourt(state, courtId, Date.now())),
      clockStart: (courtId) => act((state) => startCourtClock(state, courtId, Date.now())),
      clockPause: (courtId) => act((state) => pauseCourtClock(state, courtId, Date.now())),
      clockReset: (courtId) => act((state) => resetCourtClock(state, courtId)),
      setPoint: (courtId, side, delta) => act((state) => bumpSet(state, courtId, side, delta)),
      gamePoint: (courtId, side, delta) => act((state) => bumpGame(state, courtId, side, delta)),
      closeMatch: (courtId, winner) => act((state) => finishMatch(state, courtId, winner, Date.now())),
      reject: (courtId, playerId) => act((state) => rejectPlayer(state, courtId, playerId, Date.now())),
    };
  }, [snap, mode, error, myId, config]);

  return <PadelContext.Provider value={api}>{children}</PadelContext.Provider>;
}

function readBackup() {
  try {
    const raw = localStorage.getItem("cancha-oro-v1");
    if (!raw) return initialFallback();
    return JSON.parse(raw) as Snapshot;
  } catch {
    return initialFallback();
  }
}

function initialFallback(): Snapshot {
  return {
    settings: {
      pin: "1234",
      globalEndsAt: null,
      globalPausedRemainingMs: null,
      globalDurationMs: NINETY_MINUTES,
      matchesPlayed: 0,
    },
    players: [],
    courts: {
      "1": {
        id: "1",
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
      },
      "2": {
        id: "2",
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
      },
    },
  };
}

export function usePadel() {
  const ctx = useContext(PadelContext);
  if (!ctx) throw new Error("usePadel fuera del torneo");
  return ctx;
}
