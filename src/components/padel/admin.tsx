import { useEffect, useState } from "react";
import { Copy, Trash2 } from "lucide-react";
import { Face, StatusBadge } from "@/components/padel/bits";
import { Btn } from "@/components/ui/button";
import { deviceLink, FIRESTORE_RULES, type FirebaseConfig } from "@/firebase";
import { testRoster } from "@/lib/padel/avatars";
import { usePadel } from "@/lib/padel/context";
import { finishOffer, formatClock } from "@/lib/padel/engine";
import { COURT_IDS, NINETY_MINUTES, type CourtId } from "@/lib/padel/types";
import { unlockAudio } from "@/lib/padel/sound";

const PIN_KEY = "cancha-oro-admin";

export function Admin() {
  const padel = usePadel();
  const snap = padel.snap;
  const [unlocked, setUnlocked] = useState(() => sessionStorage.getItem(PIN_KEY) === "ok");
  const [pin, setPin] = useState("");
  const [pinError, setPinError] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [nextPin, setNextPin] = useState("");
  const [copied, setCopied] = useState("");

  useEffect(() => {
    if (!snap) return;
    const idle = snap.settings.globalEndsAt == null && snap.settings.globalPausedRemainingMs == null;
    if (idle && snap.settings.globalDurationMs !== NINETY_MINUTES) {
      void padel.duration(NINETY_MINUTES);
    }
  }, [snap, padel]);

  if (!snap) return null;

  const tryPin = () => {
    if (pin === snap.settings.pin) {
      sessionStorage.setItem(PIN_KEY, "ok");
      setUnlocked(true);
      setPinError(false);
    } else {
      setPinError(true);
    }
  };

  if (!unlocked) {
    return (
      <section className="mx-auto max-w-md rounded-2xl border border-line bg-surface p-5">
        <p className="text-xs font-semibold tracking-widest text-primary uppercase">Organizador</p>
        <h1 className="mt-1 font-display text-4xl leading-none font-bold tracking-wide uppercase">Panel admin</h1>
        <p className="mt-2 text-sm text-pretty text-muted">
          PIN inicial <span className="font-semibold text-fg">1234</span>. Se puede cambiar después de entrar.
        </p>
        <input
          inputMode="numeric"
          autoComplete="off"
          value={pin}
          onChange={(event) => setPin(event.target.value.replace(/\D/g, "").slice(0, 6))}
          onKeyDown={(event) => {
            if (event.key === "Enter") tryPin();
          }}
          placeholder="PIN"
          className="mt-4 h-14 w-full rounded-xl border border-line bg-ink px-3 text-center font-display text-4xl tracking-widest text-fg outline-none"
        />
        {pinError ? <p className="mt-2 text-sm text-danger">PIN incorrecto.</p> : null}
        <Btn className="mt-4 w-full" onClick={tryPin}>Entrar</Btn>
      </section>
    );
  }

  const copy = async (label: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopied(label);
  };

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      {notice ? (
        <p className="rounded-xl border border-line bg-surface-2 px-4 py-3 text-sm">{notice}</p>
      ) : null}

      <section className="rounded-2xl border border-line bg-surface p-4">
        <h2 className="font-display text-3xl leading-none font-bold tracking-wide uppercase">Cuenta atrás</h2>
        <p className="mt-2 font-display text-5xl font-bold tabular-nums">{formatClock(globalLeft(snap))}</p>
        <p className="mt-1 text-sm text-muted">Duración del torneo: 1:30 hs. Al mejor de 3 sets.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Btn onClick={() => { unlockAudio(); void padel.globalStart(); }}>Iniciar</Btn>
          <Btn variant="ghost" onClick={() => void padel.globalPause()}>Pausar</Btn>
          <Btn variant="ghost" onClick={() => void padel.globalReset()}>Reiniciar</Btn>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <input
            inputMode="numeric"
            value={nextPin}
            onChange={(event) => setNextPin(event.target.value.replace(/\D/g, "").slice(0, 6))}
            placeholder="Nuevo PIN"
            className="h-11 w-36 rounded-xl border border-line bg-ink px-3 text-fg outline-none"
          />
          <Btn variant="ghost" onClick={() => void padel.changePin(nextPin)}>Guardar PIN</Btn>
        </div>
      </section>

      <section className="rounded-2xl border border-line bg-surface p-4">
        <h2 className="font-display text-3xl leading-none font-bold tracking-wide uppercase">Partidos</h2>
        <p className="mt-2 text-sm text-muted">Cerrados: {snap.settings.matchesPlayed}. La primera ronda mezcla al azar. Después prioriza menos partidos, records parecidos y no repetir compañero.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Btn onClick={() => void padel.openCourts().then(() => setNotice("Canchas libres rearmadas si había 4 en espera."))}>
            Generar partidos
          </Btn>
          {COURT_IDS.map((id) => (
            <Btn key={id} variant="ghost" onClick={() => void padel.rebuild(id).then(() => setNotice(`Cancha ${id} rearmada.`))}>
              Rearmar cancha {id}
            </Btn>
          ))}
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {COURT_IDS.map((id) => (
            <CourtAdmin key={id} courtId={id} />
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-line bg-surface p-4">
        <h2 className="font-display text-3xl leading-none font-bold tracking-wide uppercase">Jugadores</h2>
        <ul className="mt-3 divide-y divide-line">
          {snap.players.length === 0 ? <li className="py-4 text-sm text-muted">Sin jugadores.</li> : null}
          {snap.players.map((player) => (
            <li key={player.id} className="flex items-center gap-3 py-3">
              <Face photo={player.photo} name={player.name} className="size-11 shrink-0 rounded-lg" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{player.name}</p>
                <StatusBadge status={player.status} courtId={player.courtId} pauseRounds={player.pauseRounds} />
              </div>
              <Btn variant="ghost" className="px-3" disabled={player.status === "playing"} onClick={() => void padel.setStatus(player.id, player.status === "resting" ? "waiting" : "resting")}>
                {player.status === "resting" ? "Esperando" : "Descanso"}
              </Btn>
              <button type="button" aria-label={`Eliminar ${player.name}`} className="grid size-11 place-items-center rounded-xl text-danger" onClick={() => void padel.removePlayer(player.id)}>
                <Trash2 className="size-4" />
              </button>
            </li>
          ))}
        </ul>
        <div className="mt-3 flex flex-wrap gap-2">
          <Btn variant="ice" onClick={() => void padel.seed(testRoster()).then(() => setNotice("Jugadores de prueba listos."))}>
            Cargar 10 jugadores de prueba
          </Btn>
          {confirmReset ? (
            <>
              <Btn variant="danger" onClick={() => { setConfirmReset(false); void padel.reset().then(() => setNotice("Torneo reiniciado. Los jugadores siguen, el marcador volvió a cero.")); }}>
                Confirmar reinicio
              </Btn>
              <Btn variant="ghost" onClick={() => setConfirmReset(false)}>Cancelar</Btn>
            </>
          ) : (
            <Btn variant="danger" onClick={() => setConfirmReset(true)}>Reiniciar torneo</Btn>
          )}
        </div>
      </section>

      <FirebaseBox
        mode={padel.mode}
        config={padel.config}
        onConnect={async (config) => {
          await padel.connect(config);
          setNotice("Firebase conectado. Los celulares y la TV que abran el link ven lo mismo.");
        }}
        onOverwrite={() => void padel.overwriteCloud().then(() => setNotice("La nube quedó igual que este dispositivo."))}
        onDisconnect={() => {
          padel.disconnect();
          setNotice("Volviste al modo local de este navegador.");
        }}
      />

      <section className="rounded-2xl border border-line bg-surface p-4">
        <h2 className="font-display text-3xl leading-none font-bold tracking-wide uppercase">Firestore y deploy</h2>
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-pretty text-muted">
          <li>Creá un proyecto en Firebase, activá Cloud Firestore y registrá una app web.</li>
          <li>Pegá las reglas de abajo. No hace falta Storage: las fotos van en el documento, ya comprimidas.</li>
          <li>Entrá la config en este panel, o definí las variables <span className="text-fg">VITE_FIREBASE_API_KEY</span>, <span className="text-fg">VITE_FIREBASE_AUTH_DOMAIN</span>, <span className="text-fg">VITE_FIREBASE_PROJECT_ID</span>, <span className="text-fg">VITE_FIREBASE_STORAGE_BUCKET</span>, <span className="text-fg">VITE_FIREBASE_MESSAGING_SENDER_ID</span> y <span className="text-fg">VITE_FIREBASE_APP_ID</span> en Vercel.</li>
          <li>Local: <span className="text-fg">npm install</span> y <span className="text-fg">npm run dev</span>. En Vercel, importá el repo y desplegá. HTTPS habilita la cámara del celular.</li>
        </ol>
        <pre className="mt-3 overflow-x-auto rounded-xl bg-ink p-3 text-xs leading-relaxed text-fg">{FIRESTORE_RULES}</pre>
        <Btn className="mt-3" variant="ghost" onClick={() => void copy("rules", FIRESTORE_RULES)}>
          <Copy className="size-4" />
          {copied === "rules" ? "Reglas copiadas" : "Copiar reglas"}
        </Btn>
      </section>
    </div>
  );
}

function globalLeft(snap: NonNullable<ReturnType<typeof usePadel>["snap"]>) {
  const { globalEndsAt, globalPausedRemainingMs, globalDurationMs } = snap.settings;
  if (globalPausedRemainingMs != null) return globalPausedRemainingMs;
  if (globalEndsAt != null) return Math.max(0, globalEndsAt - Date.now());
  return globalDurationMs;
}

function CourtAdmin({ courtId }: { courtId: CourtId }) {
  const padel = usePadel();
  const court = padel.snap?.courts[courtId];
  if (!court) return null;
  const offer = finishOffer(court, Date.now());
  return (
    <div className="rounded-xl border border-line p-3">
      <p className="font-display text-2xl font-bold tracking-wide uppercase">Cancha {courtId}</p>
      <p className="text-sm text-muted">{court.phase === "idle" ? "Libre" : `Sets ${court.setsA}-${court.setsB}`}</p>
      {court.phase === "live" ? (
        <div className="mt-2 flex flex-col gap-2">
          <Btn variant="ghost" onClick={() => { unlockAudio(); void padel.clockStart(courtId); }}>Iniciar reloj</Btn>
          <div className="grid grid-cols-2 gap-2">
            <Btn variant="ghost" onClick={() => void padel.setPoint(courtId, "A", 1)}>+ set A</Btn>
            <Btn variant="ghost" onClick={() => void padel.setPoint(courtId, "B", 1)}>+ set B</Btn>
          </div>
          {offer.kind === "golden" ? (
            <div className="grid grid-cols-2 gap-2">
              <Btn onClick={() => void padel.closeMatch(courtId, "A")}>Oro A</Btn>
              <Btn onClick={() => void padel.closeMatch(courtId, "B")}>Oro B</Btn>
            </div>
          ) : null}
          {offer.kind === "sets" || offer.kind === "partial" ? (
            <Btn onClick={() => void padel.closeMatch(courtId, offer.winner)}>Finalizar {offer.winner}</Btn>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function FirebaseBox({
  mode,
  config,
  onConnect,
  onOverwrite,
  onDisconnect,
}: {
  mode: "local" | "firebase";
  config: FirebaseConfig | null;
  onConnect: (config: FirebaseConfig) => Promise<void>;
  onOverwrite: () => void;
  onDisconnect: () => void;
}) {
  const [form, setForm] = useState({
    apiKey: config?.apiKey ?? "",
    authDomain: config?.authDomain ?? "",
    projectId: config?.projectId ?? "",
    storageBucket: config?.storageBucket ?? "",
    messagingSenderId: config?.messagingSenderId ?? "",
    appId: config?.appId ?? "",
  });
  const [linkNote, setLinkNote] = useState("");
  const set = (key: keyof FirebaseConfig, value: string) => setForm((prev) => ({ ...prev, [key]: value }));
  const ready = form.apiKey.trim() && form.projectId.trim() && form.appId.trim();
  const built = (): FirebaseConfig => ({
    apiKey: form.apiKey.trim(),
    projectId: form.projectId.trim(),
    appId: form.appId.trim(),
    authDomain: form.authDomain.trim() || `${form.projectId.trim()}.firebaseapp.com`,
    storageBucket: form.storageBucket.trim(),
    messagingSenderId: form.messagingSenderId.trim(),
  });

  return (
    <section className="rounded-2xl border border-line bg-surface p-4">
      <h2 className="font-display text-3xl leading-none font-bold tracking-wide uppercase">Tiempo real</h2>
      <p className="mt-2 text-sm text-pretty text-muted">
        {mode === "firebase"
          ? `Conectado a ${config?.projectId}. Todos los dispositivos con esta config se sincronizan al instante.`
          : "Modo local: esta pantalla y otras pestañas del mismo navegador. Para celulares + TV, conectá Firestore."}
      </p>
      <div className="mt-3 grid gap-2">
        <Field label="apiKey" value={form.apiKey} onChange={(value) => set("apiKey", value)} />
        <Field label="authDomain" value={form.authDomain} onChange={(value) => set("authDomain", value)} />
        <Field label="projectId" value={form.projectId} onChange={(value) => set("projectId", value)} />
        <Field label="storageBucket" value={form.storageBucket} onChange={(value) => set("storageBucket", value)} />
        <Field label="messagingSenderId" value={form.messagingSenderId} onChange={(value) => set("messagingSenderId", value)} />
        <Field label="appId" value={form.appId} onChange={(value) => set("appId", value)} />
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <Btn disabled={!ready} onClick={() => void onConnect(built())}>Conectar Firebase</Btn>
        {mode === "firebase" ? (
          <>
            <Btn variant="ghost" onClick={onOverwrite}>Subir este torneo a la nube</Btn>
            <Btn variant="ghost" onClick={onDisconnect}>Volver a local</Btn>
            <Btn
              variant="ice"
              onClick={() => {
                if (!config) return;
                void navigator.clipboard.writeText(deviceLink(config));
                setLinkNote("Link copiado. Abrilo en cada celular y en la TV.");
              }}
            >
              Copiar link de la sala
            </Btn>
          </>
        ) : null}
      </div>
      {linkNote ? <p className="mt-2 text-sm text-primary">{linkNote}</p> : null}
    </section>
  );
}

function Field({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <label className="block text-xs font-semibold text-muted">
      {label}
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="mt-1 h-11 w-full rounded-xl border border-line bg-ink px-3 text-sm text-fg outline-none"
      />
    </label>
  );
}
