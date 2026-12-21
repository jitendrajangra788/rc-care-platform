"use client";

import { useMemo, useState } from "react";
import {
  Activity,
  CheckCircle2,
  Download,
  Droplet,
  ExternalLink,
  FileText,
  HeartPulse,
  Image as ImageIcon,
  NotebookPen,
  Paperclip,
  Search,
  Stethoscope,
  Thermometer,
  X,
} from "lucide-react";
import type { CareNote } from "@/lib/types";
import { plural } from "@/lib/nurse-worklist";
import { titleCase } from "@/lib/format";
import {
  formatShortDay,
  formatTimeLabel,
  istDayKey,
  shiftFromTime,
  vitalStatus,
  type CareShift,
  type VitalKind,
} from "@/lib/family-live";
import { cn } from "@/lib/utils";
import { EmptyState } from "@/components/ui/EmptyState";

type DateRange = "all" | "today" | "7d" | "10d" | "30d";
type ShiftFilter = "all" | CareShift;
type KindFilter = "all" | "note" | "report" | "files";

const DATE_OPTIONS: { id: DateRange; label: string }[] = [
  { id: "all", label: "All" },
  { id: "today", label: "Today" },
  { id: "7d", label: "7 days" },
  { id: "10d", label: "10 days" },
  { id: "30d", label: "30 days" },
];

const SHIFT_OPTIONS: { id: ShiftFilter; label: string }[] = [
  { id: "all", label: "All shifts" },
  { id: "Morning", label: "Morning" },
  { id: "Evening", label: "Evening" },
  { id: "Night", label: "Night" },
];

const KIND_OPTIONS: { id: KindFilter; label: string }[] = [
  { id: "all", label: "All types" },
  { id: "note", label: "Vitals & notes" },
  { id: "report", label: "Care reports" },
  { id: "files", label: "With PDF / files" },
];

const VITALS: { kind: VitalKind; label: string; unit: string; Icon: typeof Activity }[] = [
  { kind: "bp", label: "Blood pressure", unit: "mmHg", Icon: HeartPulse },
  { kind: "sugar", label: "Sugar", unit: "mg/dL", Icon: Droplet },
  { kind: "pulse", label: "Pulse", unit: "bpm", Icon: Activity },
  { kind: "temp", label: "Temperature", unit: "°F", Icon: Thermometer },
];

export type FamilyAttachment = { url: string; name: string };

export type FamilyTimelineItem =
  | {
      kind: "note";
      id: string;
      createdAt: string;
      patientName: string;
      nurseName?: string;
      vitals: CareNote["vitals"];
      notes: string;
    }
  | {
      kind: "report";
      id: string;
      createdAt: string;
      patientName: string;
      nurseName?: string;
      reportType: "daily" | "complete";
      summary: string;
      vitalsNote?: string;
      medsNote?: string;
      conditionNote?: string;
      tasksDone?: string;
      familyUpdate?: string;
      doctorChecked?: boolean;
      doctorName?: string;
      doctorRemarks?: string;
      attachments: FamilyAttachment[];
    };

function daysAgo(dayKey: string, todayKey: string): number {
  const a = new Date(`${dayKey}T12:00:00Z`).getTime();
  const b = new Date(`${todayKey}T12:00:00Z`).getTime();
  return Math.round((b - a) / 86_400_000);
}

function dayHeading(dayKey: string, todayKey: string): string {
  const diff = daysAgo(dayKey, todayKey);
  if (diff === 0) return "Today";
  if (diff === 1) return "Yesterday";
  return formatShortDay(dayKey);
}

function isPdf(file: FamilyAttachment): boolean {
  return /\.pdf(\?|$)/i.test(file.url) || /\.pdf$/i.test(file.name);
}

function isImage(file: FamilyAttachment): boolean {
  return /\.(png|jpe?g|webp|gif)(\?|$)/i.test(file.url) || /\.(png|jpe?g|webp|gif)$/i.test(file.name);
}

