"use client";

import { FormEvent, useEffect, useState } from "react";
import { Clock, Lock, Plus, RotateCcw, Search, Trash2 } from "lucide-react";
import type { Booking, MedicationLog, MedicationType } from "@/lib/types";
import { cn } from "@/lib/utils";
import { usePagedList } from "@/hooks/usePagedList";
import { PhotoCapture } from "@/components/dashboard/PhotoCapture";
import { Drawer } from "@/components/ui/Drawer";
import { Pagination } from "@/components/ui/Pagination";
import { toast } from "@/components/ui/toast";
import { reloadAfterSave } from "@/lib/client-refresh";

const typeOptions: { value: MedicationType; label: string }[] = [
  { value: "injection", label: "Injection" },
  { value: "tablet", label: "Tablet" },
  { value: "syrup", label: "Syrup" },
  { value: "iv", label: "IV Infusion" },
  { value: "ointment", label: "Ointment" },
  { value: "other", label: "Other" },
];

const typeBadge: Record<MedicationType, string> = {
  injection: "bg-[#fde8e4] text-[#c45c4a]",
  tablet: "bg-[#e8f1fb] text-sea",
  syrup: "bg-[#eef8f0] text-mint",
  iv: "bg-[#f3eef8] text-[#6b4f9a]",
  ointment: "bg-[#fff4e5] text-[#b7791f]",
  other: "bg-paper-2 text-ink-soft",
};

