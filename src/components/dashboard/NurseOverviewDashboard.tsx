import Link from "next/link";
import {
  Activity,
  ArrowRight,
  ClipboardList,
  FileText,
  MapPinned,
  NotebookPen,
  Sun,
  Moon,
  Syringe,
  UserRound,
  Wallet,
} from "lucide-react";
import type { ActivityEvent } from "@/lib/types";
import type { NurseDeskContext } from "@/lib/nurse-desk";
import { dutyProgress } from "@/lib/duty";
import { formatINR, cn } from "@/lib/utils";
import { formatDate, formatPhone } from "@/lib/format";
import { Panel } from "@/components/dashboard/DashboardShell";
import { NurseStatusPill } from "@/components/dashboard/NurseStatusPill";
import { NurseAttendancePrompt } from "@/components/dashboard/NurseAttendancePrompt";
import { AttendancePanel, MarkPresentTrigger } from "@/components/dashboard/AttendancePanel";
import { StatCard } from "@/components/ui/StatCard";
import { Badge } from "@/components/ui/Badge";
import { ListTile, ListTileHeader, ListTileMeta } from "@/components/ui/ListTile";

const launch = [
  { href: "/dashboard/nurse/duties", label: "Duties", icon: ClipboardList },
  { href: "/dashboard/nurse/attendance", label: "Present", icon: MapPinned },
  { href: "/dashboard/nurse/patients", label: "Patients", icon: UserRound },
  { href: "/dashboard/nurse/medications", label: "Medicine", icon: Syringe },
  { href: "/dashboard/nurse/notes", label: "Notes", icon: NotebookPen },
  { href: "/dashboard/nurse/reports", label: "Reports", icon: FileText },
  { href: "/dashboard/nurse/vitals", label: "Vitals", icon: Activity },
  { href: "/dashboard/nurse/salary", label: "Salary", icon: Wallet },
] as const;

