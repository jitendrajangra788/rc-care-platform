"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, FileText, UserRoundCheck, XCircle } from "lucide-react";
import type { Booking, LeaveRequest, NurseAvailability } from "@/lib/types";
import {
  leaveDutyConflicts,
  leaveTotalDays,
  leaveTypeLabel,
  suggestReplacements,
  type LeaveStaff,
} from "@/lib/leave";
import { formatShiftLabel } from "@/lib/schedule";
import { formatDate, formatDateTime } from "@/lib/format";
import { ANNOUNCE_RELOAD_MS, reloadAfterSave } from "@/lib/client-refresh";
import { notifyEvent } from "@/lib/notification-sound";
import { toast } from "@/components/ui/toast";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { StatusBadge } from "@/components/ui/StatusBadge";
export function LeaveDecisionPanel({
  leave,
  staff,
  bookings,
  leaves,
  availability,
  canDecide,
}: {
  leave: LeaveRequest;
  staff: LeaveStaff[];
  bookings: Booking[];
  leaves: LeaveRequest[];
  availability: NurseAvailability[];
  canDecide: boolean;
}) {
  const [remarks, setRemarks] = useState("");
  const [ack, setAck] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<"approved" | "rejected" | null>(null);
  const [assign, setAssign] = useState<{ booking: Booking; staffId: string; name: string } | null>(null);

  const conflicts = useMemo(() => leaveDutyConflicts(leave, bookings), [leave, bookings]);
  const suggestions = useMemo(
    () =>
      new Map(
        conflicts.map((b) => [
          b.id,
          suggestReplacements({
            booking: b,
            excludeStaffId: leave.staffId,
            staff,
            bookings,
            // Treat this leave as approved while checking cover.
            leaves: leaves.map((l) => (l.id === leave.id ? { ...l, status: "approved" as const } : l)),
            availability,
          }),
        ]),
      ),
    [conflicts, leave, staff, bookings, leaves, availability],
  );
  const pending = leave.status === "pending";

  async function decide(status: "approved" | "rejected") {
    setBusy(true);
    const res = await fetch("/api/extra", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        resource: "leave",
        id: leave.id,
        status,
        remarks: remarks.trim() || undefined,
        confirmConflicts: ack,
      }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    setConfirm(null);
    if (!res.ok) {
      toast.error("Leave not updated", data.error);
      return;
    }
    toast.success(status === "approved" ? "Leave approved" : "Leave rejected", `${leave.staffName} has been notified`);
    reloadAfterSave();
  }

  async function reassign() {
    if (!assign) return;
    setBusy(true);
    const res = await fetch("/api/bookings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: assign.booking.id, assignedStaffId: assign.staffId }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    setAssign(null);
    if (!res.ok) {
      toast.error("Reassign failed", data.error);
      return;
    }
    toast.success("Duty reassigned", `${assign.booking.id} → ${assign.name}`);
    notifyEvent("duty", { dedupeKey: `assign-${assign.booking.id}-${assign.staffId}` });
    reloadAfterSave(undefined, ANNOUNCE_RELOAD_MS);
  }

  return (
    <div className="space-y-3">
      <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
        <Fact label="Staff" value={leave.staffName} />
        <Fact label="Type" value={leaveTypeLabel(leave.leaveType)} />
        <Fact label="Days" value={String(leaveTotalDays(leave))} />
        <Fact label="From" value={formatDate(leave.fromDate)} />
        <Fact label="To" value={formatDate(leave.toDate)} />
        <Fact label="Status" value={<StatusBadge status={leave.status} />} />
      </dl>
      <div className="rounded-[var(--radius-lg)] border border-[var(--line)] px-3 py-2.5 text-sm">
        <p className="text-[11px] uppercase tracking-wide text-muted">Reason</p>
        <p className="mt-1 whitespace-pre-wrap text-heading">{leave.reason}</p>
        {leave.documentUrl ? (
          <a href={leave.documentUrl} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-primary">
            <FileText className="h-3.5 w-3.5" /> {leave.documentName || "Supporting document"}
          </a>
        ) : null}
        <p className="mt-2 text-xs text-muted">Requested {formatDateTime(leave.createdAt)}</p>
      </div>

      {leave.decidedAt ? (
        <div className="rounded-[var(--radius-lg)] bg-paper-2 px-3 py-2.5 text-sm">
          <p className="font-semibold text-heading">
            {leave.status === "approved" ? "Approved" : "Rejected"} {formatDateTime(leave.decidedAt)}
            {leave.decidedByName ? ` · ${leave.decidedByName}` : ""}
          </p>
          {leave.remarks ? <p className="mt-1 text-muted">{leave.remarks}</p> : null}
        </div>
      ) : null}

      {leave.status !== "rejected" ? (
        <section className="rounded-[var(--radius-lg)] border border-[var(--line)]">
          <header className="flex items-center gap-2 border-b border-[var(--line)] px-3 py-2">
            {conflicts.length ? (
              <AlertTriangle className="h-4 w-4 text-warning" />
            ) : (
              <CheckCircle2 className="h-4 w-4 text-success" />
            )}
            <p className="text-sm font-semibold text-heading">
              {conflicts.length ? `${conflicts.length} duty conflict(s) on these dates` : "No duty conflicts"}
            </p>
          </header>
          {conflicts.length ? (
            <ul className="divide-y divide-[var(--line)]">
              {conflicts.map((b) => {
                const options = suggestions.get(b.id) || [];
                return (
                  <li key={b.id} className="space-y-2 px-3 py-2.5 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <Link href={`/dashboard/admin/bookings/${b.id}`} className="font-semibold text-heading hover:text-primary">
                          {b.id} · {b.patientName}
                        </Link>
                        <p className="text-xs text-muted">
                          {formatShiftLabel(b)} · {b.startDate}
                          {b.endDate ? ` → ${b.endDate}` : " → ongoing"}
                        </p>
                      </div>
                      <StatusBadge status={b.status} />
                    </div>
                    {options.length ? (
                      <div className="flex flex-wrap gap-1.5">
                        {options.map((o) => (
                          <button
                            key={o.staff.id}
                            type="button"
                            disabled={busy}
                            onClick={() => setAssign({ booking: b, staffId: o.staff.id, name: o.staff.name })}
                            title={o.reasons.join(" · ")}
                            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--line)] bg-surface px-2.5 py-1 text-xs font-semibold text-heading transition hover:border-primary hover:text-primary"
                          >
                            <UserRoundCheck className="h-3.5 w-3.5" /> {o.staff.name}
                            <span className="font-normal text-muted">· {o.staff.role}</span>
                          </button>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-muted">No free replacement found — open the booking to choose manually.</p>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : null}
        </section>
      ) : null}

      {pending && canDecide ? (
        <div className="space-y-2">
          <label className="block text-sm font-medium text-heading">
            Remarks {confirm === "rejected" ? "(required)" : "(optional, sent to staff)"}
            <textarea
              className="field mt-1.5"
              rows={2}
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Visible to the staff member"
              maxLength={500}
            />
          </label>
          {conflicts.length ? (
            <label className="flex items-start gap-2 rounded-[var(--radius-lg)] bg-[var(--warning-soft,#fff7e6)] px-3 py-2 text-xs text-heading">
              <input type="checkbox" className="mt-0.5 h-4 w-4" checked={ack} onChange={(e) => setAck(e.target.checked)} />
              I understand {conflicts.length} duty(s) stay assigned to {leave.staffName} until I reassign them. Nothing is cancelled automatically.
            </label>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              disabled={busy || (conflicts.length > 0 && !ack)}
              onClick={() => setConfirm("approved")}
            >
              <CheckCircle2 className="h-4 w-4" /> Approve
            </Button>
            <Button
              type="button"
              variant="secondary"
              disabled={busy}
              onClick={() => {
                if (!remarks.trim()) {
                  toast.info("Add a remark", "Tell the staff member why leave is rejected.");
                  return;
                }
                setConfirm("rejected");
              }}
            >
              <XCircle className="h-4 w-4" /> Reject
            </Button>
          </div>
        </div>
      ) : pending ? (
        <p className="text-xs text-muted">Only admins can approve or reject leave.</p>
      ) : null}

      <ConfirmDialog
        open={confirm !== null}
        tone={confirm === "rejected" ? "danger" : "primary"}
        title={confirm === "approved" ? `Approve leave for ${leave.staffName}?` : `Reject leave for ${leave.staffName}?`}
        description={`${formatDate(leave.fromDate)} → ${formatDate(leave.toDate)} · ${leaveTotalDays(leave)} day(s). The staff member will be notified.`}
        confirmLabel={confirm === "approved" ? "Approve" : "Reject"}
        busy={busy}
        onConfirm={() => confirm && void decide(confirm)}
        onCancel={() => setConfirm(null)}
      />
      <ConfirmDialog
        open={assign !== null}
        tone="primary"
        title={assign ? `Assign ${assign.booking.id} to ${assign.name}?` : ""}
        description="The new nurse is notified. The duty is checked again for conflicts before saving."
        confirmLabel="Assign"
        busy={busy}
        onConfirm={() => void reassign()}
        onCancel={() => setAssign(null)}
      />
    </div>
  );
}

function Fact({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-[var(--radius-lg)] border border-[var(--line)] px-3 py-2">
      <dt className="text-[11px] uppercase tracking-wide text-muted">{label}</dt>
      <dd className="mt-0.5 font-semibold text-heading">{value}</dd>
    </div>
  );
}
