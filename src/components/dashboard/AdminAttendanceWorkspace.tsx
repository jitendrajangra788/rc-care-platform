"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  CalendarDays,
  LayoutGrid,
  List,
  MapPin,
  Moon,
  Navigation,
  Search,
  ShieldAlert,
  Sun,
  Users,
} from "lucide-react";
import type { Attendance, Booking, Staff } from "@/lib/types";
import {
  dutyProgress,
  isSingleShift,
  normalizeSlot,
  slotForShift,
  todayDutyDate,
} from "@/lib/duty";
import { formatCurrency, formatDate, formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { usePagedList } from "@/hooks/usePagedList";
import { EmptyState } from "@/components/ui/EmptyState";
import { FilterTabs } from "@/components/ui/FilterTabs";
import { Pagination } from "@/components/ui/Pagination";
import { ViewToggle } from "@/components/ui/ViewToggle";
import { Drawer } from "@/components/ui/Drawer";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { GpsTrailMap } from "@/components/dashboard/GpsTrailMap";
import { AttendanceExportBar } from "@/components/dashboard/AttendanceExportBar";

type Tab = "today" | "feed" | "trail" | "staff";
type DutyFilter = "all" | "pending" | "progress" | "complete";

function formatDistance(meters: number) {
  if (meters >= 1000) return `${(meters / 1000).toFixed(1)} km`;
  return `${Math.round(meters)} m`;
}

function slotLabel(type: Attendance["type"]) {
  const slot = normalizeSlot(type);
  if (slot === "evening" || slot === "night") return "Night";
  if (slot === "visit") return "Visit";
  if (slot === "morning") return "Morning";
  return String(type);
}

function dutySlots(shift?: Booking["shift"]) {
  const single = slotForShift(shift);
  if (single === "morning") return [{ key: "morning" as const, label: "Morning" }];
  if (single === "night") return [{ key: "night" as const, label: "Night" }];
  if (single === "visit") return [{ key: "visit" as const, label: "Visit" }];
  return [
    { key: "morning" as const, label: "Morning" },
    { key: "night" as const, label: "Night" },
  ];
}

function dutyState(progress: ReturnType<typeof dutyProgress>, shift?: Booking["shift"]) {
  if (progress.complete) return "complete" as const;
  if (isSingleShift(shift)) return "pending" as const;
  if (progress.morningDone) return "progress" as const;
  return "pending" as const;
}

function toMin(hm?: string) {
  if (!hm || !/^\d{1,2}:\d{2}$/.test(hm)) return null;
  const [h, m] = hm.split(":").map(Number);
  return h * 60 + m;
}

/** Expected HH:mm for a slot; nurses get 15 min grace before "Late". */
function slotDue(booking: Booking, key: "morning" | "night" | "visit") {
  const single = isSingleShift(booking.shift);
  if (key === "morning") return booking.shiftStartTime || "07:00";
  if (key === "visit") return booking.shiftStartTime || "10:00";
  return single ? booking.shiftStartTime || "19:00" : "19:00";
}

function slotTiming(booking: Booking, key: "morning" | "night" | "visit", done: boolean, nowMin: number | null) {
  const due = slotDue(booking, key);
  if (done || nowMin == null) return { due, late: false, upcoming: false };
  if (booking.startDate && booking.startDate > todayDutyDate()) return { due, late: false, upcoming: true };
  const d = toMin(due);
  if (d == null) return { due, late: false, upcoming: false };
  return { due, late: nowMin > d + 15, upcoming: nowMin < d };
}

function dutyIsLate(booking: Booking, attendance: Attendance[], today: string, nowMin: number | null) {
  const p = dutyProgress(attendance, booking.id, today, booking.shift);
  return dutySlots(booking.shift).some((s) => {
    const done = s.key === "morning" ? p.morningDone : s.key === "visit" ? p.complete : p.eveningDone;
    return slotTiming(booking, s.key, done, nowMin).late;
  });
}

function initials(name?: string) {
  return (name || "?")
    .split(" ")
    .map((w) => w[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

function markTime(iso?: string) {
  if (!iso) return undefined;
  return new Date(iso).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
}

export function AdminAttendanceWorkspace({
  attendance,
  bookings,
  staff,
}: {
  attendance: Attendance[];
  bookings: Booking[];
  staff: Staff[];
}) {
  const today = todayDutyDate();
  const [tab, setTab] = useState<Tab>("today");
  const [dutyQuery, setDutyQuery] = useState("");
  const [feedQuery, setFeedQuery] = useState("");
  const [dutyFilter, setDutyFilter] = useState<DutyFilter>("all");
  const [layout, setLayout] = useState<"list" | "grid">("list");
  const [slotFilter, setSlotFilter] = useState<"all" | "morning" | "night">("all");
  const [staffFilter, setStaffFilter] = useState("all");
  const [dateFilter, setDateFilter] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [inspectOpen, setInspectOpen] = useState(false);
  const [nowMin, setNowMin] = useState<number | null>(null);
  const [clock, setClock] = useState("");

  useEffect(() => {
    const tick = () => {
      const d = new Date();
      setNowMin(d.getHours() * 60 + d.getMinutes());
      setClock(d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }));
    };
    const first = window.setTimeout(tick, 0);
    const id = window.setInterval(tick, 30000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(id);
    };
  }, []);

  const staffNameById = useMemo(
    () => Object.fromEntries(staff.map((s) => [s.id, s.name])),
    [staff],
  );

  const activeDuties = useMemo(
    () => bookings.filter((b) => b.status === "active" || b.status === "assigned"),
    [bookings],
  );

  const kpis = useMemo(() => {
    const todayRows = attendance.filter(
      (a) => (a.dutyDate || a.createdAt.slice(0, 10)) === today,
    );
    let morning = 0;
    let night = 0;
    let complete = 0;
    let morningNeed = 0;
    let nightNeed = 0;
    for (const b of activeDuties) {
      const p = dutyProgress(attendance, b.id, today, b.shift);
      const slots = dutySlots(b.shift);
      if (slots.some((s) => s.key === "morning")) {
        morningNeed += 1;
        if (p.morningDone) morning += 1;
      }
      if (slots.some((s) => s.key === "night")) {
        nightNeed += 1;
        if (p.eveningDone) night += 1;
      }
      if (p.complete) complete += 1;
    }
    return {
      todayMarks: todayRows.length,
      morning,
      night,
      morningNeed,
      nightNeed,
      complete,
      weak: todayRows.filter((a) => a.gpsQuality === "weak").length,
      desk: todayRows.filter((a) => a.markedByAdmin).length,
    };
  }, [attendance, activeDuties, today]);

  const liveDuties = useMemo(() => {
    const q = dutyQuery.trim().toLowerCase();
    const rank = (b: Booking) => {
      if (dutyIsLate(b, attendance, today, nowMin)) return 0;
      const s = dutyState(dutyProgress(attendance, b.id, today, b.shift), b.shift);
      return s === "pending" ? 1 : s === "progress" ? 2 : 3;
    };
    return activeDuties.slice().sort((a, b) => rank(a) - rank(b)).filter((b) => {
      const nurse = staff.find((s) => s.id === b.assignedStaffId);
      const progress = dutyProgress(attendance, b.id, today, b.shift);
      const state = dutyState(progress, b.shift);
      if (dutyFilter !== "all" && state !== dutyFilter) return false;
      if (!q) return true;
      return (
        b.patientName.toLowerCase().includes(q) ||
        b.id.toLowerCase().includes(q) ||
        (nurse?.name || "").toLowerCase().includes(q) ||
        (b.address || "").toLowerCase().includes(q) ||
        (b.area || "").toLowerCase().includes(q)
      );
    });
  }, [activeDuties, attendance, dutyFilter, dutyQuery, staff, today, nowMin]);

  const lateCount = activeDuties.filter((b) => dutyIsLate(b, attendance, today, nowMin)).length;
  const slotsNeed = kpis.morningNeed + kpis.nightNeed;
  const presentPct = slotsNeed ? Math.round(((kpis.morning + kpis.night) / slotsNeed) * 100) : 0;

  const filteredFeed = useMemo(() => {
    return attendance
      .filter((a) => {
        const date = a.dutyDate || a.createdAt.slice(0, 10);
        if (dateFilter && date !== dateFilter) return false;
        const slot = normalizeSlot(a.type);
        if (slotFilter === "night" && slot !== "evening" && slot !== "night") return false;
        if (slotFilter === "morning" && slot !== "morning") return false;
        if (staffFilter !== "all" && a.staffId !== staffFilter) return false;
        const b = bookings.find((x) => x.id === a.bookingId);
        const sName = staffNameById[a.staffId] || "";
        const q = feedQuery.trim().toLowerCase();
        if (!q) return true;
        return (
          sName.toLowerCase().includes(q) ||
          a.bookingId.toLowerCase().includes(q) ||
          (b?.patientName || "").toLowerCase().includes(q) ||
          (b?.address || "").toLowerCase().includes(q)
        );
      })
      .slice()
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [attendance, bookings, dateFilter, slotFilter, staffFilter, feedQuery, staffNameById]);

  const feedPage = usePagedList(filteredFeed, 10);
  const selected = attendance.find((a) => a.id === selectedId) || null;

  const byStaff = useMemo(() => {
    return staff
      .map((s) => {
        const rows = attendance.filter((a) => a.staffId === s.id);
        const todayMorning = rows.some((a) => {
          const date = a.dutyDate || a.createdAt.slice(0, 10);
          return date === today && normalizeSlot(a.type) === "morning";
        });
        const todayNight = rows.some((a) => {
          const date = a.dutyDate || a.createdAt.slice(0, 10);
          const slot = normalizeSlot(a.type);
          return date === today && (slot === "evening" || slot === "night");
        });
        return {
          staff: s,
          total: rows.length,
          todayMorning,
          todayNight,
          weak: rows.filter((a) => a.gpsQuality === "weak").length,
          desk: rows.filter((a) => a.markedByAdmin).length,
          last: rows.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0],
        };
      })
      .sort((a, b) => b.total - a.total);
  }, [staff, attendance, today]);

  const todayMarks = attendance
    .filter((a) => (a.dutyDate || a.createdAt.slice(0, 10)) === today)
    .slice()
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  function openInspect(id: string) {
    setSelectedId(id);
    setInspectOpen(true);
  }

  const dutyTabs = [
    { id: "all", label: "All duties", count: activeDuties.length },
    {
      id: "pending",
      label: "Pending",
      count: activeDuties.filter((b) => dutyState(dutyProgress(attendance, b.id, today, b.shift), b.shift) === "pending").length,
    },
    {
      id: "progress",
      label: "In progress",
      count: activeDuties.filter((b) => dutyState(dutyProgress(attendance, b.id, today, b.shift), b.shift) === "progress").length,
    },
    {
      id: "complete",
      label: "Complete",
      count: activeDuties.filter((b) => dutyProgress(attendance, b.id, today, b.shift).complete).length,
    },
  ];

  return (
    <div className="dash-stack">
      <PageHeader
        eyebrow="Operations"
        title="Attendance"
        subtitle={`Live duty board for ${formatDate(today)}. Morning and night marks, GPS, and site photos in one desk.`}
        action={
          <AttendanceExportBar attendance={attendance} staff={staff} bookings={bookings} />
        }
      />

      <section className="soft-panel rounded-xl p-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="relative flex h-2.5 w-2.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success opacity-60" />
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-success" />
            </span>
            <p className="text-sm font-semibold text-heading">
              Live · {presentPct}% present
            </p>
            {clock ? <span className="text-xs text-muted">updated {clock}</span> : null}
          </div>
          {lateCount ? (
            <button
              type="button"
              onClick={() => {
                setTab("today");
                setDutyFilter("pending");
              }}
              className="rounded-full bg-[var(--danger-soft)] px-2.5 py-1 text-xs font-bold text-danger"
            >
              ⚠ {lateCount} late — no check-in
            </button>
          ) : (
            <span className="rounded-full bg-[var(--success-soft)] px-2.5 py-1 text-xs font-semibold text-success">
              No late staff
            </span>
          )}
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-paper-2">
          <div
            className="h-full rounded-full bg-[linear-gradient(90deg,var(--primary),var(--success))] transition-all"
            style={{ width: `${presentPct}%` }}
          />
        </div>
      </section>

      <div className="dash-grid-stats cols-4">
        <Kpi
          icon={<Sun className="h-4 w-4" />}
          tone="warning"
          label="Morning"
          value={`${kpis.morning}/${kpis.morningNeed}`}
          hint="Checked in"
        />
        <Kpi
          icon={<Moon className="h-4 w-4" />}
          tone="primary"
          label="Night"
          value={`${kpis.night}/${kpis.nightNeed}`}
          hint="Salary unlocks after night"
        />
        <Kpi
          icon={<Users className="h-4 w-4" />}
          tone="success"
          label="Complete"
          value={`${kpis.complete}/${activeDuties.length}`}
          hint={`${kpis.todayMarks} marks today`}
        />
        <Kpi
          icon={<ShieldAlert className="h-4 w-4" />}
          tone="danger"
          label="Alerts"
          value={String(lateCount + kpis.weak + kpis.desk)}
          hint={`${lateCount} late · ${kpis.weak} weak GPS · ${kpis.desk} desk`}
        />
      </div>

      <FilterTabs
        tabs={[
          { id: "today", label: "Live today", count: activeDuties.length },
          { id: "feed", label: "Check-ins", count: attendance.length },
          { id: "trail", label: "GPS trail" },
          { id: "staff", label: "By staff", count: staff.length },
        ]}
        value={tab}
        onChange={(id) => setTab(id as Tab)}
      />

      {tab === "today" ? (
        <div className="space-y-3">
          <section className="soft-panel space-y-2 rounded-xl p-2.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-heading">Who is present today</h2>
                <p className="text-xs text-muted">Late staff on top · updates automatically</p>
              </div>
              <ViewToggle
                value={layout}
                onChange={setLayout}
                options={[
                  { id: "list", label: "List view", icon: List },
                  { id: "grid", label: "Grid view", icon: LayoutGrid },
                ]}
              />
            </div>

            <FilterTabs
              tabs={dutyTabs}
              value={dutyFilter}
              onChange={(id) => setDutyFilter(id as DutyFilter)}
            />

            <label className="relative block">
              <span className="sr-only">Search duties</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" />
              <input
                className="field field-with-icon"
                placeholder="Search patient, staff, booking, area…"
                value={dutyQuery}
                onChange={(e) => setDutyQuery(e.target.value)}
              />
            </label>

            {activeDuties.length === 0 ? (
              <EmptyState
                icon={<Users className="h-5 w-5" />}
                title="No active duties"
                description="Assigned and active duties will appear on this board."
              />
            ) : liveDuties.length === 0 ? (
              <EmptyState
                icon={<Search className="h-5 w-5" />}
                title="No duties match"
                description="Try another search or status filter."
              />
            ) : layout === "list" ? (
              <div className="overflow-hidden rounded-2xl border border-[var(--line)]">
                <div className="hidden grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_7rem_minmax(10rem,1fr)_7rem] gap-3 border-b border-[var(--line)] bg-paper-2 px-4 py-2 text-[11px] font-semibold uppercase tracking-wide text-muted lg:grid">
                  <span>Duty</span>
                  <span>Staff</span>
                  <span>Shift</span>
                  <span>Slots</span>
                  <span>Status</span>
                </div>
                <ul>
                  {liveDuties.map((b) => (
                    <DutyRow
                      key={b.id}
                      booking={b}
                      staff={staff.find((s) => s.id === b.assignedStaffId)}
                      attendance={attendance}
                      today={today}
                      nowMin={nowMin}
                    />
                  ))}
                </ul>
              </div>
            ) : (
              <div className="grid gap-2 md:grid-cols-2">
                {liveDuties.map((b) => (
                  <DutyCard
                    key={b.id}
                    booking={b}
                    staff={staff.find((s) => s.id === b.assignedStaffId)}
                    attendance={attendance}
                    today={today}
                  />
                ))}
              </div>
            )}
          </section>

          <section className="soft-panel rounded-[var(--radius-2xl)] p-3">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-xl text-heading">Latest check-ins today</h3>
                <p className="text-sm text-muted">Open a row to inspect GPS and the site photo.</p>
              </div>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => {
                  setFeedQuery("");
                  setStaffFilter("all");
                  setSlotFilter("all");
                  setDateFilter(today);
                  setTab("feed");
                }}
              >
                View all
              </button>
            </div>
            {todayMarks.length === 0 ? (
              <EmptyState
                icon={<CalendarDays className="h-5 w-5" />}
                title="No presents today"
                description="Check-ins will land here as soon as staff mark present."
              />
            ) : (
              <ul className="divide-y divide-[var(--line)] overflow-hidden rounded-2xl border border-[var(--line)]">
                {todayMarks.slice(0, 8).map((a) => (
                  <li key={a.id}>
                    <button
                      type="button"
                      onClick={() => openInspect(a.id)}
                      className="flex w-full items-center gap-3 px-3 py-2.5 text-left transition hover:bg-paper-2"
                    >
                      <PhotoThumb src={a.photoUrl} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-heading">
                          {staffNameById[a.staffId] || a.staffId}
                        </p>
                        <p className="truncate text-xs text-muted">
                          {bookings.find((b) => b.id === a.bookingId)?.patientName || a.bookingId} ·{" "}
                          {slotLabel(a.type)}
                        </p>
                      </div>
                      <div className="hidden text-right sm:block">
                        <p className="text-xs font-medium text-heading">{formatDateTime(a.createdAt)}</p>
                        <p className="text-[11px] text-muted">{formatDistance(a.distanceMeters)}</p>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      ) : null}

      {tab === "feed" ? (
        <section className="soft-panel space-y-3 rounded-[var(--radius-2xl)] p-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">
              Check-in ledger
            </p>
            <h2 className="font-display text-2xl text-heading">All attendance marks</h2>
            <p className="mt-0.5 text-sm text-muted">
              Search, date, staff, and morning or night. Open a row for GPS and the site photo.
            </p>
          </div>
          <div className="grid gap-2 lg:grid-cols-[1fr_auto_auto]">
            <label className="relative block">
              <span className="sr-only">Search check-ins</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" />
              <input
                className="field field-with-icon"
                placeholder="Search staff, patient, booking…"
                value={feedQuery}
                onChange={(e) => {
                  setFeedQuery(e.target.value);
                  feedPage.resetPage();
                }}
              />
            </label>
            <input
              className="field"
              type="date"
              value={dateFilter}
              onChange={(e) => {
                setDateFilter(e.target.value);
                feedPage.resetPage();
              }}
            />
            <select
              className="field"
              value={staffFilter}
              onChange={(e) => {
                setStaffFilter(e.target.value);
                feedPage.resetPage();
              }}
            >
              <option value="all">All staff</option>
              {staff.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={cn("btn btn-sm", dateFilter === "" ? "btn-primary" : "btn-outline")}
              onClick={() => {
                setDateFilter("");
                feedPage.resetPage();
              }}
            >
              All dates
            </button>
            <button
              type="button"
              className={cn("btn btn-sm", dateFilter === today ? "btn-primary" : "btn-outline")}
              onClick={() => {
                setDateFilter(today);
                feedPage.resetPage();
              }}
            >
              Today
            </button>
          </div>
          <FilterTabs
            tabs={[
              { id: "all", label: "All slots" },
              { id: "morning", label: "Morning" },
              { id: "night", label: "Night" },
            ]}
            value={slotFilter}
            onChange={(id) => {
              setSlotFilter(id as "all" | "morning" | "night");
              feedPage.resetPage();
            }}
          />

          {filteredFeed.length === 0 ? (
            <EmptyState
              icon={<Search className="h-5 w-5" />}
              title="No check-ins match"
              description="Try another date, slot, or staff filter."
            />
          ) : (
            <>
              <div className="overflow-hidden rounded-2xl border border-[var(--line)]">
                <div className="hidden grid-cols-[3.5rem_minmax(0,1.1fr)_minmax(0,1fr)_6rem_8rem_6rem_6rem] gap-3 border-b border-[var(--line)] bg-paper-2 px-4 py-2 text-[11px] font-semibold uppercase tracking-wide text-muted lg:grid">
                  <span>Photo</span>
                  <span>Staff</span>
                  <span>Patient</span>
                  <span>Slot</span>
                  <span>Time</span>
                  <span>GPS</span>
                  <span>Flags</span>
                </div>
                <ul>
                  {feedPage.rows.map((a) => {
                    const booking = bookings.find((b) => b.id === a.bookingId);
                    return (
                      <li key={a.id} className="border-b border-[var(--line)] last:border-0">
                        <button
                          type="button"
                          onClick={() => openInspect(a.id)}
                          className="grid w-full gap-2 px-3 py-3 text-left transition hover:bg-paper-2 lg:grid-cols-[3.5rem_minmax(0,1.1fr)_minmax(0,1fr)_6rem_8rem_6rem_6rem] lg:items-center lg:gap-3 lg:px-4"
                        >
                          <PhotoThumb src={a.photoUrl} />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-heading">
                              {staffNameById[a.staffId] || a.staffId}
                            </p>
                            <p className="truncate text-xs text-muted lg:hidden">
                              {booking?.patientName || a.bookingId}
                            </p>
                          </div>
                          <p className="hidden truncate text-sm text-heading lg:block">
                            {booking?.patientName || a.bookingId}
                          </p>
                          <SlotBadge type={a.type} />
                          <p className="text-xs text-muted">{formatDateTime(a.createdAt)}</p>
                          <p className="text-xs text-heading">{formatDistance(a.distanceMeters)}</p>
                          <div className="flex flex-wrap gap-1">
                            {a.markedByAdmin ? <Flag tone="warn">Desk</Flag> : null}
                            {a.gpsQuality === "weak" ? <Flag tone="danger">Weak GPS</Flag> : null}
                            {!a.markedByAdmin && a.gpsQuality !== "weak" ? (
                              <span className="text-xs text-muted">On site</span>
                            ) : null}
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
              <Pagination
                page={feedPage.page}
                pageCount={feedPage.pageCount}
                total={attendance.length}
                filteredCount={filteredFeed.length}
                pageSize={feedPage.pageSize}
                onPageChange={feedPage.setPage}
                onPageSizeChange={feedPage.setPageSize}
                noun="check-ins"
              />
            </>
          )}
        </section>
      ) : null}

      {tab === "trail" ? (
        <section className="soft-panel rounded-[var(--radius-2xl)] p-3">
          <div className="mb-3 flex items-start gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-[var(--info-soft)] text-sea">
              <Navigation className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-2xl text-heading">GPS trail</h2>
              <p className="mt-0.5 text-sm text-muted">
                Booking path, geofence ring, and morning or night pins.
              </p>
            </div>
          </div>
          {kpis.weak > 0 ? (
            <p className="mb-3 flex items-center gap-2 rounded-2xl bg-[var(--warning-soft)] px-4 py-3 text-sm text-warning">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              {kpis.weak} check-in{kpis.weak === 1 ? "" : "s"} today with weak GPS. Review the trail before payroll.
            </p>
          ) : null}
          <GpsTrailMap attendance={attendance} bookings={bookings} staffNameById={staffNameById} />
        </section>
      ) : null}

      {tab === "staff" ? (
        <section className="soft-panel rounded-[var(--radius-2xl)] p-3">
          <div className="mb-3">
            <h2 className="font-display text-2xl text-heading">Staff presence</h2>
            <p className="mt-0.5 text-sm text-muted">
              Today’s slots, total marks, and the last check-in for each person.
            </p>
          </div>
          {staff.length === 0 ? (
            <EmptyState
              icon={<Users className="h-5 w-5" />}
              title="No staff yet"
              description="Add staff to see presence summaries here."
            />
          ) : (
            <div className="overflow-hidden rounded-2xl border border-[var(--line)]">
              <div className="hidden grid-cols-[minmax(0,1.3fr)_7rem_7rem_6rem_minmax(0,1fr)] gap-3 border-b border-[var(--line)] bg-paper-2 px-4 py-2 text-[11px] font-semibold uppercase tracking-wide text-muted lg:grid">
                <span>Staff</span>
                <span>Morning</span>
                <span>Night</span>
                <span>Marks</span>
                <span>Last check-in</span>
              </div>
              <ul>
                {byStaff.map((row) => (
                  <li
                    key={row.staff.id}
                    className="grid gap-2 border-b border-[var(--line)] px-3 py-3 last:border-0 lg:grid-cols-[minmax(0,1.3fr)_7rem_7rem_6rem_minmax(0,1fr)] lg:items-center lg:gap-3 lg:px-4"
                  >
                    <div className="min-w-0">
                      <Link
                        href={`/dashboard/admin/staff/${row.staff.id}`}
                        className="truncate text-sm font-semibold text-heading hover:text-primary"
                      >
                        {row.staff.name}
                      </Link>
                      <p className="truncate text-xs text-muted">
                        {row.staff.role} · {row.staff.area}
                      </p>
                    </div>
                    <SlotPill done={row.todayMorning} label={row.todayMorning ? "Done" : "Missing"} />
                    <SlotPill done={row.todayNight} label={row.todayNight ? "Done" : "Missing"} />
                    <p className="text-sm font-medium text-heading">{row.total}</p>
                    <p className="text-xs text-muted">
                      {row.last ? formatDateTime(row.last.createdAt) : "No marks yet"}
                      {row.weak ? ` · ${row.weak} weak GPS` : ""}
                      {row.desk ? ` · ${row.desk} desk` : ""}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      ) : null}

      <Drawer
        open={inspectOpen && Boolean(selected)}
        title={selected ? staffNameById[selected.staffId] || "Check-in" : "Check-in"}
        description={selected ? `${slotLabel(selected.type)} · ${selected.bookingId}` : undefined}
        onClose={() => setInspectOpen(false)}
        wide
      >
        {selected ? (
          <InspectPane
            a={selected}
            staffName={staffNameById[selected.staffId]}
            booking={bookings.find((b) => b.id === selected.bookingId)}
          />
        ) : null}
      </Drawer>
    </div>
  );
}

function DutyRow({
  booking,
  staff,
  attendance,
  today,
  nowMin,
}: {
  booking: Booking;
  staff?: Staff;
  attendance: Attendance[];
  today: string;
  nowMin: number | null;
}) {
  const progress = dutyProgress(attendance, booking.id, today, booking.shift);
  const state = dutyState(progress, booking.shift);
  const late = dutyIsLate(booking, attendance, today, nowMin);

  return (
    <li
      className={cn(
        "grid gap-2 border-b border-l-4 border-[var(--line)] px-3 py-2.5 last:border-b-0 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_7rem_minmax(10rem,1fr)_7rem] lg:items-center lg:gap-3 lg:px-4",
        late
          ? "border-l-danger bg-[var(--danger-soft)]/40"
          : state === "complete"
            ? "border-l-success"
            : state === "progress"
              ? "border-l-warning"
              : "border-l-[var(--line-strong)]",
      )}
    >
      <div className="min-w-0">
        <Link
          href={`/dashboard/admin/bookings/${booking.id}`}
          className="block truncate text-sm font-semibold text-heading hover:text-primary"
        >
          {booking.patientName}
        </Link>
        <p className="truncate text-xs text-muted">
          <Link href={`/dashboard/admin/bookings/${booking.id}`} className="hover:text-primary">
            {booking.id}
          </Link>{" "}
          · {booking.address}
        </p>
      </div>
      <div className="flex min-w-0 items-center gap-2">
        {staff ? (
          <>
            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[var(--primary-soft)] text-[10px] font-bold text-primary">
              {initials(staff.name)}
            </span>
            <Link
              href={`/dashboard/admin/staff/${staff.id}`}
              className="min-w-0 truncate text-sm font-medium text-heading hover:text-primary"
            >
              {staff.name}
            </Link>
            {staff.phone ? (
              <a
                href={`tel:${staff.phone}`}
                className="shrink-0 rounded-full border border-[var(--line)] px-2 py-0.5 text-[10px] font-semibold text-primary hover:bg-[var(--primary-soft)]"
              >
                Call
              </a>
            ) : null}
          </>
        ) : (
          <p className="text-sm text-muted">Unassigned</p>
        )}
      </div>
      <p className="text-xs font-medium text-heading">
        {booking.shift}
        {booking.shiftStartTime ? (
          <span className="block text-[10px] text-muted">
            {booking.shiftStartTime}
            {booking.shiftEndTime ? `–${booking.shiftEndTime}` : ""}
          </span>
        ) : null}
      </p>
      <div className="flex flex-wrap gap-1.5">
        {dutySlots(booking.shift).map((slot) => {
          const done =
            slot.key === "morning"
              ? progress.morningDone
              : slot.key === "visit"
                ? progress.complete
                : progress.eveningDone;
          const time =
            slot.key === "morning"
              ? markTime(progress.morning?.createdAt)
              : markTime(progress.evening?.createdAt);
          const t = slotTiming(booking, slot.key, done, nowMin);
          return t.late ? (
            <span
              key={slot.key}
              className="inline-flex w-fit rounded-full bg-[var(--danger-soft)] px-2 py-1 text-[11px] font-bold text-danger"
            >
              {slot.label} · Late (due {t.due})
            </span>
          ) : (
            <SlotPill
              key={slot.key}
              done={done}
              label={`${slot.label} · ${done ? time || "Done" : t.upcoming ? `Due ${t.due}` : "Waiting"}`}
            />
          );
        })}
      </div>
      {late ? (
        <span className="inline-flex w-fit rounded-full bg-danger px-2.5 py-1 text-[10px] font-bold uppercase text-white">
          Late
        </span>
      ) : (
        <StatusBadge state={state} />
      )}
    </li>
  );
}

function DutyCard({
  booking,
  staff,
  attendance,
  today,
}: {
  booking: Booking;
  staff?: Staff;
  attendance: Attendance[];
  today: string;
}) {
  const progress = dutyProgress(attendance, booking.id, today, booking.shift);
  const state = dutyState(progress, booking.shift);
  return (
    <article className="rounded-2xl border border-[var(--line)] bg-surface p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <Link
            href={`/dashboard/admin/bookings/${booking.id}`}
            className="block truncate text-base font-semibold text-heading hover:text-primary"
          >
            {booking.patientName}
          </Link>
          <p className="mt-0.5 truncate text-sm text-muted">
            {staff ? (
              <Link href={`/dashboard/admin/staff/${staff.id}`} className="hover:text-primary">
                {staff.name}
              </Link>
            ) : (
              "Unassigned"
            )}{" "}
            ·{" "}
            <Link href={`/dashboard/admin/bookings/${booking.id}`} className="hover:text-primary">
              {booking.id}
            </Link>
          </p>
          <p className="mt-1 truncate text-xs text-muted">{booking.address}</p>
        </div>
        <StatusBadge state={state} />
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        {dutySlots(booking.shift).map((slot) => {
          const done =
            slot.key === "morning"
              ? progress.morningDone
              : slot.key === "visit"
                ? progress.complete
                : progress.eveningDone;
          const time =
            slot.key === "morning"
              ? markTime(progress.morning?.createdAt)
              : markTime(progress.evening?.createdAt);
          return (
            <SlotChip
              key={slot.key}
              icon={slot.key === "morning" ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
              label={slot.label}
              done={done}
              time={time}
            />
          );
        })}
      </div>
      {progress.complete ? (
        <p className="mt-3 text-xs font-medium text-mint">
          Salary unlocked · {formatCurrency(booking.staffPayPerShift || staff?.salaryPerShift || 700)}
        </p>
      ) : null}
    </article>
  );
}

const KPI_TONE = {
  primary: "bg-[var(--primary-soft)] text-primary",
  success: "bg-[var(--success-soft)] text-success",
  warning: "bg-[var(--warning-soft)] text-warning",
  danger: "bg-[var(--danger-soft)] text-danger",
} as const;

function Kpi({
  label,
  value,
  hint,
  icon,
  tone,
}: {
  label: string;
  value: string;
  hint: string;
  icon: React.ReactNode;
  tone: keyof typeof KPI_TONE;
}) {
  return (
    <div className="soft-panel flex items-center gap-2.5 rounded-xl p-2.5">
      <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-lg", KPI_TONE[tone])}>
        {icon}
      </span>
      <div className="min-w-0">
        <p className="truncate text-[10px] font-semibold uppercase tracking-[0.08em] text-ink-soft">{label}</p>
        <p className="text-xl font-bold tabular-nums leading-tight text-heading">{value}</p>
        <p className="truncate text-[10px] text-ink-soft">{hint}</p>
      </div>
    </div>
  );
}

function StatusBadge({ state }: { state: "pending" | "progress" | "complete" }) {
  return (
    <span
      className={cn(
        "inline-flex w-fit rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase",
        state === "complete" && "bg-[var(--success-soft)] text-mint",
        state === "progress" && "bg-[var(--warning-soft)] text-warning",
        state === "pending" && "bg-[var(--danger-soft)] text-danger",
      )}
    >
      {state === "complete" ? "Complete" : state === "progress" ? "Night left" : "Pending"}
    </span>
  );
}

function SlotPill({ done, label }: { done: boolean; label: string }) {
  return (
    <span
      className={cn(
        "inline-flex w-fit rounded-full px-2 py-1 text-[11px] font-semibold",
        done ? "bg-[var(--success-soft)] text-mint" : "bg-paper-2 text-muted",
      )}
    >
      {label}
    </span>
  );
}

function SlotChip({
  icon,
  label,
  done,
  time,
}: {
  icon: React.ReactNode;
  label: string;
  done: boolean;
  time?: string;
}) {
  return (
    <div
      className={cn(
        "rounded-xl border px-3 py-2.5 text-xs",
        done
          ? "border-mint/30 bg-[var(--success-soft)] text-mint"
          : "border-[var(--line)] bg-paper-2 text-ink-soft",
      )}
    >
      <p className="inline-flex items-center gap-1.5 font-semibold uppercase tracking-wide">
        {icon}
        {label}
      </p>
      <p className="mt-1 font-medium">{done ? time || "Done" : "Missing"}</p>
    </div>
  );
}

function SlotBadge({ type }: { type: Attendance["type"] }) {
  const label = slotLabel(type);
  return (
    <span
      className={cn(
        "inline-flex w-fit items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase",
        label === "Morning" ? "bg-[var(--info-soft)] text-sea" : "bg-[var(--success-soft)] text-mint",
      )}
    >
      {label === "Morning" ? <Sun className="h-3 w-3" /> : <Moon className="h-3 w-3" />}
      {label}
    </span>
  );
}

function Flag({ tone, children }: { tone: "warn" | "danger"; children: React.ReactNode }) {
  return (
    <span
      className={cn(
        "rounded-full px-2 py-0.5 text-[10px] font-semibold",
        tone === "warn" ? "bg-[var(--warning-soft)] text-warning" : "bg-[var(--danger-soft)] text-danger",
      )}
    >
      {children}
    </span>
  );
}

function PhotoThumb({ src }: { src: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="" className="h-12 w-12 rounded-xl object-cover ring-1 ring-[var(--line)]" />
  );
}

function InspectPane({
  a,
  staffName,
  booking,
}: {
  a: Attendance;
  staffName?: string;
  booking?: Booking;
}) {
  return (
    <div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={a.photoUrl}
        alt="Site"
        className="h-56 w-full rounded-2xl object-cover ring-1 ring-[var(--line)]"
      />
      <div className="mt-3 flex flex-wrap gap-2">
        <SlotBadge type={a.type} />
        {a.punctualityStatus ? (
          <span
            className={cn(
              "rounded-full px-2.5 py-1 text-[11px] font-semibold capitalize",
              a.punctualityStatus === "present" && "bg-[var(--success-soft)] text-mint",
              a.punctualityStatus === "late" && "bg-[var(--warning-soft)] text-warning",
              a.punctualityStatus === "half-day" && "bg-[var(--danger-soft)] text-danger",
            )}
          >
            {a.punctualityStatus}
            {a.minutesLate ? ` · ${a.minutesLate}m` : ""}
            {typeof a.salaryMultiplier === "number" ? ` · ×${a.salaryMultiplier}` : ""}
          </span>
        ) : null}
        <span
          className={cn(
            "rounded-full px-2.5 py-1 text-[11px] font-semibold",
            a.withinGeofence
              ? "bg-[var(--success-soft)] text-mint"
              : "bg-[var(--danger-soft)] text-danger",
          )}
        >
          {a.withinGeofence ? "Inside geofence" : "Outside"}
        </span>
        {a.gpsQuality ? (
          <span className="rounded-full bg-paper-2 px-2.5 py-1 text-[11px] font-semibold text-ink-soft">
            GPS {a.gpsQuality}
          </span>
        ) : null}
      </div>
      <p className="mt-3 text-sm text-muted">
        {booking?.patientName} · {a.bookingId}
      </p>
      <p className="mt-1 text-sm text-muted">{booking?.address}</p>
      <div className="mt-2 flex flex-wrap gap-3">
        {booking ? (
          <Link
            href={`/dashboard/admin/bookings/${booking.id}`}
            className="inline-flex text-sm font-semibold text-primary"
          >
            Open booking page
          </Link>
        ) : null}
        {staffName ? (
          <Link
            href={`/dashboard/admin/staff/${a.staffId}`}
            className="inline-flex text-sm font-semibold text-primary"
          >
            Open staff profile
          </Link>
        ) : null}
      </div>

      <dl className="mt-3 space-y-1.5 text-sm">
        <Row label="When" value={formatDateTime(a.createdAt)} />
        <Row label="Duty date" value={a.dutyDate || a.createdAt.slice(0, 10)} />
        <Row label="Distance" value={formatDistance(a.distanceMeters)} />
        <Row label="Coords" value={`${a.lat.toFixed(5)}, ${a.lng.toFixed(5)}`} />
        <Row label="Accuracy" value={a.accuracy != null ? `±${Math.round(a.accuracy)} m` : "—"} />
        <Row label="Source" value={a.markedByAdmin ? "Admin desk" : "Staff app"} />
        {a.adminNote ? <Row label="Note" value={a.adminNote} /> : null}
      </dl>

      <a
        href={`https://www.google.com/maps?q=${a.lat},${a.lng}`}
        target="_blank"
        rel="noreferrer"
        className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-full bg-sea px-4 py-3 text-sm font-semibold text-[var(--sidebar-fg)]"
      >
        <MapPin className="h-4 w-4" /> Open in Maps
      </a>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-2 border-b border-[var(--line)] pb-2.5 last:border-0">
      <dt className="text-ink-soft">{label}</dt>
      <dd className="text-right font-medium text-ink">{value}</dd>
    </div>
  );
}
