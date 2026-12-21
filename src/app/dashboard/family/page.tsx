import Link from "next/link";
import {
  Activity,
  ArrowRight,
  BadgeCheck,
  CalendarClock,
  CheckCircle2,
  Clock3,
  CreditCard,
  HeartPulse,
  MessageCircle,
  NotebookPen,
  Phone,
  PlusCircle,
  Radio,
  Syringe,
  Wallet,
} from "lucide-react";
import { getSession } from "@/lib/auth";
import { readDb } from "@/lib/db";
import { dutyProgress, todayDutyDate } from "@/lib/duty";
import { formatDate, formatDateTime, titleCase } from "@/lib/format";
import { formatMarkTime } from "@/lib/nurse-worklist";
import { formatINR } from "@/lib/utils";
import { formatTimeLabel, istDayKey } from "@/lib/family-live";
import { waLink } from "@/lib/whatsapp";
import { Panel } from "@/components/dashboard/DashboardShell";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { ListTile, ListTileHeader, ListTileMeta } from "@/components/ui/ListTile";

function formatHeroDay(iso: string) {
  const d = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
}

export default async function FamilyDashboardPage() {
  const user = await getSession();
  const db = await readDb();
  const today = todayDutyDate();
  const bookings = db.bookings.filter((b) => b.familyUserId === user?.id);
  const bookingIds = new Set(bookings.map((b) => b.id));
  const notes = db.careNotes.filter((n) => bookingIds.has(n.bookingId));
  const invoices = db.invoices.filter((i) => bookingIds.has(i.bookingId));
  const outstanding = invoices.reduce((s, i) => s + (i.amount - i.paid), 0);
  const active = bookings.filter((b) => b.status === "active" || b.status === "assigned");
  const primary = active[0] || bookings[0];
  const nurse = primary
    ? db.staff.find((s) => s.id === primary.assignedStaffId)
    : undefined;
  const progress = primary ? dutyProgress(db.attendance, primary.id, today, primary.shift) : null;
  const latestNote = notes[0];

  const morningTime = formatMarkTime(progress?.morning?.createdAt);
  const eveningTime = formatMarkTime(progress?.evening?.createdAt);
  const heroLocation = titleCase(primary?.area || primary?.address || "");
  const activeCount = bookings.filter((b) => b.status === "active").length;
  const todayKey = istDayKey(new Date());
  const notesToday = notes.filter((n) => istDayKey(n.createdAt) === todayKey).length;
  const lastNoteAt = [...notes].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]?.createdAt;

  return (
    <div className="dash-stack pb-14 sm:pb-0">
      <PageHeader
        eyebrow="Family care portal"
        title="Care overview"
        subtitle="See your loved one’s nurse, today’s duty status, updates, and billing at a glance."
        action={
          <Link href="/book" className="btn btn-primary hidden sm:inline-flex">
            <PlusCircle className="h-4 w-4" /> Request more care
          </Link>
        }
      />

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <KpiCard
          label="Active bookings"
          value={String(activeCount)}
          sub={activeCount > 0 ? "Ongoing care" : "No active care"}
          subTone={activeCount > 0 ? "text-primary" : "text-muted"}
          Icon={HeartPulse}
          iconTone="bg-[var(--primary-soft)] text-primary"
        />
        <KpiCard
          label="Care notes"
          value={String(notes.length)}
          sub={
            notesToday > 0
              ? "Updated today"
              : lastNoteAt
                ? `Last update ${formatTimeLabel(lastNoteAt)}`
                : "No notes yet"
          }
          subTone={notesToday > 0 ? "text-success" : "text-muted"}
          Icon={NotebookPen}
          iconTone="bg-[var(--info-soft)] text-[var(--info)]"
        />
        <KpiCard
          label="Amount due"
          value={formatINR(outstanding)}
          sub={outstanding > 0 ? "Payment pending" : "✓ No pending dues"}
          subTone={outstanding > 0 ? "text-[var(--warning)]" : "text-success"}
          Icon={Wallet}
          iconTone={
            outstanding > 0
              ? "bg-[var(--warning-soft)] text-[var(--warning)]"
              : "bg-[var(--success-soft)] text-success"
          }
        />
      </div>

      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        {[
          { href: "/dashboard/family/live", label: "Live care", sub: "Check-in & vitals", icon: Radio },
          { href: "/dashboard/family/updates", label: "Updates", sub: "Shift notes & logs", icon: Activity },
          { href: "/dashboard/family/medications", label: "Medicine", sub: "Schedule & MAR", icon: Syringe },
          { href: "/dashboard/family/billing", label: "Billing", sub: "Invoices & UPI", icon: CreditCard },
        ].map((a) => {
          const Icon = a.icon;
          return (
            <Link
              key={a.href}
              href={a.href}
              className="group soft-panel flex min-h-[4.25rem] min-w-0 items-center gap-2.5 rounded-[var(--radius-xl)] p-3 transition hover:-translate-y-0.5 hover:border-[var(--line-strong)] hover:shadow-[var(--shadow-md)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)] sm:p-3.5"
            >
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary transition group-hover:bg-primary group-hover:text-white">
                <Icon className="h-4 w-4" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-heading">{a.label}</span>
                <span className="block truncate text-xs text-muted">{a.sub}</span>
              </span>
              <ArrowRight
                className="hidden h-4 w-4 shrink-0 -translate-x-1 text-primary opacity-0 transition group-hover:translate-x-0 group-hover:opacity-100 sm:block"
                aria-hidden
              />
            </Link>
          );
        })}
      </div>

      {primary ? (
        <section className="relative overflow-hidden rounded-[var(--radius-2xl)] bg-[#0d2130] p-4 text-white md:p-5">
          <div className="pointer-events-none absolute -right-10 top-0 h-40 w-40 rounded-full bg-primary/25 blur-3xl" />
          <div className="relative space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <h2 className="font-name text-2xl font-bold tracking-[-0.02em] sm:text-3xl">
                  {titleCase(primary.patientName)}
                </h2>
                <p className="mt-1 text-sm text-white/70">
                  {[formatHeroDay(today), primary.careType, primary.shift, heroLocation]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
              <Badge tone={primary.status === "active" ? "success" : "primary"} className="!normal-case">
                {titleCase(primary.status)}
              </Badge>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white/8 px-3 py-2.5">
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-full bg-white/15 text-sm font-semibold">
                  {nurse?.photoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={nurse.photoUrl} alt="" className="h-full w-full object-cover" />
                  ) : (
                    (nurse?.name || "?").slice(0, 1)
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] text-white/60">Assigned nurse</p>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="font-name truncate text-base font-semibold">
                      {nurse ? titleCase(nurse.name) : "Assigning soon"}
                    </p>
                    {nurse ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300 ring-1 ring-emerald-300/30">
                        <BadgeCheck className="h-3 w-3" aria-hidden /> Verified staff
                      </span>
                    ) : null}
                  </div>
                  <p className="text-xs text-white/60">{nurse?.role || "Pending assignment"}</p>
                </div>
              </div>
              {nurse?.phone ? (
                <div className="flex w-full flex-wrap gap-2 sm:w-auto">
                  <a
                    href={`tel:${nurse.phone.replace(/[^\d+]/g, "")}`}
                    className="btn btn-sm flex-1 !border-white/20 !bg-white/10 !text-white hover:!bg-white/20 sm:flex-none"
                  >
                    <Phone className="h-3.5 w-3.5" /> Call nurse
                  </a>
                  <a
                    href={waLink(nurse.phone, `Hello ${titleCase(nurse.name)}, checking on ${titleCase(primary.patientName)}'s care today.`)}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={`WhatsApp ${titleCase(nurse.name)}`}
                    title="WhatsApp nurse"
                    className="btn btn-sm !border-[#25D366]/40 !bg-[#25D366]/15 !text-[#7ef0a8] hover:!bg-[#25D366]/25"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    <span className="sm:hidden">WhatsApp</span>
                  </a>
                </div>
              ) : null}
            </div>

            <div className="grid gap-2 sm:grid-cols-3">
              <ShiftTile
                label="Morning shift"
                state={progress?.morningDone ? "done" : "pending"}
                value={progress?.morningDone ? `Checked in${morningTime ? ` · ${morningTime}` : ""}` : "Pending"}
              />
              <ShiftTile
                label="Night shift"
                state={progress?.eveningDone ? "done" : progress?.morningDone ? "pending" : "scheduled"}
                value={
                  progress?.eveningDone
                    ? `Checked in${eveningTime ? ` · ${eveningTime}` : ""}`
                    : progress?.morningDone
                      ? "Pending"
                      : "Scheduled"
                }
              />
              <ShiftTile
                label="Today’s duty"
                state={progress?.complete ? "done" : progress?.morningDone ? "active" : "idle"}
                value={
                  progress?.complete
                    ? "Completed"
                    : progress?.morningDone
                      ? "In progress"
                      : "Not started"
                }
              />
            </div>

            <div className="flex flex-wrap gap-2 pt-0.5">
              <Link href="/dashboard/family/live" className="btn btn-primary">
                <HeartPulse className="h-4 w-4" /> View live care
              </Link>
              <Link
                href="/dashboard/family/updates"
                className="btn !border !border-white/25 !bg-white/10 !text-white hover:!bg-white/20"
              >
                <Activity className="h-4 w-4" /> View updates
              </Link>
            </div>
          </div>
        </section>
      ) : null}

      <Panel title="Care bookings" subtitle="All bookings linked to your family account.">
        {bookings.length === 0 ? (
          <div className="space-y-2">
            <EmptyState
              title="No bookings yet"
              description="Request nursing care to start tracking your loved one’s duty status."
            />
            <div className="flex justify-center">
              <Link href="/book" className="btn btn-primary">
                Request care
              </Link>
            </div>
          </div>
        ) : (
          <div className="space-y-1.5">
            {bookings.map((b) => {
              const s = db.staff.find((x) => x.id === b.assignedStaffId);
              return (
                <ListTile key={b.id} className="animate-dash-in">
                  <ListTileHeader>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-name text-base font-semibold text-heading">
                          {titleCase(b.patientName)}
                        </p>
                        <Badge
                          tone={
                            b.status === "active"
                              ? "success"
                              : b.status === "pending"
                                ? "warning"
                                : "primary"
                          }
                          className="!normal-case"
                        >
                          {titleCase(b.status)}
                        </Badge>
                      </div>
                      <ListTileMeta>
                        {b.careType} · {b.shift} · Started {formatDate(b.startDate)}
                      </ListTileMeta>
                      <p className="mt-1.5 text-sm text-heading">
                        Nurse: {s ? titleCase(s.name) : "Assigning soon"}
                        {s?.phone ? ` · ${s.phone}` : ""}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <p className="text-sm font-semibold text-primary">{formatINR(b.amount)}/day</p>
                      <Link
                        href="/dashboard/family/live"
                        className="group inline-flex items-center gap-1 text-xs font-semibold text-muted transition hover:text-primary"
                      >
                        Manage booking
                        <ArrowRight className="h-3 w-3 transition group-hover:translate-x-0.5" aria-hidden />
                      </Link>
                    </div>
                  </ListTileHeader>
                </ListTile>
              );
            })}
          </div>
        )}
      </Panel>

      {latestNote ? (
        <Panel
          title="Latest family update"
          action={
            <Link href="/dashboard/family/updates" className="btn btn-ghost btn-sm">
              All updates
            </Link>
          }
        >
          <p className="text-xs text-muted">
            {latestNote.bookingId} · {formatDateTime(latestNote.createdAt)}
          </p>
          <p className="mt-1.5 text-sm text-muted">
            BP {latestNote.vitals.bp || "—"} · Sugar {latestNote.vitals.sugar || "—"} · Pulse{" "}
            {latestNote.vitals.pulse || "—"}
          </p>
          <p className="mt-2 text-sm leading-relaxed text-heading">{latestNote.notes}</p>
        </Panel>
      ) : null}

      <Link
        href="/book"
        className="btn btn-primary fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] right-3 z-30 h-12 rounded-full px-4 shadow-[var(--shadow-md)] sm:hidden"
      >
        <PlusCircle className="h-4 w-4" /> Request care
      </Link>
    </div>
  );
}

