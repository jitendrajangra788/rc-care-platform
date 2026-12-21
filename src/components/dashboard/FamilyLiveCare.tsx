"use client";
import { reloadAfterSave } from "@/lib/client-refresh";

import { FormEvent, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Droplet,
  HeartPulse,
  ImageOff,
  ListChecks,
  MapPin,
  MessageCircle,
  Phone,
  Pill,
  RotateCw,
  ShieldAlert,
  Thermometer,
  UserCheck,
  Wallet,
} from "lucide-react";
import type {
  Attendance,
  Booking,
  CareNote,
  Invoice,
  MedSchedule,
  MedicationLog,
  Staff,
} from "@/lib/types";
import { dutyProgress, isSingleShift, todayDutyDate } from "@/lib/duty";
import { resolveShiftTimes } from "@/lib/schedule";
import { titleCase } from "@/lib/format";
import { formatClock, formatMarkTime, plural } from "@/lib/nurse-worklist";
import {
  formatShortDay,
  formatTimeLabel,
  istDayKey,
  locationLabel,
  medicineGivenTitle,
  medicineToday,
  photoAlt,
  photoCaption,
  routeLabel,
  shiftName,
  vitalStatus,
  type VitalKind,
} from "@/lib/family-live";
import { Drawer } from "@/components/ui/Drawer";
import { cn, formatINR } from "@/lib/utils";
import { waLink, waTemplates } from "@/lib/whatsapp";
import { toast } from "@/components/ui/toast";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Alert } from "@/components/ui/Alert";

