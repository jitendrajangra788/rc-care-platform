import { dutyProgress, todayDutyDate } from "@/lib/duty";
import {
  attendanceForStaff,
  dutiesForStaff,
  dutyLabel,
  patientIdsForUser,
  redactNurseBooking,
  redactNursePatient,
  staffForUser,
} from "@/lib/scope";
import type {
  Attendance,
  Booking,
  CareNote,
  CareReport,
  DbShape,
  MedSchedule,
  Patient,
  SessionUser,
  Staff,
} from "@/lib/types";

export type NurseDeskContext = {
  user: SessionUser;
  staff: Staff | undefined;
  today: string;
  duties: Booking[];
  activeDuties: Booking[];
  todayDuties: Booking[];
  upcomingDuties: Booking[];
  completedDuties: Booking[];
  currentDuty: Booking | undefined;
  history: Attendance[];
  todayAttendanceCount: number;
  attendanceComplete: boolean;
  notes: CareNote[];
  pendingReports: CareReport[];
  medSchedules: MedSchedule[];
  pendingMedDuties: number;
  monthEarned: number;
  monthPaid: number;
};

/** Shared nurse desk aggregates — scoped to assigned staff only. */
export function buildNurseDesk(db: DbShape, user: SessionUser): NurseDeskContext {
  const staff = staffForUser(db, user);
  const today = todayDutyDate();
  // Only bookings assigned to THIS staff — never unassigned / other nurses' duties
  const duties = dutiesForStaff(db, staff).sort((a, b) =>
    a.startDate.localeCompare(b.startDate),
  );

  const activeDuties = duties.filter(
    (b) => b.status === "active" || b.status === "assigned",
  );
  const todayDuties = activeDuties.filter((d) => d.startDate <= today);
  const upcomingDuties = activeDuties
    .filter((d) => d.startDate > today)
    .slice(0, 8);
  const completedDuties = duties.filter((b) => b.status === "completed");

  const history = attendanceForStaff(db, staff, user);
  const todayMarks = history.filter(
    (a) => (a.dutyDate || a.createdAt.slice(0, 10)) === today,
  );
  const todayAttendanceCount = todayMarks.length;

  const currentDuty =
    todayDuties.find((d) => {
      const p = dutyProgress(history, d.id, today, d.shift);
      return !p.morningDone || !p.eveningDone;
    }) || todayDuties[0];

  const attendanceComplete =
    !!currentDuty &&
    (() => {
      const p = dutyProgress(history, currentDuty.id, today, currentDuty.shift);
      return p.morningDone && p.eveningDone;
    })();

  const notes = db.careNotes.filter((n) => n.nurseId === user.id);
  const bookingIds = new Set(duties.map((d) => d.id));
  const reportsToday = new Set(
    (db.careReports || [])
      .filter((r) => r.dutyDate === today && r.bookingId && bookingIds.has(r.bookingId))
      .map((r) => r.bookingId as string),
  );
  const pendingReports = todayDuties.filter((d) => !reportsToday.has(d.id)).map(
    (d) =>
      ({
        id: `pending-${d.id}`,
        patientId: d.patientId || "",
        bookingId: d.id,
        dutyDate: today,
        summary: "",
        createdBy: user.id,
        createdByName: user.name,
        createdAt: "",
      }) satisfies CareReport,
  );

  const medSchedules = (db.medSchedules || []).filter((s) =>
    bookingIds.has(s.bookingId),
  );
  const medLogsToday = new Set(
    (db.medications || [])
      .filter(
        (m) =>
          m.nurseId === user.id &&
          (m.timeGiven || m.createdAt || "").slice(0, 10) === today,
      )
      .map((m) => m.bookingId),
  );
  const pendingMedDuties = todayDuties.filter(
    (d) =>
      medSchedules.some((s) => s.bookingId === d.id && s.active !== false) &&
      !medLogsToday.has(d.id),
  ).length;

  const monthKey = today.slice(0, 7);
  const payouts = (db.salaryPayouts || []).filter((p) => p.staffId === staff?.id);
  const monthPayouts = payouts.filter((p) =>
    (p.dutyDate || p.createdAt || "").startsWith(monthKey),
  );
  const monthEarned = monthPayouts
    .filter((p) => p.status === "earned" || p.status === "paid")
    .reduce((s, p) => s + (p.amount || 0), 0);
  const monthPaid = monthPayouts
    .filter((p) => p.status === "paid")
    .reduce((s, p) => s + (p.amount || 0), 0);

  const safe = (list: Booking[]) => list.map(redactNurseBooking);

  return {
    user,
    staff,
    today,
    duties: safe(duties),
    activeDuties: safe(activeDuties),
    todayDuties: safe(todayDuties),
    upcomingDuties: safe(upcomingDuties),
    completedDuties: safe(completedDuties),
    currentDuty: currentDuty ? redactNurseBooking(currentDuty) : undefined,
    history,
    todayAttendanceCount,
    attendanceComplete,
    notes,
    pendingReports,
    medSchedules: medSchedules.map((s) => ({
      ...s,
      patientName: dutyLabel(s.bookingId),
    })),
    pendingMedDuties,
    monthEarned,
    monthPaid,
  };
}

