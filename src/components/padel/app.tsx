import { useEffect, useState, type ReactNode } from "react";
import { LayoutGrid, Shield, UserRound } from "lucide-react";
import { Admin } from "@/components/padel/admin";
import { Courts } from "@/components/padel/courts";
import { Register } from "@/components/padel/register";
import { usePadel } from "@/lib/padel/context";
import { cn } from "@/lib/cn";
import { unlockAudio } from "@/lib/padel/sound";

type Tab = "registro" | "canchas" | "admin";

export function PadelApp() {
  const { snap, mode, error, clearError } = usePadel();
  const [tab, setTab] = useState<Tab>("canchas");
  const [tv, setTv] = useState(false);

  useEffect(() => {
    const onChange = () => {
      if (!document.fullscreenElement) setTv(false);
    };
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  if (!snap) {
    return (
      <main className="court-mesh grid min-h-dvh place-items-center px-6 text-center">
        <div>
          <p className="text-xs font-semibold tracking-widest text-primary uppercase">Pádel</p>
          <h1 className="mt-2 font-display text-6xl leading-none font-bold tracking-wide text-fg uppercase">Cancha Oro</h1>
          <p className="mt-3 text-sm text-muted">Sincronizando el torneo…</p>
        </div>
      </main>
    );
  }

  const current = tv ? "canchas" : tab;

  return (
    <div data-tv={tv ? "on" : "off"} className="court-mesh min-h-dvh text-fg" onPointerDown={() => unlockAudio()}>
      {tv ? null : (
        <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 pt-4">
          <div>
            <p className="font-display text-3xl leading-none font-bold tracking-wide uppercase">Cancha Oro</p>
            <p className="mt-1 text-xs font-semibold tracking-widest text-muted uppercase">
              {mode === "firebase" ? "Firestore en vivo" : "Modo local"}
            </p>
          </div>
          <span className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1 text-xs font-semibold">
            <span className="size-2 rounded-full bg-primary" />
            {snap.players.length} jugadores
          </span>
        </header>
      )}
      {error ? (
        <div className="mx-auto mt-3 flex w-full max-w-6xl items-center justify-between gap-3 px-4">
          <p className="text-sm text-danger">{error}</p>
          <button type="button" className="text-sm font-semibold text-fg" onClick={clearError}>Cerrar</button>
        </div>
      ) : null}
      <main className={cn("mx-auto w-full max-w-6xl px-4 py-4", tv ? "pb-6" : "pb-28")}>
        {current === "registro" ? <Register /> : null}
        {current === "canchas" ? <Courts tv={tv} onTv={setTv} /> : null}
        {current === "admin" ? <Admin /> : null}
      </main>
      {tv ? null : (
        <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-ink/95 backdrop-blur">
          <div className="mx-auto grid max-w-lg grid-cols-3 px-2 pt-2 pb-3">
            <TabBtn active={tab === "registro"} label="Perfil" onClick={() => setTab("registro")}>
              <UserRound className="size-5" />
            </TabBtn>
            <TabBtn active={tab === "canchas"} label="Canchas" onClick={() => setTab("canchas")}>
              <LayoutGrid className="size-5" />
            </TabBtn>
            <TabBtn active={tab === "admin"} label="Admin" onClick={() => setTab("admin")}>
              <Shield className="size-5" />
            </TabBtn>
          </div>
        </nav>
      )}
    </div>
  );
}

function TabBtn({
  active,
  label,
  onClick,
  children,
}: {
  active: boolean;
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex h-14 flex-col items-center justify-center gap-1 rounded-xl text-xs font-semibold",
        active ? "text-primary" : "text-muted",
      )}
    >
      {children}
      {label}
    </button>
  );
}
