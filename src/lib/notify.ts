import { formatShiftLabel } from "@/lib/schedule";
import type { Booking, DbShape, LeaveRequest, NotificationKind, SosAlert } from "@/lib/types";

/** Inbox history kept per user (oldest trimmed). */
const PER_USER_LIMIT = 150;

function pushNotification(
  db: DbShape,
  userId: string,
  title: string,
  body: string,
  href: string,
  kind: NotificationKind = "general",
) {
  db.notifications = db.notifications || [];
  db.notifications.unshift({
    id: `ntf-${Date.now()}-${Math.random().toString(36).slice(2, 7)}-${userId}`,
    userId,
    title,
    body,
    href,
    kind,
    createdAt: new Date().toISOString(),
  });
  let kept = 0;
  db.notifications = db.notifications.filter((n) => {
    if (n.userId !== userId) return true;
    kept += 1;
    return kept <= PER_USER_LIMIT;
  });
}

/** Create one inbox notification for each care-desk admin. */
export function notifyOps(
  db: DbShape,
  title: string,
  body: string,
  href: string,
  kind: NotificationKind = "general",
) {
  for (const user of db.users) {
    if (user.role !== "admin" && user.role !== "super_admin" && user.role !== "care_coordinator") {
      continue;
    }
    if (user.active === false) continue;
    pushNotification(db, user.id, title, body, href, kind);
  }
}

export function notifyUser(
  db: DbShape,
  userId: string,
  title: string,
  body: string,
  href: string,
  kind: NotificationKind = "general",
) {
  const user = db.users.find((item) => item.id === userId);
  if (!user || user.active === false) return;
  pushNotification(db, userId, title, body, href, kind);
}

export function userIdForStaff(db: DbShape, staffId: string) {
  const staff = db.staff.find((item) => item.id === staffId);
  if (!staff) return undefined;
  if (staff.userId && db.users.some((user) => user.id === staff.userId)) return staff.userId;
  const byName = db.users.filter((user) => user.role === "nurse" && user.name === staff.name);
  return byName.length === 1 ? byName[0].id : undefined;
}

/** Tell the assigned nurse a duty is theirs. Body never includes the patient name. */
export function notifyDutyAssigned(
  db: DbShape,
  booking: Pick<
    Booking,
    "id" | "shift" | "shiftStartTime" | "shiftEndTime" | "startDate" | "area" | "assignedStaffId"
  >,
  previousStaffId?: string,
) {
  const staffId = booking.assignedStaffId;
  if (!staffId || staffId === previousStaffId) return;
  const userId = userIdForStaff(db, staffId);
  if (!userId) return;
  const detail = [booking.id, formatShiftLabel(booking), booking.startDate, booking.area]
    .filter(Boolean)
    .join(" · ");
  notifyUser(
    db,
    userId,
    previousStaffId ? "Duty reassigned to you" : "Duty assigned",
    detail,
    "/dashboard/nurse/duties",
    "duty",
  );
}

/** Tell the nurse they were taken off a duty. No patient details. */
export function notifyDutyRemoved(db: DbShape, bookingId: string, staffId: string | undefined) {
  if (!staffId) return;
  const userId = userIdForStaff(db, staffId);
  if (!userId) return;
  notifyUser(db, userId, "Duty removed", `${bookingId} is no longer assigned to you`, "/dashboard/nurse/duties", "duty");
}

export function notifyLeaveRequested(db: DbShape, leave: LeaveRequest) {
  notifyOps(
    db,
    `Leave request · ${leave.staffName}`,
    `${leave.fromDate} → ${leave.toDate}${leave.totalDays ? ` · ${leave.totalDays} day(s)` : ""}`,
    `/dashboard/admin/ops/leaves/${leave.id}`,
    "leave_request",
  );
}

export function notifyLeaveDecided(db: DbShape, leave: LeaveRequest) {
  const userId = userIdForStaff(db, leave.staffId);
  if (!userId) return;
  notifyUser(
    db,
    userId,
    leave.status === "approved" ? "Leave approved" : "Leave rejected",
    `${leave.fromDate} → ${leave.toDate}${leave.remarks ? ` · ${leave.remarks}` : ""}`,
    "/dashboard/nurse/hr",
    "leave_decision",
  );
}

/** Desk alert for SOS — body is the booking id only, never patient details. */
export function notifySos(db: DbShape, sos: SosAlert) {
  notifyOps(
    db,
    "Emergency SOS",
    `${sos.bookingId} · raised by ${sos.raisedByName}`,
    `/dashboard/admin/ops/sos/${sos.id}`,
    "sos",
  );
}
