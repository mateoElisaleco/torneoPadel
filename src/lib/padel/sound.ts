let audio: AudioContext | null = null;

export function unlockAudio() {
  if (typeof window === "undefined") return;
  const Ctx = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return;
  if (!audio) audio = new Ctx();
  if (audio.state === "suspended") void audio.resume();
}

export function playHorn() {
  unlockAudio();
  if (!audio) return;
  const start = audio.currentTime;
  const beep = (freq: number, at: number, dur: number) => {
    const osc = audio!.createOscillator();
    const gain = audio!.createGain();
    osc.type = "square";
    osc.frequency.setValueAtTime(freq, start + at);
    gain.gain.setValueAtTime(0.0001, start + at);
    gain.gain.exponentialRampToValueAtTime(0.18, start + at + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + at + dur);
    osc.connect(gain);
    gain.connect(audio!.destination);
    osc.start(start + at);
    osc.stop(start + at + dur + 0.02);
  };
  beep(880, 0, 0.22);
  beep(660, 0.26, 0.28);
  beep(880, 0.58, 0.34);
}