export type NursePatientRow = {
  patient: Patient;
  bookings: Booking[];
  activeBooking?: Booking;
  today: string;
  morningDone: boolean;
  eveningDone: boolean;
  morningMarkedAt?: string;
  eveningMarkedAt?: string;
  attendanceComplete: boolean;
  isTodayDuty: boolean;
  urgent: boolean;
  latestReport?: CareReport;
  reportPendingToday: boolean;
  doctorPending: boolean;
  pendingTaskCount: number;
};

/** Caseload rows scoped to assigned patients — with attendance/report/doctor signals. */
export function nursePatients(db: DbShape, user: SessionUser): NursePatientRow[] {
  const ids = patientIdsForUser(db, user);
  const staff = staffForUser(db, user);
  const today = todayDutyDate();
  const history = attendanceForStaff(db, staff, user);
  const patients = (db.patients || []).filter((p) => ids.has(p.id));
  const byPatient = new Map<string, Booking[]>();
  for (const b of dutiesForStaff(db, staff)) {
    if (!b.patientId) continue;
    const list = byPatient.get(b.patientId) || [];
    list.push(b);
    byPatient.set(b.patientId, list);
  }

  const reportsByPatient = new Map<string, CareReport[]>();
  for (const r of db.careReports || []) {
    if (!ids.has(r.patientId)) continue;
    const list = reportsByPatient.get(r.patientId) || [];
    list.push(r);
    reportsByPatient.set(r.patientId, list);
  }

  return patients.map((p) => {
    const bookings = (byPatient.get(p.id) || []).sort((a, b) =>
      b.startDate.localeCompare(a.startDate),
    );
    const active = bookings.find(
      (b) => b.status === "active" || b.status === "assigned",
    );
    const isTodayDuty = !!active && active.startDate <= today;
    const progress: {
      morningDone: boolean;
      eveningDone: boolean;
      complete: boolean;
      morning?: { createdAt: string };
      evening?: { createdAt: string };
    } = active
      ? dutyProgress(history, active.id, today, active.shift)
      : { morningDone: false, eveningDone: false, complete: false };
    const reports = (reportsByPatient.get(p.id) || []).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt),
    );
    const latestReport = reports[0];
    const reportForToday = reports.find(
      (r) =>
        r.dutyDate === today &&
        (!active || !r.bookingId || r.bookingId === active.id),
    );
    const reportPendingToday = isTodayDuty && !reportForToday;
    const doctorPending = reports.some((r) => !r.doctorChecked);
    const urgent = active?.priority === "urgent";
    const attendanceIncomplete = isTodayDuty && !progress.complete;
    let pendingTaskCount = 0;
    if (attendanceIncomplete) pendingTaskCount += 1;
    if (reportPendingToday) pendingTaskCount += 1;
    if (doctorPending) pendingTaskCount += 1;

    return {
      patient: redactNursePatient(p, active?.id || bookings[0]?.id),
      bookings: bookings.map(redactNurseBooking),
      activeBooking: active ? redactNurseBooking(active) : undefined,
      today,
      morningDone: progress.morningDone,
      eveningDone: progress.eveningDone,
      morningMarkedAt: progress.morning?.createdAt,
      eveningMarkedAt: progress.evening?.createdAt,
      attendanceComplete: progress.complete,
      isTodayDuty,
      urgent: !!urgent,
      latestReport: latestReport
        ? { ...latestReport, attachmentUrl: undefined, attachmentName: undefined }
        : undefined,
      reportPendingToday,
      doctorPending,
      pendingTaskCount,
    };
  });
}
