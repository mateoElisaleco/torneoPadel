import { useEffect, useRef, useState } from "react";
import { BatteryLow, Maximize2, Minimize2, Minus, Plus, Timer, TimerReset } from "lucide-react";
import { Face } from "@/components/padel/bits";
import { Ranking } from "@/components/padel/ranking";
import { Btn } from "@/components/ui/button";
import {
  clockExpired,
  clockRunning,
  courtRemaining,
  finishOffer,
  formatClock,
  globalRemaining,
  globalRunning,
  playerOnCourt,
} from "@/lib/padel/engine";
import { usePadel } from "@/lib/padel/context";
import { playHorn, unlockAudio } from "@/lib/padel/sound";
import { COURT_IDS, type CourtId, type CourtState, type Side, type Snapshot } from "@/lib/padel/types";

export function Courts({ tv, onTv }: { tv: boolean; onTv: (value: boolean) => void }) {
  const padel = usePadel();
  const snap = padel.snap;
  const now = useTick(Boolean(snap));
  const horns = useRef(new Set<string>());

  useEffect(() => {
    if (!snap) return;
    for (const id of COURT_IDS) {
      const court = snap.courts[id];
      if (!court.endsAt || !clockExpired(court, now)) continue;
      const key = `${id}:${court.endsAt}`;
      if (horns.current.has(key)) continue;
      horns.current.add(key);
      playHorn();
    }
  }, [snap, now]);

  if (!snap) return null;
  const waiting = snap.players.filter((player) => player.status === "waiting").length;

  return (
    <div className="flex flex-col gap-4">
      <GlobalBar snap={snap} now={now} tv={tv} onTv={onTv} />
      <div className={tv ? "grid gap-4 xl:grid-cols-2" : "grid gap-4 lg:grid-cols-2"}>
        {COURT_IDS.map((id) => (
          <CourtCard key={id} snap={snap} courtId={id} now={now} />
        ))}
      </div>
      <p data-edit className="text-sm text-muted">
        En espera: {waiting}. Se necesitan 4 libres para armar una cancha.
      </p>
      <Ranking players={snap.players} />
    </div>
  );
}

