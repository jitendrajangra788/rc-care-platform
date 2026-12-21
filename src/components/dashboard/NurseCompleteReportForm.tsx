"use client";

import { FormEvent, useMemo, useState } from "react";
import {
  CheckCircle2,
  FileUp,
  Pill,
  Plus,
  RefreshCw,
  Stethoscope,
  Upload,
  X,
} from "lucide-react";
import type { Booking } from "@/lib/types";
import { todayISO } from "@/lib/schedule";
import { patientDisplay } from "@/lib/nurse-worklist";
import { toast } from "@/components/ui/toast";
import { Button } from "@/components/ui/Button";
import { Drawer } from "@/components/ui/Drawer";
import { Input, Select, Textarea } from "@/components/ui/Input";
import { reloadAfterSave } from "@/lib/client-refresh";
import { cn } from "@/lib/utils";

type VitalsStatus = "" | "normal" | "attention" | "not_checked";
type MedsStatus = "" | "on_time" | "some_skipped" | "reaction";

const VITALS_OPTIONS: { key: Exclude<VitalsStatus, "">; label: string; tone: "success" | "warning" | "neutral" }[] = [
  { key: "normal", label: "All normal", tone: "success" },
  { key: "attention", label: "Needs attention", tone: "warning" },
  { key: "not_checked", label: "Not checked", tone: "neutral" },
];

const MEDS_OPTIONS: { key: Exclude<MedsStatus, "">; label: string; tone: "success" | "warning" | "danger" }[] = [
  { key: "on_time", label: "All given on time", tone: "success" },
  { key: "some_skipped", label: "Some skipped", tone: "warning" },
  { key: "reaction", label: "Reaction noted", tone: "danger" },
];

const CONDITION_CHIPS = [
  "Alert",
  "Comfortable",
  "Good appetite",
  "Poor appetite",
  "In pain",
  "Slept well",
  "Restless",
  "Low mood",
  "Mobile with support",
] as const;

const TASK_CHIPS = [
  "Vitals check",
  "Meds given",
  "Bathing",
  "Feeding",
  "Mobility",
  "Physio",
  "Wound care",
  "Catheter care",
] as const;

const TEMPLATES = [
  {
    label: "Routine stable shift",
    lead: "Patient remained stable throughout the shift.",
    vitals: "normal" as VitalsStatus,
    meds: "on_time" as MedsStatus,
    condition: ["Alert", "Comfortable", "Good appetite"],
    tasks: ["Vitals check", "Meds given", "Feeding", "Mobility"],
  },
  {
    label: "Post-op recovery",
    lead: "Post-operative monitoring completed; dressing intact and dry, pain controlled with prescribed analgesics.",
    vitals: "normal" as VitalsStatus,
    meds: "on_time" as MedsStatus,
    condition: ["Comfortable", "In pain", "Mobile with support"],
    tasks: ["Vitals check", "Meds given", "Wound care", "Mobility"],
  },
] as const;

function labelOf<T extends string>(options: { key: T; label: string }[], key: T | "") {
  return options.find((o) => o.key === key)?.label || "";
}

function withExtra(base: string, extra: string) {
  const e = extra.trim();
  if (base && e) return `${base} — ${e}`;
  return base || e;
}

function friendlyDate(iso: string) {
  const today = todayISO();
  const d = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  const label = d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
  const y = new Date(`${today}T12:00:00`);
  y.setDate(y.getDate() - 1);
  const yesterday = y.toISOString().slice(0, 10);
  if (iso === today) return `Today, ${label}`;
  if (iso === yesterday) return `Yesterday, ${label}`;
  return label;
}

function Chip({
  on,
  onClick,
  children,
  tone = "primary",
}: {
  on: boolean;
  onClick: () => void;
  children: React.ReactNode;
  tone?: "primary" | "success" | "warning" | "danger" | "neutral";
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        "rounded-full border px-3 py-1.5 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50",
        !on && "border-[var(--line)] bg-surface text-muted hover:text-heading",
        on && tone === "primary" && "border-primary bg-[var(--primary-soft)] text-primary",
        on && tone === "success" && "border-success/50 bg-[var(--success-soft)] text-success",
        on && tone === "warning" && "border-warning/50 bg-[var(--warning-soft)] text-[var(--warning)]",
        on && tone === "danger" && "border-danger/40 bg-[var(--danger-soft)] text-danger",
        on && tone === "neutral" && "border-[var(--line-strong)] bg-paper-2 text-heading",
      )}
    >
      {children}
    </button>
  );
}

