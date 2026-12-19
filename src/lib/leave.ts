import { bookingDateSpan, findAssignmentConflicts, todayISO } from "@/lib/schedule";
import type { Booking, LeaveRequest, LeaveType, NurseAvailability, Staff } from "@/lib/types";

export const LEAVE_TYPES: { id: LeaveType; label: string }[] = [
  { id: "casual", label: "Casual" },
  { id: "sick", label: "Sick" },
  { id: "emergency", label: "Emergency" },
  { id: "personal", label: "Personal" },
  { id: "unpaid", label: "Unpaid" },
  { id: "other", label: "Other" },
];

export function leaveTypeLabel(type?: LeaveType) {
  return LEAVE_TYPES.find((t) => t.id === type)?.label || "General";
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function isIsoDate(value: unknown): value is string {
  return typeof value === "string" && ISO_DATE.test(value) && !Number.isNaN(Date.parse(value));
}

/** Inclusive calendar days between two YYYY-MM-DD dates (0 when invalid). */
export function leaveDays(fromDate: string, toDate: string) {
  if (!isIsoDate(fromDate) || !isIsoDate(toDate) || toDate < fromDate) return 0;
  const ms = Date.parse(`${toDate}T00:00:00Z`) - Date.parse(`${fromDate}T00:00:00Z`);
  return Math.round(ms / 86400000) + 1;
}

export function leaveTotalDays(leave: Pick<LeaveRequest, "fromDate" | "toDate" | "totalDays">) {
  return leave.totalDays ?? leaveDays(leave.fromDate, leave.toDate);
}

export function rangesOverlap(aFrom: string, aTo: string, bFrom: string, bTo: string) {
  return aFrom <= bTo && bFrom <= aTo;
}

/** Same staff's pending/approved leave that overlaps the given dates. */
export function overlappingLeave(
  leaves: LeaveRequest[],
  staffId: string,
  fromDate: string,
  toDate: string,
  ignoreId?: string,
) {
  return leaves.find(
    (l) =>
      l.id !== ignoreId &&
      l.staffId === staffId &&
      l.status !== "rejected" &&
      rangesOverlap(l.fromDate, l.toDate, fromDate, toDate),
  );
}

/** Live duties for this staff that touch the leave dates. */
export function leaveDutyConflicts(
  leave: Pick<LeaveRequest, "staffId" | "fromDate" | "toDate">,
  bookings: Booking[],
  asOf = todayISO(),
) {
  return bookings.filter((b) => {
    if (b.assignedStaffId !== leave.staffId) return false;
    if (b.status === "completed" || b.status === "cancelled") return false;
    const span = bookingDateSpan(b, asOf);
    return rangesOverlap(span.from, span.to, leave.fromDate, leave.toDate);
  });
}

export type LeaveStaff = Pick<
  Staff,
  "id" | "name" | "role" | "phone" | "status" | "dutyShift" | "performanceScore"
>;

export type ReplacementSuggestion = { staff: LeaveStaff; reasons: string[] };

/**
 * Staff who could cover `booking` — no overlapping duty, no approved leave,
 * not marked unavailable. Prefers same role, same duty shift, then performance.
 */
export function suggestReplacements(input: {
  booking: Booking;
  excludeStaffId: string;
  staff: LeaveStaff[];
  bookings: Booking[];
  leaves: LeaveRequest[];
  availability?: NurseAvailability[];
  limit?: number;
}): ReplacementSuggestion[] {
  const { booking, excludeStaffId, staff, bookings, leaves, availability = [], limit = 3 } = input;
  const current = staff.find((s) => s.id === excludeStaffId);
  const rows: { staff: LeaveStaff; reasons: string[]; score: number }[] = [];
  for (const s of staff) {
    if (s.id === excludeStaffId) continue;
    if (s.phone.replace(/\D/g, "").length < 10) continue;
    const conflicts = findAssignmentConflicts({
      staffId: s.id,
      booking: { ...booking, assignedStaffId: s.id },
      bookings,
      leaves,
      availability,
    }).filter((c) => c.type !== "dates" && c.type !== "shift");
    if (conflicts.length) continue;
    const reasons: string[] = ["Free for these dates"];
    let score = (s.performanceScore ?? 70) / 100;
    if (current && s.role === current.role) {
      reasons.push(`Same role · ${s.role}`);
      score += 2;
    }
    if (s.dutyShift && s.dutyShift === booking.shift) {
      reasons.push(`${s.dutyShift} shift`);
      score += 1;
    }
    if (s.status === "available") score += 0.5;
    rows.push({ staff: s, reasons, score });
  }
  return rows
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ staff: s, reasons }) => ({ staff: s, reasons }));
}