export function NurseOverviewDashboard({
  desk,
  patientCount,
}: {
  desk: NurseDeskContext;
  patientCount: number;
  notifications: ActivityEvent[];
}) {
  const firstName = desk.user.name.split(" ")[0];
  const progress = desk.currentDuty
    ? dutyProgress(desk.history, desk.currentDuty.id, desk.today, desk.currentDuty.shift)
    : null;

  const nextAction = !desk.currentDuty
    ? {
        href: "/dashboard/nurse/duties",
        label: "View duties",
        hint: "No active duty on the floor right now",
      }
    : progress?.complete
      ? {
          href: "/dashboard/nurse/notes",
          label: "Add care note",
          hint: "AM + PM complete — log vitals for the family",
        }
      : progress?.nextSlot === "night" || progress?.nextSlot === "evening"
        ? {
            href: "/dashboard/nurse/attendance",
            label: "Mark night",
            hint: "Night check-in with GPS and photo",
          }
        : progress?.nextSlot === "visit"
          ? {
              href: "/dashboard/nurse/attendance",
              label: "Mark visit",
              hint: "Visit check-in with GPS and photo",
            }
          : {
              href: "/dashboard/nurse/attendance",
              label: "Mark morning",
              hint: "Morning check-in with GPS and photo",
            };

  const queue: {
    id: string;
    title: string;
    detail: string;
    href: string;
    tone: "warning" | "danger" | "primary";
    icon: typeof MapPinned;
  }[] = [];

  if (desk.pendingMedDuties > 0) {
    queue.push({
      id: "med",
      title: `${desk.pendingMedDuties} medicine log${desk.pendingMedDuties > 1 ? "s" : ""} due`,
      detail: "Schedules awaiting today’s MAR entry",
      href: "/dashboard/nurse/medications",
      tone: "warning",
      icon: Syringe,
    });
  }
  if (desk.pendingReports.length > 0) {
    queue.push({
      id: "rep",
      title: `${desk.pendingReports.length} care report${desk.pendingReports.length > 1 ? "s" : ""} open`,
      detail: "Today’s duties without a daily report",
      href: "/dashboard/nurse/reports",
      tone: "primary",
      icon: FileText,
    });
  }

  const doneToday = desk.todayDuties.filter((d) => {
    const p = dutyProgress(desk.history, d.id, desk.today, d.shift);
    return p.complete;
  }).length;
  const dutyPct =
    desk.todayDuties.length === 0
      ? 0
      : Math.round((doneToday / desk.todayDuties.length) * 100);

  const needsPresent = Boolean(desk.currentDuty && !progress?.complete);

  return (
    <div className="space-y-2">
      <NurseAttendancePrompt
        staffName={firstName}
        duty={desk.currentDuty ?? null}
        today={desk.today}
        pendingAttendance={needsPresent}
      />
      {desk.todayDuties.length > 0 ? (
        <AttendancePanel
          duties={desk.todayDuties}
          history={desk.history}
          modalOnly
        />
      ) : null}
      {needsPresent && desk.currentDuty ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border-2 border-warning/60 bg-[linear-gradient(120deg,rgba(245,158,11,0.14),rgba(239,68,68,0.08))] px-3.5 py-2.5 shadow-sm">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="relative flex h-3 w-3 shrink-0">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-warning opacity-75" />
              <span className="relative inline-flex h-3 w-3 rounded-full bg-warning" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-wide text-warning">
                Attendance Pending · Mark Present Now
              </p>
              <p className="truncate text-xs font-medium text-heading">
                {desk.currentDuty.patientName} · {desk.currentDuty.shift} shift — GPS &amp; photo check-in required
              </p>
            </div>
          </div>
          <MarkPresentTrigger className="btn btn-primary btn-sm shrink-0 shadow-sm">
            <MapPinned className="h-3.5 w-3.5" /> {nextAction.label} <ArrowRight className="h-3.5 w-3.5" />
          </MarkPresentTrigger>
        </div>
      ) : null}
      {/* Shift command hero */}
      <section className="nurse-hero p-3 md:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
              {formatDate(desk.today)}
            </p>
            <h1 className="font-display text-xl tracking-[-0.03em] text-heading md:text-2xl">
              Hello, {firstName}
            </h1>
            <p className="text-xs text-muted sm:text-sm">{nextAction.hint}</p>
          </div>
          <div className="flex items-center gap-2">
            {desk.staff ? (
              <Badge tone={desk.staff.status === "on-duty" ? "success" : "primary"}>
                {desk.staff.status}
              </Badge>
            ) : null}
            {needsPresent ? (
              <MarkPresentTrigger className="btn btn-primary btn-sm shrink-0">
                {nextAction.label}
                <ArrowRight className="h-4 w-4" />
              </MarkPresentTrigger>
            ) : (
              <Link href={nextAction.href} className="btn btn-primary btn-sm shrink-0">
                {nextAction.label}
                <ArrowRight className="h-4 w-4" />
              </Link>
            )}
          </div>
        </div>

        <div className="mt-2.5">
          <div
            className={cn(
              "nurse-hero-chip",
              needsPresent && "ring-2 ring-warning/50",
              !needsPresent && desk.currentDuty && "ring-1 ring-success/40",
            )}
          >
            {!desk.currentDuty ? (
              <div className="py-2">
                <p className="text-sm font-semibold text-heading">No current duty</p>
                <p className="mt-0.5 text-xs text-muted">
                  Assigned active bookings appear here with AM/PM progress.
                </p>
                <Link href="/dashboard/nurse/duties" className="btn btn-outline btn-sm mt-2">
                  Open duty board
                </Link>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">
                      Current duty
                    </p>
                    <p className="font-name mt-0.5 text-xl text-heading">
                      {desk.currentDuty.patientName}
                    </p>
                    <p className="mt-0.5 text-xs text-muted">
                      {desk.currentDuty.careType} · {desk.currentDuty.shift} ·{" "}
                      {desk.currentDuty.id}
                    </p>
                    <p className="mt-0.5 line-clamp-1 text-xs text-muted">
                      {desk.currentDuty.address}
                      {desk.currentDuty.phone ? ` · ${formatPhone(desk.currentDuty.phone)}` : ""}
                    </p>
                  </div>
                  <Badge
                    tone={desk.currentDuty.status === "active" ? "success" : "primary"}
                  >
                    {desk.currentDuty.status}
                  </Badge>
                </div>

                <div className="mt-2.5 grid grid-cols-2 gap-2">
                  <SlotCard
                    icon={<Sun className="h-4 w-4" />}
                    label="Morning"
                    done={!!progress?.morningDone}
                    active={progress?.nextSlot === "morning"}
                  />
                  <SlotCard
                    icon={<Moon className="h-4 w-4" />}
                    label="Night"
                    done={!!progress?.eveningDone}
                    active={progress?.nextSlot === "evening" || progress?.nextSlot === "night"}
                  />
                </div>

                <div className="mt-2.5 flex flex-wrap gap-2">
                  {desk.currentDuty.phone ? (
                    <a href={`tel:${desk.currentDuty.phone}`} className="btn btn-outline btn-sm">
                      Call family
                    </a>
                  ) : null}
                  {desk.currentDuty.patientId ? (
                    <Link
                      href={`/dashboard/nurse/patients/${desk.currentDuty.patientId}`}
                      className="btn btn-outline btn-sm"
                    >
                      Patient
                    </Link>
                  ) : null}
                  <Link href="/dashboard/nurse/medications" className="btn btn-ghost btn-sm">
                    Medicine
                  </Link>
                </div>
              </>
            )}
          </div>
        </div>
      </section>

      {/* KPIs */}
      <div className="dash-grid-stats cols-4">
        <StatCard
          label="Attendance"
          value={
            desk.todayAttendanceCount === 0
              ? "Pending"
              : desk.attendanceComplete
                ? "Done"
                : `${desk.todayAttendanceCount}/2`
          }
          tone={desk.attendanceComplete ? "success" : "warning"}
          icon={<MapPinned className="h-4 w-4" />}
        />
        <StatCard
          label="Today’s duties"
          value={`${doneToday}/${desk.todayDuties.length}`}
          tone="primary"
          icon={<ClipboardList className="h-4 w-4" />}
          hint={`${dutyPct}% complete`}
        />
        <StatCard
          label="Month earned"
          value={formatINR(desk.monthEarned)}
          tone="success"
          icon={<Wallet className="h-4 w-4" />}
          hint={`Paid ${formatINR(desk.monthPaid)}`}
        />
        <StatCard
          label="Patients"
          value={String(patientCount)}
          tone="primary"
          icon={<UserRound className="h-4 w-4" />}
          hint={`${desk.upcomingDuties.length} upcoming`}
        />
      </div>

      {/* Priority queue + launch */}
      <div className={cn("grid gap-2", queue.length > 0 && "lg:grid-cols-[1.1fr_0.9fr]")}>
        {queue.length > 0 ? (
        <Panel title="To do" subtitle="Finish these today">
          {(
            <div className="space-y-1.5">
              {queue.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.id}
                    href={item.href}
                    className="flex items-center gap-2.5 rounded-[var(--radius-lg)] border border-[var(--line)] bg-paper-2/50 px-2.5 py-2 transition hover:border-primary/30 hover:bg-[var(--secondary)]"
                  >
                    <span
                      className={cn(
                        "grid h-9 w-9 shrink-0 place-items-center rounded-xl",
                        item.tone === "warning" && "bg-[var(--warning-soft)] text-warning",
                        item.tone === "danger" && "bg-[var(--danger-soft)] text-danger",
                        item.tone === "primary" && "bg-[var(--primary-soft)] text-primary",
                      )}
                    >
                      <Icon className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-heading">{item.title}</p>
                      <p className="truncate text-xs text-muted">{item.detail}</p>
                    </div>
                    <ArrowRight className="h-4 w-4 shrink-0 text-muted" />
                  </Link>
                );
              })}
            </div>
          )}
        </Panel>
        ) : null}

        <Panel title="Quick actions" subtitle="Open your tools">
          <div className="grid grid-cols-4 gap-1.5">
            {launch.map((a) => {
              const Icon = a.icon;
              return (
                <Link
                  key={a.href}
                  href={a.href}
                  className="flex flex-col items-center gap-1 rounded-[var(--radius-lg)] border border-[var(--line)] bg-paper-2/40 px-1.5 py-2.5 text-center transition hover:border-primary/25 hover:bg-[var(--secondary)]"
                >
                  <span className="grid h-8 w-8 place-items-center rounded-lg bg-primary/10 text-primary">
                    <Icon className="h-3.5 w-3.5" />
                  </span>
                  <span className="text-[10px] font-semibold text-heading sm:text-[11px]">
                    {a.label}
                  </span>
                </Link>
              );
            })}
          </div>
        </Panel>
      </div>

      {/* Today board — only when there is more than the current duty */}
      {desk.todayDuties.length > 1 ? (
      <Panel
        title="Today’s duties"
        subtitle={`${desk.todayDuties.length} assigned · ${doneToday} complete`}
        action={
          <Link href="/dashboard/nurse/duties" className="btn btn-ghost btn-sm">
            View all
          </Link>
        }
      >
        {(
          <div className="space-y-1.5">
            {desk.todayDuties.slice(0, 6).map((d) => {
              const p = dutyProgress(desk.history, d.id, desk.today, d.shift);
              const step = p.complete ? 2 : p.morningDone ? 1 : 0;
              return (
                <div
                  key={d.id}
                  className="rounded-[var(--radius-lg)] border border-[var(--line)] bg-surface p-2.5 animate-dash-in"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-name text-lg text-heading">{d.patientName}</p>
                        <Badge tone={d.status === "active" ? "success" : "primary"}>
                          {d.status}
                        </Badge>
                        {d.priority === "urgent" ? <Badge tone="danger">Urgent</Badge> : null}
                      </div>
                      <ListTileMeta>
                        {d.careType} · {d.shift}
                        {d.area ? ` · ${d.area}` : ""}
                      </ListTileMeta>
                    </div>
                    <div className="flex gap-1.5">
                      <NurseStatusPill label="Morning" ok={p.morningDone} compact />
                      <NurseStatusPill label="Night" ok={p.eveningDone} compact />
                    </div>
                  </div>
                  <div className="mt-2 flex gap-1">
                    {[0, 1].map((i) => (
                      <span
                        key={i}
                        className={cn(
                          "h-1.5 flex-1 rounded-full",
                          step > i ? "bg-primary" : "bg-paper-2",
                        )}
                      />
                    ))}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <Link href="/dashboard/nurse/attendance" className="btn btn-outline btn-sm">
                      Check in
                    </Link>
                    {d.patientId ? (
                      <Link
                        href={`/dashboard/nurse/patients/${d.patientId}`}
                        className="btn btn-ghost btn-sm"
                      >
                        View
                      </Link>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Panel>
      ) : null}

      {desk.upcomingDuties.length > 0 ? (
        <Panel
          title="Upcoming shifts"
          subtitle="Starts after today"
          action={
            <Link href="/dashboard/nurse/schedule" className="btn btn-ghost btn-sm">
              Schedule
            </Link>
          }
        >
          {(
            <div className="space-y-1.5">
              {desk.upcomingDuties.slice(0, 5).map((d) => (
                <ListTile key={d.id}>
                  <ListTileHeader>
                    <div>
                      <p className="font-semibold text-heading">{d.patientName}</p>
                      <ListTileMeta>
                        {d.careType} · starts {formatDate(d.startDate)}
                        {d.area ? ` · ${d.area}` : ""}
                      </ListTileMeta>
                    </div>
                    <Badge tone="neutral">{d.status}</Badge>
                  </ListTileHeader>
                </ListTile>
              ))}
            </div>
          )}
        </Panel>
      ) : null}
    </div>
  );
}

function SlotCard({
  icon,
  label,
  done,
  active,
}: {
  icon: React.ReactNode;
  label: string;
  done: boolean;
  active: boolean;
}) {
  return (
    <div
      className={cn(
        "rounded-[var(--radius-lg)] border px-3 py-2.5",
        done && "border-success/30 bg-[var(--success-soft)]",
        active && !done && "border-primary/35 bg-[var(--primary-soft)]",
        !done && !active && "border-[var(--line)] bg-surface/70",
      )}
    >
      <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">
        {icon}
        {label}
      </p>
      <p className="mt-1 text-sm font-semibold text-heading">
        {done ? "Done" : active ? "Next up" : "Waiting"}
      </p>
    </div>
  );
}