"use client";
import { reloadAfterSave } from "@/lib/client-refresh";

import { FormEvent, useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  FileText,
  HeartPulse,
  LayoutGrid,
  MapPin,
  MapPinned,
  NotebookPen,
  Paperclip,
  Stethoscope,
  Syringe,
  UserRound,
} from "lucide-react";
import { joinMeta, patientDisplay, plural } from "@/lib/nurse-worklist";
import type {
  Booking,
  CareNote,
  CarePlan,
  CareReport,
  DoctorNote,
  MedicationLog,
  Patient,
  VitalRecord,
} from "@/lib/types";
import { formatDate, formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { usePagedList } from "@/hooks/usePagedList";
import { NurseCompleteReportForm } from "@/components/dashboard/NurseCompleteReportForm";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { FormField, Input, Textarea } from "@/components/ui/Input";
import { ListTile, ListTileHeader, ListTileMeta } from "@/components/ui/ListTile";
import { Pagination } from "@/components/ui/Pagination";
import { Panel } from "@/components/dashboard/DashboardShell";
import { toast } from "@/components/ui/toast";

type Tab =
  | "overview"
  | "personal"
  | "care"
  | "vitals"
  | "medicines"
  | "notes"
  | "reports"
  | "duties";

const TAB_KEYS: Tab[] = [
  "overview",
  "personal",
  "care",
  "vitals",
  "medicines",
  "notes",
  "reports",
  "duties",
];

function parseTab(value?: string): Tab {
  if (value && TAB_KEYS.includes(value as Tab)) return value as Tab;
  if (value === "clinical") return "vitals";
  return "overview";
}

export function NursePatientChart({
  patient,
  bookings,
  active,
  reports,
  notes,
  plans,
  vitals,
  meds,
  doctorNotes,
  initialTab,
}: {
  patient: Patient;
  bookings: Booking[];
  active?: Booking;
  reports: CareReport[];
  notes: CareNote[];
  plans: CarePlan[];
  vitals: VitalRecord[];
  meds: MedicationLog[];
  doctorNotes: DoctorNote[];
  initialTab?: string;
}) {
  const [tab, setTab] = useState<Tab>(() => parseTab(initialTab));
  const checkedCount = reports.filter((r) => r.doctorChecked).length;
  const display = patientDisplay(patient, active);
  const latestVital = vitals[0];
  const latestReport = reports[0];
  const activePlan = plans.find((p) => p.status === "active") || plans[0];
  const subtitle = joinMeta([
    active ? `${active.careType} · ${active.shift}` : null,
    patient.area || active?.area,
    active ? `Since ${formatDate(active.startDate)}` : null,
  ]);

  const tabs: { key: Tab; label: string; icon: typeof Activity; count?: number }[] = [
    { key: "overview", label: "Overview", icon: LayoutGrid },
    { key: "personal", label: "Details", icon: UserRound },
    { key: "care", label: "Care plan", icon: ClipboardList, count: plans.length },
    { key: "vitals", label: "Vitals", icon: HeartPulse, count: vitals.length },
    { key: "medicines", label: "Medicines", icon: Syringe, count: meds.length },
    { key: "notes", label: "Care notes", icon: NotebookPen, count: notes.length },
    { key: "reports", label: "Reports", icon: FileText, count: reports.length },
    { key: "duties", label: "Duty history", icon: CalendarDays, count: bookings.length },
  ];

  const stats: { label: string; value: string; hint: string; tab: Tab; icon: typeof Activity }[] = [
    {
      label: "Last vitals",
      value: latestVital?.bp ? `BP ${latestVital.bp}` : latestVital ? "Logged" : "None yet",
      hint: latestVital ? formatDateTime(latestVital.recordedAt || latestVital.createdAt) : "Record today's vitals",
      tab: "vitals",
      icon: HeartPulse,
    },
    {
      label: "Medicines",
      value: plural(meds.length, "entry", "entries"),
      hint: meds[0] ? `Last · ${meds[0].medicineName}` : "No doses logged",
      tab: "medicines",
      icon: Syringe,
    },
    {
      label: "Care reports",
      value: plural(reports.length, "report"),
      hint: latestReport ? `Last · ${formatDate(latestReport.dutyDate)}` : "None submitted",
      tab: "reports",
      icon: FileText,
    },
    {
      label: "Doctor review",
      value: `${checkedCount}/${reports.length}`,
      hint: reports.length - checkedCount > 0 ? `${reports.length - checkedCount} awaiting` : "All checked",
      tab: "reports",
      icon: Stethoscope,
    },
  ];

  return (
    <div className="space-y-3">
      <section className="ehr-patient-banner relative p-3.5 md:p-4">
        <div className="relative z-[1] flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-white/15 font-display text-lg font-semibold text-white ring-1 ring-white/25">
              {display.initials || <UserRound className="h-6 w-6" />}
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <h1 className="font-display truncate text-2xl tracking-[-0.03em] text-white md:text-3xl">
                  {display.name}
                </h1>
                {active ? (
                  <span className="rounded-full bg-[#DDF5EC] px-2 py-0.5 text-[11px] font-semibold text-[#066670]">
                    {active.status === "active" ? "Active care" : "Assigned"}
                  </span>
                ) : (
                  <span className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] font-semibold text-white/80 ring-1 ring-white/15">
                    No active duty
                  </span>
                )}
                {active?.priority === "urgent" ? (
                  <span className="rounded-full bg-[#fee2e2] px-2 py-0.5 text-[11px] font-semibold text-[#b91c1c]">
                    Urgent
                  </span>
                ) : null}
              </div>
              <p className="mt-0.5 text-sm text-white/80">
                {[active?.id, subtitle].filter(Boolean).join(" · ") || "Assigned duty"}
              </p>
              {active?.address || patient.address ? (
                <p className="mt-0.5 flex items-center gap-1 text-xs text-white/65">
                  <MapPin className="h-3 w-3 shrink-0" aria-hidden />
                  <span className="line-clamp-1">{active?.address || patient.address}</span>
                </p>
              ) : null}
            </div>
          </div>
          <div className="flex w-full flex-wrap gap-1.5 sm:w-auto">
            <Link
              href="/dashboard/nurse/attendance"
              className="btn btn-sm flex-1 justify-center border-0 bg-white text-[#066670] hover:bg-[#DDF5EC] sm:flex-none"
            >
              <MapPinned className="h-3.5 w-3.5" /> Mark attendance
            </Link>
            <Link
              href="/dashboard/nurse/vitals"
              className="btn btn-sm flex-1 justify-center border border-white/25 bg-white/10 text-white hover:bg-white/20 sm:flex-none"
            >
              <Activity className="h-3.5 w-3.5" /> Record vitals
            </Link>
            <Link
              href="/dashboard/nurse/medications"
              className="btn btn-sm flex-1 justify-center border border-white/25 bg-white/10 text-white hover:bg-white/20 sm:flex-none"
            >
              <Syringe className="h-3.5 w-3.5" /> Log medicine
            </Link>
          </div>
        </div>

        <div className="relative z-[1] mt-3 grid grid-cols-2 gap-2 lg:grid-cols-4">
          {stats.map((s) => {
            const Icon = s.icon;
            return (
              <button
                key={s.label}
                type="button"
                onClick={() => setTab(s.tab)}
                className="rounded-xl bg-white/10 px-3 py-2 text-left ring-1 ring-white/15 backdrop-blur-[2px] transition hover:bg-white/[0.16] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
              >
                <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.1em] text-white/65">
                  <Icon className="h-3 w-3" aria-hidden />
                  {s.label}
                </p>
                <p className="mt-0.5 truncate text-base font-bold text-white">{s.value}</p>
                <p className="truncate text-[11px] text-white/60">{s.hint}</p>
              </button>
            );
          })}
        </div>
      </section>

      <div className="rounded-[var(--radius-xl)] border border-[var(--line)] bg-white shadow-[var(--shadow-xs)]">
        <div
          role="tablist"
          aria-label="Patient chart sections"
          className="ehr-storyboard sticky top-0 z-20 rounded-t-[var(--radius-xl)]"
        >
          {tabs.map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={tab === t.key}
                data-active={tab === t.key}
                onClick={() => setTab(t.key)}
                className="inline-flex items-center gap-1.5"
              >
                <Icon className="h-3.5 w-3.5" aria-hidden />
                {t.label}
                {t.count ? (
                  <span
                    className={cn(
                      "rounded-full px-1.5 text-[10px] font-bold",
                      tab === t.key ? "bg-[var(--primary-soft)] text-primary" : "bg-paper-2 text-muted",
                    )}
                  >
                    {t.count}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
        <div className="p-2.5 md:p-3">

      {tab === "overview" ? (
        <div className="grid gap-3 lg:grid-cols-2">
          <Panel
            title="Latest vitals"
            subtitle={
              latestVital
                ? formatDateTime(latestVital.recordedAt || latestVital.createdAt)
                : "Nothing recorded yet"
            }
            action={
              <Link href="/dashboard/nurse/vitals" className="btn btn-outline btn-sm">
                <Activity className="h-3.5 w-3.5" /> Record
              </Link>
            }
          >
            {latestVital ? (
              <VitalTiles v={latestVital} />
            ) : (
              <EmptyState title="No vitals yet" description="Record BP, sugar, pulse and SpO₂ for this shift." />
            )}
          </Panel>

          <Panel
            title="Today's care plan"
            subtitle={activePlan ? activePlan.title || "Care plan" : "No plan attached"}
            action={
              plans.length ? (
                <button type="button" onClick={() => setTab("care")} className="btn btn-ghost btn-sm">
                  View all
                </button>
              ) : undefined
            }
          >
            {activePlan?.tasks?.length ? (
              <ul className="space-y-1.5">
                {activePlan.tasks.slice(0, 6).map((t) => (
                  <li
                    key={t}
                    className="flex items-center gap-2 rounded-lg bg-paper-2/60 px-2.5 py-1.5 text-sm text-heading"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden />
                    {t}
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState title="No tasks listed" description="The care desk can attach a plan with daily tasks." />
            )}
          </Panel>

          <Panel title="Duty instructions" subtitle={active ? `${active.id} · ${active.shift}` : "No active duty"}>
            <dl className="grid gap-2 text-sm">
              <Field label="Address" value={active?.address || patient.address || patient.area || "Not set"} />
              <Field label="Care instructions" value={active?.notes || "No special instructions for this duty."} />
            </dl>
          </Panel>

          <Panel title="Doctor visit notes" subtitle="From ops desk">
            {doctorNotes.length === 0 ? (
              <EmptyState
                title="No doctor notes yet"
                description="Doctor visit notes from ops will show here."
              />
            ) : (
              <div className="space-y-1.5">
                {doctorNotes.slice(0, 4).map((n) => (
                  <ListTile key={n.id}>
                    <p className="font-semibold text-heading">{n.doctorName}</p>
                    <ListTileMeta>
                      Visit {formatDate(n.visitDate)} · {n.bookingId}
                    </ListTileMeta>
                    <p className="mt-1 text-sm text-heading">{n.notes}</p>
                  </ListTile>
                ))}
              </div>
            )}
          </Panel>
        </div>
      ) : null}

      {tab === "personal" ? (
        <Panel title="Assignment" subtitle="Duty details for this shift">
          <dl className="grid gap-2 text-sm sm:grid-cols-2">
            <Field label="Duty" value={patient.name} />
            <Field label="Status" value={patient.status || "active"} />
            <Field label="Area" value={patient.area || "—"} />
            <Field label="Address" value={patient.address || "—"} />
            <Field label="Shift" value={active ? `${active.shift} · ${active.startDate}` : "—"} />
            <Field label="Care instructions" value={active?.notes || "—"} />
          </dl>
        </Panel>
      ) : null}

      {tab === "care" ? (
        <Panel title="Care plan" subtitle={`${plans.length} plan(s) for this patient`}>
          {plans.length === 0 ? (
            <EmptyState title="No care plans" description="Desk can attach plans later." />
          ) : (
            <div className="space-y-2">
              {plans.map((p) => (
                <ListTile key={p.id}>
                  <ListTileHeader>
                    <div>
                      <p className="font-semibold text-heading">{p.title || p.id}</p>
                      <ListTileMeta>
                        {p.goals || (p.tasks?.length ? `${p.tasks.length} tasks` : "Care plan")}
                      </ListTileMeta>
                      {p.tasks?.length ? (
                        <ul className="mt-2 list-inside list-disc text-sm text-heading">
                          {p.tasks.map((t) => (
                            <li key={t}>{t}</li>
                          ))}
                        </ul>
                      ) : null}
                    </div>
                    <Badge tone={p.status === "active" ? "success" : "neutral"}>{p.status}</Badge>
                  </ListTileHeader>
                </ListTile>
              ))}
            </div>
          )}
        </Panel>
      ) : null}

      {tab === "vitals" ? (
        <Panel
          title="Vitals history"
          subtitle={`${vitals.length} records`}
          action={
            <Link href="/dashboard/nurse/vitals" className="btn btn-outline btn-sm">
              <Activity className="h-3.5 w-3.5" /> Log vitals
            </Link>
          }
        >
          {vitals.length === 0 ? (
            <EmptyState title="No vitals" description="Record from the Vitals page." />
          ) : (
            <div className="space-y-2">
              {vitals.slice(0, 20).map((v) => (
                <div key={v.id} className="rounded-xl border border-[var(--line)] bg-surface p-2.5">
                  <p className="mb-1.5 text-xs font-semibold text-muted">
                    {formatDateTime(v.recordedAt || v.createdAt)}
                    {v.recordedByName ? ` · ${v.recordedByName}` : ""}
                  </p>
                  <VitalTiles v={v} compact />
                  {v.notes ? <p className="mt-1.5 text-xs text-muted">{v.notes}</p> : null}
                </div>
              ))}
            </div>
          )}
        </Panel>
      ) : null}

      {tab === "medicines" ? (
        <Panel
          title="Medicine records"
          subtitle={`${meds.length} entries`}
          action={
            <Link href="/dashboard/nurse/medications" className="btn btn-outline btn-sm">
              <Syringe className="h-3.5 w-3.5" /> Meds chart
            </Link>
          }
        >
          {meds.length === 0 ? (
            <EmptyState title="No medicine logs" description="Log from the Medicine chart." />
          ) : (
            <div className="space-y-1.5">
              {meds.slice(0, 20).map((m) => (
                <ListTile key={m.id}>
                  <ListTileHeader>
                    <div>
                      <p className="font-semibold text-heading">{m.medicineName}</p>
                      <ListTileMeta>
                        {m.dose} · {m.type} · {formatDateTime(m.timeGiven)}
                      </ListTileMeta>
                    </div>
                    <Badge tone="primary">{m.type}</Badge>
                  </ListTileHeader>
                </ListTile>
              ))}
            </div>
          )}
        </Panel>
      ) : null}

      {tab === "notes" ? (
        <Panel
          title="Care notes"
          subtitle={`${notes.length} notes`}
          action={
            <Link href="/dashboard/nurse/notes" className="btn btn-ghost btn-sm">
              <NotebookPen className="h-3.5 w-3.5" /> All notes
            </Link>
          }
        >
          {notes.length === 0 ? (
            <EmptyState title="No notes" description="Add from Duties board." />
          ) : (
            <div className="space-y-1.5">
              {notes.slice(0, 20).map((n) => (
                <ListTile key={n.id}>
                  <ListTileMeta>
                    {n.bookingId} · {formatDateTime(n.createdAt)}
                  </ListTileMeta>
                  <p className="mt-1 text-sm text-heading">
                    BP {n.vitals.bp || "—"} · Sugar {n.vitals.sugar || "—"} · Pulse{" "}
                    {n.vitals.pulse || "—"}
                  </p>
                  <p className="mt-1 text-sm text-heading">{n.notes}</p>
                </ListTile>
              ))}
            </div>
          )}
        </Panel>
      ) : null}

      {tab === "reports" ? (
        <div className="space-y-3">
          <NurseCompleteReportForm
            patientId={patient.id}
            patientName={patient.name}
            bookings={bookings}
            defaultBookingId={active?.id}
          />
          <PatientReportsTimeline reports={reports} />
        </div>
      ) : null}

      {tab === "duties" ? (
        <Panel title="Booking and duty history" subtitle={`${bookings.length} record(s)`}>
          {bookings.length === 0 ? (
            <EmptyState title="No bookings" description="No linked duties." />
          ) : (
            <div className="space-y-1.5">
              {bookings.map((b) => (
                <ListTile key={b.id}>
                  <ListTileHeader>
                    <div>
                      <p className="font-semibold text-heading">{b.id}</p>
                      <ListTileMeta>
                        {b.careType} · {b.shift} · {formatDate(b.startDate)}
                        {b.endDate ? ` → ${formatDate(b.endDate)}` : ""}
                      </ListTileMeta>
                      <ListTileMeta>{b.address}</ListTileMeta>
                    </div>
                    <Badge tone={b.status === "active" || b.status === "assigned" ? "success" : "neutral"}>
                      {b.status}
                    </Badge>
                  </ListTileHeader>
                </ListTile>
              ))}
            </div>
          )}
        </Panel>
      ) : null}
        </div>
      </div>
    </div>
  );
}

function PatientReportsTimeline({ reports }: { reports: CareReport[] }) {
  const [filter, setFilter] = useState<"all" | "complete" | "daily" | "pending" | "checked">(
    "all",
  );
  const filtered = useMemo(() => {
    return reports.filter((r) => {
      const type = r.reportType || "daily";
      if (filter === "complete") return type === "complete";
      if (filter === "daily") return type === "daily";
      if (filter === "pending") return !r.doctorChecked;
      if (filter === "checked") return !!r.doctorChecked;
      return true;
    });
  }, [reports, filter]);

  const { page, pageCount, pageSize, rows, setPage, setPageSize, resetPage } =
    usePagedList(filtered, 5);

  return (
    <Panel
      title="Complete report history"
      subtitle="Har report expand karke dekho · doctor check mark karo"
      action={<Badge tone="neutral">{filtered.length}</Badge>}
    >
      <div className="mb-2 flex flex-wrap gap-1.5">
        {(
          [
            ["all", "All"],
            ["complete", "Complete"],
            ["daily", "Daily"],
            ["pending", "Dr pending"],
            ["checked", "Dr checked"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => {
              setFilter(key);
              resetPage();
            }}
            className={cn(
              "rounded-full px-3 py-1.5 text-xs font-semibold transition",
              filter === key
                ? "bg-primary text-[var(--sidebar-fg)]"
                : "bg-paper-2 text-heading hover:bg-[var(--secondary)]",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No reports yet"
          description="Upload a complete report above — history will show here for doctor check."
        />
      ) : (
        <div className="space-y-2">
          {rows.map((r) => (
            <ReportCard key={r.id} report={r} />
          ))}
          <Pagination
            page={page}
            pageCount={pageCount}
            pageSize={pageSize}
            total={reports.length}
            filteredCount={filtered.length}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
            pageSizeOptions={[3, 5, 10, 20]}
            noun="reports"
          />
        </div>
      )}
    </Panel>
  );
}

function ReportCard({ report }: { report: CareReport }) {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [doctorName, setDoctorName] = useState(report.doctorName || "");
  const [doctorRemarks, setDoctorRemarks] = useState(report.doctorRemarks || "");
  const type = report.reportType || "daily";

  async function submitDoctorCheck(e: FormEvent) {
    e.preventDefault();
    if (!doctorName.trim()) {
      toast.info("Doctor name required");
      return;
    }
    setSaving(true);
    const res = await fetch("/api/care-reports", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: report.id,
        doctorName: doctorName.trim(),
        doctorRemarks: doctorRemarks.trim() || undefined,
        doctorChecked: true,
      }),
    });
    const data = await res.json();
    setSaving(false);
    if (!res.ok) {
      toast.error("Doctor check failed", data.error);
      return;
    }
    toast.success("Doctor checked this report", doctorName.trim());
    reloadAfterSave();
  }

  return (
    <article className="overflow-hidden rounded-[var(--radius-xl)] border border-[var(--line)] bg-surface shadow-[var(--shadow-xs)]">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-start justify-between gap-3 p-3 text-left transition hover:bg-paper-2/60"
      >
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone={type === "complete" ? "primary" : "neutral"}>
              {type === "complete" ? "Complete" : "Daily"}
            </Badge>
            <Badge tone={report.doctorChecked ? "success" : "warning"}>
              {report.doctorChecked ? (
                <>
                  <CheckCircle2 className="h-3 w-3" /> Dr checked
                </>
              ) : (
                <>
                  <Stethoscope className="h-3 w-3" /> Dr pending
                </>
              )}
            </Badge>
            {report.attachmentUrl ? (
              <Badge tone="neutral">
                <Paperclip className="h-3 w-3" /> File
              </Badge>
            ) : null}
          </div>
          <p className="mt-1.5 font-semibold text-heading">
            Duty {formatDate(report.dutyDate)} · {formatDateTime(report.createdAt)}
          </p>
          <p className="mt-1 line-clamp-2 text-sm text-muted">{report.summary}</p>
          {report.doctorChecked && report.doctorName ? (
            <p className="mt-1 text-xs font-medium text-success">
              Checked by Dr. {report.doctorName}
              {report.doctorCheckedAt ? ` · ${formatDateTime(report.doctorCheckedAt)}` : ""}
            </p>
          ) : null}
        </div>
        <span className="shrink-0 text-xs font-semibold text-primary">
          {open ? "Hide" : "Open"}
        </span>
      </button>

      {open ? (
        <div className="space-y-3 border-t border-[var(--line)] bg-paper-2/30 p-3">
          <div className="rounded-[var(--radius-lg)] border border-[var(--line)] bg-surface p-3">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">
              Full summary
            </p>
            <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-heading">
              {report.summary}
            </p>
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            {report.conditionNote ? (
              <DetailBlock label="Patient condition" value={report.conditionNote} />
            ) : null}
            {report.vitalsNote ? <DetailBlock label="Vitals note" value={report.vitalsNote} /> : null}
            {report.medsNote ? <DetailBlock label="Medicine note" value={report.medsNote} /> : null}
            {report.tasksDone ? <DetailBlock label="Tasks done" value={report.tasksDone} /> : null}
            {report.familyUpdate ? (
              <DetailBlock label="Family update" value={report.familyUpdate} />
            ) : null}
            {report.bookingId ? <DetailBlock label="Booking" value={report.bookingId} /> : null}
          </div>

          <div className="flex flex-wrap gap-2 text-xs text-muted">
            <span>By {report.createdByName}</span>
            {report.attachmentUrl ? (
              <a
                href={report.attachmentUrl}
                target="_blank"
                rel="noreferrer"
                className="font-semibold text-primary"
              >
                Open attachment{report.attachmentName ? ` · ${report.attachmentName}` : ""}
              </a>
            ) : null}
          </div>

          {report.doctorChecked ? (
            <div className="rounded-[var(--radius-lg)] border border-success/25 bg-[var(--success-soft)] p-3">
              <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-success">
                <Stethoscope className="h-4 w-4" />
                Doctor checked · {report.doctorName}
              </p>
              {report.doctorRemarks ? (
                <p className="mt-1 text-sm text-heading">{report.doctorRemarks}</p>
              ) : null}
              <p className="mt-1 text-xs text-muted">
                Logged by {report.doctorCheckedByName || "—"}
                {report.doctorCheckedAt ? ` · ${formatDateTime(report.doctorCheckedAt)}` : ""}
              </p>
            </div>
          ) : (
            <form
              onSubmit={submitDoctorCheck}
              className="space-y-2 rounded-[var(--radius-lg)] border border-primary/25 bg-[var(--primary-soft)]/40 p-3"
            >
              <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-heading">
                <Stethoscope className="h-4 w-4 text-primary" />
                Doctor check
              </p>
              <p className="text-xs text-muted">
                Jab doctor report dekh le / site pe review kare, yahan mark karo.
              </p>
              <FormField label="Doctor name *">
                <Input
                  required
                  placeholder="Dr. name"
                  value={doctorName}
                  onChange={(e) => setDoctorName(e.target.value)}
                />
              </FormField>
              <FormField label="Doctor remarks">
                <Textarea
                  rows={2}
                  placeholder="Advice, changes, follow-up…"
                  value={doctorRemarks}
                  onChange={(e) => setDoctorRemarks(e.target.value)}
                />
              </FormField>
              <Button type="submit" loading={saving} disabled={saving}>
                <CheckCircle2 className="h-4 w-4" />
                Mark doctor checked
              </Button>
            </form>
          )}
        </div>
      ) : null}
    </article>
  );
}

function DetailBlock({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[var(--radius-lg)] border border-[var(--line)] bg-surface px-3 py-2">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">{label}</p>
      <p className="mt-1 whitespace-pre-wrap text-sm text-heading">{value}</p>
    </div>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[var(--radius-md)] bg-paper-2/70 px-3 py-2">
      <dt className="text-[10px] font-semibold uppercase tracking-wide text-muted">{label}</dt>
      <dd className="mt-0.5 text-heading">{value}</dd>
    </div>
  );
}

function VitalTiles({ v, compact = false }: { v: VitalRecord; compact?: boolean }) {
  const items = [
    { label: "BP", value: v.bp, unit: "mmHg" },
    { label: "Pulse", value: v.pulse, unit: "bpm" },
    { label: "Sugar", value: v.sugar, unit: "mg/dL" },
    { label: "Temp", value: v.temp, unit: "°F" },
    { label: "SpO₂", value: v.spo2, unit: "%" },
  ].filter((i) => i.value);
  if (items.length === 0) return <p className="text-sm text-muted">No readings in this entry.</p>;
  return (
    <div className={cn("grid gap-1.5", compact ? "grid-cols-3 sm:grid-cols-5" : "grid-cols-2 sm:grid-cols-3")}>
      {items.map((i) => (
        <div key={i.label} className="rounded-lg bg-paper-2/70 px-2.5 py-1.5">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">{i.label}</p>
          <p className={cn("font-bold tabular-nums text-heading", compact ? "text-sm" : "text-lg")}>
            {i.value}
            <span className="ml-0.5 text-[10px] font-medium text-muted">{i.unit}</span>
          </p>
        </div>
      ))}
    </div>
  );
}
