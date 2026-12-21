"use client";

import { FormEvent, useState } from "react";
import { CalendarDays, CheckCircle2, FileUp, Plus, Upload } from "lucide-react";
import type { LeaveRequest, StaffDocument } from "@/lib/types";
import { toast } from "@/components/ui/toast";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Drawer } from "@/components/ui/Drawer";
import { EmptyState } from "@/components/ui/EmptyState";
import { Panel } from "@/components/dashboard/DashboardShell";
import { reloadAfterSave } from "@/lib/client-refresh";
import { LEAVE_TYPES, leaveDays, leaveTotalDays, leaveTypeLabel } from "@/lib/leave";

function readFileAsDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("read failed"));
    reader.readAsDataURL(file);
  });
}

export function NurseExtras({
  leaves,
  documents,
  leavePolicy,
}: {
  leaves: LeaveRequest[];
  documents: StaffDocument[];
  leavePolicy?: string;
}) {
  const [saving, setSaving] = useState(false);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [docOpen, setDocOpen] = useState(false);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [leaveFileName, setLeaveFileName] = useState("");
  const [docFileName, setDocFileName] = useState("");
  const totalDays = leaveDays(fromDate, toDate);

  async function submitLeave(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    if (totalDays < 1) {
      toast.error("Check dates", "To date must be on or after from date");
      return;
    }
    const fd = new FormData(form);
    const file = fd.get("document") as File | null;
    if (file && file.size > 4 * 1024 * 1024) {
      toast.error("Document too large", "Max 4 MB");
      return;
    }
    setSaving(true);
    let documentDataUrl: string | undefined;
    if (file && file.size > 0) {
      try {
        documentDataUrl = await readFileAsDataUrl(file);
      } catch {
        setSaving(false);
        toast.error("Could not read document");
        return;
      }
    }
    const res = await fetch("/api/extra", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        resource: "leave",
        leaveType: fd.get("leaveType"),
        fromDate,
        toDate,
        reason: fd.get("reason"),
        documentDataUrl,
        documentName: file && file.size > 0 ? file.name : undefined,
      }),
    });
    setSaving(false);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      toast.error("Leave request failed", data.error);
      return;
    }
    toast.success("Leave request submitted successfully", "Admin has been notified");
    form.reset();
    setFromDate("");
    setToDate("");
    setLeaveFileName("");
    setLeaveOpen(false);
    reloadAfterSave();
  }

  async function submitDoc(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);
    const fd = new FormData(e.currentTarget);
    const file = fd.get("file") as File | null;
    if (!file) {
      setSaving(false);
      toast.info("Choose a file");
      return;
    }
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error("read failed"));
      reader.readAsDataURL(file);
    });
    const res = await fetch("/api/extra", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        resource: "document",
        title: fd.get("title"),
        kind: fd.get("kind"),
        expiryDate: fd.get("expiryDate") || undefined,
        fileDataUrl: dataUrl,
      }),
    });
    setSaving(false);
    const data = await res.json();
    if (!res.ok) {
      toast.error("Upload failed", data.error);
      return;
    }
    toast.success("Document uploaded successfully");
    e.currentTarget.reset();
    setDocFileName("");
    setDocOpen(false);
    reloadAfterSave();
  }

  function pickQuickDates(offsetDays: number, spanDays: number) {
    const start = new Date();
    start.setDate(start.getDate() + offsetDays);
    const end = new Date(start);
    end.setDate(end.getDate() + spanDays - 1);
    setFromDate(start.toISOString().slice(0, 10));
    setToDate(end.toISOString().slice(0, 10));
  }

  return (
    <div className="grid gap-2 lg:grid-cols-2">
      <Drawer
        open={leaveOpen}
        onClose={() => setLeaveOpen(false)}
        title="Apply for leave"
        description="Admin gets an instant popup notification to approve."
      >
        <form onSubmit={submitLeave} className="space-y-2.5">
          <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5 [scrollbar-width:none]">
            {[
              { label: "Today", off: 0, span: 1 },
              { label: "Tomorrow", off: 1, span: 1 },
              { label: "2 Days", off: 1, span: 2 },
              { label: "3 Days", off: 1, span: 3 },
            ].map((q) => (
              <button
                key={q.label}
                type="button"
                onClick={() => pickQuickDates(q.off, q.span)}
                className="shrink-0 rounded-full border border-[var(--line)] bg-surface px-2.5 py-1 text-xs font-semibold text-heading hover:border-primary/40"
              >
                {q.label}
              </button>
            ))}
          </div>
          <label className="block text-sm font-medium text-heading">
            Leave type
            <select name="leaveType" className="field mt-1.5" defaultValue="casual" required>
              {LEAVE_TYPES.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
          </label>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <label className="block text-sm font-medium text-heading">
              From
              <input
                name="fromDate"
                type="date"
                className="field mt-1.5"
                required
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
              />
            </label>
            <label className="block text-sm font-medium text-heading">
              To
              <input
                name="toDate"
                type="date"
                className="field mt-1.5"
                required
                min={fromDate || undefined}
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
              />
            </label>
          </div>
          <p className="text-xs text-muted" aria-live="polite">
            Total days:{" "}
            <strong className="text-heading">{fromDate && toDate ? (totalDays || "Invalid dates") : "—"}</strong>
          </p>
          <label className="block text-sm font-medium text-heading">
            Reason
            <textarea
              name="reason"
              className="field mt-1.5"
              rows={3}
              placeholder="Reason for leave"
              maxLength={1000}
              required
            />
          </label>
          <div className="block text-sm font-medium text-heading">
            <span>Supporting document (optional)</span>
            <label className="mt-1.5 flex cursor-pointer items-center gap-3 rounded-xl border-2 border-dashed border-[var(--line-strong)] bg-paper-2/50 px-3 py-2.5 transition hover:border-primary/50 hover:bg-[var(--primary-soft)]/30">
              <span
                className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${
                  leaveFileName
                    ? "bg-[var(--success-soft)] text-success"
                    : "bg-[var(--primary-soft)] text-primary"
                }`}
              >
                {leaveFileName ? <CheckCircle2 className="h-4 w-4" /> : <Upload className="h-4 w-4" />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-xs font-semibold text-heading">
                  {leaveFileName || "Tap to attach medical / supporting proof"}
                </span>
                <span className="block text-[11px] text-muted">
                  {leaveFileName ? "Tap to change file" : "Photo or PDF · optional"}
                </span>
              </span>
              <span className="shrink-0 rounded-full border border-[var(--line)] bg-surface px-2.5 py-1 text-[11px] font-semibold text-primary">
                {leaveFileName ? "Change" : "Browse"}
              </span>
              <input
                name="document"
                type="file"
                accept="image/*,application/pdf"
                className="sr-only"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  setLeaveFileName(f ? `${f.name} (${Math.max(1, Math.round(f.size / 1024))} KB)` : "");
                }}
              />
            </label>
          </div>
          <div className="sticky bottom-0 -mx-4 flex items-center gap-2 border-t border-[var(--line)] bg-surface/95 px-4 py-3 backdrop-blur-sm sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:p-0">
            <Button type="button" variant="outline" onClick={() => setLeaveOpen(false)} className="h-11 flex-1 sm:h-auto sm:flex-none">
              Cancel
            </Button>
            <Button type="submit" loading={saving} disabled={saving} className="h-11 flex-[2] sm:h-auto sm:flex-none">
              Submit leave
            </Button>
          </div>
        </form>
      </Drawer>

      <Drawer
        open={docOpen}
        onClose={() => setDocOpen(false)}
        title="Upload document"
        description="ID, nursing certificate, or vaccine proof."
      >
        <form onSubmit={submitDoc} className="space-y-2.5">
          <label className="block text-sm font-medium text-heading">
            Title
            <input
              name="title"
              className="field mt-1.5"
              placeholder="Aadhaar / Nursing certificate"
              required
            />
          </label>
          <label className="block text-sm font-medium text-heading">
            Type
            <select name="kind" className="field mt-1.5" defaultValue="id">
              <option value="id">ID</option>
              <option value="certificate">Certificate</option>
              <option value="vaccine">Vaccine</option>
              <option value="other">Other</option>
            </select>
          </label>
          <label className="block text-sm font-medium text-heading">
            Expiry (optional)
            <input name="expiryDate" type="date" className="field mt-1.5" />
          </label>
          <div className="block text-sm font-medium text-heading">
            <span>File *</span>
            <label className="mt-1.5 flex cursor-pointer items-center gap-3 rounded-xl border-2 border-dashed border-[var(--line-strong)] bg-paper-2/50 px-3 py-2.5 transition hover:border-primary/50 hover:bg-[var(--primary-soft)]/30">
              <span
                className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${
                  docFileName
                    ? "bg-[var(--success-soft)] text-success"
                    : "bg-[var(--primary-soft)] text-primary"
                }`}
              >
                {docFileName ? <CheckCircle2 className="h-4 w-4" /> : <Upload className="h-4 w-4" />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-xs font-semibold text-heading">
                  {docFileName || "Tap to choose ID, certificate or PDF"}
                </span>
                <span className="block text-[11px] text-muted">
                  {docFileName ? "Tap to change file" : "JPG, PNG or PDF"}
                </span>
              </span>
              <span className="shrink-0 rounded-full border border-[var(--line)] bg-surface px-2.5 py-1 text-[11px] font-semibold text-primary">
                {docFileName ? "Change" : "Browse"}
              </span>
              <input
                name="file"
                type="file"
                accept="image/*,application/pdf"
                className="sr-only"
                required
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  setDocFileName(f ? `${f.name} (${Math.max(1, Math.round(f.size / 1024))} KB)` : "");
                }}
              />
            </label>
          </div>
          <div className="sticky bottom-0 -mx-4 flex items-center gap-2 border-t border-[var(--line)] bg-surface/95 px-4 py-3 backdrop-blur-sm sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:p-0">
            <Button type="button" variant="outline" onClick={() => setDocOpen(false)} className="h-11 flex-1 sm:h-auto sm:flex-none">
              Cancel
            </Button>
            <Button type="submit" loading={saving} disabled={saving} className="h-11 flex-[2] sm:h-auto sm:flex-none">
              Upload document
            </Button>
          </div>
        </form>
      </Drawer>

      <Panel
        title="Leave requests"
        subtitle={`${leaves.length} total · instant admin alert`}
        action={
          <Button type="button" size="sm" onClick={() => setLeaveOpen(true)}>
            <Plus className="h-3.5 w-3.5" /> Apply leave
          </Button>
        }
      >
        {leavePolicy ? (
          <details className="mb-2 rounded-[var(--radius-lg)] bg-paper-2 px-3 py-2 text-xs">
            <summary className="cursor-pointer font-semibold text-heading">Leave policy</summary>
            <p className="mt-1.5 whitespace-pre-wrap text-muted">{leavePolicy}</p>
          </details>
        ) : null}

        <div className="space-y-2">
          {leaves.length === 0 ? (
            <EmptyState
              icon={<CalendarDays className="h-5 w-5" />}
              title="No leave requests"
              description="Tap Apply leave to submit dates for admin approval."
              actionLabel="Apply leave"
              onAction={() => setLeaveOpen(true)}
            />
          ) : (
            leaves.map((l) => (
              <div
                key={l.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-lg)] bg-paper-2 px-3 py-2.5 text-sm"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-heading">
                    {l.fromDate} → {l.toDate}
                    <span className="ml-1 font-normal text-muted">
                      · {leaveTypeLabel(l.leaveType)} · {leaveTotalDays(l)} day(s)
                    </span>
                  </p>
                  {l.reason ? <p className="text-xs text-muted">{l.reason}</p> : null}
                  {l.remarks ? (
                    <p className="mt-0.5 text-xs text-heading">Admin: {l.remarks}</p>
                  ) : null}
                </div>
                <Badge
                  tone={
                    l.status === "approved"
                      ? "success"
                      : l.status === "rejected"
                        ? "danger"
                        : "warning"
                  }
                >
                  {l.status}
                </Badge>
              </div>
            ))
          )}
        </div>
      </Panel>

      <Panel
        title="Documents"
        subtitle={`${documents.length} uploaded · ID, certificates, vaccines`}
        action={
          <Button type="button" size="sm" onClick={() => setDocOpen(true)}>
            <Plus className="h-3.5 w-3.5" /> Upload
          </Button>
        }
      >
        <div className="space-y-2">
          {documents.length === 0 ? (
            <EmptyState
              icon={<FileUp className="h-5 w-5" />}
              title="No documents yet"
              description="Upload your ID or certificates here."
              actionLabel="Upload document"
              onAction={() => setDocOpen(true)}
            />
          ) : (
            documents.map((d) => (
              <a
                key={d.id}
                href={d.fileUrl}
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-between gap-2 rounded-[var(--radius-lg)] bg-paper-2 px-3 py-2.5 text-sm font-medium text-primary hover:bg-secondary"
              >
                <span>{d.title}</span>
                <span className="text-xs text-muted">
                  {d.kind}
                  {d.expiryDate ? ` · exp ${d.expiryDate}` : ""}
                </span>
              </a>
            ))
          )}
        </div>
      </Panel>
    </div>
  );
}
