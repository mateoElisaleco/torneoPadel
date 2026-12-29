import { Face, StatusBadge } from "@/components/padel/bits";
import { rankPlayers, winPct } from "@/lib/padel/engine";
import type { Player } from "@/lib/padel/types";

export function Ranking({ players }: { players: Player[] }) {
  const ranked = rankPlayers(players);
  return (
    <section className="rounded-2xl border border-line bg-surface">
      <header className="flex items-end justify-between border-b border-line px-4 py-3">
        <div>
          <p className="text-xs font-semibold tracking-[0.18em] text-primary uppercase">Ranking</p>
          <h2 className="font-display text-3xl leading-none font-bold tracking-wide uppercase">En vivo</h2>
        </div>
        <p className="text-xs text-muted">PG · % · PP</p>
      </header>
      {ranked.length === 0 ? (
        <p className="px-4 py-8 text-sm text-pretty text-muted">
          Todavía no hay jugadores. Cargá el perfil o los 10 de prueba desde Admin.
        </p>
      ) : (
        <ol className="divide-y divide-line">
          {ranked.map((player, index) => (
            <li key={player.id} className="flex items-center gap-3 px-3 py-3">
              <span
                className={
                  index === 0
                    ? "w-6 font-display text-2xl font-bold text-primary tabular-nums"
                    : index === 1
                      ? "w-6 font-display text-2xl font-bold text-ice tabular-nums"
                      : index === 2
                        ? "w-6 font-display text-2xl font-bold text-amber tabular-nums"
                        : "w-6 font-display text-2xl font-bold text-muted tabular-nums"
                }
              >
                {index + 1}
              </span>
              <Face photo={player.photo} name={player.name} className="size-11 shrink-0 rounded-lg" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="truncate font-semibold">{player.name}</p>
                  <StatusBadge status={player.status} courtId={player.courtId} pauseRounds={player.pauseRounds} />
                </div>
                <dl className="mt-2 grid grid-cols-4 gap-2 text-xs tabular-nums">
                  <Stat label="PJ" value={player.played} />
                  <Stat label="PG" value={player.wins} />
                  <Stat label="PP" value={player.losses} />
                  <Stat label="%" value={winPct(player)} />
                </dl>
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <dt className="text-xs tracking-wide text-muted uppercase">{label}</dt>
      <dd className="font-display text-xl leading-none font-bold">{value}</dd>
    </div>
  );
}
