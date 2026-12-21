import type { Attendance, MedSchedule, MedicationLog } from "./types";
import { formatClock, formatMarkTime } from "./nurse-worklist";

const IST = "Asia/Kolkata";
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function toDate(value: string | Date | undefined | null): Date | null {
  if (!value) return null;
  const d = typeof value === "string" ? new Date(value) : value;
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Calendar day in IST as "YYYY-MM-DD". */
export function istDayKey(value: string | Date): string {
  const d = toDate(value);
  if (!d) return "";
  return d.toLocaleDateString("en-CA", { timeZone: IST });
}

/** Minutes since IST midnight. */
export function istMinutes(value: string | Date): number {
  const d = toDate(value);
  if (!d) return 0;
  const [h, m] = d
    .toLocaleTimeString("en-GB", { timeZone: IST, hour: "2-digit", minute: "2-digit", hour12: false })
    .split(":")
    .map(Number);
  return (h % 24) * 60 + m;
}

function shiftDayKey(dayKey: string, days: number): string {
  const d = new Date(`${dayKey}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** "2026-12-19" → "19 Dec". */
export function formatShortDay(dayKey: string | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(dayKey || "");
  if (!m) return "";
  return `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]}`;
}

/** "Today, 11:50 PM" · "Yesterday, 9:10 AM" · "3 Nov, 11:50 PM" (IST). */
export function formatTimeLabel(value: string | Date | undefined | null, now: Date = new Date()): string {
  const d = toDate(value);
  if (!d) return "";
  const day = istDayKey(d);
  const today = istDayKey(now);
  const time = formatMarkTime(d.toISOString()) || "";
  if (day === today) return `Today, ${time}`;
  if (day === shiftDayKey(today, -1)) return `Yesterday, ${time}`;
  return `${formatShortDay(day)}, ${time}`;
}

export function shiftName(type: Attendance["type"]): string {
  if (type === "evening" || type === "night" || type === "checkout") return "Night";
  if (type === "visit") return "Visit";
  return "Morning";
}

export function locationLabel(a: Pick<Attendance, "gpsQuality" | "withinGeofence">): string {
  if (a.withinGeofence === false) return "Location not verified";
  if (a.gpsQuality === "weak") return "Location weak";
  if (a.gpsQuality === "good" || a.gpsQuality === "ok") return "Location verified";
  return a.withinGeofence ? "Location verified" : "Location not verified";
}

/** "Morning · 19 Dec · Location verified" */
export function photoCaption(a: Pick<Attendance, "type" | "dutyDate" | "createdAt" | "gpsQuality" | "withinGeofence">): string {
  const day = formatShortDay(a.dutyDate || istDayKey(a.createdAt));
  return [shiftName(a.type), day, locationLabel(a)].filter(Boolean).join(" · ");
}

/** "Morning check-in photo, 19 Dec" */
export function photoAlt(a: Pick<Attendance, "type" | "dutyDate" | "createdAt">): string {
  const day = formatShortDay(a.dutyDate || istDayKey(a.createdAt));
  return `${shiftName(a.type)} check-in photo${day ? `, ${day}` : ""}`;
}

/** Plain-language route, or null to hide it. */
export function routeLabel(route: string | undefined): string | null {
  const r = (route || "").trim().toLowerCase();
  if (!r) return null;
  if (/(subcut|^sc$|^sq$|intramus|^im$)/.test(r)) return "injection";
  if (/(intraven|^iv$|drip)/.test(r)) return "through drip";
  if (/(oral|^po$|mouth)/.test(r)) return "by mouth";
  if (/(topical|skin)/.test(r)) return "applied on skin";
  if (/(inhal|nebul)/.test(r)) return "inhaled";
  return null;
}

/** "Insulin 10 units given" */
export function medicineGivenTitle(m: Pick<MedicationLog, "medicineName" | "dose">): string {
  return [m.medicineName, m.dose, "given"].filter((p) => String(p || "").trim()).join(" ");
}

export type CareShift = "Morning" | "Evening" | "Night";

/**
 * Shift bucket from the IST time a note was saved.
 * TODO: CareNote has no shift field; this is inferred from createdAt.
 */
export function shiftFromTime(value: string | Date): CareShift {
  const min = istMinutes(value);
  if (min >= 6 * 60 && min < 14 * 60) return "Morning";
  if (min >= 14 * 60 && min < 21 * 60) return "Evening";
  return "Night";
}

export type VitalKind = "bp" | "sugar" | "pulse" | "temp";
export type VitalStatus = "normal" | "check" | null;

function num(value: string): number | null {
  const m = /-?\d+(\.\d+)?/.exec(value);
  return m ? Number(m[0]) : null;
}

/** Adult reference ranges; returns null when the value can't be read. */
export function vitalStatus(kind: VitalKind, value: string | undefined): VitalStatus {
  const v = (value || "").trim();
  if (!v) return null;
  if (kind === "bp") {
    const m = /(\d{2,3})\s*\/\s*(\d{2,3})/.exec(v);
    if (!m) return null;
    const sys = Number(m[1]);
    const dia = Number(m[2]);
    return sys >= 90 && sys <= 139 && dia >= 60 && dia <= 89 ? "normal" : "check";
  }
  const n = num(v);
  if (n == null) return null;
  if (kind === "sugar") return n >= 70 && n <= 140 ? "normal" : "check";
  if (kind === "pulse") return n >= 60 && n <= 100 ? "normal" : "check";
  // Temperature: values under 45 are treated as °C.
  if (n < 45) return n >= 36.1 && n <= 37.5 ? "normal" : "check";
  return n >= 97 && n <= 99.5 ? "normal" : "check";
}

export type DoseStatus = "given" | "due" | "missing";

export type DoseRow = {
  key: string;
  time: string;
  timeLabel: string;
  status: DoseStatus;
  log?: MedicationLog;
};

export type MedicineToday = {
  schedule: MedSchedule;
  doses: DoseRow[];
};

function hhmmToMinutes(hhmm: string): number | null {
  const m = /^(\d{1,2}):(\d{2})/.exec(hhmm);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

const MATCH_WINDOW_MIN = 120;

/**
 * One row per scheduled time today. A dose is "given" when a log for the same
 * medicine exists today within ±2h of the scheduled time (each log used once).
 * TODO: no "skipped" field or reason on MedicationLog — skipped doses show as "missing".
 */
export function medicineToday(
  schedules: MedSchedule[],
  logs: MedicationLog[],
  now: Date = new Date(),
): MedicineToday[] {
  const today = istDayKey(now);
  const nowMin = istMinutes(now);
  const todayLogs = logs.filter((l) => istDayKey(l.timeGiven) === today);
  const used = new Set<string>();

  return schedules
    .filter((s) => s.active !== false)
    .map((schedule) => {
      const name = schedule.medicineName.trim().toLowerCase();
      const times = [...schedule.times].sort((a, b) => (hhmmToMinutes(a) ?? 0) - (hhmmToMinutes(b) ?? 0));
      const doses = times.map((time): DoseRow => {
        const target = hhmmToMinutes(time);
        const log =
          target == null
            ? undefined
            : todayLogs
                .filter((l) => !used.has(l.id) && l.medicineName.trim().toLowerCase() === name)
                .map((l) => ({ l, diff: Math.abs(istMinutes(l.timeGiven) - target) }))
                .filter((x) => x.diff <= MATCH_WINDOW_MIN)
                .sort((a, b) => a.diff - b.diff)[0]?.l;
        if (log) used.add(log.id);
        const status: DoseStatus = log ? "given" : target != null && target > nowMin ? "due" : "missing";
        return { key: `${schedule.id}-${time}`, time, timeLabel: formatClock(time) || time, status, log };
      });
      return { schedule, doses };
    });
}
