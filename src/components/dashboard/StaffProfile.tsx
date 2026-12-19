"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  IndianRupee,
  MapPin,
  Moon,
  Pencil,
  Phone,
  Sparkles,
  Sun,
  Trash2,
  Wallet,
} from "lucide-react";
import type { Attendance, Booking, SalaryPayout } from "@/lib/types";
import {
  calendarCells,
  monthKey,
  staffAttendanceStats,
  staffSalaryStats,
} from "@/lib/staffStats";
import { formatCurrency, formatDate, formatDateTime, formatPhone, telHref } from "@/lib/format";
import { cn } from "@/lib/utils";
import { toast } from "@/components/ui/toast";
import { reloadAfterSave } from "@/lib/client-refresh";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { StaffFormModal, type StaffRow } from "@/components/dashboard/StaffFormModal";

type DetailTab = "overview" | "calendar" | "presents" | "pay" | "desk";

const detailTabs: { key: DetailTab; label: string }[] = [
  { key: "overview", label: "Overview" },
  { key: "calendar", label: "Calendar" },
  { key: "presents", label: "Presents" },
  { key: "pay", label: "Salary" },
  { key: "desk", label: "Mark present" },
];

function shiftMonth(month: string, delta: number) {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return d.toISOString().slice(0, 7);
}

