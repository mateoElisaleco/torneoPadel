import { cn } from "@/lib/cn";
import type { PlayerStatus } from "@/lib/padel/types";

export function Face({
  photo,
  name,
  className,
}: {
  photo: string;
  name: string;
  className?: string;
}) {
  if (photo) {
    return <img src={photo} alt="" className={cn("bg-surface-2 object-cover", className)} />;
  }
  return (
    <span
      className={cn(
        "grid place-items-center bg-surface-2 font-display text-xl font-bold text-primary",
        className,
      )}
    >
      {name.slice(0, 2).toUpperCase()}
    </span>
  );
}

const badge: Record<PlayerStatus, string> = {
  waiting: "bg-primary text-primary-fg",
  playing: "bg-ice text-ice-fg",
  resting: "bg-amber text-amber-fg",
};

export function StatusBadge({
  status,
  courtId,
  pauseRounds,
}: {
  status: PlayerStatus;
  courtId?: string | null;
  pauseRounds?: number;
}) {
  const label =
    status === "waiting"
      ? "Esperando"
      : status === "playing"
        ? courtId
          ? `Jugando · C${courtId}`
          : "Jugando"
        : pauseRounds
          ? `Descansando · ${pauseRounds}`
          : "Descansando";
  return (
    <span className={cn("inline-flex h-7 items-center rounded-full px-2.5 text-xs font-bold", badge[status])}>
      {label}
    </span>
  );
}
