import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { pushActivity } from "@/lib/activity";
import { pushAudit } from "@/lib/audit";
import { saveDataUrlImage, readDb, writeDb, withDbWrite } from "@/lib/db";
import {
  notifyLeaveDecided,
  notifyLeaveRequested,
  notifyOps,
  notifySos,
  notifyUser,
  userIdForStaff,
} from "@/lib/notify";
import { SALARY_PAYMENT_METHODS } from "@/lib/payroll";
import { recordAssignmentChange } from "@/lib/assignment";
import {
  LEAVE_TYPES,
  isIsoDate,
  leaveDays,
  leaveDutyConflicts,
  overlappingLeave,
} from "@/lib/leave";
import { isAdminLike, normalizeRole } from "@/lib/permissions";
import { refreshAllPerformance } from "@/lib/performance";
import type {
  CallLog,
  DoctorNote,
  LeaveRequest,
  MedSchedule,
  SalaryAdvance,
  SalaryPaymentMethod,
  SosAlert,
  StaffDocument,
  StaffReferral,
} from "@/lib/types";

export async function GET(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const adminLike = isAdminLike(normalizeRole(session.role));
  const resource = new URL(req.url).searchParams.get("resource");
  const db = await readDb();
  refreshAllPerformance(db);

  if (resource === "leaves") {
    if (adminLike) return NextResponse.json({ leaves: db.leaves });
    const staff = db.staff.find((s) => s.userId === session.id);
    return NextResponse.json({
      leaves: db.leaves.filter((l) => l.staffId === staff?.id),
    });
  }
  if (resource === "documents") {
    if (adminLike) return NextResponse.json({ documents: db.documents });
    const staff = db.staff.find((s) => s.userId === session.id);
    return NextResponse.json({
      documents: db.documents.filter((d) => d.staffId === staff?.id),
    });
  }
  if (resource === "sos") {
    const { isStaffOpsRole, normalizeRole } = await import("@/lib/permissions");
    const { dutiesForStaff, dutyLabel, staffForUser } = await import("@/lib/scope");
    const role = normalizeRole(session.role);
    if (isStaffOpsRole(role)) {
      return NextResponse.json({ sosAlerts: db.sosAlerts });
    }
    if (role === "nurse") {
      const dutyIds = new Set(dutiesForStaff(db, staffForUser(db, session)).map((b) => b.id));
      return NextResponse.json({
        sosAlerts: (db.sosAlerts || [])
          .filter((s) => dutyIds.has(s.bookingId) || s.raisedByUserId === session.id)
          .map((s) => ({ ...s, patientName: dutyLabel(s.bookingId) })),
      });
    }
    return NextResponse.json({
      sosAlerts: db.sosAlerts.filter((s) => s.raisedByUserId === session.id),
    });
  }
  if (resource === "med-schedule") {
    const { isStaffOpsRole, normalizeRole } = await import("@/lib/permissions");
    const { dutiesForStaff, dutyLabel, staffForUser } = await import("@/lib/scope");
    const role = normalizeRole(session.role);
    if (isStaffOpsRole(role)) {
      return NextResponse.json({ medSchedules: db.medSchedules });
    }
    if (role === "nurse") {
      const dutyIds = new Set(dutiesForStaff(db, staffForUser(db, session)).map((b) => b.id));
      return NextResponse.json({
        medSchedules: (db.medSchedules || [])
          .filter((m) => dutyIds.has(m.bookingId))
          .map((m) => ({ ...m, patientName: dutyLabel(m.bookingId) })),
      });
    }
    const ids = new Set(db.bookings.filter((b) => b.familyUserId === session.id).map((b) => b.id));
    return NextResponse.json({
      medSchedules: db.medSchedules.filter((m) => ids.has(m.bookingId)),
    });
  }
  if (resource === "advances") {
    if (!adminLike && session.role !== "nurse") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    if (adminLike) return NextResponse.json({ advances: db.advances });
    const staff = db.staff.find((s) => s.userId === session.id);
    return NextResponse.json({
      advances: db.advances.filter((a) => a.staffId === staff?.id),
    });
  }
  if (resource === "referrals") {
    if (!adminLike && session.role !== "nurse") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const list = db.staffReferrals || [];
    if (adminLike) return NextResponse.json({ referrals: list });
    const { staffForUser } = await import("@/lib/scope");
    const staff = staffForUser(db, session);
    return NextResponse.json({
      referrals: list.filter((r) => r.referrerStaffId === staff?.id),
    });
  }
  if (resource === "doctor-notes") {
    const { isStaffOpsRole, normalizeRole } = await import("@/lib/permissions");
    const role = normalizeRole(session.role);
    if (isStaffOpsRole(role)) {
      return NextResponse.json({ doctorNotes: db.doctorNotes });
    }
    if (role === "nurse") {
      return NextResponse.json({ doctorNotes: [] });
    }
    const ids = new Set(db.bookings.filter((b) => b.familyUserId === session.id).map((b) => b.id));
    return NextResponse.json({
      doctorNotes: db.doctorNotes.filter((n) => ids.has(n.bookingId)),
    });
  }
  if (resource === "call-logs") {
    const { isStaffOpsRole, normalizeRole } = await import("@/lib/permissions");
    const { dutiesForStaff, dutyLabel, staffForUser } = await import("@/lib/scope");
    const role = normalizeRole(session.role);
    if (role === "family") {
      const ids = new Set(db.bookings.filter((b) => b.familyUserId === session.id).map((b) => b.id));
      return NextResponse.json({ callLogs: db.callLogs.filter((c) => ids.has(c.bookingId)) });
    }
    if (role === "nurse") {
      const dutyIds = new Set(dutiesForStaff(db, staffForUser(db, session)).map((b) => b.id));
      return NextResponse.json({
        callLogs: (db.callLogs || [])
          .filter((c) => dutyIds.has(c.bookingId))
          .map((c) => ({ ...c, patientName: dutyLabel(c.bookingId) })),
      });
    }
    if (!isStaffOpsRole(role)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    return NextResponse.json({ callLogs: db.callLogs });
  }
  if (resource === "audit") {
    if (!adminLike) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    return NextResponse.json({ auditLogs: db.auditLogs });
  }
  if (resource === "roster") {
    const { isStaffOpsRole, normalizeRole } = await import("@/lib/permissions");
    if (!isStaffOpsRole(normalizeRole(session.role))) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    return NextResponse.json({
      bookings: db.bookings.filter((b) => b.status === "active" || b.status === "assigned"),
      staff: db.staff,
      attendance: db.attendance.slice(0, 100),
    });
  }
  if (resource === "margin") {
    if (!adminLike) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    const rows = db.bookings.map((b) => {
      const staffPay = b.staffPayPerShift ?? db.staff.find((s) => s.id === b.assignedStaffId)?.salaryPerShift ?? 0;
      return {
        bookingId: b.id,
        patientName: b.patientName,
        packageAmount: b.amount,
        staffPayPerShift: staffPay,
        margin: b.amount - staffPay,
      };
    });
    return NextResponse.json({ rows, staff: db.staff });
  }

  return NextResponse.json({ error: "Unknown resource" }, { status: 400 });
}

export async function POST(req: Request) {
  return withDbWrite(async () => {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const adminLike = isAdminLike(normalizeRole(session.role));
  const body = await req.json();
  const resource = body.resource as string;
  const db = await readDb();

  if (resource === "leave") {
    if (session.role !== "nurse") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    const { staffForUser } = await import("@/lib/scope");
    const staff = staffForUser(db, session);
    if (!staff) return NextResponse.json({ error: "Staff not found" }, { status: 404 });
    const reason = String(body.reason || "").trim();
    if (!body.fromDate || !body.toDate || !reason) {
      return NextResponse.json({ error: "fromDate, toDate, reason required" }, { status: 400 });
    }
    if (!isIsoDate(body.fromDate) || !isIsoDate(body.toDate)) {
      return NextResponse.json({ error: "Dates must be YYYY-MM-DD" }, { status: 400 });
    }
    const totalDays = leaveDays(body.fromDate, body.toDate);
    if (totalDays < 1) {
      return NextResponse.json({ error: "To date must be on or after from date" }, { status: 400 });
    }
    if (totalDays > 90) {
      return NextResponse.json({ error: "A single leave request can cover at most 90 days" }, { status: 400 });
    }
    const clash = overlappingLeave(db.leaves, staff.id, body.fromDate, body.toDate);
    if (clash) {
      return NextResponse.json(
        { error: `You already have a ${clash.status} leave ${clash.fromDate} → ${clash.toDate} for these dates.` },
        { status: 409 },
      );
    }
    const leaveType = LEAVE_TYPES.some((t) => t.id === body.leaveType)
      ? (body.leaveType as LeaveRequest["leaveType"])
      : undefined;
    let documentUrl: string | undefined;
    if (body.documentDataUrl) {
      if (String(body.documentDataUrl).length > 6_000_000) {
        return NextResponse.json({ error: "Document too large (max ~4 MB)" }, { status: 413 });
      }
      try {
        documentUrl = await saveDataUrlImage(String(body.documentDataUrl), "documents", `leave-${staff.id}`);
      } catch {
        return NextResponse.json({ error: "Document must be an image or PDF" }, { status: 400 });
      }
    }
    const leave: LeaveRequest = {
      id: `lv-${Date.now()}`,
      staffId: staff.id,
      staffName: staff.name,
      fromDate: body.fromDate,
      toDate: body.toDate,
      reason: reason.slice(0, 1000),
      status: "pending",
      createdAt: new Date().toISOString(),
      leaveType,
      totalDays,
      documentUrl,
      documentName: documentUrl ? String(body.documentName || "Attachment").slice(0, 120) : undefined,
    };
    db.leaves.unshift(leave);
    notifyLeaveRequested(db, leave);
    pushActivity(db, {
      kind: "leave",
      title: `Leave request · ${staff.name}`,
      detail: `${leave.fromDate} → ${leave.toDate}`,
      href: `/dashboard/admin/ops/leaves/${leave.id}`,
      actorId: session.id,
      actorName: session.name,
    });
    pushAudit(db, {
      action: "leave.create",
      entity: leave.id,
      detail: leave.reason,
      actorId: session.id,
      actorName: session.name,
    });
    await writeDb(db);
    return NextResponse.json({ leave }, { status: 201 });
  }

  if (resource === "document") {
    if (session.role !== "nurse" && !adminLike) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const staffId =
      adminLike ? body.staffId : db.staff.find((s) => s.userId === session.id)?.id;
    if (!staffId || !body.title || !body.fileDataUrl) {
      return NextResponse.json({ error: "staffId, title, file required" }, { status: 400 });
    }
    const fileUrl = await saveDataUrlImage(body.fileDataUrl, "documents", staffId);
    const doc: StaffDocument = {
      id: `doc-${Date.now()}`,
      staffId,
      title: String(body.title).trim(),
      kind: body.kind || "other",
      fileUrl,
      expiryDate: body.expiryDate || undefined,
      createdAt: new Date().toISOString(),
    };
    db.documents.unshift(doc);
    pushAudit(db, {
      action: "document.upload",
      entity: doc.id,
      detail: doc.title,
      actorId: session.id,
      actorName: session.name,
    });
    await writeDb(db);
    return NextResponse.json({ document: doc }, { status: 201 });
  }

  if (resource === "sos") {
    if (!body.bookingId || !body.message) {
      return NextResponse.json({ error: "bookingId and message required" }, { status: 400 });
    }
    const booking = db.bookings.find((b) => b.id === body.bookingId);
    if (!booking) return NextResponse.json({ error: "Booking not found" }, { status: 404 });
    if (session.role === "family" && booking.familyUserId !== session.id) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const sos: SosAlert = {
      id: `sos-${Date.now()}`,
      bookingId: booking.id,
      patientName: booking.patientName,
      raisedByUserId: session.id,
      raisedByName: session.name,
      raisedByRole: session.role,
      message: String(body.message).trim(),
      status: "open",
      createdAt: new Date().toISOString(),
    };
    db.sosAlerts.unshift(sos);
    notifySos(db, sos);
    pushActivity(db, {
      kind: "sos",
      title: `SOS · ${booking.patientName}`,
      detail: sos.message,
      href: `/dashboard/admin/ops/sos/${sos.id}`,
      actorId: session.id,
      actorName: session.name,
    });
    pushAudit(db, {
      action: "sos.create",
      entity: sos.id,
      detail: sos.message,
      actorId: session.id,
      actorName: session.name,
    });
    await writeDb(db);
    return NextResponse.json({ sos }, { status: 201 });
  }

  if (resource === "med-schedule") {
    if (!adminLike && session.role !== "nurse") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    if (!body.bookingId || !body.medicineName || !body.dose || !body.times?.length) {
      return NextResponse.json({ error: "Missing schedule fields" }, { status: 400 });
    }
    const booking = db.bookings.find((b) => b.id === body.bookingId);
    if (!booking) return NextResponse.json({ error: "Booking not found" }, { status: 404 });
    const row: MedSchedule = {
      id: `ms-${Date.now()}`,
      bookingId: booking.id,
      patientName: booking.patientName,
      medicineName: String(body.medicineName).trim(),
      type: body.type || "tablet",
      dose: String(body.dose).trim(),
      times: body.times,
      notes: body.notes,
      active: true,
      createdAt: new Date().toISOString(),
    };
    db.medSchedules.unshift(row);
    pushAudit(db, {
      action: "medschedule.create",
      entity: row.id,
      detail: `${row.medicineName} · ${row.times.join(",")}`,
      actorId: session.id,
      actorName: session.name,
    });
    await writeDb(db);
    return NextResponse.json({ medSchedule: row }, { status: 201 });
  }

  if (resource === "advance") {
    if (!adminLike) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    if (!body.staffId || typeof body.amount !== "number") {
      return NextResponse.json({ error: "staffId and amount required" }, { status: 400 });
    }
    if (!(body.amount > 0) || !db.staff.some((s) => s.id === body.staffId)) {
      return NextResponse.json({ error: "Valid staff and a positive amount required" }, { status: 400 });
    }
    const row: SalaryAdvance = {
      id: `adv-${Date.now()}`,
      staffId: body.staffId,
      amount: body.amount,
      reason: body.reason || "Advance",
      status: "open",
      createdAt: new Date().toISOString(),
    };
    db.advances.unshift(row);
    pushAudit(db, {
      action: "advance.create",
      entity: row.id,
      detail: `₹${row.amount}`,
      actorId: session.id,
      actorName: session.name,
    });
    await writeDb(db);
    return NextResponse.json({ advance: row }, { status: 201 });
  }

  if (resource === "referral") {
    if (!adminLike && session.role !== "nurse") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const { staffForUser } = await import("@/lib/scope");
    const referrer = adminLike
      ? db.staff.find((s) => s.id === body.referrerStaffId)
      : staffForUser(db, session);
    if (!referrer) {
      return NextResponse.json({ error: "Referring staff not found" }, { status: 404 });
    }
    const linked = body.referredStaffId
      ? db.staff.find((s) => s.id === body.referredStaffId)
      : undefined;
    if (linked && linked.id === referrer.id) {
      return NextResponse.json({ error: "Staff cannot refer themselves" }, { status: 400 });
    }
    const referredName = (linked?.name || String(body.referredName || "")).trim().slice(0, 120);
    if (!referredName) {
      return NextResponse.json({ error: "Referred staff name is required" }, { status: 400 });
    }
    const referredPhone = (linked?.phone || String(body.referredPhone || "")).trim().slice(0, 30) || undefined;
    const referredRole = (linked?.role || String(body.referredRole || "")).trim().slice(0, 60) || undefined;
    const note = body.note ? String(body.note).trim().slice(0, 300) : undefined;
    const amount = adminLike && typeof body.amount === "number" && body.amount > 0
      ? Math.round(body.amount * 100) / 100
      : 0;
    const row: StaffReferral = {
      id: `ref-${Date.now()}`,
      referrerStaffId: referrer.id,
      referrerStaffName: referrer.name,
      referredStaffId: linked?.id,
      referredName,
      referredPhone,
      referredRole,
      note,
      amount,
      status: "pending",
      createdAt: new Date().toISOString(),
    };
    db.staffReferrals = db.staffReferrals || [];
    db.staffReferrals.unshift(row);
    if (!adminLike) {
      notifyOps(
        db,
        `Staff referral · ${referrer.name}`,
        `Referred ${referredName}${referredPhone ? ` · ${referredPhone}` : ""}`,
        "/dashboard/admin/payroll?tab=referrals",
        "general",
      );
    }
    pushAudit(db, {
      action: "referral.create",
      entity: row.id,
      detail: `${referrer.name} referred ${referredName}`,
      actorId: session.id,
      actorName: session.name,
    });
    await writeDb(db);
    return NextResponse.json({ referral: row }, { status: 201 });
  }

  if (resource === "doctor-note") {
    if (!adminLike && session.role !== "nurse") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    if (!body.bookingId || !body.doctorName || !body.notes) {
      return NextResponse.json({ error: "Missing fields" }, { status: 400 });
    }
    const booking = db.bookings.find((b) => b.id === body.bookingId);
    if (!booking) return NextResponse.json({ error: "Booking not found" }, { status: 404 });
    const row: DoctorNote = {
      id: `dn-${Date.now()}`,
      bookingId: booking.id,
      patientName: booking.patientName,
      doctorName: String(body.doctorName).trim(),
      notes: String(body.notes).trim(),
      visitDate: body.visitDate || new Date().toISOString().slice(0, 10),
      createdBy: session.id,
      createdAt: new Date().toISOString(),
    };
    db.doctorNotes.unshift(row);
    await writeDb(db);
    return NextResponse.json({ doctorNote: row }, { status: 201 });
  }

  if (resource === "call-log") {
    if (session.role === "family") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    if (!body.bookingId || !body.summary) {
      return NextResponse.json({ error: "bookingId and summary required" }, { status: 400 });
    }
    const booking = db.bookings.find((b) => b.id === body.bookingId);
    if (!booking) return NextResponse.json({ error: "Booking not found" }, { status: 404 });
    const row: CallLog = {
      id: `cl-${Date.now()}`,
      bookingId: booking.id,
      patientName: booking.patientName,
      direction: body.direction || "outbound",
      summary: String(body.summary).trim(),
      createdBy: session.id,
      createdByName: session.name,
      createdAt: new Date().toISOString(),
    };
    db.callLogs.unshift(row);
    await writeDb(db);
    return NextResponse.json({ callLog: row }, { status: 201 });
  }

  return NextResponse.json({ error: "Unknown resource" }, { status: 400 });
  });
}

export async function PATCH(req: Request) {
  return withDbWrite(async () => {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const adminLike = isAdminLike(normalizeRole(session.role));
  const body = await req.json();
  const resource = body.resource as string;
  const db = await readDb();

  if (resource === "leave") {
    if (!adminLike) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    if (body.status !== "approved" && body.status !== "rejected") {
      return NextResponse.json({ error: "status must be approved or rejected" }, { status: 400 });
    }
    const idx = db.leaves.findIndex((l) => l.id === body.id);
    if (idx < 0) return NextResponse.json({ error: "Not found" }, { status: 404 });
    const current = db.leaves[idx];
    if (current.status !== "pending") {
      return NextResponse.json(
        { error: `This request was already ${current.status}.` },
        { status: 409 },
      );
    }
    const remarks = typeof body.remarks === "string" ? body.remarks.trim().slice(0, 500) : "";
    if (body.status === "rejected" && !remarks) {
      return NextResponse.json({ error: "Add a remark when rejecting leave" }, { status: 400 });
    }
    // Duties are never cancelled here — admin must confirm and reassign them separately.
    const conflicts = body.status === "approved" ? leaveDutyConflicts(current, db.bookings) : [];
    if (conflicts.length && !body.confirmConflicts) {
      return NextResponse.json(
        {
          error: `${conflicts.length} duty(s) overlap this leave. Confirm to approve, then reassign them.`,
          conflicts: conflicts.map((b) => ({ bookingId: b.id, shift: b.shift, startDate: b.startDate, endDate: b.endDate })),
        },
        { status: 409 },
      );
    }
    db.leaves[idx] = {
      ...current,
      status: body.status,
      decidedAt: new Date().toISOString(),
      remarks: remarks || undefined,
      decidedById: session.id,
      decidedByName: session.name,
      totalDays: current.totalDays ?? leaveDays(current.fromDate, current.toDate),
    };
    if (body.status === "approved") {
      const staff = db.staff.find((s) => s.id === current.staffId);
      if (staff) staff.status = "leave";
    }
    notifyLeaveDecided(db, db.leaves[idx]);
    pushAudit(db, {
      action: `leave.${body.status}`,
      entity: body.id,
      detail: [
        `${current.staffName} · ${current.fromDate} → ${current.toDate}`,
        remarks,
        conflicts.length ? `${conflicts.length} overlapping duty(s) confirmed` : "",
      ]
        .filter(Boolean)
        .join(" · "),
      actorId: session.id,
      actorName: session.name,
    });
    await writeDb(db);
    return NextResponse.json({ leave: db.leaves[idx], conflicts: conflicts.map((b) => b.id) });
  }

  if (resource === "sos") {
    if (!adminLike && session.role !== "nurse") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const idx = db.sosAlerts.findIndex((s) => s.id === body.id);
    if (idx < 0) return NextResponse.json({ error: "Not found" }, { status: 404 });
    db.sosAlerts[idx] = {
      ...db.sosAlerts[idx],
      status: body.status,
      updatedAt: new Date().toISOString(),
    };
    await writeDb(db);
    return NextResponse.json({ sos: db.sosAlerts[idx] });
  }

  if (resource === "advance") {
    if (!adminLike) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    if (!["open", "deducted", "closed"].includes(body.status)) {
      return NextResponse.json({ error: "Invalid status" }, { status: 400 });
    }
    const idx = db.advances.findIndex((a) => a.id === body.id);
    if (idx < 0) return NextResponse.json({ error: "Not found" }, { status: 404 });
    const before = db.advances[idx].status;
    db.advances[idx] = { ...db.advances[idx], status: body.status };
    pushAudit(db, {
      action: `advance.${body.status}`,
      entity: body.id,
      detail: `${before} → ${body.status} · ₹${db.advances[idx].amount}`,
      actorId: session.id,
      actorName: session.name,
    });
    await writeDb(db);
    return NextResponse.json({ advance: db.advances[idx] });
  }

  if (resource === "referral") {
    if (!adminLike) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    db.staffReferrals = db.staffReferrals || [];
    const idx = db.staffReferrals.findIndex((r) => r.id === body.id);
    if (idx < 0) return NextResponse.json({ error: "Referral not found" }, { status: 404 });
    const cur = db.staffReferrals[idx];
    if (cur.status === "paid") {
      return NextResponse.json({ error: "This referral is already paid." }, { status: 409 });
    }
    const amount = Number(body.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json({ error: "Amount must be more than 0" }, { status: 400 });
    }
    const rounded = Math.round(amount * 100) / 100;
    const method: SalaryPaymentMethod = SALARY_PAYMENT_METHODS.some((m) => m.id === body.method)
      ? (body.method as SalaryPaymentMethod)
      : "upi";
    const reference = body.reference ? String(body.reference).trim().slice(0, 80) : undefined;
    if (method !== "cash" && !reference) {
      return NextResponse.json(
        { error: "Transaction reference is required for bank, UPI and cheque payments." },
        { status: 400 },
      );
    }
    if (reference) {
      const dupe = db.staffReferrals.some(
        (r) => r.paymentReference && r.paymentReference.toLowerCase() === reference.toLowerCase(),
      );
      if (dupe) {
        return NextResponse.json(
          { error: "This transaction reference is already used on a referral payment." },
          { status: 409 },
        );
      }
    }
    const now = new Date().toISOString();
    const updated: StaffReferral = {
      ...cur,
      amount: rounded,
      status: "paid",
      paidAt: body.paidOn && /^\d{4}-\d{2}-\d{2}$/.test(body.paidOn) ? `${body.paidOn}T00:00:00.000Z` : now,
      paymentMethod: method,
      paymentReference: reference,
      note: body.note !== undefined ? String(body.note).trim().slice(0, 300) || cur.note : cur.note,
      paidBy: session.id,
      paidByName: session.name,
    };
    db.staffReferrals[idx] = updated;
    pushAudit(db, {
      action: "referral.paid",
      entity: updated.id,
      detail: `${updated.referrerStaffName} · ₹${rounded} for referring ${updated.referredName} via ${method}${reference ? ` · ref ${reference}` : ""}`,
      actorId: session.id,
      actorName: session.name,
    });
    pushActivity(db, {
      kind: "billing",
      title: `Referral paid · ${updated.referrerStaffName}`,
      detail: `₹${rounded} · referred ${updated.referredName}`,
      href: "/dashboard/admin/payroll?tab=referrals",
      actorId: session.id,
      actorName: session.name,
    });
    const userId = userIdForStaff(db, updated.referrerStaffId);
    if (userId) {
      notifyUser(
        db,
        userId,
        "Referral payment received",
        `₹${rounded} received for referring ${updated.referredName}`,
        "/dashboard/nurse/salary",
        "payroll",
      );
    }
    await writeDb(db);
    return NextResponse.json({ referral: updated });
  }

  if (resource === "backup") {
    if (!adminLike) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    const idx = db.bookings.findIndex((b) => b.id === body.bookingId);
    if (idx < 0) return NextResponse.json({ error: "Booking not found" }, { status: 404 });
    const primaryBefore = db.bookings[idx].assignedStaffId;
    db.bookings[idx] = {
      ...db.bookings[idx],
      backupStaffId: body.backupStaffId || undefined,
      assignedStaffId: body.swapToBackup
        ? db.bookings[idx].backupStaffId || db.bookings[idx].assignedStaffId
        : db.bookings[idx].assignedStaffId,
    };
    if (body.swapToBackup && db.bookings[idx].backupStaffId) {
      const old = db.bookings[idx].assignedStaffId;
      db.bookings[idx].assignedStaffId = db.bookings[idx].backupStaffId;
      db.bookings[idx].backupStaffId = old;
    }
    pushAudit(db, {
      action: "booking.backup",
      entity: body.bookingId,
      detail: `backup=${db.bookings[idx].backupStaffId}`,
      actorId: session.id,
      actorName: session.name,
    });
    recordAssignmentChange(db, db.bookings[idx], primaryBefore, session, "backup.swap");
    await writeDb(db);
    return NextResponse.json({ booking: db.bookings[idx] });
  }

  return NextResponse.json({ error: "Unknown resource" }, { status: 400 });
  });
}
