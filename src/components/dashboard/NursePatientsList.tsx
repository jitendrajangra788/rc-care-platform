"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowUpDown,
  CalendarClock,
  ClipboardList,
  FileText,
  HeartPulse,
  MapPin,
  MapPinned,
  MoreHorizontal,
  Search,
  SlidersHorizontal,
  Stethoscope,
  Sun,
  Moon,
  AlertTriangle,
  UserRound,
  X,
} from "lucide-react";
import type { NursePatientRow } from "@/lib/nurse-desk";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { isSingleShift } from "@/lib/duty";
import {
  formatMarkTime,
  nextDutyLabel,
  patientDisplay,
  patientMetaLine,
  patientMrn,
  plural,
  primaryAction,
  rowNeedsAction,
} from "@/lib/nurse-worklist";
import { usePagedList } from "@/hooks/usePagedList";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { Pagination } from "@/components/ui/Pagination";

type Scope = "active" | "all" | "past";
type Focus =
  | "all"
  | "today"
  | "report"
  | "doctor"
  | "attendance"
  | "urgent"
  | "upcoming";
type SortKey = "pending" | "name" | "newest";

const QUICK_FILTERS: { key: Exclude<Focus, "all">; label: string; icon: typeof Sun }[] = [
  { key: "today", label: "Today", icon: CalendarClock },
  { key: "attendance", label: "Attendance due", icon: MapPinned },
  { key: "report", label: "Report due", icon: FileText },
  { key: "doctor", label: "Doctor review", icon: Stethoscope },
  { key: "upcoming", label: "Upcoming", icon: CalendarClock },
  { key: "urgent", label: "Urgent", icon: AlertTriangle },
];

const SENTENCE = "normal-case tracking-normal";

