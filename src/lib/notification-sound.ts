const SOUND_KEY = "rc-notification-sound";

let audioCtx: AudioContext | null = null;
let unlocked = false;

function context() {
  if (typeof window === "undefined") return null;
  const Ctor = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!audioCtx) audioCtx = new Ctor();
  return audioCtx;
}

export function readLocalSoundPref(): boolean | null {
  if (typeof window === "undefined") return null;
  const raw = window.localStorage.getItem(SOUND_KEY);
  if (raw === "off") return false;
  if (raw === "on") return true;
  return null;
}

export function writeLocalSoundPref(enabled: boolean) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(SOUND_KEY, enabled ? "on" : "off");
  window.dispatchEvent(new Event("rc-notification-sound"));
}

export function unlockNotificationSound() {
  const ctx = context();
  if (!ctx) return;
  if (ctx.state === "suspended") void ctx.resume();
  unlocked = true;
}

export function playNotificationSound() {
  const ctx = context();
  if (!ctx) return;
  if (ctx.state === "suspended") {
    void ctx.resume().then(() => {
      if (ctx.state === "running") tone(ctx);
    });
    return;
  }
  if (!unlocked && ctx.state !== "running") return;
  tone(ctx);
}

function tone(ctx: AudioContext) {
  const now = ctx.currentTime;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.18, now + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
  gain.connect(ctx.destination);

  const first = ctx.createOscillator();
  first.type = "sine";
  first.frequency.setValueAtTime(880, now);
  first.connect(gain);
  first.start(now);
  first.stop(now + 0.18);

  const second = ctx.createOscillator();
  second.type = "sine";
  second.frequency.setValueAtTime(1174, now + 0.16);
  second.connect(gain);
  second.start(now + 0.16);
  second.stop(now + 0.42);
}