export function FamilyLiveCare({
  bookings,
  staff,
  attendance,
  notes,
  medications,
  schedules,
  invoices,
}: {
  bookings: Booking[];
  staff: Staff[];
  attendance: Attendance[];
  notes: CareNote[];
  medications: MedicationLog[];
  schedules: MedSchedule[];
  invoices: Invoice[];
}) {
  const today = todayDutyDate();
  const [bookingId, setBookingId] = useState(bookings[0]?.id || "");
  const [sosOpen, setSosOpen] = useState(false);
  const [sosSending, setSosSending] = useState(false);
  const selected = bookings.find((b) => b.id === bookingId) || bookings[0];
  const nurse = staff.find((s) => s.id === selected?.assignedStaffId);
  const progress = useMemo(
    () => (selected ? dutyProgress(attendance, selected.id, today, selected.shift) : null),
    [attendance, selected, today],
  );
  const [showAllPhotos, setShowAllPhotos] = useState(false);
  const [lightboxId, setLightboxId] = useState<string | null>(null);
  const staffName = (id: string | undefined) =>
    id ? staff.find((s) => s.id === id || s.userId === id)?.name : undefined;
  const photos = attendance
    .filter((a) => a.bookingId === selected?.id && a.photoUrl)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const visiblePhotos = showAllPhotos ? photos : photos.slice(0, 6);
  const lightbox = photos.find((p) => p.id === lightboxId) || null;
  const vitals = notes
    .filter((n) => n.bookingId === selected?.id)
    .slice(0, 8)
    .reverse();
  const timeline = useMemo(() => {
    if (!selected) return [];
    const nameOf = (id: string) => staff.find((s) => s.id === id || s.userId === id)?.name;
    const items: { id: string; at: string; title: string; detail: string; tone: string }[] = [];
    for (const a of attendance.filter((x) => x.bookingId === selected.id)) {
      const who = nameOf(a.staffId);
      items.push({
        id: `a-${a.id}`,
        at: a.createdAt,
        title: `${shiftName(a.type)} check-in`,
        detail: [who ? `Nurse ${who} arrived` : "Nurse arrived", locationLabel(a)].join(" · "),
        tone: "bg-success",
      });
    }
    for (const n of notes.filter((x) => x.bookingId === selected.id)) {
      const who = nameOf(n.nurseId);
      items.push({
        id: `n-${n.id}`,
        at: n.createdAt,
        title: "Care update",
        detail: [n.notes, who ? `by ${who}` : ""].filter(Boolean).join(" · "),
        tone: "bg-primary",
      });
    }
    for (const m of medications.filter((x) => x.bookingId === selected.id)) {
      const who = nameOf(m.staffId);
      items.push({
        id: `m-${m.id}`,
        at: m.timeGiven,
        title: medicineGivenTitle(m),
        detail: [routeLabel(m.route), who ? `by ${who}` : ""].filter(Boolean).join(" · "),
        tone: "bg-[var(--warning)]",
      });
    }
    return items.sort((a, b) => b.at.localeCompare(a.at)).slice(0, 12);
  }, [attendance, notes, medications, selected, staff]);

  async function raiseSos(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!selected) return;
    setSosSending(true);
    const fd = new FormData(e.currentTarget);
    const res = await fetch("/api/extra", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        resource: "sos",
        bookingId: selected.id,
        message: fd.get("message"),
      }),
    });
    const data = await res.json();
    setSosSending(false);
    if (!res.ok) {
      toast.error("SOS failed", data.error);
      return;
    }
    toast.success("SOS sent to care desk");
    e.currentTarget.reset();
    setSosOpen(false);
    reloadAfterSave();
  }

  if (!selected) {
    return (
      <EmptyState
        title="No bookings linked yet"
        description="Request care to start viewing live duty status and nurse updates."
      />
    );
  }

  const inv = invoices.find((i) => i.bookingId === selected.id);
  const upi = selected.upiId || "roshancare@upi";
  const due = inv ? inv.amount - inv.paid : 0;
  const bookingMeds = medications.filter((m) => m.bookingId === selected.id);
  const medsToday = medicineToday(
    schedules.filter((s) => s.bookingId === selected.id),
    bookingMeds,
  );
  const matchedLogIds = new Set(medsToday.flatMap((m) => m.doses.map((d) => d.log?.id).filter(Boolean)));
  const todayKey = istDayKey(new Date());
  const extraGivenToday = bookingMeds.filter(
    (m) => istDayKey(m.timeGiven) === todayKey && !matchedLogIds.has(m.id),
  );
  const todayMarks = attendance
    .filter((a) => a.bookingId === selected.id && (a.dutyDate || a.createdAt.slice(0, 10)) === today)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const firstArrival = todayMarks[0];
  const arrivedBy = staffName(firstArrival?.staffId) || nurse?.name;
  const expectedStart = formatClock(resolveShiftTimes(selected).start);
  const single = isSingleShift(selected.shift);
  const hasUpdatesToday = timeline.some((t) => istDayKey(t.at) === todayKey);
  const shiftText = SHIFT_LABELS[selected.shift] || selected.shift;
  const allDoses = medsToday.flatMap((m) => m.doses);
  const dosesGiven = allDoses.filter((d) => d.status === "given").length + extraGivenToday.length;
  const dosesTotal = allDoses.length + extraGivenToday.length;
  const dosesMissing = allDoses.filter((d) => d.status === "missing").length;
  const updatesToday = timeline.filter((t) => istDayKey(t.at) === todayKey).length;
  const latestVitals = [...notes]
    .filter((n) => n.bookingId === selected.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  const latestStatuses = latestVitals
    ? TREND_VITALS.map((v) => vitalStatus(v.kind, latestVitals.vitals[v.kind])).filter(Boolean)
    : [];
  const vitalsSummary =
    latestStatuses.length === 0 ? "—" : latestStatuses.includes("check") ? "Needs a look" : "All normal";
  const lastUpdated = timeline[0]?.at;
  const deskWa = waLink("7073231360", `Hello Roshan Care, I have a question about ${selected.patientName}'s care.`);

  return (
    <div className="dash-stack">
      {bookings.length > 1 ? (
      <div className="flex flex-wrap gap-2">
        {bookings.map((b) => (
          <button
            key={b.id}
            type="button"
            onClick={() => setBookingId(b.id)}
            className={cn(
              "btn btn-sm",
              b.id === selected.id ? "btn-primary" : "btn-outline",
            )}
          >
            {b.patientName}
          </button>
        ))}
      </div>
      ) : null}

      <section id="lc-overview" className="soft-panel scroll-mt-24 overflow-hidden rounded-[var(--radius-2xl)] p-0">
        <div className="flex flex-wrap items-center justify-between gap-2 bg-gradient-to-r from-[var(--primary-soft)] via-surface to-surface px-3 py-2 md:px-4">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-surface px-2.5 py-1 text-xs font-semibold text-success shadow-[var(--shadow-sm)]">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success opacity-60" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-success" />
            </span>
            Live care
          </span>
          <span className="text-xs text-muted">
            {lastUpdated ? `Last update ${formatTimeLabel(lastUpdated)}` : "No updates yet"}
          </span>
        </div>
        <div className="p-2.5 md:p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex min-w-0 items-start gap-3">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-primary text-lg font-semibold text-white shadow-[var(--shadow-sm)] sm:h-14 sm:w-14">
              {titleCase(selected.patientName).split(/\s+/).map((p) => p[0]).slice(0, 2).join("")}
            </span>
          <div className="min-w-0">
            <p className="text-sm font-medium text-primary">Today · {formatShortDay(today)}</p>
            <h2 className="font-name mt-1 text-2xl text-heading sm:text-3xl">{titleCase(selected.patientName)}</h2>
            <p className="mt-1 text-sm text-muted">
              {[selected.careType, shiftText, selected.address ? titleCase(selected.address) : ""]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>
          </div>
          <Badge
            tone={selected.status === "active" ? "success" : "primary"}
            className="normal-case tracking-normal"
          >
            {selected.status === "active" ? "Care active" : titleCase(selected.status)}
          </Badge>
        </div>

        <div
          className={cn(
            "mt-2 flex items-start gap-2 rounded-[var(--radius-xl)] px-3 py-2.5",
            firstArrival ? "bg-[var(--success-soft)]" : "bg-[var(--warning-soft)]",
          )}
          role="status"
        >
          {firstArrival ? (
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-success" aria-hidden />
          ) : (
            <Clock className="mt-0.5 h-5 w-5 shrink-0 text-[var(--warning)]" aria-hidden />
          )}
          <p className="text-base font-semibold text-heading">
            {firstArrival
              ? `${arrivedBy ? `Nurse ${arrivedBy}` : "Nurse"} arrived at ${formatMarkTime(firstArrival.createdAt)}`
              : `Nurse has not arrived yet${expectedStart ? ` (expected ${expectedStart})` : ""}`}
          </p>
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-2 rounded-[var(--radius-xl)] bg-paper-2 p-4">
          <div className="grid h-12 w-12 place-items-center overflow-hidden rounded-full bg-primary/10 text-sm font-semibold text-primary">
            {nurse?.photoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={nurse.photoUrl} alt="" className="h-full w-full object-cover" />
            ) : (
              (nurse?.name || "?").slice(0, 1)
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs text-muted">Assigned nurse</p>
            <p className="font-name text-lg text-heading">{nurse?.name || "Assigning soon"}</p>
            <p className="text-sm text-muted">
              {nurse?.role || "Pending"}
              {nurse?.phone ? ` · ${nurse.phone}` : ""}
            </p>
          </div>
          <div className="flex w-full flex-wrap gap-1.5 sm:w-auto">
            {nurse?.phone ? (
              <a href={`tel:${nurse.phone}`} className="btn btn-primary btn-sm h-9 flex-1 sm:flex-none">
                <Phone className="h-4 w-4" aria-hidden /> Call nurse
              </a>
            ) : null}
            <a
              href={deskWa}
              target="_blank"
              rel="noreferrer"
              className="btn btn-outline btn-sm h-9 flex-1 sm:flex-none"
            >
              <MessageCircle className="h-4 w-4" aria-hidden /> Message desk
            </a>
          </div>
        </div>

        {single ? null : (
          <div className="mt-2 grid gap-2 sm:grid-cols-3">
            <StatusCard
              label="Morning shift"
              ok={Boolean(progress?.morningDone)}
              text={
                progress?.morning
                  ? `Arrived · ${formatMarkTime(progress.morning.createdAt)}`
                  : "Not arrived yet"
              }
            />
            <StatusCard
              label="Night shift"
              ok={Boolean(progress?.eveningDone)}
              text={
                progress?.evening
                  ? `Arrived · ${formatMarkTime(progress.evening.createdAt)}`
                  : progress?.morningDone
                    ? "Due later today"
                    : "Starts after morning shift"
              }
            />
            <StatusCard
              label="Today's duty"
              ok={Boolean(progress?.complete)}
              text={progress?.complete ? "Completed" : progress?.morningDone ? "In progress" : "Not started"}
            />
          </div>
        )}
        <p className="mt-2 text-xs text-muted">Updates when the nurse checks in at your home.</p>
        </div>
      </section>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        <SummaryTile
          href="#lc-overview"
          Icon={UserCheck}
          label="Nurse"
          value={firstArrival ? `Arrived ${formatMarkTime(firstArrival.createdAt)}` : "Not arrived"}
          tone={firstArrival ? "success" : "warning"}
        />
        <SummaryTile
          href="#lc-medicine"
          Icon={Pill}
          label="Medicines today"
          value={dosesTotal ? `${dosesGiven} of ${dosesTotal} given` : "None scheduled"}
          tone={dosesMissing > 0 ? "warning" : dosesTotal && dosesGiven === dosesTotal ? "success" : "neutral"}
        />
        <SummaryTile
          href="#lc-updates"
          Icon={ListChecks}
          label="Updates today"
          value={updatesToday ? plural(updatesToday, "update") : "None yet"}
          tone={updatesToday ? "success" : "neutral"}
        />
        <SummaryTile
          href="#lc-vitals"
          Icon={HeartPulse}
          label="Latest vitals"
          value={vitalsSummary}
          tone={vitalsSummary === "All normal" ? "success" : vitalsSummary === "Needs a look" ? "warning" : "neutral"}
        />
        <SummaryTile
          href="#lc-billing"
          Icon={Wallet}
          label="Amount due"
          value={inv ? formatINR(due) : "No invoice"}
          tone={due > 0 ? "danger" : inv ? "success" : "neutral"}
        />
      </div>

      <SectionNav items={SECTIONS} />

      <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="dash-stack min-w-0">
      <section id="lc-medicine" className="soft-panel scroll-mt-24 rounded-[var(--radius-2xl)] p-2.5 md:p-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="font-display text-xl text-heading sm:text-2xl">Today&apos;s medicine</h3>
          <Link href="/dashboard/family/medications" className="text-sm font-semibold text-primary hover:underline">
            View full medicine chart
          </Link>
        </div>
        {medsToday.length === 0 && extraGivenToday.length === 0 ? (
          <p className="mt-2 text-sm text-muted">No medicines scheduled for today.</p>
        ) : (
          <div className="mt-2 divide-y divide-[var(--line)] overflow-hidden rounded-[var(--radius-xl)] border border-[var(--line)]">
            {medsToday.map(({ schedule, doses }) => (
              <div key={schedule.id} className="px-3 py-2.5">
                <p className="font-semibold text-heading">
                  {schedule.medicineName}
                  {schedule.dose ? <span className="font-normal text-muted"> · {schedule.dose}</span> : null}
                </p>
                <ul className="mt-1.5 space-y-1">
                  {doses.map((d) => (
                    <DoseLine
                      key={d.key}
                      time={d.timeLabel}
                      status={d.status}
                      by={staffName(d.log?.staffId)}
                      at={d.log ? formatMarkTime(d.log.timeGiven) : null}
                    />
                  ))}
                </ul>
              </div>
            ))}
            {extraGivenToday.map((m) => (
              <div key={m.id} className="px-3 py-2.5">
                <p className="font-semibold text-heading">
                  {m.medicineName}
                  {m.dose ? <span className="font-normal text-muted"> · {m.dose}</span> : null}
                </p>
                <ul className="mt-1.5">
                  <DoseLine
                    time={formatMarkTime(m.timeGiven) || ""}
                    status="given"
                    by={staffName(m.staffId)}
                    at={formatMarkTime(m.timeGiven)}
                  />
                </ul>
              </div>
            ))}
          </div>
        )}
      </section>

      <section id="lc-updates" className="soft-panel scroll-mt-24 rounded-[var(--radius-2xl)] p-2.5 md:p-3">
        <h3 className="font-display text-xl text-heading sm:text-2xl">Updates</h3>
        <div className="mt-2 rounded-[var(--radius-xl)] border border-[var(--line)] px-3 py-1">
          {!hasUpdatesToday ? (
            <p className="py-2 text-sm text-muted">No updates yet today.</p>
          ) : null}
          {timeline.length > 0 ? (
            <ol className="divide-y divide-[var(--line)]">
              {timeline.map((item) => (
                <li key={item.id} className="flex gap-2.5 py-2.5">
                  <span className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", item.tone)} aria-hidden />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                      <p className="font-semibold text-heading">{item.title}</p>
                      <time dateTime={item.at} className="text-xs text-muted">
                        {formatTimeLabel(item.at)}
                      </time>
                    </div>
                    {item.detail ? (
                      <p className="mt-0.5 line-clamp-2 text-sm text-muted">{item.detail}</p>
                    ) : null}
                  </div>
                </li>
              ))}
            </ol>
          ) : null}
        </div>
      </section>

      <section id="lc-photos" className="soft-panel scroll-mt-24 rounded-[var(--radius-2xl)] p-2.5 md:p-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h3 className="font-display text-xl text-heading sm:text-2xl">Nurse check-in photos</h3>
            <p className="mt-0.5 text-sm text-muted">Taken when the nurse arrives for duty</p>
          </div>
          {photos.length > 6 ? (
            <button
              type="button"
              onClick={() => setShowAllPhotos((v) => !v)}
              className="text-sm font-semibold text-primary hover:underline"
            >
              {showAllPhotos ? "Show recent" : `View all (${photos.length})`}
            </button>
          ) : null}
        </div>
        {photos.length === 0 ? (
          <p className="mt-2 text-sm text-muted">Photos appear after the nurse checks in.</p>
        ) : (
          <ul className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
            {visiblePhotos.map((p) => (
              <li key={p.id} className="min-w-0">
                <PhotoThumb
                  src={p.photoUrl}
                  alt={photoAlt(p)}
                  title={`${shiftName(p.type)} check-in`}
                  location={locationLabel(p)}
                  nurseName={staffName(p.staffId)}
                  time={formatTimeLabel(p.createdAt)}
                  onOpen={() => setLightboxId(p.id)}
                />
              </li>
            ))}
          </ul>
        )}
      </section>

      <Drawer
        open={Boolean(lightbox)}
        onClose={() => setLightboxId(null)}
        title={lightbox ? `${shiftName(lightbox.type)} check-in photo` : "Check-in photo"}
        description={lightbox ? `${photoCaption(lightbox)} · ${formatTimeLabel(lightbox.createdAt)}` : undefined}
        wide
      >
        {lightbox ? (
          <div className="space-y-2">
            <PhotoFrame
              src={lightbox.photoUrl}
              alt={photoAlt(lightbox)}
              className="aspect-[4/3] w-full rounded-[var(--radius-lg)]"
              contain
            />
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <LocationPill label={locationLabel(lightbox)} />
              {staffName(lightbox.staffId) ? (
                <span className="text-heading">Nurse {staffName(lightbox.staffId)}</span>
              ) : null}
              <span className="text-muted">{formatTimeLabel(lightbox.createdAt)}</span>
            </div>
          </div>
        ) : null}
      </Drawer>

      <section id="lc-vitals" className="soft-panel scroll-mt-24 rounded-[var(--radius-2xl)] p-2.5 md:p-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="font-display text-xl text-heading sm:text-2xl">Vitals trend</h3>
          <Link href="/dashboard/family/updates" className="text-sm font-semibold text-primary hover:underline">
            View all updates →
          </Link>
        </div>
        <div className="mt-2 space-y-2">
          {vitals.length === 0 ? (
            <p className="text-sm text-muted">No vitals yet.</p>
          ) : (
            vitals.map((n) => (
              <div
                key={n.id}
                className="rounded-[var(--radius-lg)] border border-[var(--line)] bg-paper-2 px-2.5 py-2"
              >
                <p className="text-xs font-semibold text-muted">
                  <time dateTime={n.createdAt}>{formatTimeLabel(n.createdAt)}</time>
                </p>
                <div className="mt-1.5 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                  {TREND_VITALS.map((v) => (
                    <MiniVital key={v.kind} {...v} value={n.vitals[v.kind]} />
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      </div>

      <aside className="dash-stack min-w-0 lg:sticky lg:top-20">
      <section id="lc-billing" className="soft-panel scroll-mt-24 rounded-[var(--radius-2xl)] p-2.5 md:p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-xl text-heading sm:text-2xl">Invoice &amp; payment</h3>
          {inv ? (
            <Badge
              tone={inv.status === "paid" ? "success" : inv.status === "partial" ? "warning" : "danger"}
              className="normal-case tracking-normal"
            >
              {inv.status === "paid" ? "Paid" : inv.status === "partial" ? "Partly paid" : "Payment due"}
            </Badge>
          ) : null}
        </div>
        {inv ? (
          <div className="mt-2 space-y-2 text-sm">
            <dl className="grid grid-cols-3 gap-2 rounded-[var(--radius-lg)] bg-paper-2 px-3 py-2">
              <div className="min-w-0">
                <dt className="text-xs text-muted">Amount</dt>
                <dd className="font-semibold text-heading">{formatINR(inv.amount)}</dd>
              </div>
              <div className="min-w-0">
                <dt className="text-xs text-muted">Paid</dt>
                <dd className="font-semibold text-success">{formatINR(inv.paid)}</dd>
              </div>
              <div className="min-w-0">
                <dt className="text-xs text-muted">Due</dt>
                <dd className={cn("font-semibold", due > 0 ? "text-danger" : "text-heading")}>{formatINR(due)}</dd>
              </div>
            </dl>
            <p className="text-xs text-muted">Invoice {inv.id}</p>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-muted">UPI ID:</span>
              <span className="font-medium text-heading">{upi}</span>
              <CopyButton value={upi} label="Copy UPI ID" />
            </div>
            <div className="flex flex-wrap gap-2">
              {due > 0 ? (
                <a
                  href={`upi://pay?pa=${encodeURIComponent(upi)}&pn=Roshan%20Care&am=${due}&cu=INR&tn=${encodeURIComponent(selected.patientName)}`}
                  className="btn btn-primary btn-sm h-9"
                >
                  Pay via UPI app
                </a>
              ) : null}
              <a
                href={waLink(
                  "7073231360",
                  waTemplates.invoiceDue(selected.patientName, due, inv.dueDate),
                )}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#25D366] px-4 text-sm font-semibold text-white transition hover:bg-[#1ebe5a] hover:shadow-[var(--shadow-sm)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
              >
                <MessageCircle className="h-4 w-4" aria-hidden /> WhatsApp desk
              </a>
              <a
                href={`data:text/plain;charset=utf-8,${encodeURIComponent(
                  `Roshan Care Invoice\n${inv.id}\nPatient: ${inv.patientName}\nAmount: ${inv.amount}\nPaid: ${inv.paid}\nDue: ${due}\nDue date: ${inv.dueDate}\nUPI: ${upi}`,
                )}`}
                download={`${inv.id}.txt`}
                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--line-strong)] bg-surface px-4 text-sm font-semibold text-heading transition hover:bg-paper-2 hover:shadow-[var(--shadow-sm)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
              >
                <Download className="h-4 w-4" aria-hidden /> Download invoice
              </a>
            </div>
          </div>
        ) : (
          <p className="mt-2 text-sm text-muted">No invoice yet for this booking.</p>
        )}
      </section>

      {/* SOS — manual only, never auto-triggered */}
      <section id="lc-sos" className="scroll-mt-24 overflow-hidden rounded-[var(--radius-2xl)] border-2 border-danger/40 bg-red-50/60 shadow-[var(--shadow-sm)]">
        <div className="flex flex-col gap-3 p-3 md:p-4">
          <div className="flex max-w-xl items-start gap-3">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-danger/10 text-danger">
              <ShieldAlert className="h-6 w-6" aria-hidden />
            </span>
            <div>
              <p className="text-xs font-semibold text-danger">Emergency</p>
              <h3 className="font-display text-xl text-heading md:text-2xl">Need urgent help?</h3>
              <p className="mt-1 text-sm leading-relaxed text-heading/80">
                Send an SOS to alert the care desk and your nurse right away. It is never sent
                automatically — you describe what happened and confirm.
              </p>
            </div>
          </div>
          {!sosOpen ? (
            <Button
              variant="danger"
              className="min-h-12 w-full text-base shadow-[0_6px_18px_rgba(220,38,38,0.35)]"
              onClick={() => setSosOpen(true)}
            >
              <AlertTriangle className="h-4 w-4" /> Open SOS
            </Button>
          ) : null}
        </div>

        {sosOpen ? (
          <form onSubmit={raiseSos} className="space-y-1.5 border-t border-danger/20 bg-surface/80 p-2.5 md:p-3">
            <Alert tone="warning">
              Care desk and assigned staff will be alerted. Use only for real emergencies.
            </Alert>
            <label className="block text-sm font-medium text-heading">
              What happened?
              <textarea
                name="message"
                className="field mt-1.5"
                rows={3}
                placeholder="Describe the emergency…"
                required
              />
            </label>
            <div className="flex flex-wrap gap-2">
              <Button type="submit" variant="danger" loading={sosSending} disabled={sosSending}>
                <HeartPulse className="h-4 w-4" /> Confirm & send SOS
              </Button>
              <Button type="button" variant="outline" onClick={() => setSosOpen(false)}>
                Cancel
              </Button>
            </div>
          </form>
        ) : null}
      </section>
      </aside>
      </div>
    </div>
  );
}

const SECTIONS = [
  { id: "lc-overview", label: "Overview" },
  { id: "lc-medicine", label: "Medicine" },
  { id: "lc-updates", label: "Updates" },
  { id: "lc-photos", label: "Photos" },
  { id: "lc-vitals", label: "Vitals" },
  { id: "lc-billing", label: "Billing" },
  { id: "lc-sos", label: "SOS", danger: true },
];

const TILE_TONES = {
  success: "bg-[var(--success-soft)] text-success",
  warning: "bg-[var(--warning-soft)] text-[var(--warning)]",
  danger: "bg-[var(--danger-soft)] text-danger",
  neutral: "bg-paper-2 text-muted",
} as const;

function SummaryTile({
  href,
  Icon,
  label,
  value,
  tone,
}: {
  href: string;
  Icon: typeof Activity;
  label: string;
  value: string;
  tone: keyof typeof TILE_TONES;
}) {
  return (
    <a
      href={href}
      className="group flex min-w-0 items-center gap-2.5 rounded-[var(--radius-xl)] border border-[var(--line)] bg-surface px-3 py-2.5 shadow-[var(--shadow-sm)] transition hover:-translate-y-0.5 hover:border-[var(--line-strong)] hover:shadow-[var(--shadow-md)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
    >
      <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-xl", TILE_TONES[tone])}>
        <Icon className="h-4 w-4" aria-hidden />
      </span>
      <span className="min-w-0">
        <span className="block truncate text-[11px] font-medium text-muted">{label}</span>
        <span className="block truncate text-sm font-semibold text-heading">{value}</span>
      </span>
    </a>
  );
}

function SectionNav({ items }: { items: { id: string; label: string; danger?: boolean }[] }) {
  const [active, setActive] = useState(items[0]?.id);

  useEffect(() => {
    const els = items
      .map((i) => document.getElementById(i.id))
      .filter((el): el is HTMLElement => Boolean(el));
    if (els.length === 0) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (visible) setActive(visible.target.id);
      },
      { rootMargin: "-96px 0px -60% 0px" },
    );
    els.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [items]);

  return (
    <nav
      aria-label="Page sections"
      className="sticky top-14 z-20 -mx-1 overflow-x-auto rounded-full border border-[var(--line)] bg-surface/90 px-1 py-1 shadow-[var(--shadow-sm)] backdrop-blur [scrollbar-width:none]"
    >
      <ul className="flex min-w-max gap-1">
        {items.map((i) => (
          <li key={i.id}>
            <a
              href={`#${i.id}`}
              onClick={(e) => {
                e.preventDefault();
                setActive(i.id);
                document.getElementById(i.id)?.scrollIntoView({ behavior: "smooth", block: "start" });
              }}
              aria-current={active === i.id ? "true" : undefined}
              className={cn(
                "block rounded-full px-3 py-1.5 text-xs font-semibold transition focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]",
                active === i.id
                  ? i.danger
                    ? "bg-danger text-white"
                    : "bg-primary text-white"
                  : i.danger
                    ? "text-danger hover:bg-[var(--danger-soft)]"
                    : "text-muted hover:bg-paper-2 hover:text-heading",
              )}
            >
              {i.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

const SHIFT_LABELS: Record<string, string> = {
  Morning: "Day shift",
  Evening: "Evening shift",
  Night: "Night shift",
  Visit: "Home visit",
  Day: "Day shift",
  "24 Hours": "24-hour care",
  "8hr": "8-hour care",
  "10hr": "10-hour care",
  "12hr": "12-hour care",
  "24hr": "24-hour care",
};

function StatusCard({ label, ok, text }: { label: string; ok: boolean; text: string }) {
  return (
    <div
      className={cn(
        "flex items-start gap-2 rounded-[var(--radius-xl)] px-3 py-2.5",
        ok ? "bg-[var(--success-soft)]" : "bg-paper-2",
      )}
    >
      {ok ? (
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden />
      ) : (
        <Clock className="mt-0.5 h-4 w-4 shrink-0 text-muted" aria-hidden />
      )}
      <div className="min-w-0">
        <p className="text-xs font-medium text-muted">{label}</p>
        <p className={cn("font-semibold", ok ? "text-success" : "text-heading")}>{text}</p>
      </div>
    </div>
  );
}

function DoseLine({
  time,
  status,
  by,
  at,
}: {
  time: string;
  status: "given" | "due" | "missing";
  by?: string;
  at?: string | null;
}) {
  const Icon = status === "given" ? CheckCircle2 : status === "due" ? Clock : AlertCircle;
  const text =
    status === "given"
      ? ["Given", by ? `by ${by}` : "", at && at !== time ? `at ${at}` : ""].filter(Boolean).join(" ")
      : status === "due"
        ? "Due later"
        : "Not recorded yet";
  return (
    <li className="flex items-center gap-2 text-sm">
      <span className="w-[4.5rem] shrink-0 font-medium tabular-nums text-heading">{time}</span>
      <Icon
        className={cn(
          "h-4 w-4 shrink-0",
          status === "given" ? "text-success" : status === "due" ? "text-muted" : "text-[var(--warning)]",
        )}
        aria-hidden
      />
      <span className={cn("min-w-0", status === "given" ? "text-success" : status === "due" ? "text-muted" : "text-heading")}>
        {text}
      </span>
    </li>
  );
}

function PhotoFrame({
  src,
  alt,
  className,
  contain = false,
}: {
  src: string;
  alt: string;
  className?: string;
  contain?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const url = attempt ? `${src}${src.includes("?") ? "&" : "?"}retry=${attempt}` : src;

  if (failed) {
    return (
      <div className={cn("grid place-items-center bg-paper-2 p-2 text-center", className)}>
        <div>
          <ImageOff className="mx-auto h-5 w-5 text-muted" aria-hidden />
          <p className="mt-1 text-xs text-muted">Photo could not be loaded</p>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setFailed(false);
              setAttempt((n) => n + 1);
            }}
            className="relative z-10 mt-1 inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
          >
            <RotateCw className="h-3 w-3" aria-hidden /> Retry
          </button>
        </div>
      </div>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      key={url}
      src={url}
      alt={alt}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
      className={cn("bg-paper-2", contain ? "object-contain" : "object-cover", className)}
    />
  );
}

function PhotoThumb({
  src,
  alt,
  title,
  location,
  nurseName,
  time,
  onOpen,
}: {
  src: string;
  alt: string;
  title: string;
  location: string;
  nurseName?: string;
  time: string;
  onOpen: () => void;
}) {
  return (
    <figure className="group overflow-hidden rounded-[var(--radius-xl)] border border-[var(--line)] bg-surface shadow-[var(--shadow-sm)] transition hover:border-[var(--line-strong)] hover:shadow-[var(--shadow-md)]">
      <div className="relative overflow-hidden">
        <div className="transition-transform duration-300 ease-out group-hover:scale-105">
          <PhotoFrame src={src} alt={alt} className="aspect-[4/3] w-full" />
        </div>
        <div className="pointer-events-none absolute right-1.5 top-1.5">
          <LocationPill label={location} compact />
        </div>
        <button
          type="button"
          onClick={onOpen}
          aria-label={`View ${alt} full size`}
          className="absolute inset-0 rounded-t-[var(--radius-xl)] focus-visible:outline-none focus-visible:shadow-[inset_0_0_0_3px_var(--primary)]"
        />
      </div>
      <figcaption className="min-w-0 px-2 py-1.5">
        <p className="truncate text-xs font-semibold text-heading">{title}</p>
        {nurseName ? <p className="truncate text-[11px] text-muted">Nurse {nurseName}</p> : null}
        <p className="truncate text-[11px] text-muted">{time}</p>
      </figcaption>
    </figure>
  );
}

function LocationPill({ label, compact = false }: { label: string; compact?: boolean }) {
  const verified = label === "Location verified";
  const weak = label === "Location weak";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full font-semibold shadow-[var(--shadow-sm)]",
        compact ? "px-1.5 py-0.5 text-[10px]" : "px-2 py-0.5 text-xs",
        verified
          ? "bg-[var(--success-soft)] text-success"
          : weak
            ? "bg-[var(--warning-soft)] text-[var(--warning)]"
            : "bg-[var(--danger-soft)] text-danger",
      )}
    >
      {verified ? <Check className="h-3 w-3" aria-hidden /> : <MapPin className="h-3 w-3" aria-hidden />}
      {verified ? (
        <>
          <MapPin className="h-3 w-3" aria-hidden />
          <span className={compact ? "hidden min-[420px]:inline" : undefined}>{label}</span>
          {compact ? <span className="min-[420px]:hidden">Verified</span> : null}
        </>
      ) : (
        label
      )}
    </span>
  );
}

const TREND_VITALS: { kind: VitalKind; label: string; unit: string; Icon: typeof Activity }[] = [
  { kind: "bp", label: "BP", unit: "mmHg", Icon: HeartPulse },
  { kind: "sugar", label: "Sugar", unit: "mg/dL", Icon: Droplet },
  { kind: "pulse", label: "Pulse", unit: "bpm", Icon: Activity },
  { kind: "temp", label: "Temp", unit: "°F", Icon: Thermometer },
];

function MiniVital({
  kind,
  label,
  unit,
  Icon,
  value,
}: {
  kind: VitalKind;
  label: string;
  unit: string;
  Icon: typeof Activity;
  value?: string;
}) {
  const raw = (value || "").trim();
  const status = vitalStatus(kind, raw);
  const showUnit = raw && !/[a-z°%]/i.test(raw);
  const displayUnit = kind === "temp" && Number.parseFloat(raw) < 45 ? "°C" : unit;
  return (
    <div className="flex min-w-0 items-center gap-1.5 rounded-[var(--radius-md)] bg-surface px-2 py-1.5">
      <Icon className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="text-[10px] font-medium text-muted">{label}</p>
        <p className="truncate text-sm font-semibold text-heading tabular-nums">
          {raw || "—"}
          {showUnit ? <span className="ml-0.5 text-[10px] font-normal text-muted">{displayUnit}</span> : null}
        </p>
      </div>
      {status ? (
        <span
          title={status === "normal" ? "Normal" : "Check with nurse"}
          className={cn(
            "inline-flex shrink-0 items-center gap-0.5 rounded-full px-1 py-0.5 text-[9px] font-semibold",
            status === "normal" ? "bg-[var(--success-soft)] text-success" : "bg-[var(--warning-soft)] text-[var(--warning)]",
          )}
        >
          <span
            className={cn("h-1.5 w-1.5 rounded-full", status === "normal" ? "bg-success" : "bg-[var(--warning)]")}
            aria-hidden
          />
          {status === "normal" ? "Normal" : "Check"}
        </span>
      ) : null}
    </div>
  );
}

function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      toast.error("Could not copy", "Please copy the UPI ID manually.");
    }
  }
  return (
    <span className="relative inline-flex">
      <button
        type="button"
        onClick={copy}
        aria-label={copied ? "Copied" : label}
        title={label}
        className="grid h-7 w-7 place-items-center rounded-full border border-[var(--line)] bg-surface text-muted transition hover:bg-paper-2 hover:text-heading focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
      >
        {copied ? <Check className="h-3.5 w-3.5 text-success" aria-hidden /> : <Copy className="h-3.5 w-3.5" aria-hidden />}
      </button>
      {copied ? (
        <span
          role="status"
          className="absolute bottom-full left-1/2 mb-1 -translate-x-1/2 whitespace-nowrap rounded-md bg-heading px-2 py-0.5 text-[11px] font-semibold text-white shadow-[var(--shadow-sm)]"
        >
          Copied!
        </span>
      ) : null}
    </span>
  );
}