export function NursePatientsList({
  rows,
  initialFocus = "all",
}: {
  rows: NursePatientRow[];
  initialFocus?: Focus;
}) {
  const [query, setQuery] = useState("");
  const [scope, setScope] = useState<Scope>("active");
  const [focus, setFocus] = useState<Focus>(initialFocus);
  const [sort, setSort] = useState<SortKey>("pending");
  const [statusFilter, setStatusFilter] = useState("all");
  const [careType, setCareType] = useState("all");
  const [shiftFilter, setShiftFilter] = useState("all");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filtersRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!filtersOpen) return;
    const onDown = (e: MouseEvent) => {
      if (!filtersRef.current?.contains(e.target as Node)) setFiltersOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFiltersOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [filtersOpen]);

  const careTypes = useMemo(() => {
    const set = new Set<string>();
    for (const r of rows) {
      const t = r.activeBooking?.careType || r.bookings[0]?.careType;
      if (t) set.add(t);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [rows]);

  const shifts = useMemo(() => {
    const set = new Set<string>();
    for (const r of rows) {
      const s = r.activeBooking?.shift || r.bookings[0]?.shift;
      if (s) set.add(s);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [rows]);

  const bookingStatuses = useMemo(() => {
    const set = new Set<string>();
    for (const r of rows) {
      if (r.activeBooking?.status) set.add(r.activeBooking.status);
      for (const b of r.bookings) if (b.status) set.add(b.status);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [rows]);

  const counts = useMemo(() => {
    const today = rows[0]?.today;
    return {
      total: rows.length,
      active: rows.filter((r) => r.activeBooking).length,
      attendance: rows.filter((r) => r.isTodayDuty && !r.attendanceComplete).length,
      report: rows.filter((r) => r.reportPendingToday).length,
      doctor: rows.filter((r) => r.doctorPending).length,
      upcoming: rows.filter((r) => {
        const s = r.activeBooking?.startDate;
        return !!s && !!today && s > today;
      }).length,
    };
  }, [rows]);

  const activeFilterCount =
    (statusFilter !== "all" ? 1 : 0) + (careType !== "all" ? 1 : 0) + (shiftFilter !== "all" ? 1 : 0);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const today = rows[0]?.today;

    let list = rows.filter((r) => {
      if (scope === "active" && !r.activeBooking) return false;
      if (scope === "past" && r.activeBooking) return false;

      const booking = r.activeBooking || r.bookings[0];
      if (statusFilter.startsWith("patient:")) {
        if (r.patient.status !== statusFilter.slice("patient:".length)) return false;
      } else if (statusFilter !== "all") {
        if ((booking?.status || "") !== statusFilter) return false;
      }
      if (careType !== "all" && (booking?.careType || "") !== careType) return false;
      if (shiftFilter !== "all" && (booking?.shift || "") !== shiftFilter) return false;

      if (focus === "today" && !r.isTodayDuty) return false;
      if (focus === "report" && !r.reportPendingToday) return false;
      if (focus === "doctor" && !r.doctorPending) return false;
      if (focus === "attendance" && !(r.isTodayDuty && !r.attendanceComplete)) {
        return false;
      }
      if (focus === "urgent" && !r.urgent) return false;
      if (focus === "upcoming") {
        const start = r.activeBooking?.startDate;
        if (!start || !today || start <= today) return false;
      }

      if (!q) return true;
      const p = r.patient;
      return (
        p.name.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q) ||
        p.phone.includes(q) ||
        (p.area || "").toLowerCase().includes(q) ||
        (booking?.careType || "").toLowerCase().includes(q) ||
        (booking?.id || "").toLowerCase().includes(q)
      );
    });

    list = [...list].sort((a, b) => {
      if (sort === "name") return a.patient.name.localeCompare(b.patient.name);
      if (sort === "newest") {
        const ad = a.activeBooking?.startDate || a.bookings[0]?.startDate || "";
        const bd = b.activeBooking?.startDate || b.bookings[0]?.startDate || "";
        return bd.localeCompare(ad);
      }
      if (b.pendingTaskCount !== a.pendingTaskCount) {
        return b.pendingTaskCount - a.pendingTaskCount;
      }
      return a.patient.name.localeCompare(b.patient.name);
    });

    return list;
  }, [rows, query, scope, focus, sort, statusFilter, careType, shiftFilter]);

  const { page, pageCount, pageSize, rows: pageRows, setPage, setPageSize, resetPage } =
    usePagedList(filtered, 10);

  function applyFocus(next: Focus, nextScope?: Scope) {
    setFocus(next);
    if (nextScope) setScope(nextScope);
    resetPage();
  }

  function toggleFocus(next: Exclude<Focus, "all">) {
    applyFocus(focus === next ? "all" : next);
  }

  function clearSelectFilters() {
    setStatusFilter("all");
    setCareType("all");
    setShiftFilter("all");
    resetPage();
  }

  const pendingTotal = counts.attendance + counts.report + counts.doctor;

  const kpis: {
    id: string;
    label: string;
    value: number;
    hint: string;
    icon: typeof Sun;
    tone: "primary" | "success" | "warning" | "neutral";
    active: boolean;
    onClick: () => void;
  }[] = [
    {
      id: "all",
      label: "Assigned",
      value: counts.total,
      hint: "On your caseload",
      icon: UserRound,
      tone: "primary",
      active: scope === "all" && focus === "all",
      onClick: () => applyFocus("all", "all"),
    },
    {
      id: "active",
      label: "Active care",
      value: counts.active,
      hint: "Open assignments",
      icon: HeartPulse,
      tone: "success",
      active: scope === "active" && focus === "all",
      onClick: () => applyFocus("all", "active"),
    },
    {
      id: "attendance",
      label: "Attendance due",
      value: counts.attendance,
      hint: "Mark today's shifts",
      icon: MapPinned,
      tone: counts.attendance ? "warning" : "neutral",
      active: focus === "attendance",
      onClick: () => applyFocus(focus === "attendance" ? "all" : "attendance", "active"),
    },
    {
      id: "report",
      label: "Report due",
      value: counts.report,
      hint: "Care notes for today",
      icon: FileText,
      tone: counts.report ? "warning" : "neutral",
      active: focus === "report",
      onClick: () => applyFocus(focus === "report" ? "all" : "report", "active"),
    },
  ];

  return (
    <div className="space-y-2.5">
      {/* Clickable summary cards double as filters */}
      <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
        {kpis.map((k) => {
          const Icon = k.icon;
          return (
            <button
              key={k.id}
              type="button"
              onClick={k.onClick}
              aria-pressed={k.active}
              className={cn(
                "ehr-kpi group text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50",
                k.active && "!border-primary ring-2 ring-primary/20",
              )}
            >
              <div className="flex items-start justify-between gap-2">
                <p className="text-[11px] font-semibold text-muted">{k.label}</p>
                <span
                  className={cn(
                    "grid h-8 w-8 place-items-center rounded-xl",
                    k.tone === "primary" && "bg-[var(--primary-soft)] text-primary",
                    k.tone === "success" && "bg-[var(--success-soft)] text-success",
                    k.tone === "warning" && "bg-[var(--warning-soft)] text-[var(--warning)]",
                    k.tone === "neutral" && "bg-paper-2 text-muted",
                  )}
                >
                  <Icon className="h-4 w-4" />
                </span>
              </div>
              <p className="font-display mt-1 text-2xl font-semibold tracking-tight text-heading">
                {k.value}
              </p>
              <p className="text-xs text-muted">{k.hint}</p>
            </button>
          );
        })}
      </div>

      <div className="ehr-worklist !overflow-visible">
        <div className="ehr-worklist-head space-y-2.5 rounded-t-[var(--radius-xl)] p-2.5 md:p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-xl text-heading md:text-2xl">My patients</h2>
            <Badge tone="neutral" className={SENTENCE}>
              {plural(filtered.length, "patient")}
            </Badge>
          </div>

          {pendingTotal > 0 ? (
            <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs">
              <span className="inline-flex items-center gap-1 font-semibold text-[var(--warning)]">
                <AlertTriangle className="h-3.5 w-3.5" aria-hidden />
                {pendingTotal} pending
              </span>
              {(
                [
                  ["attendance", "Attendance", counts.attendance],
                  ["report", "Reports", counts.report],
                  ["doctor", "Doctor review", counts.doctor],
                ] as const
              )
                .filter(([, , n]) => n > 0)
                .map(([key, label, n]) => (
                  <span key={key} className="inline-flex items-center gap-1.5">
                    <span aria-hidden className="text-muted">
                      ·
                    </span>
                    <button
                      type="button"
                      aria-pressed={focus === key}
                      onClick={() => toggleFocus(key)}
                      className={cn(
                        "rounded font-semibold underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50",
                        focus === key ? "text-primary underline" : "text-heading",
                      )}
                    >
                      {label} {n}
                    </button>
                  </span>
                ))}
            </p>
          ) : null}

          {/* Search + sort + filters */}
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input
                className="field field-with-icon"
                placeholder="Search by name, duty code, area or phone…"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  resetPage();
                }}
                aria-label="Search patients"
              />
            </div>
            <div className="flex items-center gap-1.5">
              <label className="relative flex min-w-0 flex-1 items-center sm:flex-none">
                <ArrowUpDown className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-muted" aria-hidden />
                <select
                  className="field !w-full !py-1.5 !pl-8 !text-sm sm:!w-auto"
                  value={sort}
                  onChange={(e) => {
                    setSort(e.target.value as SortKey);
                    resetPage();
                  }}
                  aria-label="Sort patients"
                >
                  <option value="pending">Sort: Needs action first</option>
                  <option value="name">Sort: Name A–Z</option>
                  <option value="newest">Sort: Newest assignment</option>
                </select>
              </label>

              <div ref={filtersRef} className="relative">
                <button
                  type="button"
                  onClick={() => setFiltersOpen((v) => !v)}
                  aria-expanded={filtersOpen}
                  aria-haspopup="dialog"
                  className={cn(
                    "btn btn-outline btn-sm h-[2.35rem] gap-1.5",
                    activeFilterCount > 0 && "border-primary text-primary",
                  )}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  Filters
                  {activeFilterCount > 0 ? (
                    <span className="grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1 text-[10px] font-bold text-white">
                      {activeFilterCount}
                    </span>
                  ) : null}
                </button>
                {filtersOpen ? (
                  <div
                    role="dialog"
                    aria-label="Filters"
                    className="absolute right-0 top-full z-30 mt-1.5 w-[min(18rem,calc(100vw-2rem))] space-y-2 rounded-2xl border border-[var(--line)] bg-surface p-3 shadow-[var(--shadow-lg)]"
                  >
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-bold text-heading">Filters</p>
                      <button
                        type="button"
                        onClick={clearSelectFilters}
                        disabled={activeFilterCount === 0}
                        className="text-xs font-semibold text-primary hover:underline disabled:text-muted disabled:no-underline"
                      >
                        Clear all
                      </button>
                    </div>
                    <label className="block space-y-1">
                      <span className="text-[11px] font-semibold text-muted">Status</span>
                      <select
                        className="field !text-sm"
                        value={statusFilter}
                        onChange={(e) => {
                          setStatusFilter(e.target.value);
                          resetPage();
                        }}
                      >
                        <option value="all">All statuses</option>
                        {bookingStatuses.map((s) => (
                          <option key={s} value={s}>
                            Booking · {s}
                          </option>
                        ))}
                        <option value="patient:active">Patient · active</option>
                        <option value="patient:inactive">Patient · inactive</option>
                      </select>
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[11px] font-semibold text-muted">Care type</span>
                      <select
                        className="field !text-sm"
                        value={careType}
                        onChange={(e) => {
                          setCareType(e.target.value);
                          resetPage();
                        }}
                      >
                        <option value="all">All care types</option>
                        {careTypes.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[11px] font-semibold text-muted">Shift</span>
                      <select
                        className="field !text-sm"
                        value={shiftFilter}
                        onChange={(e) => {
                          setShiftFilter(e.target.value);
                          resetPage();
                        }}
                      >
                        <option value="all">All shifts</option>
                        {shifts.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                ) : null}
              </div>
            </div>
          </div>

          {/* Row 1: scope (segmented) */}
          <div
            role="group"
            aria-label="Patient scope"
            className="inline-flex w-full rounded-xl bg-paper-2 p-1 sm:w-auto"
          >
            {(
              [
                ["active", "Active"],
                ["all", "All assigned"],
                ["past", "Past"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                aria-pressed={scope === key}
                onClick={() => {
                  setScope(key);
                  resetPage();
                }}
                className={cn(
                  "flex-1 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 sm:flex-none",
                  scope === key
                    ? "bg-surface text-heading shadow-[var(--shadow-xs)]"
                    : "text-muted hover:text-heading",
                )}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Row 2: quick filter chips */}
          <div
            role="group"
            aria-label="Quick filters"
            className="-mx-1 flex gap-1.5 overflow-x-auto border-t border-[var(--line)] px-1 pb-0.5 pt-2.5"
          >
            {QUICK_FILTERS.map((f) => {
              const Icon = f.icon;
              const on = focus === f.key;
              return (
                <button
                  key={f.key}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggleFocus(f.key)}
                  className={cn(
                    "inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50",
                    on
                      ? "border-primary bg-[var(--primary-soft)] text-primary"
                      : "border-dashed border-[var(--line-strong)] bg-transparent text-muted hover:border-primary/40 hover:text-heading",
                  )}
                >
                  <Icon className="h-3 w-3" aria-hidden />
                  {f.label}
                  {on ? <X className="h-3 w-3" aria-hidden /> : null}
                </button>
              );
            })}
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="p-4">
            <EmptyState
              title="No patients match"
              description="Try another filter, or wait for the care desk to assign a patient."
            />
          </div>
        ) : (
          <>
            <div className="hidden border-b border-[var(--line)] bg-paper-2/80 px-4 py-2 text-[11px] font-bold uppercase tracking-[0.12em] text-muted xl:grid xl:grid-cols-[1.4fr_1.1fr_1fr_0.8fr_auto] xl:gap-3">
              <span>Patient</span>
              <span>Assignment</span>
              <span>Attendance</span>
              <span>Care status</span>
              <span className="w-[11.5rem] text-right">Actions</span>
            </div>

            <div>
              {pageRows.map((row) => (
                <WorklistRow key={row.patient.id} row={row} />
              ))}
            </div>

            <div className="border-t border-[var(--line)] px-3 py-2.5">
              {pageCount > 1 ? (
                <Pagination
                  page={page}
                  pageCount={pageCount}
                  pageSize={pageSize}
                  total={rows.length}
                  filteredCount={filtered.length}
                  onPageChange={setPage}
                  onPageSizeChange={setPageSize}
                  pageSizeOptions={[5, 10, 15, 30]}
                  noun="patients"
                />
              ) : (
                <p className="text-xs text-muted">{plural(filtered.length, "patient")}</p>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function ShiftMark({ label, done, at }: { label: string; done: boolean; at?: string }) {
  const time = formatMarkTime(at);
  const Icon = label === "Night" ? Moon : Sun;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold",
        done ? "bg-[var(--success-soft)] text-success" : "bg-[var(--warning-soft)] text-[var(--warning)]",
      )}
    >
      <Icon className="h-3 w-3" aria-hidden />
      {label} · {done ? `Marked${time ? ` ${time}` : ""}` : "Not marked"}
    </span>
  );
}

function RowMoreMenu({ patientId }: { patientId: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const items = [
    { href: `/dashboard/nurse/patients/${patientId}`, label: "View chart", icon: UserRound },
    { href: `/dashboard/nurse/patients/${patientId}?tab=care`, label: "Care plan", icon: ClipboardList },
    { href: `/dashboard/nurse/patients/${patientId}?tab=vitals`, label: "Vitals", icon: Activity },
  ];

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="More actions"
        title="More actions"
        aria-haspopup="menu"
        aria-expanded={open}
        className="grid h-8 w-8 place-items-center rounded-full border border-[var(--line)] bg-surface text-muted transition hover:bg-paper-2 hover:text-heading focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
      >
        <MoreHorizontal className="h-4 w-4" />
      </button>
      {open ? (
        <div
          role="menu"
          className="absolute right-0 top-full z-30 mt-1 w-44 overflow-hidden rounded-xl border border-[var(--line)] bg-surface py-1 shadow-[var(--shadow-lg)]"
        >
          {items.map((it) => {
            const Icon = it.icon;
            return (
              <Link
                key={it.label}
                href={it.href}
                role="menuitem"
                onClick={() => setOpen(false)}
                className="flex items-center gap-2 px-3 py-2 text-sm text-heading hover:bg-paper-2 focus-visible:bg-paper-2 focus-visible:outline-none"
              >
                <Icon className="h-3.5 w-3.5 text-muted" />
                {it.label}
              </Link>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

function WorklistRow({ row }: { row: NursePatientRow }) {
  const { patient, activeBooking, bookings } = row;
  const booking = activeBooking || bookings[0];
  const display = patientDisplay(patient, booking);
  const mrn = patientMrn(patient);
  const meta = patientMetaLine(patient, booking?.area);
  const action = primaryAction(row, patient.id);
  const needsAction = rowNeedsAction(row);
  const single = isSingleShift(activeBooking?.shift);

  const taskLabel =
    row.pendingTaskCount > 0
      ? plural(row.pendingTaskCount, "task open", "tasks open")
      : activeBooking
        ? "All done"
        : "Past assignment";

  return (
    <article
      className={cn(
        "ehr-row relative xl:grid-cols-[1.4fr_1.1fr_1fr_0.8fr_auto] xl:items-center xl:gap-3",
        needsAction && "pl-4 xl:pl-5",
      )}
    >
      {needsAction ? (
        <span
          role="img"
          aria-label={row.urgent ? "Urgent · needs action" : "Needs action"}
          title={row.urgent ? "Urgent · needs action" : "Needs action"}
          className={cn(
            "absolute inset-y-2 left-1.5 w-1 rounded-full",
            row.urgent ? "bg-danger" : "bg-warning",
          )}
        />
      ) : null}

      {/* Patient */}
      <div className="flex min-w-0 items-start gap-2.5">
        <span
          aria-hidden
          className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[var(--primary-soft)] font-display text-sm font-semibold text-primary"
        >
          {display.initials || <UserRound className="h-4 w-4" />}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <Link
              href={`/dashboard/nurse/patients/${patient.id}`}
              className="truncate text-sm font-bold text-heading hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 md:text-base"
            >
              {display.name}
            </Link>
            {activeBooking ? (
              <Badge tone="success" className={SENTENCE}>
                {activeBooking.status === "active" ? "Active" : "Assigned"}
              </Badge>
            ) : (
              <Badge tone="neutral" className={SENTENCE}>
                Past
              </Badge>
            )}
            {row.urgent ? (
              <Badge tone="danger" className={SENTENCE}>
                Urgent
              </Badge>
            ) : null}
          </div>
          <p className="text-xs text-muted">
            {booking ? booking.id : null}
            {mrn ? `${booking ? " · " : ""}MRN ${mrn}` : null}
          </p>
          {meta ? <p className="text-xs text-muted">{meta}</p> : null}
          {booking?.address ? (
            <p className="mt-0.5 hidden items-start gap-1 text-xs text-muted md:flex">
              <MapPin className="mt-0.5 h-3 w-3 shrink-0" aria-hidden />
              <span className="line-clamp-1">{booking.address}</span>
            </p>
          ) : null}
        </div>
      </div>

      {/* Assignment */}
      <div className="hidden min-w-0 text-sm sm:block">
        {activeBooking ? (
          <>
            <p className="font-semibold text-heading">
              {activeBooking.careType} · {activeBooking.shift}
            </p>
            <p className="text-xs text-muted">Started {formatDate(activeBooking.startDate)}</p>
            <p className="text-xs text-heading">
              Next duty · <span className="font-semibold">{nextDutyLabel(activeBooking, row.today)}</span>
            </p>
          </>
        ) : (
          <p className="text-xs text-muted">{plural(bookings.length, "past booking")}</p>
        )}
      </div>

      {/* Attendance */}
      <div className="flex min-w-0 flex-wrap gap-1.5">
        {row.isTodayDuty ? (
          single ? (
            <ShiftMark label={activeBooking?.shift || "Shift"} done={row.morningDone} at={row.morningMarkedAt} />
          ) : (
            <>
              <ShiftMark label="Morning" done={row.morningDone} at={row.morningMarkedAt} />
              <ShiftMark label="Night" done={row.eveningDone} at={row.eveningMarkedAt} />
            </>
          )
        ) : (
          <span className="text-xs text-muted">{activeBooking ? "No duty today" : "—"}</span>
        )}
      </div>

      {/* Care status */}
      <div className="flex min-w-0 flex-wrap gap-1.5">
        <Badge tone={row.pendingTaskCount ? "warning" : "success"} className={SENTENCE}>
          {taskLabel}
        </Badge>
        {row.reportPendingToday ? (
          <Badge tone="warning" className={SENTENCE}>
            Report due
          </Badge>
        ) : null}
        {row.doctorPending ? (
          <Badge tone="primary" className={SENTENCE}>
            <Stethoscope className="h-3 w-3" aria-hidden /> Doctor review
          </Badge>
        ) : null}
      </div>

      {/* Actions */}
      <div className="flex items-center gap-1.5 xl:w-[11.5rem] xl:justify-end">
        <Link
          href={action.href}
          className={cn(
            "btn btn-sm flex-1 justify-center whitespace-nowrap xl:flex-none",
            action.kind === "attendance" ? "btn-primary" : "btn-outline",
          )}
        >
          {action.kind === "attendance" ? (
            <MapPinned className="h-3.5 w-3.5" aria-hidden />
          ) : (
            <UserRound className="h-3.5 w-3.5" aria-hidden />
          )}
          {action.label}
        </Link>
        <RowMoreMenu patientId={patient.id} />
      </div>
    </article>
  );
}
