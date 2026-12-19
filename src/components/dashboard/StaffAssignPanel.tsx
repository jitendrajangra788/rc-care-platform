"use client";

import { useMemo, useState } from "react";
import { History } from "lucide-react";
import type { Booking, LeaveRequest, NurseAvailability, Staff } from "@/lib/types";
import { findAssignmentConflicts, formatShiftLabel, staffWorkBlock } from "@/lib/schedule";
import { formatDateTime } from "@/lib/format";
import { ANNOUNCE_RELOAD_MS, reloadAfterSave } from "@/lib/client-refresh";
import { notifyEvent } from "@/lib/notification-sound";
import { cn } from "@/lib/utils";
import { toast } from "@/components/ui/toast";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { SearchInput } from "@/components/ui/SearchInput";

type Availability = "free" | "busy" | "leave" | "blocked";

const AVAILABILITY_LABEL: Record<Availability, string> = {
  free: "Available",
  busy: "Duty overlap",
  leave: "On leave",
  blocked: "Not assignable",
};

const AVAILABILITY_TONE: Record<Availability, string> = {
  free: "bg-[#e8f7f2] text-[#0f766e]",
  busy: "bg-[var(--warning-soft,#fff4e0)] text-[#9a6700]",
  leave: "bg-[var(--danger-soft,#fdecec)] text-danger",
  blocked: "bg-paper-2 text-muted",
};

