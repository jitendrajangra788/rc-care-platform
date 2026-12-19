"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CalendarDays,
  MapPin,
  MessageCircle,
  Moon,
  Phone,
  Sun,
  UserRound,
} from "lucide-react";
import type {
  ActivityEvent,
  Attendance,
  Booking,
  BookingStatus,
  CarePlan,
  CareReport,
  Invoice,
  MedicationLog,
  Patient,
  PaymentRecord,
  Staff,
  VitalRecord,
} from "@/lib/types";
import { dutyProgress, isSingleShift, normalizeSlot, todayDutyDate } from "@/lib/duty";
import { formatCurrency, formatDate, formatDateTime, formatPhone, telHref, titleCase } from "@/lib/format";
import { toast } from "@/components/ui/toast";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { EmptyState } from "@/components/ui/EmptyState";
import { reloadAfterSave } from "@/lib/client-refresh";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { DeskKpi, RecordFacts, SectionNav, crmNav } from "@/components/dashboard/DeskUi";
import { waLink } from "@/lib/whatsapp";
import { cn } from "@/lib/utils";

const statuses: { id: BookingStatus; label: string }[] = [
  { id: "pending", label: "Pending" },
  { id: "assigned", label: "Assigned" },
  { id: "active", label: "Active" },
  { id: "completed", label: "Completed" },
  { id: "cancelled", label: "Cancelled" },
];

function slotLabel(type: Attendance["type"]) {
  const slot = normalizeSlot(type);
  if (slot === "morning") return "Morning";
  if (slot === "visit") return "Visit";
  if (slot === "evening" || slot === "night") return "Night";
  return type;
}

function shiftWindow(booking: Booking) {
  if (booking.shiftStartTime && booking.shiftEndTime) {
    return `${booking.shiftStartTime}–${booking.shiftEndTime}`;
  }
  if (booking.shift === "12hr") return "08:00–20:00";
  if (booking.shift === "24hr") return "08:00–08:00";
  return booking.shift;
}