export function FamilyUpdatesList({ items }: { items: FamilyTimelineItem[] }) {
  const [range, setRange] = useState<DateRange>("all");
  const [shift, setShift] = useState<ShiftFilter>("all");
  const [kind, setKind] = useState<KindFilter>("all");
  const [query, setQuery] = useState("");
  const todayKey = istDayKey(new Date());

  const filtered = useMemo(() => {
    const max =
      range === "today"
        ? 0
        : range === "7d"
          ? 6
          : range === "10d"
            ? 9
            : range === "30d"
              ? 29
              : Infinity;
    const q = query.trim().toLowerCase();
    return items
      .filter((u) => daysAgo(istDayKey(u.createdAt), todayKey) <= max)
      .filter((u) => shift === "all" || shiftFromTime(u.createdAt) === shift)
      .filter((u) => {
        if (kind === "all") return true;
        if (kind === "files") return u.kind === "report" && u.attachments.length > 0;
        return u.kind === kind;
      })
      .filter((u) => {
        if (!q) return true;
        const hay =
          u.kind === "note"
            ? [u.patientName, u.nurseName, u.notes].filter(Boolean).join(" ")
            : [
                u.patientName,
                u.nurseName,
                u.summary,
                u.familyUpdate,
                u.vitalsNote,
                u.medsNote,
                ...u.attachments.map((a) => a.name),
              ]
                .filter(Boolean)
                .join(" ");
        return hay.toLowerCase().includes(q);
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [items, range, shift, kind, query, todayKey]);

  const groups = useMemo(() => {
    const map = new Map<string, FamilyTimelineItem[]>();
    for (const u of filtered) {
      const key = istDayKey(u.createdAt);
      map.set(key, [...(map.get(key) || []), u]);
    }
    return [...map.entries()];
  }, [filtered]);

  const pdfCount = items.reduce(
    (sum, i) => sum + (i.kind === "report" ? i.attachments.length : 0),
    0,
  );
  const filtersActive = range !== "all" || shift !== "all" || kind !== "all" || query.trim() !== "";

  function resetFilters() {
    setRange("all");
    setShift("all");
    setKind("all");
    setQuery("");
  }

  return (
    <section className="soft-panel min-w-0 rounded-xl p-2.5 md:p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-display-md text-heading">Care notes &amp; reports</h2>
          <p className="text-xs text-muted">
            {filtersActive
              ? `${plural(filtered.length, "update")} of ${items.length}`
              : plural(items.length, "update")}
            {pdfCount > 0 ? ` · ${plural(pdfCount, "attachment")}` : ""}
          </p>
        </div>
        <div className="relative w-full sm:w-64">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted"
            aria-hidden
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search notes, reports, PDFs…"
            aria-label="Search updates"
            className="field h-9 w-full pl-8 pr-8 text-xs"
          />
          {query ? (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1 text-muted hover:text-heading"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>
      </div>

      <div className="mt-2.5 space-y-2 rounded-[var(--radius-xl)] border border-[var(--line)] bg-paper-2 p-2.5">
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <Segmented label="Filter by date" options={DATE_OPTIONS} value={range} onChange={setRange} />
          <Segmented label="Filter by shift" options={SHIFT_OPTIONS} value={shift} onChange={setShift} />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)] pt-2">
          <Segmented label="Filter by type" options={KIND_OPTIONS} value={kind} onChange={setKind} />
          {filtersActive ? (
            <button
              type="button"
              onClick={resetFilters}
              className="text-xs font-semibold text-primary hover:underline"
            >
              Clear filters
            </button>
          ) : null}
        </div>
      </div>

      {items.length === 0 ? (
        <div className="mt-3">
          <EmptyState
            title="No care notes or reports yet"
            description="Vitals, shift notes, and PDF reports appear here after the nurse submits them."
          />
        </div>
      ) : filtered.length === 0 ? (
        <div className="mt-3 rounded-[var(--radius-xl)] border border-dashed border-[var(--line-strong)] px-4 py-8 text-center">
          <NotebookPen className="mx-auto h-6 w-6 text-muted" aria-hidden />
          <p className="mt-2 font-semibold text-heading">No updates for this filter</p>
          <p className="mt-0.5 text-sm text-muted">Try a wider date range (10 days, 30 days) or another shift.</p>
          <button type="button" onClick={resetFilters} className="btn btn-outline btn-sm mt-3">
            Show all updates
          </button>
        </div>
      ) : (
        <div className="mt-3 space-y-4">
          {groups.map(([day, groupItems]) => (
            <div key={day}>
              <p className="mb-1.5 text-xs font-semibold text-muted">
                {dayHeading(day, todayKey)} · {plural(groupItems.length, "update")}
              </p>
              <ol className="relative space-y-2.5 border-l-2 border-[var(--line)] pl-4 sm:pl-5">
                {groupItems.map((item) => (
                  <li key={item.id} className="relative">
                    <span
                      className="absolute -left-[23px] top-3 h-3 w-3 rounded-full border-2 border-surface bg-primary ring-2 ring-[var(--primary-soft)] sm:-left-[27px]"
                      aria-hidden
                    />
                    {item.kind === "note" ? <NoteCard item={item} /> : <ReportCard item={item} />}
                  </li>
                ))}
              </ol>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function NoteCard({ item }: { item: Extract<FamilyTimelineItem, { kind: "note" }> }) {
  const shift = shiftFromTime(item.createdAt);
  return (
    <article className="animate-dash-in rounded-[var(--radius-xl)] border border-[var(--line)] bg-surface p-2.5 shadow-[var(--shadow-sm)] sm:p-3">
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-name text-lg text-heading">{titleCase(item.patientName)}</p>
          <p className="text-xs text-muted">
            <time dateTime={item.createdAt}>{formatTimeLabel(item.createdAt)}</time>
            {item.nurseName ? ` · by Nurse ${item.nurseName}` : ""}
          </p>
        </div>
        <span className="rounded-full bg-[var(--primary-soft)] px-2.5 py-0.5 text-xs font-semibold text-primary">
          {shift} update
        </span>
      </header>

      <div className="mt-2 grid grid-cols-2 gap-2 lg:grid-cols-4">
        {VITALS.map((v) => (
          <VitalCard
            key={v.kind}
            kind={v.kind}
            label={v.label}
            unit={v.unit}
            Icon={v.Icon}
            value={item.vitals[v.kind]}
          />
        ))}
      </div>

      {item.notes ? (
        <div className="mt-2 flex gap-2 rounded-[var(--radius-lg)] border-l-4 border-[var(--warning)] bg-[var(--warning-soft)] px-3 py-2.5">
          <NotebookPen className="mt-0.5 h-4 w-4 shrink-0 text-[var(--warning)]" aria-hidden />
          <div className="min-w-0">
            <p className="text-xs font-semibold text-heading">Nurse&apos;s note</p>
            <p className="mt-0.5 text-[15px] leading-relaxed text-heading">{item.notes}</p>
          </div>
        </div>
      ) : null}
    </article>
  );
}

function ReportCard({ item }: { item: Extract<FamilyTimelineItem, { kind: "report" }> }) {
  const shift = shiftFromTime(item.createdAt);
  const details = [
    { label: "Vitals", value: item.vitalsNote },
    { label: "Condition", value: item.conditionNote },
    { label: "Medicines", value: item.medsNote },
    { label: "Tasks done", value: item.tasksDone },
  ].filter((d) => d.value);

  return (
    <article className="animate-dash-in rounded-[var(--radius-xl)] border border-[var(--line)] bg-surface p-2.5 shadow-[var(--shadow-sm)] sm:p-3">
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-name text-lg text-heading">{titleCase(item.patientName)}</p>
          <p className="text-xs text-muted">
            <time dateTime={item.createdAt}>{formatTimeLabel(item.createdAt)}</time>
            {item.nurseName ? ` · by Nurse ${item.nurseName}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="rounded-full bg-[var(--info-soft)] px-2.5 py-0.5 text-xs font-semibold text-[var(--info)]">
            {item.reportType === "complete" ? "Shift care report" : `${shift} report`}
          </span>
          {item.doctorChecked ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--success-soft)] px-2.5 py-0.5 text-xs font-semibold text-success">
              <CheckCircle2 className="h-3 w-3" aria-hidden /> Doctor reviewed
            </span>
          ) : null}
        </div>
      </header>

      {item.summary ? (
        <p className="mt-2 text-[15px] leading-relaxed text-heading">{item.summary}</p>
      ) : null}

      {details.length > 0 ? (
        <dl className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
          {details.map((d) => (
            <div key={d.label} className="rounded-[var(--radius-lg)] bg-paper-2 px-2.5 py-2 text-xs">
              <dt className="font-semibold text-muted">{d.label}</dt>
              <dd className="mt-0.5 text-sm text-heading">{d.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}

      {item.familyUpdate ? (
        <div className="mt-2 flex gap-2 rounded-[var(--radius-lg)] border-l-4 border-[var(--warning)] bg-[var(--warning-soft)] px-3 py-2.5">
          <NotebookPen className="mt-0.5 h-4 w-4 shrink-0 text-[var(--warning)]" aria-hidden />
          <div className="min-w-0">
            <p className="text-xs font-semibold text-heading">Message for family</p>
            <p className="mt-0.5 text-sm leading-relaxed text-heading">{item.familyUpdate}</p>
          </div>
        </div>
      ) : null}

      {item.doctorChecked && item.doctorRemarks ? (
        <div className="mt-2 flex gap-2 rounded-[var(--radius-lg)] border border-[var(--success)]/25 bg-[var(--success-soft)] px-3 py-2">
          <Stethoscope className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden />
          <div className="min-w-0 text-sm">
            <p className="text-xs font-semibold text-success">
              Doctor remarks{item.doctorName ? ` · Dr. ${item.doctorName}` : ""}
            </p>
            <p className="mt-0.5 text-heading">{item.doctorRemarks}</p>
          </div>
        </div>
      ) : null}

      {item.attachments.length > 0 ? (
        <div className="mt-2.5">
          <p className="mb-1.5 flex items-center gap-1 text-xs font-semibold text-muted">
            <Paperclip className="h-3.5 w-3.5" aria-hidden />
            Attachments ({item.attachments.length})
          </p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {item.attachments.map((file) => {
              const pdf = isPdf(file);
              const img = isImage(file);
              return (
                <div
                  key={`${file.url}-${file.name}`}
                  className="flex items-center justify-between gap-2 rounded-[var(--radius-lg)] border border-[var(--line)] bg-paper-2 p-2"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    {img ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={file.url}
                        alt={file.name}
                        loading="lazy"
                        className="h-10 w-10 shrink-0 rounded-lg object-cover ring-1 ring-[var(--line)]"
                      />
                    ) : (
                      <span
                        className={cn(
                          "grid h-10 w-10 shrink-0 place-items-center rounded-lg",
                          pdf ? "bg-rose-50 text-rose-600" : "bg-[var(--primary-soft)] text-primary",
                        )}
                      >
                        {pdf ? (
                          <FileText className="h-5 w-5" aria-hidden />
                        ) : (
                          <ImageIcon className="h-5 w-5" aria-hidden />
                        )}
                      </span>
                    )}
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-heading">{file.name}</p>
                      <p className="text-[11px] text-muted">{pdf ? "PDF document" : img ? "Photo" : "File"}</p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <a
                      href={file.url}
                      target="_blank"
                      rel="noreferrer"
                      className="btn btn-outline btn-sm h-8 px-2.5 text-xs"
                    >
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden /> View
                    </a>
                    <a
                      href={file.url}
                      download={file.name}
                      aria-label={`Download ${file.name}`}
                      title="Download"
                      className="grid h-8 w-8 place-items-center rounded-full border border-[var(--line)] bg-surface text-muted transition hover:bg-paper-2 hover:text-heading"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden />
                    </a>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}
    </article>
  );
}

function VitalCard({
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
  const status = vitalStatus(kind, value);
  const raw = (value || "").trim();
  const showUnit = raw && !/[a-z°%]/i.test(raw);
  const displayUnit = kind === "temp" && Number.parseFloat(raw) < 45 ? "°C" : unit;
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-[var(--radius-lg)] bg-paper-2 px-2.5 py-2">
      <div className="flex items-center justify-between gap-1">
        <span className="flex min-w-0 items-center gap-1 text-xs font-medium text-muted">
          <Icon className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden />
          <span className="truncate">{label}</span>
        </span>
        {status ? (
          <span
            className={cn(
              "inline-flex shrink-0 items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-semibold",
              status === "normal"
                ? "bg-[var(--success-soft)] text-success"
                : "bg-[var(--warning-soft)] text-[var(--warning)]",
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
      <p className="text-lg font-semibold leading-tight text-heading tabular-nums">
        {raw || "—"}
        {showUnit ? <span className="ml-1 text-xs font-normal text-muted">{displayUnit}</span> : null}
      </p>
    </div>
  );
}

function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { id: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          aria-pressed={value === o.id}
          onClick={() => onChange(o.id)}
          className={cn(
            "rounded-full px-3 py-1 text-xs font-semibold transition focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]",
            value === o.id
              ? "bg-primary text-white shadow-[var(--shadow-sm)]"
              : "bg-surface text-muted hover:text-heading",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
