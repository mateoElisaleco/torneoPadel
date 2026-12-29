import { useEffect, useRef, useState } from "react";
import { Camera, ImagePlus, Sparkles, UserRound } from "lucide-react";
import { Face, StatusBadge } from "@/components/padel/bits";
import { Btn } from "@/components/ui/button";
import { makeAvatar } from "@/lib/padel/avatars";
import { usePadel } from "@/lib/padel/context";
import { compressFile, compressSource } from "@/lib/padel/image";
import { unlockAudio } from "@/lib/padel/sound";

export function Register() {
  const padel = usePadel();
  const snap = padel.snap;
  const me = snap?.players.find((player) => player.id === padel.myId) ?? null;
  const [name, setName] = useState(me?.name ?? "");
  const [photo, setPhoto] = useState(me?.photo ?? "");
  const [busy, setBusy] = useState(false);
  const [camError, setCamError] = useState<string | null>(null);
  const [live, setLive] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    if (!me) return;
    setName(me.name);
    setPhoto(me.photo);
    // Solo al cambiar de perfil, no en cada sync del torneo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me?.id]);

  const stopCam = () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setLive(false);
  };

  const startCam = async () => {
    setCamError(null);
    unlockAudio();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 480 }, height: { ideal: 480 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setLive(true);
    } catch {
      setCamError("La cámara no arrancó. Usá la cámara del celular o la galería.");
    }
  };

  const shoot = () => {
    const video = videoRef.current;
    if (!video) return;
    setPhoto(compressSource(video, video.videoWidth || 480, video.videoHeight || 480));
    stopCam();
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setCamError(null);
    setPhoto(await compressFile(file));
    stopCam();
  };

  const submit = async () => {
    if (!name.trim() || !photo) return;
    setBusy(true);
    try {
      unlockAudio();
      if (me) await padel.saveProfile(name, photo);
      else await padel.register(name, photo);
    } finally {
      setBusy(false);
    }
  };

  const ordered = [...(snap?.players ?? [])].sort((a, b) => {
    if (a.id === padel.myId) return -1;
    if (b.id === padel.myId) return 1;
    return a.name.localeCompare(b.name, "es");
  });

  if (!snap) return null;

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <section className="rounded-2xl border border-line bg-surface p-4">
        <p className="text-xs font-semibold tracking-[0.18em] text-primary uppercase">Registro</p>
        <h1 className="mt-1 font-display text-4xl leading-none font-bold tracking-wide uppercase">
          {me ? "Mi perfil" : "Entrar al torneo"}
        </h1>
        <p className="mt-2 text-sm text-pretty text-muted">
          Nombre y foto. Al entrar quedás en espera, listo para que te llamen a una cancha.
        </p>
        <label className="mt-4 block text-sm font-semibold" htmlFor="player-name">
          Nombre
        </label>
        <input
          id="player-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={22}
          placeholder="Tu nombre en la remera"
          className="mt-1 h-12 w-full rounded-xl border border-line bg-ink px-3 text-base text-fg outline-none placeholder:text-muted"
        />
        <div className="mt-4 flex gap-3">
          <div className="relative size-32 shrink-0 overflow-hidden rounded-2xl border border-line bg-ink">
            {live ? (
              <video ref={videoRef} muted playsInline className="size-full object-cover" />
            ) : (
              <Face photo={photo} name={name || "?"} className="size-full text-3xl" />
            )}
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            {live ? (
              <>
                <Btn onClick={shoot}>Sacar foto</Btn>
                <Btn variant="ghost" onClick={stopCam}>Cancelar</Btn>
              </>
            ) : (
              <>
                <Btn variant="ghost" onClick={() => void startCam()}>
                  <Camera className="size-4" />
                  Vista previa
                </Btn>
                <label className="inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-line bg-surface-2 px-4 text-sm font-semibold">
                  <Camera className="size-4" />
                  Cámara
                  <input
                    className="sr-only"
                    type="file"
                    accept="image/*"
                    capture="user"
                    onChange={(event) => void onFile(event.target.files?.[0])}
                  />
                </label>
                <label className="inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-line bg-surface-2 px-4 text-sm font-semibold">
                  <ImagePlus className="size-4" />
                  Galería
                  <input
                    className="sr-only"
                    type="file"
                    accept="image/*"
                    onChange={(event) => void onFile(event.target.files?.[0])}
                  />
                </label>
              </>
            )}
            <Btn
              variant="quiet"
              onClick={() => {
                const label = name.trim() || "Yo";
                setName(label);
                setPhoto(makeAvatar(label));
              }}
            >
              <Sparkles className="size-4" />
              Generar avatar
            </Btn>
          </div>
        </div>
        {camError ? <p className="mt-2 text-sm text-danger">{camError}</p> : null}
        <Btn className="mt-4 w-full" disabled={!name.trim() || !photo || busy} onClick={() => void submit()}>
          {me ? "Guardar perfil" : "Entrar y esperar"}
        </Btn>
        {me ? (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <StatusBadge status={me.status} courtId={me.courtId} pauseRounds={me.pauseRounds} />
            <Btn
              variant="ghost"
              disabled={me.status === "playing" || me.status === "waiting"}
              onClick={() => void padel.setStatus(me.id, "waiting")}
            >
              Esperando
            </Btn>
            <Btn
              variant="amber"
              disabled={me.status === "playing" || me.status === "resting"}
              onClick={() => void padel.setStatus(me.id, "resting")}
            >
              Descansando
            </Btn>
            {me.status === "playing" ? (
              <p className="text-sm text-muted">Estás en cancha. El estado se traba hasta que cierre el partido.</p>
            ) : null}
          </div>
        ) : null}
      </section>

      <section className="rounded-2xl border border-line bg-surface">
        <header className="border-b border-line px-4 py-3">
          <h2 className="font-display text-3xl leading-none font-bold tracking-wide uppercase">Jugadores</h2>
          <p className="mt-1 text-sm text-muted">{snap.players.length} en el torneo</p>
        </header>
        {ordered.length === 0 ? (
          <p className="px-4 py-8 text-sm text-muted">Nadie se anotó todavía.</p>
        ) : (
          <ul className="divide-y divide-line">
            {ordered.map((player) => {
              const mine = player.id === padel.myId;
              return (
                <li key={player.id} className="flex items-center gap-3 px-3 py-3">
                  <Face photo={player.photo} name={player.name} className="size-12 shrink-0 rounded-xl" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">
                      {player.name}
                      {mine ? <span className="ml-2 text-xs text-primary">Vos</span> : null}
                    </p>
                    <div className="mt-1">
                      <StatusBadge status={player.status} courtId={player.courtId} pauseRounds={player.pauseRounds} />
                    </div>
                  </div>
                  {mine ? null : (
                    <Btn variant="ghost" className="shrink-0 px-3" onClick={() => padel.claim(player.id)}>
                      <UserRound className="size-4" />
                      Soy yo
                    </Btn>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
