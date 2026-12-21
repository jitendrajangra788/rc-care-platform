"use client";

import { useMemo, useState } from "react";
import {
  AlertCircle,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  Info,
  Pill,
  Syringe,
  UserRound,
} from "lucide-react";
import type { MedSchedule, MedicationLog } from "@/lib/types";
import { titleCase } from "@/lib/format";
import { plural } from "@/lib/nurse-worklist";
import { formatTimeLabel, istDayKey, medicineToday, type DoseStatus } from "@/lib/family-live";
import { cn } from "@/lib/utils";
import { EmptyState } from "@/components/ui/EmptyState";

export type MedicineLogRow = MedicationLog & { nurseName?: string };

type View = "all" | "scheduled" | "administered";
type DateRange = "all" | "today" | "7d";

const VIEWS: { id: View; label: string }[] = [
  { id: "all", label: "All" },
  { id: "scheduled", label: "Scheduled" },
  { id: "administered", label: "Administered" },
];

const RANGES: { id: DateRange; label: string }[] = [
  { id: "all", label: "All dates" },
  { id: "today", label: "Today" },
  { id: "7d", label: "Last 7 days" },
];

const TYPE_LABEL: Record<string, string> = {
  injection: "Injection",
  tablet: "Tablet",
  syrup: "Syrup",
  iv: "IV drip",
  ointment: "Ointment",
  other: "Other",
};

const TYPE_TONE: Record<string, string> = {
  injection: "bg-rose-50 text-rose-700 ring-rose-200",
  iv: "bg-rose-50 text-rose-700 ring-rose-200",
  tablet: "bg-[var(--primary-soft)] text-primary ring-[var(--primary)]/20",
  syrup: "bg-[var(--success-soft)] text-success ring-[var(--success)]/20",
  ointment: "bg-[var(--warning-soft)] text-[var(--warning)] ring-[var(--warning)]/20",
  other: "bg-paper-2 text-muted ring-[var(--line)]",
};

function daysAgo(dayKey: string, todayKey: string) {
  return Math.round(
    (new Date(`${todayKey}T12:00:00Z`).getTime() - new Date(`${dayKey}T12:00:00Z`).getTime()) / 86_400_000,
  );
}

