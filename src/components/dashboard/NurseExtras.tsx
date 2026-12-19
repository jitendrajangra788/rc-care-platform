"use client";

import { FormEvent, useState } from "react";
import { FileUp, CalendarDays } from "lucide-react";
import type { LeaveRequest, StaffDocument } from "@/lib/types";
import { toast } from "@/components/ui/toast";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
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
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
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
    reloadAfterSave();
  }

  return (
    <div className="grid gap-2 lg:grid-cols-2">
      <Panel
        title="Leave request"
        subtitle="Submit dates for admin approval."
        action={<CalendarDays className="h-5 w-5 text-primary" />}
      >
        {leavePolicy ? (
          <details className="mb-2 rounded-[var(--radius-lg)] bg-paper-2 px-3 py-2 text-sm">
            <summary className="cursor-pointer font-semibold text-heading">Leave policy</summary>
            <p className="mt-1.5 whitespace-pre-wrap text-muted">{leavePolicy}</p>
          </details>
        ) : null}
        <form onSubmit={submitLeave} className="space-y-1.5">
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
          <p className="text-sm text-muted" aria-live="polite">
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
          <label className="block text-sm font-medium text-heading">
            Supporting document (optional)
            <input name="document" type="file" accept="image/*,application/pdf" className="field mt-1.5" />
          </label>
          <Button type="submit" loading={saving} disabled={saving}>
            Submit leave
          </Button>
        </form>

        <div className="mt-2 space-y-2 border-t border-[var(--line)] pt-3">
          {leaves.length === 0 ? (
            <EmptyState title="No leave requests" description="Submit dates above for admin approval." />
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
        subtitle="Upload ID, certificates, and vaccine proofs."
        action={<FileUp className="h-5 w-5 text-primary" />}
      >
        <form onSubmit={submitDoc} className="space-y-1.5">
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
          <label className="block text-sm font-medium text-heading">
            File
            <input
              name="file"
              type="file"
              accept="image/*,application/pdf"
              className="field mt-1.5"
              required
            />
          </label>
          <Button type="submit" loading={saving} disabled={saving}>
            Upload document
          </Button>
        </form>

        <div className="mt-2 space-y-2 border-t border-[var(--line)] pt-4">
          {documents.length === 0 ? (
            <EmptyState title="No documents yet" description="Upload your ID or certificates here." />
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