function Section({
  step,
  title,
  hint,
  children,
}: {
  step: number;
  title: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-2 rounded-2xl border border-[var(--line)] bg-surface p-3">
      <div className="flex items-baseline gap-2">
        <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[var(--primary-soft)] text-[10px] font-bold text-primary">
          {step}
        </span>
        <h4 className="text-sm font-bold text-heading">{title}</h4>
        {hint ? <span className="text-[11px] text-muted">{hint}</span> : null}
      </div>
      {children}
    </section>
  );
}

export function NurseCompleteReportForm({
  patientId,
  patientName,
  bookings,
  defaultBookingId,
}: {
  patientId: string;
  patientName: string;
  bookings: Booking[];
  defaultBookingId?: string;
}) {
  const openedFromDuty = Boolean(defaultBookingId);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [dutyEditing, setDutyEditing] = useState(false);
  const [dateEditing, setDateEditing] = useState(false);

  const [bookingId, setBookingId] = useState(defaultBookingId || bookings[0]?.id || "");
  const [dutyDate, setDutyDate] = useState(todayISO());

  const [lead, setLead] = useState("");
  const [vitals, setVitals] = useState<VitalsStatus>("");
  const [vitalsExtra, setVitalsExtra] = useState("");
  const [condition, setCondition] = useState<string[]>([]);
  const [conditionExtra, setConditionExtra] = useState("");
  const [meds, setMeds] = useState<MedsStatus>("");
  const [medsExtra, setMedsExtra] = useState("");
  const [tasks, setTasks] = useState<string[]>([]);
  const [summary, setSummary] = useState("");
  const [summaryTouched, setSummaryTouched] = useState(false);
  const [familyUpdate, setFamilyUpdate] = useState("");
  const [needsReview, setNeedsReview] = useState(false);
  const [reviewReason, setReviewReason] = useState("");

  const [files, setFiles] = useState<{ name: string; sizeKb: number; dataUrl: string }[]>([]);

  const booking = bookings.find((b) => b.id === bookingId);
  const display = patientDisplay({ name: patientName }, booking);

  const vitalsNote = withExtra(labelOf(VITALS_OPTIONS, vitals), vitalsExtra);
  const medsNote = withExtra(labelOf(MEDS_OPTIONS, meds), medsExtra);
  const conditionNote = withExtra(condition.join(", "), conditionExtra);

  const draft = useMemo(() => {
    const parts: string[] = [];
    if (lead) parts.push(lead);
    if (conditionNote) parts.push(`Condition: ${conditionNote}.`);
    if (vitalsNote) parts.push(`Vitals: ${vitalsNote}.`);
    if (medsNote) parts.push(`Medicines: ${medsNote}.`);
    if (tasks.length) parts.push(`Care given: ${tasks.join(", ")}.`);
    return parts.join(" ");
  }, [lead, conditionNote, vitalsNote, medsNote, tasks]);

  const summaryValue = summaryTouched ? summary : draft;

  const hasUserInput =
    Boolean(vitals || meds || condition.length || tasks.length) ||
    Boolean(vitalsExtra || medsExtra || conditionExtra || familyUpdate) ||
    (summaryTouched && summary.trim() !== "");

  function resetForm() {
    setLead("");
    setVitals("");
    setVitalsExtra("");
    setCondition([]);
    setConditionExtra("");
    setMeds("");
    setMedsExtra("");
    setTasks([]);
    setSummary("");
    setSummaryTouched(false);
    setFamilyUpdate("");
    setNeedsReview(false);
    setReviewReason("");
    setFiles([]);
    setDutyEditing(false);
    setDateEditing(false);
  }

  function applyTemplate(tpl: (typeof TEMPLATES)[number]) {
    if (hasUserInput && !window.confirm(`Replace what you've entered with "${tpl.label}"?`)) return;
    setLead(tpl.lead);
    setVitals(tpl.vitals);
    setMeds(tpl.meds);
    setCondition([...tpl.condition]);
    setTasks([...tpl.tasks]);
    setVitalsExtra("");
    setMedsExtra("");
    setConditionExtra("");
    setSummary("");
    setSummaryTouched(false);
  }

  function toggleIn(list: string[], value: string) {
    return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
  }

  async function onFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    const added: { name: string; sizeKb: number; dataUrl: string }[] = [];
    for (const file of Array.from(fileList)) {
      if (files.length + added.length >= 10) {
        toast.error("Limit reached", "You can attach up to 10 files per report");
        break;
      }
      if (!file.type.startsWith("image/") && file.type !== "application/pdf") {
        toast.error("Invalid file", `${file.name}: upload image or PDF only`);
        continue;
      }
      if (file.size > 20 * 1024 * 1024) {
        toast.error("File too large", `${file.name}: keep under 20 MB`);
        continue;
      }
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error("read failed"));
        reader.readAsDataURL(file);
      });
      added.push({
        name: file.name,
        sizeKb: Math.max(1, Math.round(file.size / 1024)),
        dataUrl,
      });
    }
    if (added.length) setFiles((prev) => [...prev, ...added]);
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const body = summaryValue.trim();
    if (body.length < 3) {
      toast.error("Summary needed", "Pick a few options above or write a short summary");
      return;
    }
    if (needsReview && !reviewReason.trim()) {
      toast.error("Reason required", "Add why this report needs doctor review");
      return;
    }
    // TODO(api): care reports have no "doctor review requested" field (doctorChecked is set by
    // the doctor), so the flag and reason are carried at the top of the summary text.
    const finalSummary = needsReview
      ? `[Needs doctor review] Reason: ${reviewReason.trim()}\n\n${body}`
      : body;

    setSaving(true);
    const res = await fetch("/api/care-reports", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        patientId,
        bookingId: bookingId || undefined,
        dutyDate,
        reportType: "complete",
        summary: finalSummary,
        conditionNote: conditionNote || undefined,
        vitalsNote: vitalsNote || undefined,
        medsNote: medsNote || undefined,
        tasksDone: tasks.length ? tasks.join(", ") : undefined,
        familyUpdate: familyUpdate.trim() || undefined,
        attachmentName: files[0]?.name || undefined,
        fileDataUrl: files[0]?.dataUrl || undefined,
        attachments:
          files.length > 0
            ? files.map((f) => ({ name: f.name, fileDataUrl: f.dataUrl }))
            : undefined,
      }),
    });
    const data = await res.json();
    setSaving(false);
    if (!res.ok) {
      toast.error("Report upload failed", data.error);
      return;
    }
    toast.success("Care report submitted", display.name);
    resetForm();
    setOpen(false);
    reloadAfterSave();
  }

  const subtitle = [display.name, booking?.shift ? `${booking.shift} shift` : null, friendlyDate(dutyDate)]
    .filter(Boolean)
    .join(" · ");

  return (
    <>
      <section className="soft-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl border-l-4 border-l-primary p-3.5">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[var(--primary-soft)] text-primary">
            <FileUp className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-heading">Shift care report</h3>
            <p className="text-xs text-muted">Tap through in under a minute after your shift</p>
          </div>
        </div>
        <Button type="button" onClick={() => setOpen(true)} className="w-full sm:w-auto">
          <Plus className="h-4 w-4" />
          New care report
        </Button>
      </section>

      <Drawer
        open={open}
        onClose={() => !saving && setOpen(false)}
        title="New care report"
        description={subtitle}
        wide
      >
        <form onSubmit={onSubmit} className="space-y-3">
          <p className="text-[11px] text-muted">Care desk and family can view this report</p>

          {/* Duty + date */}
          {openedFromDuty && !dutyEditing ? (
            <div className="flex items-center justify-between gap-2 rounded-xl bg-paper-2/60 px-3 py-2 text-sm">
              <span className="min-w-0 truncate font-semibold text-heading">
                {[booking?.id, booking?.careType, friendlyDate(dutyDate)].filter(Boolean).join(" · ")}
              </span>
              <button
                type="button"
                onClick={() => setDutyEditing(true)}
                className="shrink-0 text-xs font-semibold text-primary hover:underline"
              >
                Change
              </button>
            </div>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2">
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-heading">Linked duty</span>
                <Select value={bookingId} onChange={(e) => setBookingId(e.target.value)}>
                  <option value="">No booking link</option>
                  {bookings.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.id} · {b.careType} · {b.status}
                    </option>
                  ))}
                </Select>
              </label>
              <div className="space-y-1">
                <span className="text-xs font-semibold text-heading">Duty date</span>
                {dateEditing ? (
                  <Input
                    type="date"
                    required
                    max={todayISO()}
                    value={dutyDate}
                    onChange={(e) => setDutyDate(e.target.value || todayISO())}
                    onBlur={() => setDateEditing(false)}
                    autoFocus
                  />
                ) : (
                  <div className="field flex items-center justify-between !py-2">
                    <span className="text-sm text-heading">{friendlyDate(dutyDate)}</span>
                    <button
                      type="button"
                      onClick={() => setDateEditing(true)}
                      className="text-xs font-semibold text-primary hover:underline"
                    >
                      Change date
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Templates */}
          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-muted">Start from a template</p>
            <div className="flex flex-wrap gap-1.5">
              {TEMPLATES.map((tpl) => (
                <button
                  key={tpl.label}
                  type="button"
                  onClick={() => applyTemplate(tpl)}
                  className="rounded-full border border-dashed border-primary/40 bg-[var(--primary-soft)]/40 px-3 py-1.5 text-xs font-semibold text-primary transition hover:bg-[var(--primary-soft)]"
                >
                  {tpl.label}
                </button>
              ))}
            </div>
          </div>

          <Section step={1} title="Vitals">
            <div className="flex flex-wrap gap-1.5">
              {VITALS_OPTIONS.map((o) => (
                <Chip key={o.key} tone={o.tone} on={vitals === o.key} onClick={() => setVitals(vitals === o.key ? "" : o.key)}>
                  {o.label}
                </Chip>
              ))}
            </div>
            {vitals === "attention" || vitalsExtra ? (
              <Input
                placeholder="What needs attention? e.g. BP 150/95, sugar 210"
                value={vitalsExtra}
                onChange={(e) => setVitalsExtra(e.target.value)}
              />
            ) : null}
          </Section>

          <Section step={2} title="Patient condition" hint="Tap all that apply">
            <div className="flex flex-wrap gap-1.5">
              {CONDITION_CHIPS.map((c) => (
                <Chip key={c} on={condition.includes(c)} onClick={() => setCondition(toggleIn(condition, c))}>
                  {c}
                </Chip>
              ))}
            </div>
            <Input
              placeholder="Anything else? (optional)"
              value={conditionExtra}
              onChange={(e) => setConditionExtra(e.target.value)}
            />
          </Section>

          <Section step={3} title="Medicines">
            <div className="flex flex-wrap gap-1.5">
              {MEDS_OPTIONS.map((o) => (
                <Chip key={o.key} tone={o.tone} on={meds === o.key} onClick={() => setMeds(meds === o.key ? "" : o.key)}>
                  <Pill className="mr-1 inline h-3 w-3" aria-hidden />
                  {o.label}
                </Chip>
              ))}
            </div>
            {meds === "some_skipped" || meds === "reaction" || medsExtra ? (
              <Input
                placeholder={meds === "reaction" ? "Which medicine and what reaction?" : "Which dose was skipped and why?"}
                value={medsExtra}
                onChange={(e) => setMedsExtra(e.target.value)}
              />
            ) : null}
          </Section>

          <Section step={4} title="Tasks completed" hint="Tap all that apply">
            <div className="flex flex-wrap gap-1.5">
              {TASK_CHIPS.map((t) => (
                <Chip key={t} on={tasks.includes(t)} onClick={() => setTasks(toggleIn(tasks, t))}>
                  {tasks.includes(t) ? "✓ " : "+ "}
                  {t}
                </Chip>
              ))}
            </div>
          </Section>

          <Section step={5} title="Summary" hint={summaryTouched ? "Edited by you" : "Auto-drafted from your selections"}>
            <Textarea
              rows={4}
              placeholder="Pick options above and a draft appears here — edit freely."
              value={summaryValue}
              onChange={(e) => {
                setSummary(e.target.value);
                setSummaryTouched(true);
              }}
            />
            {summaryTouched && draft ? (
              <button
                type="button"
                onClick={() => {
                  setSummary("");
                  setSummaryTouched(false);
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
              >
                <RefreshCw className="h-3 w-3" /> Re-draft from selections
              </button>
            ) : null}
          </Section>

          <Section step={6} title="Family update" hint="Optional">
            <Textarea
              rows={2}
              placeholder="What the family should know about today"
              value={familyUpdate}
              onChange={(e) => setFamilyUpdate(e.target.value)}
            />
          </Section>

          {/* Doctor review flag */}
          <div
            className={cn(
              "space-y-2 rounded-2xl border p-3 transition",
              needsReview ? "border-warning/50 bg-[var(--warning-soft)]/50" : "border-[var(--line)] bg-surface",
            )}
          >
            <button
              type="button"
              role="switch"
              aria-checked={needsReview}
              onClick={() => setNeedsReview((v) => !v)}
              className="flex w-full items-center justify-between gap-3 text-left"
            >
              <span className="flex items-center gap-2">
                <Stethoscope className={cn("h-4 w-4", needsReview ? "text-[var(--warning)]" : "text-muted")} />
                <span className="text-sm font-semibold text-heading">Needs doctor review</span>
              </span>
              <span
                className={cn(
                  "relative h-5 w-9 shrink-0 rounded-full transition",
                  needsReview ? "bg-warning" : "bg-[var(--line-strong)]",
                )}
              >
                <span
                  className={cn(
                    "absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all",
                    needsReview ? "left-[1.125rem]" : "left-0.5",
                  )}
                />
              </span>
            </button>
            {needsReview ? (
              <Input
                required
                placeholder="Reason for review *"
                aria-label="Reason for review"
                value={reviewReason}
                onChange={(e) => setReviewReason(e.target.value)}
              />
            ) : null}
          </div>

          {/* Attachments (multiple PDF/photos up to 20 MB each) */}
          <div className="space-y-2">
            <label
              className={cn(
                "flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-dashed px-3 py-2.5 transition",
                files.length > 0
                  ? "border-success/40 bg-[var(--success-soft)]/50"
                  : "border-[var(--line-strong)] bg-paper-2/40 hover:border-primary/40 hover:bg-[var(--primary-soft)]/30",
              )}
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <span
                  className={cn(
                    "grid h-9 w-9 shrink-0 place-items-center rounded-lg",
                    files.length > 0 ? "bg-success text-white" : "bg-[var(--primary-soft)] text-primary",
                  )}
                >
                  {files.length > 0 ? <CheckCircle2 className="h-4 w-4" /> : <Upload className="h-4 w-4" />}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-xs font-semibold text-heading">
                    {files.length > 0
                      ? `${files.length} file${files.length === 1 ? "" : "s"} attached`
                      : "Attach PDFs or photos (optional)"}
                  </span>
                  <span className="block text-[11px] text-muted">
                    PDF, JPG or PNG · multiple files · max 20 MB each
                  </span>
                </span>
              </span>
              <span className="shrink-0 rounded-full border border-[var(--line)] bg-surface px-3 py-1 text-xs font-semibold text-heading">
                {files.length > 0 ? "Add more" : "Browse"}
              </span>
              <input
                type="file"
                accept="image/*,application/pdf"
                multiple
                className="sr-only"
                onChange={(e) => {
                  void onFiles(e.target.files);
                  e.target.value = "";
                }}
              />
            </label>
            {files.length > 0 ? (
              <ul className="space-y-1">
                {files.map((f, idx) => (
                  <li
                    key={`${f.name}-${idx}`}
                    className="flex items-center justify-between gap-2 rounded-lg border border-[var(--line)] bg-surface px-2.5 py-1.5 text-xs"
                  >
                    <span className="min-w-0 truncate font-medium text-heading">{f.name}</span>
                    <span className="flex shrink-0 items-center gap-2 text-muted">
                      <span>
                        {f.sizeKb >= 1024 ? `${(f.sizeKb / 1024).toFixed(1)} MB` : `${f.sizeKb} KB`}
                      </span>
                      <button
                        type="button"
                        aria-label={`Remove ${f.name}`}
                        onClick={() => setFiles((prev) => prev.filter((_, i) => i !== idx))}
                        className="rounded p-0.5 text-danger hover:bg-[var(--danger-soft)]"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>

          <div className="sticky bottom-0 -mx-4 flex gap-2 border-t border-[var(--line)] bg-surface/95 px-4 py-3 backdrop-blur-sm sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:p-0">
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
              disabled={saving}
              className="flex-1 justify-center"
            >
              Cancel
            </Button>
            <Button type="submit" loading={saving} disabled={saving} className="h-11 flex-[2] justify-center">
              <Upload className="h-4 w-4" />
              Submit report
            </Button>
          </div>
        </form>
      </Drawer>
    </>
  );
}
