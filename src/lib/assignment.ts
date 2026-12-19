import { notifyDutyAssigned, notifyDutyRemoved } from "@/lib/notify";
import type { AssignmentHistoryEntry, Booking, DbShape } from "@/lib/types";

const HISTORY_LIMIT = 30;

/**
 * Record an assign / replace / clear on a booking and notify the nurses involved.
 * Mutates `booking` (history) and `db` (notifications). No-op when staff is unchanged.
 */
export function recordAssignmentChange(
  db: DbShape,
  booking: Booking,
  previousStaffId: string | undefined,
  actor: { id: string; name: string },
  source: string,
) {
  const nextStaffId = booking.assignedStaffId;
  if ((previousStaffId || undefined) === (nextStaffId || undefined)) return;

  const nameOf = (id?: string) => (id ? db.staff.find((s) => s.id === id)?.name : undefined);
  const action: AssignmentHistoryEntry["action"] = !nextStaffId
    ? "clear"
    : previousStaffId
      ? "replace"
      : "assign";

  const entry: AssignmentHistoryEntry = {
    at: new Date().toISOString(),
    action,
    staffId: nextStaffId,
    staffName: nameOf(nextStaffId),
    previousStaffId,
    previousStaffName: nameOf(previousStaffId),
    actorId: actor.id,
    actorName: actor.name,
    source,
  };
  booking.assignmentHistory = [entry, ...(booking.assignmentHistory || [])].slice(0, HISTORY_LIMIT);

  if (nextStaffId) notifyDutyAssigned(db, booking, previousStaffId);
  if (previousStaffId) notifyDutyRemoved(db, booking.id, previousStaffId);
}