export function BookingDetail({
  booking,
  staff,
  patient,
  invoice,
  attendance,
  payments,
  carePlans,
  vitals,
  medications,
  careReports,
  activities,
}: {
  booking: Booking;
  staff: Staff[];
  patient?: Patient;
  invoice?: Invoice;
  attendance: Attendance[];
  payments: PaymentRecord[];
  carePlans: CarePlan[];
  vitals: VitalRecord[];
  medications: MedicationLog[];
  careReports: CareReport[];
  activities: ActivityEvent[];
}) {
  const [busy, setBusy] = useState(false);
  const [nurseId, setNurseId] = useState(booking.assignedStaffId || "");
  const [backupId, setBackupId] = useState(booking.backupStaffId || "");
  const nurse = staff.find((s) => s.id === booking.assignedStaffId);
  const backup = staff.find((s) => s.id === booking.backupStaffId);
  const today = todayDutyDate();
  const progress = dutyProgress(attendance, booking.id, today, booking.shift);
  const due = invoice ? Math.max(0, invoice.amount - invoice.paid) : 0;
  const familyCall = telHref(booking.phone);
  const nurseCall = nurse ? telHref(nurse.phone) : undefined;
  const todayHint = progress.complete
    ? "Duty complete"
    : progress.nextSlot === "morning"
      ? "Morning still open"
      : progress.nextSlot === "visit"
        ? "Visit still open"
        : "Night still open";

  const dutySlots = useMemo(() => {
    if (isSingleShift(booking.shift)) {
      const key = booking.shift === "Visit" ? "visit" : booking.shift === "Night" ? "night" : "morning";
      return [
        {
          key,
          label: booking.shift === "Visit" ? "Visit" : booking.shift === "Night" ? "Night" : "Morning",
          done: progress.complete,
          mark: progress.morning || progress.evening,
        },
      ];
    }
    return [
      { key: "morning", label: "Morning", done: progress.morningDone, mark: progress.morning },
      { key: "night", label: "Night", done: progress.eveningDone, mark: progress.evening },
    ];
  }, [booking.shift, progress]);

  async function patch(payload: Record<string, unknown>, okTitle: string) {
    setBusy(true);
    const res = await fetch("/api/bookings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: booking.id, ...payload }),
    });
    const data = await res.json();
    setBusy(false);
    if (!res.ok) {
      toast.error("Booking update failed", data.error);
      return;
    }
    toast.success(okTitle, booking.id);
    reloadAfterSave();
  }

  return (
    <div className="dash-stack">
      <PageHeader
        eyebrow="CRM · Booking"
        title={titleCase(booking.patientName)}
        subtitle={`${booking.id} · ${booking.careType} · ${booking.shift} · ${shiftWindow(booking)}`}
        action={
          <div className="flex flex-wrap gap-2">
            <Link href="/dashboard/admin/bookings" className="btn btn-outline btn-sm">
              <ArrowLeft className="h-3.5 w-3.5" /> All bookings
            </Link>
            {familyCall ? (
              <a href={familyCall} className="btn btn-outline btn-sm">
                <Phone className="h-3.5 w-3.5" /> Call family
              </a>
            ) : null}
            <a
              href={waLink(booking.phone, `Namaste, Roshan Care desk se ${booking.patientName} ki booking ${booking.id} ke baare mein.`)}
              target="_blank"
              rel="noreferrer"
              className="btn btn-outline btn-sm"
            >
              <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
            </a>
          </div>
        }
      />
      <SectionNav label="CRM" items={crmNav} />

      <section className="relative overflow-hidden rounded-[var(--radius-2xl)] bg-[var(--sidebar-bg)] p-4 text-[var(--sidebar-fg)] shadow-[var(--shadow-lg)] md:p-5">
        <div
          className="pointer-events-none absolute inset-0 opacity-80"
          style={{
            background:
              "radial-gradient(600px 280px at 12% 0%, color-mix(in srgb, var(--mint) 35%, transparent), transparent 55%), radial-gradient(500px 260px at 90% 20%, color-mix(in srgb, var(--sea) 40%, transparent), transparent 50%)",
          }}
        />
        <div className="relative flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="grid h-14 w-14 place-items-center rounded-2xl bg-[var(--sidebar-surface)] font-name text-xl">
              {titleCase(booking.patientName).slice(0, 1)}
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[var(--sidebar-fg-faint)]">
                {booking.id} · {booking.careType}
              </p>
              <h2 className="font-name mt-1 text-3xl tracking-[-0.03em]">{titleCase(booking.patientName)}</h2>
              <div className="mt-3 flex flex-wrap gap-3 text-sm text-[var(--sidebar-fg-muted)]">
                <span className="inline-flex items-center gap-1.5">
                  <Phone className="h-3.5 w-3.5" /> {formatPhone(booking.phone)}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5" /> {booking.address}
                  {booking.area ? ` · ${booking.area}` : ""}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <UserRound className="h-3.5 w-3.5" /> {nurse?.name || "Unassigned"}
                </span>
              </div>
            </div>
          </div>
          <StatusBadge status={booking.status} />
        </div>
      </section>

      <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
        <DeskKpi
          label="Status"
          value={titleCase(booking.status)}
          hint={booking.priority === "urgent" ? "Urgent" : "Normal priority"}
        />
        <DeskKpi label="Today" value={progress.complete ? "Complete" : "Open"} hint={todayHint} />
        <DeskKpi label="Nurse" value={nurse?.name || "Unassigned"} hint={nurse?.role || "Needs assignment"} />
        <DeskKpi
          label="Invoice"
          value={invoice ? titleCase(invoice.status) : "None"}
          hint={invoice ? `${formatCurrency(due)} due` : "Not billed yet"}
        />
      </div>

      <section className="soft-panel rounded-[var(--radius-2xl)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-2xl text-heading">Today’s duty</h2>
            <p className="text-sm text-muted">
              {formatDate(today)} · {booking.shift} · {shiftWindow(booking)}
            </p>
          </div>
          <Link href="/dashboard/admin/attendance" className="btn btn-outline btn-sm">
            Attendance desk
          </Link>
        </div>
        <div className={cn("mt-3 grid gap-2", dutySlots.length > 1 ? "sm:grid-cols-2" : "sm:grid-cols-1")}>
          {dutySlots.map((slot) => (
            <div
              key={slot.key}
              className={cn(
                "rounded-2xl border px-4 py-3",
                slot.done ? "border-transparent bg-[#e8f7f2]" : "border-[var(--line)] bg-paper-2",
              )}
            >
              <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-heading">
                {slot.key === "morning" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                {slot.label}
              </p>
              <p className="mt-1 text-sm text-muted">
                {slot.done
                  ? `${slot.mark ? formatDateTime(slot.mark.createdAt) : "Done"}${slot.mark?.gpsQuality ? ` · GPS ${slot.mark.gpsQuality}` : ""}`
                  : "Missing"}
              </p>
            </div>
          ))}
        </div>
      </section>

      <div className="grid gap-3 lg:grid-cols-[1.1fr_0.9fr]">
        <section className="soft-panel space-y-3 rounded-[var(--radius-2xl)] p-4">
          <h2 className="font-display text-2xl text-heading">Booking record</h2>
          <RecordFacts
            rows={[
              {
                label: "Patient",
                value: patient ? (
                  <Link href={`/dashboard/admin/patients/${patient.id}`} className="hover:text-primary">
                    {titleCase(booking.patientName)}
                  </Link>
                ) : (
                  titleCase(booking.patientName)
                ),
              },
              { label: "Phone", value: formatPhone(booking.phone) },
              {
                label: "Age / gender",
                value: [booking.patientAge || patient?.age, booking.gender || patient?.gender]
                  .filter(Boolean)
                  .join(" · ") || "—",
              },
              { label: "Guardian", value: booking.guardianName || "—" },
              { label: "Care", value: `${booking.careType} · ${booking.shift}` },
              { label: "Duty window", value: shiftWindow(booking) },
              { label: "Address", value: `${booking.address}${booking.area ? ` · ${booking.area}` : ""}` },
              {
                label: "Dates",
                value: `${formatDate(booking.startDate)}${booking.endDate ? ` → ${formatDate(booking.endDate)}` : ""}`,
              },
              { label: "Rate", value: `${formatCurrency(booking.amount)} / day` },
              {
                label: "GPS",
                value:
                  booking.lat != null && booking.lng != null
                    ? `${booking.lat.toFixed(4)}, ${booking.lng.toFixed(4)}`
                    : "—",
              },
              { label: "Geofence", value: `${booking.geofenceRadiusM || 250}m` },
              { label: "Site PIN", value: booking.sitePin ? "Set" : "Not set" },
              { label: "Notes", value: booking.notes || "—" },
              { label: "Created", value: formatDateTime(booking.createdAt) },
            ]}
          />
          {booking.lat != null && booking.lng != null ? (
            <a
              className="btn btn-outline btn-sm"
              href={`https://www.google.com/maps?q=${booking.lat},${booking.lng}`}
              target="_blank"
              rel="noreferrer"
            >
              <MapPin className="h-3.5 w-3.5" /> Open care pin
            </a>
          ) : null}
        </section>

        <section className="soft-panel space-y-4 rounded-[var(--radius-2xl)] p-4">
          <div>
            <h2 className="font-display text-2xl text-heading">Care team</h2>
            <div className="mt-3 space-y-3">
              <div className="rounded-2xl border border-[var(--line)] px-3 py-3">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">Assigned nurse</p>
                {nurse ? (
                  <>
                    <Link href={`/dashboard/admin/staff/${nurse.id}`} className="font-name mt-1 block text-lg text-heading hover:text-primary">
                      {nurse.name}
                    </Link>
                    <p className="text-sm text-muted">
                      {nurse.role} · {formatPhone(nurse.phone)}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {nurseCall ? (
                        <a href={nurseCall} className="btn btn-outline btn-sm">
                          Call nurse
                        </a>
                      ) : null}
                      <Link href={`/dashboard/admin/staff/${nurse.id}`} className="btn btn-outline btn-sm">
                        Open staff
                      </Link>
                    </div>
                  </>
                ) : (
                  <p className="mt-1 text-sm text-warning">No nurse assigned yet.</p>
                )}
              </div>
              <div className="rounded-2xl border border-[var(--line)] px-3 py-3">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">Backup</p>
                <p className="mt-1 text-sm font-semibold text-heading">{backup?.name || "Not set"}</p>
              </div>
            </div>
          </div>

          <div>
            <h2 className="font-display text-2xl text-heading">Desk actions</h2>
            <div className="mt-3 grid gap-2">
              <label className="text-xs font-semibold text-muted" htmlFor="booking-nurse">
                Assign nurse
              </label>
              <select
                id="booking-nurse"
                className="field"
                value={nurseId}
                onChange={(e) => setNurseId(e.target.value)}
              >
                <option value="">Unassigned</option>
                {staff.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} · {s.role}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={busy}
                onClick={() =>
                  void patch(
                    nurseId ? { assignedStaffId: nurseId } : { clearStaff: true },
                    nurseId ? "Nurse assigned" : "Nurse cleared",
                  )
                }
              >
                Save assignment
              </button>
              <label className="text-xs font-semibold text-muted" htmlFor="booking-backup">
                Backup staff
              </label>
              <select
                id="booking-backup"
                className="field"
                value={backupId}
                onChange={(e) => setBackupId(e.target.value)}
              >
                <option value="">Not set</option>
                {staff
                  .filter((s) => s.id !== nurseId)
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} · {s.role}
                    </option>
                  ))}
              </select>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                disabled={busy}
                onClick={() => void patch({ backupStaffId: backupId }, "Backup saved")}
              >
                Save backup
              </button>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {statuses.map((status) => (
                <button
                  key={status.id}
                  type="button"
                  disabled={busy}
                  onClick={() => void patch({ status: status.id }, `Status → ${status.label}`)}
                  className={cn("btn btn-sm", booking.status === status.id ? "btn-primary" : "btn-outline")}
                >
                  {status.label}
                </button>
              ))}
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {patient ? (
                <Link href={`/dashboard/admin/patients/${patient.id}`} className="btn btn-outline btn-sm">
                  Open patient
                </Link>
              ) : null}
              {invoice ? (
                <Link href={`/dashboard/admin/billing/${invoice.id}`} className="btn btn-outline btn-sm">
                  Open invoice {invoice.id}
                </Link>
              ) : (
                <Link href="/dashboard/admin/billing" className="btn btn-outline btn-sm">
                  Open billing
                </Link>
              )}
              <Link href="/dashboard/admin/schedule" className="btn btn-outline btn-sm">
                <CalendarDays className="h-3.5 w-3.5" /> Schedule
              </Link>
            </div>
          </div>
        </section>
      </div>

      <section className="soft-panel rounded-[var(--radius-2xl)] p-4">
        <h2 className="font-display text-2xl text-heading">Attendance on this booking</h2>
        {attendance.length === 0 ? (
          <EmptyState title="No attendance marks yet" description="Morning and night presents for this duty will show here." />
        ) : (
          <ul className="mt-3 divide-y divide-[var(--line)] overflow-hidden rounded-2xl border border-[var(--line)]">
            {attendance.map((row) => {
              const member = staff.find((s) => s.id === row.staffId);
              return (
                <li key={row.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                  <div>
                    <p className="font-semibold text-heading">
                      {slotLabel(row.type)} · {member?.name || row.staffId}
                    </p>
                    <p className="text-xs text-muted">
                      {row.dutyDate} · {formatDateTime(row.createdAt)}
                      {row.markedByAdmin ? " · Desk mark" : ""}
                    </p>
                  </div>
                  <div className="text-right text-xs text-muted">
                    <p>{row.withinGeofence ? "Inside geofence" : "Outside"}</p>
                    <p>GPS {row.gpsQuality || "unknown"} · {Math.round(row.distanceMeters)} m</p>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <div className="grid gap-3 lg:grid-cols-2">
        <section className="soft-panel rounded-[var(--radius-2xl)] p-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-2xl text-heading">Vitals</h2>
            <Link href="/dashboard/admin/vitals" className="text-xs font-semibold text-primary">
              All vitals
            </Link>
          </div>
          {vitals.length === 0 ? (
            <p className="mt-2 text-sm text-muted">No vitals recorded for this patient yet.</p>
          ) : (
            <ul className="mt-3 divide-y divide-[var(--line)] overflow-hidden rounded-2xl border border-[var(--line)]">
              {vitals.slice(0, 6).map((row) => (
                <li key={row.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div>
                    <p className="font-semibold text-heading">BP {row.bp || "—"}</p>
                    <p className="text-xs text-muted">
                      {formatDateTime(row.recordedAt)} · {row.recordedByName}
                    </p>
                  </div>
                  <Link href={`/dashboard/admin/vitals/${row.id}`} className="text-xs font-semibold text-primary">
                    Open reading
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="soft-panel rounded-[var(--radius-2xl)] p-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-2xl text-heading">Care reports</h2>
            <Link href="/dashboard/admin/care-plans" className="text-xs font-semibold text-primary">
              Care desk
            </Link>
          </div>
          {careReports.length === 0 ? (
            <p className="mt-2 text-sm text-muted">No care reports on this booking yet.</p>
          ) : (
            <ul className="mt-3 divide-y divide-[var(--line)] overflow-hidden rounded-2xl border border-[var(--line)]">
              {careReports.slice(0, 6).map((row) => (
                <li key={row.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div>
                    <p className="font-semibold text-heading">
                      {row.reportType === "complete" ? "Complete report" : "Daily report"}
                    </p>
                    <p className="text-xs text-muted">
                      {formatDate(row.dutyDate)} · {row.createdByName}
                    </p>
                  </div>
                  <Link href={`/dashboard/admin/care-reports/${row.id}`} className="text-xs font-semibold text-primary">
                    Open report
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <section className="soft-panel rounded-[var(--radius-2xl)] p-4">
          <h2 className="font-display text-2xl text-heading">Care plan & medicine</h2>
          {carePlans.length === 0 && medications.length === 0 ? (
            <p className="mt-2 text-sm text-muted">No care plan or medicine chart entries yet.</p>
          ) : (
            <ul className="mt-3 divide-y divide-[var(--line)] overflow-hidden rounded-2xl border border-[var(--line)]">
              {carePlans.map((plan) => (
                <li key={plan.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div>
                    <p className="font-semibold text-heading">{plan.title}</p>
                    <p className="text-xs text-muted">{plan.tasks.length} tasks · {plan.status}</p>
                  </div>
                  <Link href={`/dashboard/admin/care-plans/${plan.id}`} className="text-xs font-semibold text-primary">
                    Open plan
                  </Link>
                </li>
              ))}
              {medications.map((med) => (
                <li key={med.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div>
                    <p className="font-semibold text-heading">{med.medicineName}</p>
                    <p className="text-xs text-muted">
                      {med.dose} · {formatDateTime(med.timeGiven)}
                    </p>
                  </div>
                  <Link href={`/dashboard/admin/medications/${med.id}`} className="text-xs font-semibold text-primary">
                    Open dose
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="soft-panel rounded-[var(--radius-2xl)] p-4">
          <h2 className="font-display text-2xl text-heading">Invoice & payments</h2>
          {!invoice ? (
            <p className="mt-2 text-sm text-muted">This booking is not billed yet.</p>
          ) : (
            <>
              <RecordFacts
                rows={[
                  {
                    label: "Invoice",
                    value: (
                      <Link href={`/dashboard/admin/billing/${invoice.id}`} className="hover:text-primary">
                        {invoice.id}
                      </Link>
                    ),
                  },
                  { label: "Amount", value: formatCurrency(invoice.amount) },
                  { label: "Collected", value: formatCurrency(invoice.paid) },
                  { label: "Due", value: formatCurrency(due) },
                  { label: "Status", value: <StatusBadge status={invoice.status} /> },
                ]}
              />
              {payments.length === 0 ? (
                <p className="mt-3 text-sm text-muted">No collections recorded yet.</p>
              ) : (
                <ul className="mt-3 divide-y divide-[var(--line)] overflow-hidden rounded-2xl border border-[var(--line)]">
                  {payments.map((pay) => (
                    <li key={pay.id} className="flex items-center justify-between gap-3 px-4 py-3">
                      <div>
                        <p className="font-semibold text-heading">{formatCurrency(pay.amount)}</p>
                        <p className="text-xs text-muted">
                          {pay.method.toUpperCase()} · {formatDateTime(pay.createdAt)}
                        </p>
                      </div>
                      <Link href={`/dashboard/admin/payments/${pay.id}`} className="text-xs font-semibold text-primary">
                        Open payment
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </section>
      </div>

      <section className="soft-panel rounded-[var(--radius-2xl)] p-4">
        <h2 className="font-display text-2xl text-heading">Activity</h2>
        {activities.length === 0 ? (
          <EmptyState title="No activity yet" description="Status, assignment, and present marks for this booking will show here." />
        ) : (
          <ol className="mt-3 space-y-2">
            {activities.map((item) => (
              <li key={item.id} className="rounded-xl border border-[var(--line)] px-3 py-2">
                <p className="text-sm font-semibold text-heading">{item.title}</p>
                {item.detail ? <p className="text-sm text-muted">{item.detail}</p> : null}
                <p className="mt-1 text-[11px] text-muted">{formatDateTime(item.createdAt)}</p>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