export function FamilyMedicineChart({
  schedules,
  logs,
}: {
  schedules: MedSchedule[];
  logs: MedicineLogRow[];
}) {
  const [view, setView] = useState<View>("all");
  const [range, setRange] = useState<DateRange>("all");
  const todayKey = istDayKey(new Date());

  const today = useMemo(() => medicineToday(schedules, logs), [schedules, logs]);
  const injectCount = logs.filter((m) => m.type === "injection" || m.type === "iv").length;
  const activeSchedules = schedules.filter((s) => s.active !== false);

  const filteredLogs = useMemo(() => {
    const max = range === "today" ? 0 : range === "7d" ? 6 : Infinity;
    return logs
      .filter((m) => daysAgo(istDayKey(m.timeGiven), todayKey) <= max)
      .sort((a, b) => b.timeGiven.localeCompare(a.timeGiven));
  }, [logs, range, todayKey]);

  const routeFor = (medicineName: string) =>
    logs.find((l) => l.medicineName.trim().toLowerCase() === medicineName.trim().toLowerCase() && l.route)?.route;

  return (
    <div className="dash-stack">
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <KpiCard
          label="Administered"
          value={logs.length}
          hint="Doses recorded by the nurse"
          Icon={CheckCircle2}
          tone="bg-[var(--success-soft)] text-success"
        />
        <KpiCard
          label="Scheduled"
          value={activeSchedules.length}
          hint="Medicines on the plan"
          Icon={Clock}
          tone="bg-[var(--primary-soft)] text-primary"
        />
        <KpiCard
          label="Injection / IV"
          value={injectCount}
          hint="Given by injection or drip"
          Icon={Syringe}
          tone="bg-rose-50 text-rose-600"
        />
      </div>

      <div className="flex flex-col gap-2 rounded-[var(--radius-xl)] border border-[var(--line)] bg-surface p-1.5 shadow-[var(--shadow-sm)] sm:flex-row sm:items-center sm:justify-between">
        <div role="tablist" aria-label="Show" className="flex gap-1 overflow-x-auto">
          {VIEWS.map((v) => (
            <button
              key={v.id}
              type="button"
              role="tab"
              aria-selected={view === v.id}
              onClick={() => setView(v.id)}
              className={cn(
                "shrink-0 rounded-full px-3.5 py-1.5 text-sm font-semibold transition focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]",
                view === v.id ? "bg-primary text-white shadow-[var(--shadow-sm)]" : "text-muted hover:bg-paper-2 hover:text-heading",
              )}
            >
              {v.label}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-1.5 px-1 text-sm text-muted">
          <CalendarDays className="h-4 w-4" aria-hidden />
          <span className="sr-only">Administered date range</span>
          <select
            value={range}
            onChange={(e) => setRange(e.target.value as DateRange)}
            className="field h-9 min-w-[9rem] py-0 text-sm"
          >
            {RANGES.map((r) => (
              <option key={r.id} value={r.id}>
                {r.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {view !== "administered" ? (
        <section className="soft-panel rounded-[var(--radius-2xl)] p-2.5 md:p-3">
          <h2 className="font-display text-xl text-heading sm:text-2xl">Medicine schedule</h2>
          <p className="text-xs text-muted">Planned dose times for today, with what has been given so far.</p>
          {today.length === 0 ? (
            <p className="mt-2 text-sm text-muted">No medicines scheduled yet.</p>
          ) : (
            <div className="mt-2 space-y-2">
              {today.map(({ schedule, doses }) => {
                const route = routeFor(schedule.medicineName);
                return (
                  <article
                    key={schedule.id}
                    className="animate-dash-in rounded-[var(--radius-xl)] border border-[var(--line)] bg-surface p-2.5 shadow-[var(--shadow-sm)] sm:p-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex min-w-0 items-start gap-2.5">
                        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[var(--primary-soft)] text-primary">
                          {schedule.type === "injection" || schedule.type === "iv" ? (
                            <Syringe className="h-5 w-5" aria-hidden />
                          ) : (
                            <Pill className="h-5 w-5" aria-hidden />
                          )}
                        </span>
                        <div className="min-w-0">
                          <p className="font-display text-lg text-heading">
                            {schedule.medicineName}
                            {schedule.dose ? <span className="font-sans text-base text-muted"> · {schedule.dose}</span> : null}
                          </p>
                          <p className="text-xs text-muted">
                            {titleCase(schedule.patientName)} · {plural(doses.length, "dose")} a day
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-1">
                        <TypePill type={schedule.type} />
                        {route ? (
                          <span className="rounded-full bg-paper-2 px-2 py-0.5 text-xs font-medium text-muted ring-1 ring-[var(--line)]">
                            {titleCase(route)}
                          </span>
                        ) : null}
                      </div>
                    </div>
                    <ul className="mt-2.5 flex flex-wrap gap-2">
                      {doses.map((d) => (
                        <li
                          key={d.key}
                          className="flex items-center gap-2 rounded-full border border-[var(--line)] bg-paper-2 py-1 pl-2.5 pr-1"
                        >
                          <span className="flex items-center gap-1 text-sm font-semibold tabular-nums text-heading">
                            <Clock className="h-3.5 w-3.5 text-muted" aria-hidden />
                            {d.timeLabel}
                          </span>
                          <DoseBadge status={d.status} />
                        </li>
                      ))}
                    </ul>
                    {schedule.notes ? (
                      <p className="mt-2 text-xs text-muted">{schedule.notes}</p>
                    ) : null}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      ) : null}

      {view !== "scheduled" ? (
        <section className="soft-panel rounded-[var(--radius-2xl)] p-2.5 md:p-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="font-display text-xl text-heading sm:text-2xl">Administered medicines</h2>
              <p className="text-xs text-muted">Recorded by the nurse at the time of giving.</p>
            </div>
            <span className="text-xs text-muted">{plural(filteredLogs.length, "entry", "entries")}</span>
          </div>
          {logs.length === 0 ? (
            <div className="mt-2">
              <EmptyState
                title="No medicine chart entries yet"
                description="Entries appear after the nurse records a dose for your patient."
              />
            </div>
          ) : filteredLogs.length === 0 ? (
            <div className="mt-2 rounded-[var(--radius-xl)] border border-dashed border-[var(--line-strong)] px-4 py-6 text-center">
              <p className="font-semibold text-heading">No doses in this date range</p>
              <button type="button" onClick={() => setRange("all")} className="btn btn-outline btn-sm mt-2">
                Show all dates
              </button>
            </div>
          ) : (
            <ol className="mt-2 space-y-2">
              {filteredLogs.map((m) => (
                <li
                  key={m.id}
                  className="animate-dash-in rounded-[var(--radius-xl)] border border-[var(--line)] bg-surface p-2.5 shadow-[var(--shadow-sm)] sm:p-3"
                >
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="mr-1 font-display text-lg text-heading">{m.medicineName}</p>
                    <TypePill type={m.type} />
                    <span className="inline-flex items-center gap-1 rounded-full bg-[var(--success-soft)] px-2 py-0.5 text-xs font-semibold text-success ring-1 ring-[var(--success)]/20">
                      <Check className="h-3 w-3" aria-hidden /> Administered
                    </span>
                  </div>
                  <dl className="mt-2 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
                    <Field label="Dose" value={m.dose || "—"} strong />
                    <Field label="Route" value={m.route ? titleCase(m.route) : "—"} />
                    <Field label="Given by" value={m.nurseName ? `Nurse ${m.nurseName}` : "Nurse"} Icon={UserRound} />
                    <Field label="Time" value={formatTimeLabel(m.timeGiven)} Icon={Clock} />
                  </dl>
                  {m.notes ? (
                    <div className="mt-2 flex gap-2 rounded-[var(--radius-lg)] border-l-4 border-[var(--info)] bg-[var(--info-soft)] px-3 py-2">
                      <Info className="mt-0.5 h-4 w-4 shrink-0 text-[var(--info)]" aria-hidden />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-heading">Nurse&apos;s note</p>
                        <p className="text-sm text-heading">{m.notes}</p>
                      </div>
                    </div>
                  ) : null}
                </li>
              ))}
            </ol>
          )}
        </section>
      ) : null}
    </div>
  );
}

function KpiCard({
  label,
  value,
  hint,
  Icon,
  tone,
}: {
  label: string;
  value: number;
  hint: string;
  Icon: typeof Clock;
  tone: string;
}) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-[var(--radius-xl)] border border-[var(--line)] bg-surface px-3.5 py-3 shadow-[var(--shadow-sm)]">
      <div className="min-w-0">
        <p className="text-xs font-semibold text-muted">{label}</p>
        <p className="font-display text-3xl leading-tight text-heading tabular-nums">{value}</p>
        <p className="truncate text-[11px] text-muted">{hint}</p>
      </div>
      <span className={cn("grid h-11 w-11 shrink-0 place-items-center rounded-2xl", tone)}>
        <Icon className="h-5 w-5" aria-hidden />
      </span>
    </div>
  );
}

function TypePill({ type }: { type: string }) {
  return (
    <span
      className={cn(
        "rounded-full px-2 py-0.5 text-xs font-semibold ring-1",
        TYPE_TONE[type] || TYPE_TONE.other,
      )}
    >
      {TYPE_LABEL[type] || titleCase(type)}
    </span>
  );
}

function DoseBadge({ status }: { status: DoseStatus }) {
  if (status === "given") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-[var(--success-soft)] px-2 py-0.5 text-xs font-semibold text-success">
        <Check className="h-3 w-3" aria-hidden /> Taken
      </span>
    );
  }
  if (status === "due") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-[var(--warning-soft)] px-2 py-0.5 text-xs font-semibold text-[var(--warning)]">
        <Clock className="h-3 w-3" aria-hidden /> Upcoming
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-[var(--danger-soft)] px-2 py-0.5 text-xs font-semibold text-danger">
      <AlertCircle className="h-3 w-3" aria-hidden /> Not recorded
    </span>
  );
}

function Field({
  label,
  value,
  strong = false,
  Icon,
}: {
  label: string;
  value: string;
  strong?: boolean;
  Icon?: typeof Clock;
}) {
  return (
    <div className="min-w-0 rounded-[var(--radius-md)] bg-paper-2 px-2.5 py-1.5">
      <dt className="flex items-center gap-1 text-[11px] text-muted">
        {Icon ? <Icon className="h-3 w-3" aria-hidden /> : null}
        {label}
      </dt>
      <dd className={cn("truncate text-heading", strong ? "font-semibold" : "font-medium")}>{value}</dd>
    </div>
  );
}
