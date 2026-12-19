import type { NotificationKind } from "@/lib/types";

/**
 * Client-side notification sound + voice.
 * Voice only ever speaks the fixed phrases below — never record text — so no
 * patient or staff details are read aloud.
 */

export type NotifyEvent =
  | "attendance"
  | "duty"
  | "leave_request"
  | "leave_decision"
  | "sos"
  | "general";

export type NotifyPrefs = {
  sound: boolean;
  voice: boolean;
  /** 0–1 */
  volume: number;
  events: Record<NotifyEvent, boolean>;
};

type Tone = "success" | "notify" | "urgent";

const PREFS_KEY = "rc-notify-prefs";
const LEGACY_SOUND_KEY = "rc-notification-sound";
const LAST_KEY_PREFIX = "rc-notify-last:";
const PREFS_EVENT = "rc-notification-sound";
/** Same alert within this window plays once across all open tabs. */
const DEDUPE_MS = 8000;

export const EVENT_LABELS: Record<NotifyEvent, string> = {
  attendance: "Attendance marked",
  duty: "Duty assigned",
  leave_request: "New leave request",
  leave_decision: "Leave approved / rejected",
  sos: "Emergency SOS",
  general: "Other desk alerts",
};

const EVENT_TONE: Record<NotifyEvent, Tone> = {
  attendance: "success",
  duty: "notify",
  leave_request: "notify",
  leave_decision: "notify",
  sos: "urgent",
  general: "notify",
};

const EVENT_PHRASE: Record<NotifyEvent, string | null> = {
  attendance: "Attendance marked successfully.",
  duty: "New duty has been assigned successfully.",
  leave_request: "New leave request received.",
  leave_decision: "Your leave request has been updated.",
  sos: "Emergency alert. Please check the S O S desk.",
  general: null,
};

export const DEFAULT_PREFS: NotifyPrefs = {
  sound: true,
  voice: true,
  volume: 0.7,
  events: {
    attendance: true,
    duty: true,
    leave_request: true,
    leave_decision: true,
    sos: true,
    general: true,
  },
};

let audioCtx: AudioContext | null = null;
let unlocked = false;
const recentInTab = new Map<string, number>();

function context() {
  if (typeof window === "undefined") return null;
  const Ctor =
    window.AudioContext ||
    (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!audioCtx) audioCtx = new Ctor();
  return audioCtx;
}

export function notificationKindToEvent(kind?: NotificationKind | string): NotifyEvent {
  switch (kind) {
    case "duty":
    case "leave_request":
    case "leave_decision":
    case "sos":
    case "attendance":
      return kind;
    case "leave":
      return "leave_request";
    default:
      return "general";
  }
}

export function readPrefs(): NotifyPrefs {
  if (typeof window === "undefined") return DEFAULT_PREFS;
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<NotifyPrefs>;
      return {
        ...DEFAULT_PREFS,
        ...parsed,
        volume: clampVolume(parsed.volume ?? DEFAULT_PREFS.volume),
        events: { ...DEFAULT_PREFS.events, ...(parsed.events || {}) },
      };
    }
    const legacy = window.localStorage.getItem(LEGACY_SOUND_KEY);
    if (legacy === "off") return { ...DEFAULT_PREFS, sound: false, voice: false };
    if (legacy === "on") return DEFAULT_PREFS;
  } catch {
    /* corrupt prefs — fall back to defaults */
  }
  return orgSoundOn ? DEFAULT_PREFS : { ...DEFAULT_PREFS, sound: false, voice: false };
}

let orgSoundOn = true;

/** Org-wide default from Settings; used only until this device saves its own prefs. */
export function setOrgSoundDefault(enabled: boolean) {
  orgSoundOn = enabled;
}

export function writePrefs(next: NotifyPrefs) {
  if (typeof window === "undefined") return;
  const safe = { ...next, volume: clampVolume(next.volume) };
  window.localStorage.setItem(PREFS_KEY, JSON.stringify(safe));
  window.localStorage.setItem(LEGACY_SOUND_KEY, safe.sound ? "on" : "off");
  window.dispatchEvent(new Event(PREFS_EVENT));
}

export function onPrefsChange(cb: () => void) {
  if (typeof window === "undefined") return () => {};
  const onStorage = (e: StorageEvent) => {
    if (e.key === PREFS_KEY || e.key === LEGACY_SOUND_KEY) cb();
  };
  window.addEventListener(PREFS_EVENT, cb);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(PREFS_EVENT, cb);
    window.removeEventListener("storage", onStorage);
  };
}

function clampVolume(v: number) {
  if (!Number.isFinite(v)) return DEFAULT_PREFS.volume;
  return Math.min(1, Math.max(0, v));
}

/** Legacy API — org-wide sound toggle in Settings. */
export function readLocalSoundPref(): boolean | null {
  if (typeof window === "undefined") return null;
  const raw = window.localStorage.getItem(LEGACY_SOUND_KEY);
  if (raw === "off") return false;
  if (raw === "on") return true;
  return null;
}