export function MedicationPanel({
  duties,
  logs,
}: {
  duties: Booking[];
  logs: MedicationLog[];
}) {
  const [bookingId, setBookingId] = useState(duties[0]?.id || "");
  const [medicineName, setMedicineName] = useState("");
  const [type, setType] = useState<MedicationType>("injection");
  const [dose, setDose] = useState("");
  const [route, setRoute] = useState("IM");
  const [notes, setNotes] = useState("");
  const [liveTime, setLiveTime] = useState("");
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null);

  useEffect(() => {
    const fmt = () => {
      const d = new Date();
      setLiveTime(
        d.toLocaleString("en-IN", {
          day: "2-digit",
          month: "short",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: true,
        }),
      );
    };
    const t0 = window.setTimeout(fmt, 0);
    const id = window.setInterval(fmt, 1000);
    return () => {
      window.clearTimeout(t0);
      window.clearInterval(id);
    };
  }, []);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");
  const [historyQuery, setHistoryQuery] = useState("");
  const [historyType, setHistoryType] = useState<"all" | MedicationType>("all");
  const [modalOpen, setModalOpen] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    setOk("");
    const res = await fetch("/api/medications", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        bookingId,
        medicineName,
        type,
        dose,
        route,
        notes,
        timeGiven: new Date().toISOString(),
        photoDataUrl: photoDataUrl || undefined,
      }),
    });
    const data = await res.json();
    setSaving(false);
    if (!res.ok) {
      setError(data.error || "Could not save entry");
      toast.error("Medicine chart save failed", data.error);
      return;
    }
    setOk("Entry added to medicine chart");
    toast.success("Saved successfully", `${medicineName} added to medicine chart`);
    setMedicineName("");
    setDose("");
    setRoute(defaultRoute[type] || "");
    setNotes("");
    setPhotoDataUrl(null);
    setModalOpen(false);
    reloadAfterSave();
  }

  async function onDelete(id: string) {
    if (!confirm("Remove this chart entry?")) return;
    const res = await fetch(`/api/medications?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    if (!res.ok) {
      const data = await res.json();
      toast.error("Delete failed", data.error);
      return;
    }
    toast.success("Entry removed successfully");
    reloadAfterSave();
  }

  const selected = duties.find((d) => d.id === bookingId);
  const recentMeds = Array.from(
    new Map(
      logs
        .filter((l) => l.bookingId === bookingId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((l) => [l.medicineName.toLowerCase(), l] as const),
    ).values(),
  ).slice(0, 6);
  const defaultRoute: Partial<Record<MedicationType, string>> = {
    injection: "IM",
    tablet: "Oral",
    syrup: "Oral",
    iv: "IV",
    ointment: "Topical",
  };
  const filteredLogs = logs.filter((l) => {
    if (historyType !== "all" && l.type !== historyType) return false;
    const q = historyQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      l.medicineName.toLowerCase().includes(q) ||
      l.patientName.toLowerCase().includes(q) ||
      l.dose.toLowerCase().includes(q) ||
      (l.route || "").toLowerCase().includes(q) ||
      l.bookingId.toLowerCase().includes(q)
    );
  });

  const {
    page,
    pageCount,
    pageSize,
    rows: logRows,
    setPage,
    setPageSize,
    resetPage,
  } = usePagedList(filteredLogs, 8);

  const injectCount = logs.filter((l) => l.type === "injection" || l.type === "iv").length;

  return (
    <div className="space-y-2">
      <div className="nurse-hero flex flex-wrap items-center justify-between gap-2 p-2.5 md:p-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
            Clinical record · MAR
          </p>
          <h2 className="font-display mt-0.5 text-xl tracking-[-0.03em] text-heading md:text-2xl">
            Medicine chart
          </h2>
          <p className="text-xs text-muted">
            {logs.length} entries · {injectCount} inject / IV · {duties.length} patients
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setError("");
            setOk("");
            setModalOpen(true);
          }}
          className="btn btn-primary shrink-0"
        >
          <Plus className="h-4 w-4" /> New entry
        </button>
      </div>

      <Drawer
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="New medicine entry"
        description="Auto-locked live date & time · saved to patient MAR"
        wide
      >
        <form onSubmit={onSubmit} className="space-y-3">
          {duties.length === 0 ? (
            <div className="rounded-[var(--radius-lg)] bg-paper-2 px-4 py-3 text-center text-sm text-muted">
              No active patient assigned to you. You can still review your past entries on the
              right — new logs unlock after care desk assigns a duty.
            </div>
          ) : (
            <>
              <label className="block text-sm font-medium text-heading">
                Patient
                <select
                  className="field mt-1.5"
                  value={bookingId}
                  onChange={(e) => setBookingId(e.target.value)}
                  required
                >
                  {duties.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.patientName} · {d.id}
                    </option>
                  ))}
                </select>
              </label>

              {selected ? (
                <div className="rounded-2xl bg-paper-2 px-4 py-3 text-sm">
                  <p className="font-name">{selected.patientName}</p>
                  <p className="mt-1 text-muted">
                    {selected.careType} · {selected.shift} · {selected.address}
                  </p>
                </div>
              ) : null}

              {recentMeds.length ? (
                <div>
                  <p className="mb-1.5 text-xs font-semibold text-muted">Repeat a recent medicine (auto-fill)</p>
                  <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5 [scrollbar-width:none]">
                    {recentMeds.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          setMedicineName(m.medicineName);
                          setType(m.type);
                          setDose(m.dose);
                          setRoute(m.route || defaultRoute[m.type] || "");
                        }}
                        className="shrink-0 rounded-full border border-[var(--line)] bg-surface px-2.5 py-1 text-xs font-semibold text-heading hover:border-primary/40"
                      >
                        {m.medicineName} · {m.dose}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}

              <div>
                <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted">Drug type</p>
                <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5 [scrollbar-width:none] sm:flex-wrap">
                  {typeOptions.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => {
                        setType(opt.value);
                        if (!route || Object.values(defaultRoute).includes(route)) {
                          setRoute(defaultRoute[opt.value] || "");
                        }
                      }}
                      className={cn(
                        "btn btn-sm shrink-0 whitespace-nowrap",
                        type === opt.value ? "btn-primary" : "btn-outline",
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid gap-2 sm:grid-cols-2">
                <label className="block text-sm font-medium">
                  Drug name *
                  <input
                    className="field mt-1.5"
                    value={medicineName}
                    onChange={(e) => setMedicineName(e.target.value)}
                    placeholder="e.g. Ceftriaxone / Insulin"
                    required
                  />
                </label>
                <label className="block text-sm font-medium">
                  Dose *
                  <input
                    className="field mt-1.5"
                    value={dose}
                    onChange={(e) => setDose(e.target.value)}
                    placeholder="e.g. 1g / 10 units / 5ml"
                    required
                  />
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {["1 tab", "500mg", "1g", "5ml", "10 units"].map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setDose(d)}
                        className={cn(
                          "rounded-full border px-2 py-0.5 text-[11px] font-semibold transition",
                          dose === d
                            ? "border-primary bg-primary text-white"
                            : "border-[var(--line)] bg-surface text-muted hover:border-primary/40 hover:text-heading",
                        )}
                      >
                        {d}
                      </button>
                    ))}
                  </div>
                </label>
                <label className="block text-sm font-medium">
                  Route of administration
                  <input
                    className="field mt-1.5"
                    value={route}
                    onChange={(e) => setRoute(e.target.value)}
                    placeholder="Oral / IM / IV / SC"
                  />
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {["Oral", "IM", "IV", "SC", "Topical"].map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setRoute(r)}
                        className={cn(
                          "rounded-full border px-2 py-0.5 text-[11px] font-semibold transition",
                          route === r
                            ? "border-primary bg-primary text-white"
                            : "border-[var(--line)] bg-surface text-muted hover:border-primary/40 hover:text-heading",
                        )}
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                </label>
                <div className="block text-sm font-medium">
                  <span className="flex items-center justify-between gap-2">
                    <span>Time administered</span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-[var(--success-soft)] px-2 py-0.5 text-[10px] font-bold uppercase text-success">
                      <Lock className="h-2.5 w-2.5" /> Auto · Locked
                    </span>
                  </span>
                  <div
                    className="mt-1.5 flex min-h-[42px] items-center justify-between gap-2 rounded-[var(--radius-sm)] border border-[var(--line)] bg-paper-2 px-3 py-2 text-xs font-semibold text-heading select-none"
                    aria-readonly="true"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Clock className="h-3.5 w-3.5 shrink-0 text-primary" />
                      <span className="tabular-nums">{liveTime || "Syncing live time…"}</span>
                    </span>
                    <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-success" />
                  </div>
                  <p className="mt-1 text-[11px] text-muted">
                    Exact date &amp; time is captured automatically on save.
                  </p>
                </div>
              </div>

              <label className="block text-sm font-medium">
                Nurse remarks
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {["Before food", "After food", "After sugar check", "No reaction", "Patient comfortable"].map(
                    (phrase) => {
                      const on = notes.includes(phrase);
                      return (
                        <button
                          key={phrase}
                          type="button"
                          onClick={() =>
                            setNotes(
                              on
                                ? notes
                                    .split(", ")
                                    .filter((x) => x !== phrase)
                                    .join(", ")
                                : [notes.trim(), phrase].filter(Boolean).join(", "),
                            )
                          }
                          className={cn(
                            "rounded-full border px-2 py-0.5 text-[11px] font-semibold transition",
                            on
                              ? "border-primary bg-primary text-white"
                              : "border-[var(--line)] bg-surface text-muted hover:border-primary/40 hover:text-heading",
                          )}
                        >
                          {on ? "✓ " : "+ "}
                          {phrase}
                        </button>
                      );
                    },
                  )}
                </div>
                <textarea
                  className="field mt-1.5"
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Before food, after sugar check, no adverse reaction..."
                />
              </label>

              <PhotoCapture
                value={photoDataUrl}
                onChange={setPhotoDataUrl}
                title="Attach vial / site photo"
                hint="Optional clinical evidence"
                captureMode="environment"
                previewClassName="h-36 rounded-xl"
              />

              <div className="sticky bottom-0 -mx-4 border-t border-[var(--line)] bg-surface/95 px-4 py-3 backdrop-blur-sm sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:p-0">
                <button type="submit" disabled={saving} className="btn btn-primary h-11 w-full text-sm font-semibold">
                  {saving ? "Saving to chart…" : "Add to medicine chart"}
                </button>
              </div>
              {error ? (
                <p className="rounded-2xl bg-[var(--danger-soft)] px-4 py-3 text-sm text-danger">{error}</p>
              ) : null}
              {ok ? (
                <p className="rounded-2xl bg-[var(--success-soft)] px-4 py-3 text-sm text-success">{ok}</p>
              ) : null}
            </>
          )}
        </form>
      </Drawer>

      {/* Chart table */}
      <section className="soft-panel overflow-hidden rounded-2xl">
          <div className="space-y-2 border-b border-[var(--line)] p-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-lg font-bold text-heading">Administered drugs</h3>
                <p className="text-xs text-muted">
                  {filteredLogs.length} of {logs.length} entries · only your logged MAR
                </p>
              </div>
            </div>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
              <input
                className="field field-with-icon !py-1.5 text-xs"
                placeholder="Search medicine, patient, dose, route…"
                value={historyQuery}
                onChange={(e) => {
                  setHistoryQuery(e.target.value);
                  resetPage();
                }}
              />
            </div>
            <div className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-0.5 [scrollbar-width:none]">
              {(["all", "injection", "tablet", "syrup", "iv", "ointment"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => {
                    setHistoryType(t);
                    resetPage();
                  }}
                  className={cn(
                    "shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold capitalize transition",
                    historyType === t
                      ? "bg-primary text-white"
                      : "bg-paper-2 text-muted hover:text-heading",
                  )}
                >
                  {t === "iv" ? "IV" : t}
                </button>
              ))}
            </div>
          </div>

          {filteredLogs.length === 0 ? (
            <div className="px-3 py-6 text-center text-sm text-muted">
              {logs.length === 0
                ? "Chart is empty. Add the first administered drug."
                : "No matching medicine entries."}
            </div>
          ) : (
            <div className="divide-y divide-[var(--line)]">
              {logRows.map((m, index) => (
                <article key={m.id} className="border-l-4 border-l-primary/50 px-3 py-2.5 transition hover:bg-paper-2/40">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] font-semibold text-muted">
                          #{filteredLogs.length - ((page - 1) * pageSize + index)}
                        </span>
                        <h4 className="text-sm font-bold text-heading">{m.medicineName}</h4>
                        <span
                          className={cn(
                            "rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide",
                            typeBadge[m.type],
                          )}
                        >
                          {m.type}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-muted">
                        <span className="font-semibold text-heading">{m.patientName}</span> ·{" "}
                        <span className="font-semibold text-heading">{m.dose}</span>
                        {m.route ? ` · ${m.route}` : ""}
                      </p>
                      <p className="mt-0.5 text-[11px] text-muted">
                        Given {new Date(m.timeGiven).toLocaleString("en-IN")} · {m.bookingId}
                      </p>
                      {m.notes ? (
                        <p className="mt-1.5 rounded-lg bg-paper-2 px-2.5 py-1 text-xs text-heading">
                          {m.notes}
                        </p>
                      ) : null}
                      {m.photoUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={m.photoUrl}
                          alt={m.medicineName}
                          className="mt-2 h-20 w-32 rounded-lg object-cover"
                        />
                      ) : null}
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setBookingId(m.bookingId);
                          setMedicineName(m.medicineName);
                          setType(m.type);
                          setDose(m.dose);
                          setRoute(m.route || defaultRoute[m.type] || "");
                          setModalOpen(true);
                        }}
                        className="rounded-full bg-paper-2 p-1.5 text-primary transition hover:bg-[var(--primary-soft)]"
                        aria-label="Repeat medicine"
                        title="Repeat this medicine"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDelete(m.id)}
                        className="rounded-full bg-[#fde8e4] p-1.5 text-[#c45c4a]"
                        aria-label="Delete entry"
                        title="Delete entry"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </article>
              ))}
              <div className="px-3 py-2">
                <Pagination
                  page={page}
                  pageCount={pageCount}
                  pageSize={pageSize}
                  total={logs.length}
                  filteredCount={logs.length}
                  onPageChange={setPage}
                  onPageSizeChange={setPageSize}
                  pageSizeOptions={[5, 8, 15, 30]}
                  noun="entries"
                />
              </div>
            </div>
          )}
      </section>

      {/* Mobile app-style floating action button above the bottom tab bar */}
      <button
        type="button"
        onClick={() => {
          setError("");
          setOk("");
          setModalOpen(true);
        }}
        className="fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] right-4 z-40 inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-3 text-sm font-semibold text-white shadow-[var(--shadow-lg)] transition active:scale-95 sm:hidden"
        aria-label="New medicine entry"
      >
        <Plus className="h-4 w-4" /> New
      </button>
    </div>
  );
}