function ShiftTile({
  label,
  value,
  state,
}: {
  label: string;
  value: string;
  state: "done" | "pending" | "active" | "scheduled" | "idle";
}) {
  const dot =
    state === "done"
      ? "bg-emerald-400"
      : state === "pending"
        ? "bg-amber-400"
        : state === "active" || state === "scheduled"
          ? "bg-sky-400"
          : "bg-slate-400";
  return (
    <div
      className={`min-h-[4.25rem] rounded-2xl px-3.5 py-3 ${
        state === "done"
          ? "bg-emerald-500/15 ring-1 ring-emerald-400/30"
          : state === "pending"
            ? "bg-amber-400/15 ring-1 ring-amber-300/30"
            : state === "active" || state === "scheduled"
              ? "bg-sky-400/10 ring-1 ring-sky-300/25"
              : "bg-white/8 ring-1 ring-white/10"
      }`}
    >
      <p className="flex items-center gap-1.5 text-[11px] font-semibold text-white/65">
        <span className="relative flex h-2 w-2">
          {state === "pending" || state === "active" ? (
            <span className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-60 ${dot}`} />
          ) : null}
          <span className={`relative inline-flex h-2 w-2 rounded-full ${dot}`} />
        </span>
        {label}
      </p>
      <p className="mt-1 inline-flex items-center gap-1.5 text-sm font-semibold text-white">
        {state === "done" ? (
          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300" />
        ) : state === "pending" ? (
          <Clock3 className="h-3.5 w-3.5 text-amber-300" />
        ) : state === "scheduled" ? (
          <CalendarClock className="h-3.5 w-3.5 text-sky-300" />
        ) : null}
        {value}
      </p>
    </div>
  );
}

function KpiCard({
  label,
  value,
  sub,
  subTone,
  Icon,
  iconTone,
}: {
  label: string;
  value: string;
  sub: string;
  subTone: string;
  Icon: typeof Activity;
  iconTone: string;
}) {
  return (
    <div className="soft-panel flex items-start justify-between gap-3 rounded-[var(--radius-xl)] px-3.5 py-3 transition hover:-translate-y-0.5 hover:shadow-[var(--shadow-md)]">
      <div className="min-w-0">
        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">{label}</p>
        <p className="font-display mt-0.5 text-2xl leading-tight text-heading tabular-nums">{value}</p>
        <p className={`mt-0.5 truncate text-xs font-medium ${subTone}`}>{sub}</p>
      </div>
      <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${iconTone}`}>
        <Icon className="h-5 w-5" aria-hidden />
      </span>
    </div>
  );
}