function GlobalBar({
  snap,
  now,
  tv,
  onTv,
}: {
  snap: Snapshot;
  now: number;
  tv: boolean;
  onTv: (value: boolean) => void;
}) {
  const remain = globalRemaining(snap, now);
  const running = globalRunning(snap);
  const ended = running && remain <= 0;
  const label = snap.settings.globalPausedRemainingMs != null ? "Pausa" : running ? "En juego" : "Sin iniciar";
  return (
    <div className="sticky top-0 z-20 -mx-4 border-b border-line bg-ink/95 px-4 py-3 backdrop-blur">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold tracking-[0.18em] text-primary uppercase">Torneo</p>
          <p className="text-sm text-muted">{label}</p>
        </div>
        <p className={`font-display text-5xl leading-none font-bold tabular-nums sm:text-6xl ${ended ? "time-up text-danger" : "text-fg"}`}>
          {formatClock(remain)}
        </p>
        <Btn
          variant="ghost"
          onClick={() => {
            unlockAudio();
            if (!tv) {
              void document.documentElement.requestFullscreen?.().catch(() => undefined);
              onTv(true);
            } else {
              if (document.fullscreenElement) void document.exitFullscreen?.();
              onTv(false);
            }
          }}
        >
          {tv ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
          {tv ? "Salir" : "Modo TV"}
        </Btn>
      </div>
    </div>
  );
}

function CourtCard({ snap, courtId, now }: { snap: Snapshot; courtId: CourtId; now: number }) {
  const padel = usePadel();
  const court = snap.courts[courtId];
  const offer = finishOffer(court, now);
  const remain = courtRemaining(court, now);
  const expired = clockExpired(court, now);
  const running = clockRunning(court);
  const paused = court.pausedRemainingMs != null;
  const golden = offer.kind === "golden";

  return (
    <article
      className={`overflow-hidden rounded-2xl border bg-surface ${
        golden ? "gold-live border-primary" : expired ? "border-danger" : "border-line"
      }`}
    >
      <header className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
        <div>
          <p className="text-xs font-semibold tracking-[0.18em] text-primary uppercase">Cancha {courtId}</p>
          <h2 className="font-display text-4xl leading-none font-bold tracking-wide uppercase">
            {court.phase === "idle" ? "Libre" : golden ? "Punto de oro" : "En juego"}
          </h2>
        </div>
        <div className="text-right">
          <p className={`font-display text-5xl leading-none font-bold tabular-nums ${expired ? "time-up text-danger" : "text-fg"}`}>
            {remain == null ? "—" : formatClock(remain)}
          </p>
          <p className="text-xs text-muted">{paused ? "Pausa" : running ? "10:00" : court.phase === "live" ? "Reloj listo" : ""}</p>
        </div>
      </header>

      {court.phase === "idle" || !court.teamA || !court.teamB ? (
        <p className="px-4 py-10 text-sm text-pretty text-muted">
          Esta cancha está vacía. Desde Admin, generá los partidos cuando haya al menos 4 jugadores esperando.
        </p>
      ) : (
        <div className="flex flex-col">
          <TeamBlock snap={snap} court={court} side="A" courtId={courtId} score={court.setsA} games={court.gamesA} highlight={offer.kind !== "none" && offer.kind !== "golden" && offer.winner === "A"} />
          <div className="mx-4 h-px bg-line" />
          <TeamBlock snap={snap} court={court} side="B" courtId={courtId} score={court.setsB} games={court.gamesB} highlight={offer.kind !== "none" && offer.kind !== "golden" && offer.winner === "B"} />
        </div>
      )}

      {golden ? (
        <div className="mx-4 mb-4 rounded-2xl bg-primary px-4 py-4 text-primary-fg">
          <p className="font-display text-4xl leading-none font-bold tracking-wide uppercase">¡Punto de oro!</p>
          <p className="mt-1 text-sm">Se acabó el tiempo y está empatado. El punto que sigue define el partido.</p>
          <div data-edit className="mt-3 grid grid-cols-2 gap-2">
            <Btn className="bg-ink text-primary" onClick={() => void padel.closeMatch(courtId, "A")}>Gana pareja A</Btn>
            <Btn className="bg-ink text-primary" onClick={() => void padel.closeMatch(courtId, "B")}>Gana pareja B</Btn>
          </div>
        </div>
      ) : null}

      <div data-edit className="flex flex-col gap-3 border-t border-line p-4">
        {court.phase === "live" ? (
          <>
            <div className="flex flex-wrap gap-2">
              {running ? (
                <Btn variant="ghost" onClick={() => void padel.clockPause(courtId)}>
                  <Timer className="size-4" />
                  Pausar
                </Btn>
              ) : (
                <Btn onClick={() => { unlockAudio(); void padel.clockStart(courtId); }}>
                  <Timer className="size-4" />
                  {paused ? "Reanudar" : "Iniciar 10:00"}
                </Btn>
              )}
              <Btn variant="ghost" onClick={() => void padel.clockReset(courtId)}>
                <TimerReset className="size-4" />
                Reiniciar reloj
              </Btn>
            </div>
            <Stepper label="Sets" a={court.setsA} b={court.setsB} onA={(delta) => void padel.setPoint(courtId, "A", delta)} onB={(delta) => void padel.setPoint(courtId, "B", delta)} />
            <Stepper label="Games" a={court.gamesA} b={court.gamesB} onA={(delta) => void padel.gamePoint(courtId, "A", delta)} onB={(delta) => void padel.gamePoint(courtId, "B", delta)} />
            {offer.kind === "sets" ? (
              <Btn onClick={() => void padel.closeMatch(courtId, offer.winner)}>
                Cerrar partido · gana pareja {offer.winner}
              </Btn>
            ) : null}
            {offer.kind === "partial" ? (
              <Btn variant="amber" onClick={() => void padel.closeMatch(courtId, offer.winner)}>
                Cerrar por tiempo · gana pareja {offer.winner}
              </Btn>
            ) : null}
          </>
        ) : null}
      </div>
    </article>
  );
}

function TeamBlock({
  snap,
  court,
  side,
  courtId,
  score,
  games,
  highlight,
}: {
  snap: Snapshot;
  court: CourtState;
  side: Side;
  courtId: CourtId;
  score: number;
  games: number;
  highlight: boolean;
}) {
  const padel = usePadel();
  const first = playerOnCourt(snap, court, side, 0);
  const second = playerOnCourt(snap, court, side, 1);
  return (
    <div className={`flex items-center gap-3 px-4 py-4 ${highlight ? "bg-surface-2" : ""}`}>
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <p className="text-xs font-bold tracking-[0.16em] text-muted uppercase">Pareja {side}</p>
        <PlayerLine player={first} onReject={first ? () => void padel.reject(courtId, first.id) : undefined} />
        <PlayerLine player={second} onReject={second ? () => void padel.reject(courtId, second.id) : undefined} />
      </div>
      <div className="text-right">
        <p className="font-display text-7xl leading-none font-bold tabular-nums">{score}</p>
        <p className="text-sm text-muted tabular-nums">{games} games</p>
      </div>
    </div>
  );
}

function PlayerLine({
  player,
  onReject,
}: {
  player: { id: string; name: string; photo: string } | null;
  onReject?: () => void;
}) {
  if (!player) return <p className="text-sm text-muted">Jugador</p>;
  return (
    <div className="flex items-center gap-2">
      <Face photo={player.photo} name={player.name} className="size-12 shrink-0 rounded-lg sm:size-16" />
      <div className="min-w-0">
        <p className="truncate font-display text-2xl leading-none font-bold tracking-wide uppercase">{player.name}</p>
        {onReject ? (
          <button
            type="button"
            data-edit
            onClick={onReject}
            className="mt-1 inline-flex h-11 items-center gap-1 text-xs font-semibold text-amber"
          >
            <BatteryLow className="size-3.5" />
            Rechazar (cansado)
          </button>
        ) : null}
      </div>
    </div>
  );
}

function Stepper({
  label,
  a,
  b,
  onA,
  onB,
}: {
  label: string;
  a: number;
  b: number;
  onA: (delta: number) => void;
  onB: (delta: number) => void;
}) {
  return (
    <div className="rounded-xl border border-line px-3 py-2">
      <p className="text-xs font-semibold tracking-wide text-muted uppercase">{label}</p>
      <div className="mt-1 grid grid-cols-2 gap-2">
        <Step side="A" value={a} onDelta={onA} />
        <Step side="B" value={b} onDelta={onB} />
      </div>
    </div>
  );
}

function Step({ side, value, onDelta }: { side: Side; value: number; onDelta: (delta: number) => void }) {
  return (
    <div className="flex items-center justify-between gap-1">
      <span className="text-xs font-bold text-muted">{side}</span>
      <button type="button" aria-label={`Menos ${side}`} onClick={() => onDelta(-1)} className="grid size-11 place-items-center rounded-lg bg-surface-2">
        <Minus className="size-4" />
      </button>
      <span className="w-6 text-center font-display text-2xl font-bold tabular-nums">{value}</span>
      <button type="button" aria-label={`Más ${side}`} onClick={() => onDelta(1)} className="grid size-11 place-items-center rounded-lg bg-primary text-primary-fg">
        <Plus className="size-4" />
      </button>
    </div>
  );
}

function useTick(active: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [active]);
  return now;
}