/** Search, check and confirm staff for a booking. Server re-checks conflicts on save. */
export function StaffAssignPanel({
  booking,
  staff,
  otherBookings,
  leaves,
  availability,
}: {
  booking: Booking;
  staff: Staff[];
  otherBookings: Booking[];
  leaves: LeaveRequest[];
  availability: NurseAvailability[];
}) {
  const [q, setQ] = useState("");
  const [onlyFree, setOnlyFree] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [busy, setBusy] = useState(false);
  const currentId = booking.assignedStaffId;

  const rows = useMemo(() => {
    return staff
      .map((s) => {
        const block = staffWorkBlock(s, booking.shift);
        const conflicts = block
          ? []
          : findAssignmentConflicts({
              staffId: s.id,
              booking: { ...booking, assignedStaffId: s.id },
              bookings: otherBookings,
              leaves,
              availability,
            }).filter((c) => c.type !== "dates" && c.type !== "shift");
        const state: Availability = block
          ? "blocked"
          : conflicts.some((c) => c.type === "leave" || c.type === "unavailable")
            ? "leave"
            : conflicts.length
              ? "busy"
              : "free";
        return { s, state, reason: block || conflicts[0]?.message, conflicts };
      })
      .sort((a, b) => {
        if (a.s.id === currentId) return -1;
        if (b.s.id === currentId) return 1;
        const rank = { free: 0, busy: 1, leave: 2, blocked: 3 };
        return rank[a.state] - rank[b.state] || a.s.name.localeCompare(b.s.name);
      });
  }, [staff, booking, otherBookings, leaves, availability, currentId]);

  const needle = q.trim().toLowerCase();
  const visible = rows.filter(
    (r) =>
      (!onlyFree || r.state === "free" || r.s.id === currentId) &&
      (!needle ||
        r.s.name.toLowerCase().includes(needle) ||
        r.s.role.toLowerCase().includes(needle) ||
        (r.s.area || "").toLowerCase().includes(needle) ||
        r.s.skills.some((k) => k.toLowerCase().includes(needle))),
  );
  const freeCount = rows.filter((r) => r.state === "free").length;
  const pick = rows.find((r) => r.s.id === selected);
  const current = staff.find((s) => s.id === currentId);

  async function save(staffId: string | null) {
    setBusy(true);
    const res = await fetch("/api/bookings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        staffId ? { id: booking.id, assignedStaffId: staffId } : { id: booking.id, clearStaff: true },
      ),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    setSelected(null);
    setConfirmClear(false);
    if (!res.ok) {
      toast.error(res.status === 409 ? "Schedule conflict" : "Assignment failed", data.error);
      return;
    }
    if (staffId) {
      const name = staff.find((s) => s.id === staffId)?.name || "Staff";
      toast.success(currentId ? "Staff replaced" : "Staff assigned", `${name} has been notified`);
      notifyEvent("duty", { dedupeKey: `assign-${booking.id}-${staffId}` });
      reloadAfterSave(undefined, ANNOUNCE_RELOAD_MS);
    } else {
      toast.success("Staff removed from duty");
      reloadAfterSave();
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold text-muted">
          {currentId ? "Replace staff" : "Assign staff"} · {formatShiftLabel(booking)} · {booking.startDate}
          {booking.endDate ? ` → ${booking.endDate}` : " → ongoing"}
        </p>
        <span className="text-[11px] text-muted">{freeCount} available</span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <SearchInput value={q} onChange={setQ} placeholder="Search name, role, area, skill" />
        <label className="inline-flex items-center gap-1.5 text-xs text-muted">
          <input type="checkbox" className="h-4 w-4 accent-[var(--primary)]" checked={onlyFree} onChange={(e) => setOnlyFree(e.target.checked)} />
          Available only
        </label>
      </div>
      <ul className="max-h-72 divide-y divide-[var(--line)] overflow-y-auto rounded-[var(--radius-lg)] border border-[var(--line)]">
        {visible.length === 0 ? (
          <li className="px-3 py-6 text-center text-sm text-muted">No staff match.</li>
        ) : (
          visible.map(({ s, state, reason }) => {
            const isCurrent = s.id === currentId;
            return (
              <li
                key={s.id}
                className={cn(
                  "flex flex-col gap-2 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between",
                  isCurrent && "bg-primary/[0.04]",
                )}
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-heading">
                    {s.name}
                    {isCurrent ? <span className="ml-1.5 text-[11px] font-semibold text-primary">Current</span> : null}
                  </p>
                  <p className="truncate text-xs text-muted">
                    {s.role}
                    {s.dutyShift ? ` · ${s.dutyShift} shift` : ""}
                    {s.area ? ` · ${s.area}` : ""}
                  </p>
                  {reason && state !== "free" ? <p className="line-clamp-2 text-[11px] text-muted">{reason}</p> : null}
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-bold uppercase", AVAILABILITY_TONE[state])}>
                    {AVAILABILITY_LABEL[state]}
                  </span>
                  {!isCurrent ? (
                    <Button
                      type="button"
                      size="sm"
                      variant={state === "free" ? "primary" : "secondary"}
                      disabled={busy || state !== "free"}
                      onClick={() => setSelected(s.id)}
                    >
                      {currentId ? "Replace" : "Assign"}
                    </Button>
                  ) : null}
                </div>
              </li>
            );
          })
        )}
      </ul>
      {currentId ? (
        <button type="button" className="text-xs font-semibold text-danger" disabled={busy} onClick={() => setConfirmClear(true)}>
          Remove {current?.name || "staff"} from this duty
        </button>
      ) : null}

      {booking.assignmentHistory?.length ? (
        <div className="rounded-[var(--radius-lg)] border border-[var(--line)]">
          <p className="flex items-center gap-1.5 border-b border-[var(--line)] px-3 py-2 text-xs font-semibold uppercase tracking-wide text-muted">
            <History className="h-3.5 w-3.5" /> Assignment history
          </p>
          <ol className="max-h-48 divide-y divide-[var(--line)] overflow-y-auto">
            {booking.assignmentHistory.map((h, i) => (
              <li key={`${h.at}-${i}`} className="px-3 py-2 text-xs">
                <p className="font-semibold text-heading">
                  {h.action === "clear"
                    ? `Removed ${h.previousStaffName || h.previousStaffId || "staff"}`
                    : h.action === "replace"
                      ? `${h.previousStaffName || h.previousStaffId} → ${h.staffName || h.staffId}`
                      : `Assigned ${h.staffName || h.staffId}`}
                </p>
                <p className="text-muted">
                  {formatDateTime(h.at)}
                  {h.actorName ? ` · ${h.actorName}` : ""}
                </p>
              </li>
            ))}
          </ol>
        </div>
      ) : null}

      <ConfirmDialog
        open={Boolean(pick)}
        tone="primary"
        title={pick ? `${currentId ? "Replace with" : "Assign"} ${pick.s.name}?` : ""}
        description={
          pick
            ? `${booking.id} · ${formatShiftLabel(booking)} · from ${booking.startDate}${booking.endDate ? ` to ${booking.endDate}` : ""}.${current ? ` ${current.name} will be taken off this duty.` : ""} ${pick.s.name} will be notified (no patient details in the alert).`
            : ""
        }
        confirmLabel={currentId ? "Replace staff" : "Assign staff"}
        busy={busy}
        onConfirm={() => pick && void save(pick.s.id)}
        onCancel={() => setSelected(null)}
      />
      <ConfirmDialog
        open={confirmClear}
        title={`Remove ${current?.name || "staff"} from ${booking.id}?`}
        description="The duty becomes unassigned and the staff member is notified."
        confirmLabel="Remove"
        busy={busy}
        onConfirm={() => void save(null)}
        onCancel={() => setConfirmClear(false)}
      />
    </div>
  );
}
