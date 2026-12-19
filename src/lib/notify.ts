import { formatShiftLabel } from "@/lib/schedule";
import type { Booking, DbShape } from "@/lib/types";

function pushNotification(
  db: DbShape,
  userId: string,
  title: string,
  body: string,
  href: string,
) {
  db.notifications = db.notifications || [];
  db.notifications.unshift({
    id: `ntf-${Date.now()}-${userId}`,
    userId,
    title,
    body,
    href,
    createdAt: new Date().toISOString(),
  });
  db.notifications = db.notifications.slice(0, 300);
}

/** Create one inbox notification for each care-desk admin. */
export function notifyOps(db: DbShape, title: string, body: string, href: string) {
  for (const user of db.users) {
    if (user.role !== "admin" && user.role !== "super_admin" && user.role !== "care_coordinator") {
      continue;
    }
    if (user.active === false) continue;
    pushNotification(db, user.id, title, body, href);
  }
}

export function notifyUser(
  db: DbShape,
  userId: string,
  title: string,
  body: string,
  href: string,
) {
  const user = db.users.find((item) => item.id === userId);
  if (!user || user.active === false) return;
  pushNotification(db, userId, title, body, href);
}

function userIdForStaff(db: DbShape, staffId: string) {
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
  );
}