/** Legacy API — keeps Settings toggle working and mirrors into prefs. */
export function writeLocalSoundPref(enabled: boolean) {
  if (typeof window === "undefined") return;
  writePrefs({ ...readPrefs(), sound: enabled });
}

/** Call from a user gesture so later sounds are allowed by autoplay policy. */
export function unlockNotificationSound() {
  const ctx = context();
  if (ctx) {
    if (ctx.state === "suspended") void ctx.resume().catch(() => {});
    try {
      const buf = ctx.createBuffer(1, 1, 22050);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(ctx.destination);
      src.start(0);
    } catch {
      /* ignore */
    }
    if (ctx.state === "running") unlocked = true;
  } else {
    unlocked = true;
  }
  // Some browsers need one utterance from a gesture before speech works later.
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.getVoices();
  }
  return unlocked;
}

/** Legacy API — plain chime at current volume. */
export function playNotificationSound() {
  playTone("notify", readPrefs().volume);
}

function playTone(kind: Tone, volume: number) {
  if (volume <= 0) return;
  const ctx = context();
  if (!ctx) return;
  const run = () => tone(ctx, kind, volume);
  if (ctx.state === "suspended") {
    void ctx.resume().then(() => {
      if (ctx.state === "running") run();
    });
    return;
  }
  if (!unlocked && ctx.state !== "running") return;
  run();
}

function tone(ctx: AudioContext, kind: Tone, volume: number) {
  const now = ctx.currentTime;
  const peak = Math.max(0.0002, 0.75 * volume);
  const notes: { f: number; at: number; dur: number; type: OscillatorType }[] =
    kind === "success"
      ? [
          { f: 660, at: 0, dur: 0.14, type: "sine" },
          { f: 880, at: 0.12, dur: 0.14, type: "sine" },
          { f: 1320, at: 0.24, dur: 0.22, type: "sine" },
        ]
      : kind === "urgent"
        ? [0, 0.28, 0.56, 0.84].map((at, i) => ({
            f: i % 2 === 0 ? 988 : 740,
            at,
            dur: 0.24,
            type: "square" as OscillatorType,
          }))
        : [
            { f: 880, at: 0, dur: 0.18, type: "sine" },
            { f: 1174, at: 0.16, dur: 0.26, type: "sine" },
          ];

  for (const n of notes) {
    const gain = ctx.createGain();
    const start = now + n.at;
    const level = n.type === "square" ? peak * 0.45 : peak;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(level, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + n.dur);
    gain.connect(ctx.destination);
    const osc = ctx.createOscillator();
    osc.type = n.type;
    osc.frequency.setValueAtTime(n.f, start);
    osc.connect(gain);
    osc.start(start);
    osc.stop(start + n.dur + 0.02);
  }
}

function speak(phrase: string, volume: number) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  const synth = window.speechSynthesis;
  // Never queue up repeats — replace anything still pending.
  synth.cancel();
  const u = new SpeechSynthesisUtterance(phrase);
  u.lang = "en-IN";
  u.rate = 1;
  u.volume = Math.max(0.1, volume);
  synth.speak(u);
}

/** True if this key already fired recently in any tab; otherwise claims it. */
function claim(key: string) {
  const now = Date.now();
  const local = recentInTab.get(key);
  if (local && now - local < DEDUPE_MS) return false;
  recentInTab.set(key, now);
  try {
    const stored = Number(window.localStorage.getItem(LAST_KEY_PREFIX + key) || 0);
    if (stored && now - stored < DEDUPE_MS) return false;
    window.localStorage.setItem(LAST_KEY_PREFIX + key, String(now));
  } catch {
    /* storage blocked — in-tab dedupe still applies */
  }
  return true;
}

/**
 * Play the sound (and voice) for an event, honouring user prefs.
 * `dedupeKey` should identify the alert (e.g. notification id) so the same
 * alert never chimes twice across polls or tabs.
 */
export function notifyEvent(
  event: NotifyEvent,
  opts?: { dedupeKey?: string; force?: boolean; voice?: boolean },
) {
  if (typeof window === "undefined") return;
  const prefs = readPrefs();
  if (!opts?.force && !prefs.events[event]) return;
  if (!claim(opts?.dedupeKey || `event:${event}`)) return;
  if (prefs.sound || opts?.force) playTone(EVENT_TONE[event], prefs.volume || 0.6);
  const phrase = EVENT_PHRASE[event];
  const wantVoice = opts?.voice ?? true;
  if (phrase && wantVoice && (prefs.voice || opts?.force)) {
    window.setTimeout(() => speak(phrase, prefs.volume), event === "sos" ? 1200 : 600);
  }
}

export function speechSupported() {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

export function audioSupported() {
  if (typeof window === "undefined") return false;
  return Boolean(
    window.AudioContext ||
      (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext,
  );
}
