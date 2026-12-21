import type { Booking, Patient } from "./types";
import { resolveShiftTimes } from "./schedule";

/**
 * Join only the values that exist with " · ". Returns null when nothing is left,
 * so callers can skip the line entirely.
 *   joinMeta([68, "Male", "Dungrana"]) → "68 · Male · Dungrana"
 *   joinMeta([undefined, "", null])    → null
 */
export function joinMeta(parts: Array<string | number | null | undefined>): string | null {
  const kept = parts
    .map((p) => (typeof p === "number" ? (Number.isFinite(p) ? String(p) : "") : (p ?? "").trim()))
    .filter((p) => p !== "" && p !== "—" && p !== "-");
  return kept.length ? kept.join(" · ") : null;
}

/** "68y · Male · Dungrana" for a patient, or null when every field is empty. */
export function patientMetaLine(
  patient: Pick<Patient, "age" | "gender" | "area">,
  fallbackArea?: string,
): string | null {
  return joinMeta([
    patient.age ? `${patient.age}y` : null,
    patient.gender,
    patient.area || fallbackArea,
  ]);
}

/**
 *   plural(1, "patient")          → "1 patient"
 *   plural(2, "patient")          → "2 patients"
 *   plural(2, "task open", "tasks open") → "2 tasks open"
 */
export function plural(count: number, singular: string, pluralForm?: string): string {
  return `${count} ${count === 1 ? singular : pluralForm || `${singular}s`}`;
}

/** Nurse views receive a privacy-redacted name ("Duty BK-1001") from the server. */
export function isRedactedPatientName(name: string | undefined): boolean {
  const n = (name || "").trim();
  return n === "" || n.startsWith("Duty ") || n === "Assigned duty";
}

export function initialsFrom(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || "")
    .join("");
}

/**
 * Display name for a worklist row.
 * TODO(api): nurse rows get a redacted patient name (privacy rule in lib/scope.ts
 * `redactNursePatient`). Until a nurse-safe display name is exposed, fall back to
 * "{careType} patient" and keep the duty code as secondary text.
 */
export function patientDisplay(
  patient: Pick<Patient, "name">,
  booking?: Pick<Booking, "careType"> | null,
): { name: string; initials: string; redacted: boolean } {
  if (!isRedactedPatientName(patient.name)) {
    return { name: patient.name, initials: initialsFrom(patient.name), redacted: false };
  }
  const name = booking?.careType ? `${booking.careType} patient` : "Assigned patient";
  return { name, initials: "", redacted: true };
}

/**
 * TODO(api): Patient has no MRN / patient-code field yet. `patient.id` is an internal
 * key ("pat-1"), so it is never shown as an MRN. Returns null → hide the MRN line.
 */
export function patientMrn(patient: Patient & { mrn?: string; patientCode?: string }): string | null {
  return patient.mrn || patient.patientCode || null;
}

/** "08:05" → "8:05 AM" */
export function formatClock(hhmm: string | undefined): string | null {
  if (!hhmm) return null;
  const m = /^(\d{1,2}):(\d{2})/.exec(hhmm);
  if (!m) return null;
  const h = Number(m[1]);
  const suffix = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${m[2]} ${suffix}`;
}

/** ISO timestamp → "8:05 AM" in IST (fixed zone so server and client render the same). */
export function formatMarkTime(iso: string | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Kolkata",
  });
}

function addDaysIso(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function shortDate(isoDate: string): string {
  return new Date(`${isoDate}T12:00:00Z`).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

/**
 * "Today, 8:00 AM" / "Tomorrow, 7:00 PM" / "24 Dec, 8:00 AM".
 * Uses booking.shiftStartTime, else the shift preset start.
 */
export function nextDutyLabel(
  booking: Pick<Booking, "startDate" | "shift" | "shiftStartTime" | "shiftEndTime">,
  today: string,
): string {
  const time = formatClock(resolveShiftTimes(booking).start);
  const day =
    booking.startDate <= today
      ? "Today"
      : booking.startDate === addDaysIso(today, 1)
        ? "Tomorrow"
        : shortDate(booking.startDate);
  return time ? `${day}, ${time}` : day;
}

export type PrimaryAction =
  | { kind: "attendance"; label: "Mark attendance"; href: string }
  | { kind: "chart"; label: "View chart"; href: string };

/**
 * Attendance still open on today's duty → "Mark attendance", otherwise "View chart".
 *   primaryAction({ isTodayDuty: true,  attendanceComplete: false }, "pat-1") → attendance
 *   primaryAction({ isTodayDuty: true,  attendanceComplete: true  }, "pat-1") → chart
 *   primaryAction({ isTodayDuty: false, attendanceComplete: false }, "pat-1") → chart
 */
export function primaryAction(
  row: { isTodayDuty: boolean; attendanceComplete: boolean },
  patientId: string,
): PrimaryAction {
  if (row.isTodayDuty && !row.attendanceComplete) {
    return { kind: "attendance", label: "Mark attendance", href: "/dashboard/nurse/attendance" };
  }
  return { kind: "chart", label: "View chart", href: `/dashboard/nurse/patients/${patientId}` };
}

export function rowNeedsAction(row: { pendingTaskCount: number; urgent: boolean }): boolean {
  return row.urgent || row.pendingTaskCount > 0;
}