function formatMonthLabel(month: string) {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleString("en-IN", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

function lastNDates(n: number) {
  const out: string[] = [];
  const now = new Date();
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    out.push(d.toISOString().slice(0, 10));
  }
  return out;
}

function slotLabel(type: Attendance["type"]) {
  if (type === "present") return "morning";
  if (type === "checkout") return "evening";
  return type;
}

function optionalFact(label: string, value?: string | number | null) {
  if (value === undefined || value === null || String(value).trim() === "") return null;
  return { label, value: String(value) };
}

export function StaffProfile({
  staff,
  attendance,
  payouts,
  bookings,
}: {
  staff: StaffRow;
  attendance: Attendance[];
  payouts: SalaryPayout[];
  bookings: Booking[];
}) {
  const thisMonth = monthKey();
  const [calMonth, setCalMonth] = useState(thisMonth);
  const [tab, setTab] = useState<DetailTab>("overview");
  const [formOpen, setFormOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const assignedDefault =
    bookings.find(
      (b) =>
        b.assignedStaffId === staff.id &&
        (b.status === "active" || b.status === "assigned"),
    )?.id || "";
  const [markBookingId, setMarkBookingId] = useState(assignedDefault);
  const [markSlot, setMarkSlot] = useState<"morning" | "evening">("morning");
  const [markDate, setMarkDate] = useState(new Date().toISOString().slice(0, 10));
  const [markNote, setMarkNote] = useState("");
  const [marking, setMarking] = useState(false);
  const weekDates = useMemo(() => lastNDates(7), []);

  const detail = useMemo(() => {
    const attAll = staffAttendanceStats(attendance, staff.id);
    const attMonth = staffAttendanceStats(attendance, staff.id, calMonth);
    const salAll = staffSalaryStats(payouts, staff.id);
    const salMonth = staffSalaryStats(payouts, staff.id, calMonth);
    const dayMap = new Map(attMonth.days.map((d) => [d.date, d]));
    const cells = calendarCells(calMonth);
    const assigned = bookings.filter(
      (b) =>
        b.assignedStaffId === staff.id &&
        (b.status === "active" || b.status === "assigned"),
    );
    const history = attendance
      .filter((a) => a.staffId === staff.id)
      .slice()
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const week = weekDates.map((date) => {
      const day = attAll.days.find((d) => d.date === date);
      return {
        date,
        morning: Boolean(day?.morning),
        evening: Boolean(day?.evening),
        complete: Boolean(day?.complete),
      };
    });
    const daysInMonth = cells.filter(Boolean).length || 30;
    const completeRate = Math.round((attMonth.completeDays / daysInMonth) * 100);
    return {
      attAll,
      attMonth,
      salAll,
      salMonth,
      dayMap,
      cells,
      assigned,
      history,
      week,
      completeRate,
    };
  }, [staff.id, attendance, payouts, bookings, calMonth, weekDates]);

  const profileFacts = [
    optionalFact("Login", staff.email || staff.loginEmail),
    optionalFact("Phone", formatPhone(staff.phone)),
    optionalFact("Role", staff.role),
    optionalFact("Shift", staff.dutyShift),
    optionalFact("Area", staff.area),
    optionalFact("Status", staff.status),
    optionalFact("Skills", staff.skills.join(" · ") || "Not listed"),
    optionalFact("Shifts completed", staff.shiftsCompleted),
    optionalFact("Rating", staff.rating),
    optionalFact(
      "Performance",
      staff.performanceScore != null ? staff.performanceScore : undefined,
    ),
    optionalFact("Per shift", formatCurrency(staff.salaryPerShift || 0)),
    optionalFact(
      "Monthly salary",
      staff.salaryMonthly != null ? formatCurrency(staff.salaryMonthly) : undefined,
    ),
    optionalFact("Father name", staff.fatherName),
    optionalFact("Alternate mobile", staff.alternativeMobile),
    optionalFact("Family mobile", staff.familyMobile),
    optionalFact("Street address", staff.streetAddress),
    optionalFact("City", staff.city),
    optionalFact("State", staff.state),
    optionalFact("Pincode", staff.pincode),
    optionalFact("Permanent address", staff.permanentAddress),
    optionalFact("Aadhaar", staff.aadharNumber),
    optionalFact("Bio", staff.bio),
    optionalFact("Staff ID", staff.id),
  ].filter(Boolean) as { label: string; value: string }[];

  async function adminMarkPresent() {
    if (!markBookingId) {
      toast.info("Select booking", "Pehle duty booking choose karo");
      return;
    }
    const booking = bookings.find((b) => b.id === markBookingId);
    const type =
      markSlot === "morning"
        ? "morning"
        : booking?.shift === "Night"
          ? "night"
          : booking?.shift === "Visit"
            ? "visit"
            : "evening";
    const typeLabel = type === "morning" ? "Morning" : type === "visit" ? "Visit" : "Night";
    setMarking(true);
    const res = await fetch("/api/attendance", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        adminMark: true,
        staffId: staff.id,
        bookingId: markBookingId,
        type,
        dutyDate: markDate,
        adminNote: markNote || undefined,
      }),
    });
    const data = await res.json();
    setMarking(false);
    if (!res.ok) {
      toast.error("Present failed", data.error || "Try again");
      return;
    }
    toast.success(
      data.dutyComplete ? "Duty complete · salary earned" : `${typeLabel} present marked`,
      staff.name,
    );
    setMarkNote("");
    if (markSlot === "morning") setMarkSlot("evening");
    setTab("presents");
    reloadAfterSave();
  }

  async function confirmRemove() {
    setDeleteBusy(true);
    const res = await fetch(`/api/staff?id=${encodeURIComponent(staff.id)}`, {
      method: "DELETE",
    });
    setDeleteBusy(false);
    if (!res.ok) {
      const data = await res.json();
      toast.error("Delete failed", data.error);
      return;
    }
    toast.success("Staff deleted successfully", staff.name);
    reloadAfterSave("/dashboard/admin/staff");
  }

  const call = telHref(staff.phone);

  return (
    <div className="dash-stack">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href="/dashboard/admin/staff"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary"
        >
          <ArrowLeft className="h-4 w-4" /> All staff
        </Link>
        <div className="flex flex-wrap gap-2">
          {call ? (
            <a href={call} className="btn btn-outline">
              <Phone className="h-4 w-4" /> Call
            </a>
          ) : null}
          <button type="button" className="btn btn-outline" onClick={() => setFormOpen(true)}>
            <Pencil className="h-4 w-4" /> Edit
          </button>
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => setConfirmDelete(true)}
          >
            <Trash2 className="h-4 w-4" /> Delete
          </button>
        </div>
      </div>

      <div className="relative overflow-hidden rounded-[var(--radius-2xl)] bg-[var(--sidebar-bg)] text-[var(--sidebar-fg)] shadow-[var(--shadow-lg)]">
        <div
          className="pointer-events-none absolute inset-0 opacity-80"
          style={{
            background:
              "radial-gradient(600px 280px at 12% 0%, color-mix(in srgb, var(--mint) 35%, transparent), transparent 55%), radial-gradient(500px 260px at 90% 20%, color-mix(in srgb, var(--sea) 40%, transparent), transparent 50%)",
          }}
        />
        <div className="relative p-4 md:p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex min-w-0 items-start gap-3">
              <div className="grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-2xl bg-[var(--sidebar-surface)] ring-2 ring-[color-mix(in_srgb,var(--sidebar-fg)_20%,transparent)] sm:h-16 sm:w-16">
                {staff.photoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={staff.photoUrl} alt="" className="h-full w-full object-cover" />
                ) : (
                  <span className="font-name text-2xl">{staff.name.slice(0, 1)}</span>
                )}
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[var(--sidebar-fg-faint)]">
                  {staff.role} · {staff.dutyShift || "Shift not set"} · {staff.area}
                </p>
                <h1 className="font-name mt-1 text-3xl tracking-[-0.03em] md:text-4xl">
                  {staff.name}
                </h1>
                <div className="mt-3 flex flex-wrap gap-3 text-sm text-[var(--sidebar-fg-muted)]">
                  <span className="inline-flex items-center gap-1.5">
                    <Phone className="h-3.5 w-3.5" /> {formatPhone(staff.phone)}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5" /> {staff.area}
                  </span>
                </div>
              </div>
            </div>
            <span className="rounded-full bg-[var(--sidebar-surface)] px-3 py-1 text-xs font-semibold uppercase">
              {staff.status}
            </span>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2 sm:mt-5 sm:grid-cols-4">
            <HeroStat
              label="Month presents"
              value={String(detail.attMonth.totalMarks)}
              sub={`${detail.attMonth.morningCount} morning · ${detail.attMonth.eveningCount} night`}
            />
            <HeroStat
              label="Complete days"
              value={String(detail.attMonth.completeDays)}
              sub={`${detail.completeRate}% of month`}
            />
            <HeroStat
              label="Earned"
              value={formatCurrency(detail.salMonth.earned)}
              sub={`${formatCurrency(detail.salMonth.pending)} pending`}
            />
            <HeroStat
              label="Per shift"
              value={formatCurrency(staff.salaryPerShift || 0)}
              sub={
                staff.salaryMonthly
                  ? `Monthly ${formatCurrency(staff.salaryMonthly)}`
                  : "No monthly"
              }
            />
          </div>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5 rounded-2xl border border-[var(--line)] bg-surface/80 p-1.5">
        {detailTabs.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={cn(
              "rounded-xl px-3.5 py-2 text-sm font-semibold transition",
              tab === t.key
                ? "bg-ink text-[var(--sidebar-fg)] shadow-sm"
                : "text-ink-soft hover:bg-paper-2 hover:text-ink",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "overview" ? (
        <div className="grid gap-2 lg:grid-cols-2">
          <div className="soft-panel rounded-[1.5rem] p-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-ink-soft">
              Last 7 days
            </p>
            <h2 className="font-display mt-1 text-2xl">Presence pulse</h2>
            <div className="mt-3 grid grid-cols-7 gap-2">
              {detail.week.map((d) => (
                <div key={d.date} className="text-center">
                  <p className="text-[10px] font-semibold uppercase text-ink-soft">
                    {new Date(d.date + "T12:00:00").toLocaleDateString("en-IN", {
                      weekday: "narrow",
                    })}
                  </p>
                  <div
                    className={cn(
                      "mt-1.5 flex aspect-square flex-col items-center justify-center gap-1 rounded-xl border",
                      d.complete
                        ? "border-mint/40 bg-[var(--success-soft)]"
                        : d.morning || d.evening
                          ? "border-sea/30 bg-sea/10"
                          : "border-[var(--line)] bg-paper-2",
                    )}
                  >
                    <Sun className={cn("h-3 w-3", d.morning ? "text-sea" : "text-ink-soft/30")} />
                    <Moon className={cn("h-3 w-3", d.evening ? "text-mint" : "text-ink-soft/30")} />
                  </div>
                  <p className="mt-1 text-[10px] text-ink-soft">{d.date.slice(-2)}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="soft-panel rounded-[1.5rem] p-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-ink-soft">
              Complete profile
            </p>
            <h2 className="font-display mt-1 text-2xl">Staff record</h2>
            <dl className="mt-3 space-y-2 text-sm">
              {profileFacts.map((fact) => (
                <Fact key={fact.label} label={fact.label} value={fact.value} />
              ))}
              <Fact
                label="Active duties"
                value={
                  detail.assigned.length
                    ? detail.assigned.map((b) => `${b.id} · ${b.patientName}`).join(", ")
                    : "None"
                }
              />
              <Fact label="All-time earned" value={formatCurrency(detail.salAll.earned)} />
            </dl>
            <button
              type="button"
              onClick={() => setTab("desk")}
              className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-full bg-ink px-4 py-3 text-sm font-semibold text-[var(--sidebar-fg)]"
            >
              <Sparkles className="h-4 w-4" /> Mark present from desk
            </button>
          </div>
        </div>
      ) : null}

      {tab === "calendar" ? (
        <div className="soft-panel rounded-[1.5rem] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-sea">
                <CalendarDays className="h-3.5 w-3.5" /> Presence calendar
              </p>
              <h2 className="font-display mt-1 text-3xl">{formatMonthLabel(calMonth)}</h2>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                className="rounded-full bg-paper-2 p-2.5"
                onClick={() => setCalMonth((m) => shiftMonth(m, -1))}
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                className="rounded-full bg-paper-2 px-3.5 py-2 text-xs font-semibold"
                onClick={() => setCalMonth(thisMonth)}
              >
                This month
              </button>
              <button
                type="button"
                className="rounded-full bg-paper-2 p-2.5"
                onClick={() => setCalMonth((m) => shiftMonth(m, 1))}
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
          <div className="mt-5 grid grid-cols-7 gap-2 text-center text-[10px] font-semibold uppercase tracking-wide text-ink-soft">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
              <div key={d} className="py-1">
                {d}
              </div>
            ))}
          </div>
          <div className="mt-1 grid grid-cols-7 gap-2">
            {detail.cells.map((date, i) => {
              if (!date) return <div key={`e-${i}`} className="aspect-square" />;
              const day = detail.dayMap.get(date);
              const isToday = date === new Date().toISOString().slice(0, 10);
              return (
                <div
                  key={date}
                  className={cn(
                    "relative flex aspect-square flex-col items-center justify-between rounded-2xl border px-1 py-1.5 text-xs",
                    day?.complete
                      ? "border-mint/35 bg-[var(--success-soft)] text-mint"
                      : day?.morning || day?.evening
                        ? "border-sea/25 bg-[var(--info-soft)] text-sea"
                        : "border-[var(--line)] bg-surface text-ink-soft",
                    isToday && "ring-2 ring-sea/30",
                  )}
                >
                  <span className="font-semibold">{Number(date.slice(-2))}</span>
                  <div className="flex gap-1 pb-0.5">
                    <span className={cn("h-1.5 w-1.5 rounded-full", day?.morning ? "bg-sea" : "bg-transparent")} />
                    <span className={cn("h-1.5 w-1.5 rounded-full", day?.evening ? "bg-mint" : "bg-transparent")} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}

      {tab === "presents" ? (
        <div className="soft-panel rounded-[1.5rem] p-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-ink-soft">
            Attendance log
          </p>
          <h2 className="font-display mt-1 text-2xl">All presents</h2>
          <p className="mt-1 text-sm text-ink-soft">
            {detail.attAll.totalMarks} marks · {detail.attAll.morningCount} morning ·{" "}
            {detail.attAll.eveningCount} night
          </p>
          <div className="mt-3 space-y-2">
            {detail.history.length === 0 ? (
              <EmptyState
                icon={<ClipboardCheck className="h-5 w-5" />}
                title="No attendance yet"
                description="Presents for this staff will show here once marked."
              />
            ) : (
              detail.history.map((a) => {
                const b = bookings.find((x) => x.id === a.bookingId);
                const slot = slotLabel(a.type);
                return (
                  <article
                    key={a.id}
                    className="overflow-hidden rounded-2xl border border-[var(--line)] bg-surface"
                  >
                    <div className="grid sm:grid-cols-[8.5rem_1fr]">
                      {a.photoUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={a.photoUrl} alt="" className="h-32 w-full object-cover sm:h-full" />
                      ) : (
                        <div className="grid h-32 place-items-center bg-paper-2 text-xs text-ink-soft">
                          No photo
                        </div>
                      )}
                      <div className="p-4">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1 rounded-full bg-[var(--info-soft)] px-2.5 py-1 text-[11px] font-semibold uppercase text-sea">
                            {slot === "morning" ? <Sun className="h-3 w-3" /> : <Moon className="h-3 w-3" />}
                            {slot}
                          </span>
                          {a.markedByAdmin ? (
                            <span className="rounded-full bg-[var(--warning-soft)] px-2.5 py-1 text-[11px] font-semibold text-warning">
                              Desk mark
                            </span>
                          ) : null}
                        </div>
                        <p className="font-name mt-2 text-base">{b?.patientName || a.bookingId}</p>
                        <p className="mt-1 text-sm text-ink-soft">
                          {formatDate(a.dutyDate || a.createdAt)} · {formatDateTime(a.createdAt)}
                        </p>
                        <p className="mt-1 text-xs text-ink-soft">
                          {Math.round(a.distanceMeters)}m · {a.lat.toFixed(4)}, {a.lng.toFixed(4)}
                          {a.gpsQuality ? ` · GPS ${a.gpsQuality}` : ""}
                        </p>
                        {a.adminNote ? (
                          <p className="mt-2 text-xs text-sea">Note: {a.adminNote}</p>
                        ) : null}
                      </div>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        </div>
      ) : null}

      {tab === "pay" ? (
        <div className="space-y-2">
          <div className="grid gap-2 sm:grid-cols-3">
            <MiniMoney label="Earned (month)" value={formatCurrency(detail.salMonth.earned)} />
            <MiniMoney label="Paid (month)" value={formatCurrency(detail.salMonth.paid)} />
            <MiniMoney label="Pending (month)" value={formatCurrency(detail.salMonth.pending)} />
          </div>
          <div className="soft-panel rounded-[1.5rem] p-4">
            <div className="flex items-center gap-2">
              <Wallet className="h-5 w-5 text-sea" />
              <h2 className="font-display text-2xl">Payout history</h2>
            </div>
            <p className="mt-1 text-sm text-ink-soft">
              All-time {formatCurrency(detail.salAll.earned)} earned ·{" "}
              {formatCurrency(detail.salAll.paid)} paid
            </p>
            <div className="mt-3 space-y-2">
              {detail.salAll.rows.length === 0 ? (
                <EmptyState
                  icon={<Wallet className="h-5 w-5" />}
                  title="No salary payouts yet"
                  description="Night present complete hone pe earn hota hai."
                />
              ) : (
                detail.salAll.rows.map((p) => (
                  <div
                    key={p.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--line)] bg-surface px-4 py-3.5"
                  >
                    <div>
                      <p className="font-name">{p.patientName}</p>
                      <p className="mt-0.5 text-xs text-ink-soft">
                        {formatDate(p.dutyDate)} · {p.bookingId}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-lg font-semibold">{formatCurrency(p.amount)}</p>
                      <p
                        className={cn(
                          "text-[11px] font-semibold uppercase",
                          p.status === "paid" ? "text-mint" : "text-warning",
                        )}
                      >
                        {p.status}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      ) : null}

      {tab === "desk" ? (
        <div className="soft-panel overflow-hidden rounded-[1.5rem]">
          <div className="border-b border-[var(--line)] bg-[var(--sidebar-bg)] px-4 py-3 text-[var(--sidebar-fg)]">
            <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--sidebar-fg-soft)]">
              <ClipboardCheck className="h-3.5 w-3.5" /> Admin desk
            </p>
            <h2 className="font-display mt-1 text-3xl">Mark present · {staff.name}</h2>
            <p className="mt-2 max-w-xl text-sm text-[var(--sidebar-fg-muted)]">
              GPS / phone fail ho to yahan se morning ya night laga do. Night pe salary auto-earn
              hoti hai.
            </p>
          </div>
          <div className="p-4">
            <div className="grid gap-2 sm:grid-cols-2">
              <label className="text-sm sm:col-span-2">
                <span className="mb-1.5 block text-ink-soft">Duty booking</span>
                <select
                  className="field"
                  value={markBookingId}
                  onChange={(e) => setMarkBookingId(e.target.value)}
                >
                  <option value="">Select booking</option>
                  {detail.assigned.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.id} · {b.patientName} · {b.status}
                    </option>
                  ))}
                  {bookings
                    .filter(
                      (b) =>
                        !detail.assigned.some((a) => a.id === b.id) &&
                        (b.status === "active" || b.status === "assigned"),
                    )
                    .map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.id} · {b.patientName} (reassign)
                      </option>
                    ))}
                </select>
              </label>
              <label className="text-sm">
                <span className="mb-1.5 block text-ink-soft">Slot</span>
                <div className="grid grid-cols-2 gap-2">
                  {(["morning", "evening"] as const).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setMarkSlot(s)}
                      className={cn(
                        "inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-3 text-sm font-semibold capitalize",
                        markSlot === s
                          ? s === "morning"
                            ? "border-sea bg-sea text-[var(--sidebar-fg)]"
                            : "border-mint bg-mint text-[var(--sidebar-fg)]"
                          : "border-[var(--line)] bg-surface text-ink-soft",
                      )}
                    >
                      {s === "morning" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                      {s === "morning" ? "Morning" : "Night"}
                    </button>
                  ))}
                </div>
              </label>
              <label className="text-sm">
                <span className="mb-1.5 block text-ink-soft">Duty date</span>
                <input
                  className="field"
                  type="date"
                  value={markDate}
                  onChange={(e) => setMarkDate(e.target.value)}
                />
              </label>
              <label className="text-sm sm:col-span-2">
                <span className="mb-1.5 block text-ink-soft">Note (optional)</span>
                <input
                  className="field"
                  placeholder="e.g. Phone GPS fail — desk mark"
                  value={markNote}
                  onChange={(e) => setMarkNote(e.target.value)}
                />
              </label>
            </div>
            <button
              type="button"
              disabled={marking || !markBookingId}
              onClick={() => void adminMarkPresent()}
              className="mt-3 w-full rounded-full bg-mint px-3 py-2 text-sm font-semibold text-[var(--sidebar-fg)] disabled:opacity-50"
            >
              {marking ? "Saving…" : `Mark ${markSlot} present`}
            </button>
          </div>
        </div>
      ) : null}

      <StaffFormModal
        open={formOpen}
        editing={staff}
        onClose={() => setFormOpen(false)}
      />
      <ConfirmDialog
        open={confirmDelete}
        title="Delete staff?"
        description={`${staff.name} and their login will be removed.`}
        confirmLabel="Delete"
        busy={deleteBusy}
        onConfirm={() => void confirmRemove()}
        onCancel={() => setConfirmDelete(false)}
      />
    </div>
  );
}

function HeroStat({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="rounded-2xl bg-[var(--sidebar-surface)] px-4 py-3 ring-1 ring-[var(--sidebar-line)]">
      <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--sidebar-fg-faint)]">
        {label}
      </p>
      <p className="mt-1 text-xl font-semibold tracking-tight">{value}</p>
      <p className="mt-0.5 text-[11px] text-[var(--sidebar-fg-faint)]">{sub}</p>
    </div>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-2 border-b border-[var(--line)] pb-2 last:border-0 last:pb-0">
      <dt className="shrink-0 text-ink-soft">{label}</dt>
      <dd className="text-right font-medium text-ink">{value}</dd>
    </div>
  );
}

function MiniMoney({ label, value }: { label: string; value: string }) {
  return (
    <div className="soft-panel rounded-2xl p-4">
      <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-soft">
        <IndianRupee className="h-3.5 w-3.5" />
        {label}
      </p>
      <p className="mt-2 text-2xl font-semibold">{value}</p>
    </div>
  );
}
