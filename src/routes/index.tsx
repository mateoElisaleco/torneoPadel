import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { PadelApp } from "@/components/padel/app";
import { TournamentProvider } from "@/lib/padel/context";

export const Route = createFileRoute("/")({ component: Home });

function Home() {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  if (!ready) {
    return (
      <main className="court-mesh grid min-h-dvh place-items-center px-6 text-center">
        <div>
          <p className="text-xs font-semibold tracking-widest text-primary uppercase">Pádel</p>
          <h1 className="mt-2 font-display text-6xl leading-none font-bold tracking-wide uppercase">Cancha Oro</h1>
          <p className="mt-3 text-sm text-muted">Preparando las canchas…</p>
        </div>
      </main>
    );
  }
  return (
    <TournamentProvider>
      <PadelApp />
    </TournamentProvider>
  );
}
