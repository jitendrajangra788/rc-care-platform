"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, ExternalLink } from "lucide-react";
import type { Booking, LeaveRequest, NurseAvailability } from "@/lib/types";
import {
  LEAVE_TYPES,
  leaveDutyConflicts,
  leaveTotalDays,
  leaveTypeLabel,
  type LeaveStaff,
} from "@/lib/leave";
import { nurseStatusOnDay, todayISO } from "@/lib/schedule";
import { formatDate, formatDateTime } from "@/lib/format";
import { MONTH_NAMES } from "@/lib/payroll";
import { reloadAfterSave } from "@/lib/client-refresh";
import { cn } from "@/lib/utils";
import { toast } from "@/components/ui/toast";
import { Button } from "@/components/ui/Button";
import { Drawer } from "@/components/ui/Drawer";
import { EmptyState } from "@/components/ui/EmptyState";
import { SearchInput } from "@/components/ui/SearchInput";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { DeskKpi } from "@/components/dashboard/DeskUi";
import { LeaveDecisionPanel } from "@/components/dashboard/leave/LeaveDecisionPanel";

export const LEAVE_TABS = [
  { id: "overview", label: "Overview" },
  { id: "pending", label: "Pending" },
  { id: "approved", label: "Approved" },
  { id: "rejected", label: "Rejected" },
  { id: "calendar", label: "Leave calendar" },
  { id: "availability", label: "Staff availability" },
  { id: "history", label: "Leave history" },
  { id: "policy", label: "Leave policy" },
] as const;

export type LeaveTab = (typeof LEAVE_TABS)[number]["id"];

export function LeaveWorkspace({
  leaves,
  staff,
  bookings,
  availability,
  policy,
  initialTab,
  canDecide,
  canEditPolicy,
}: {
  leaves: LeaveRequest[];
  staff: LeaveStaff[];
  bookings: Booking[];
  availability: NurseAvailability[];
  policy: string;
  initialTab: string;
  canDecide: boolean;
  canEditPolicy: boolean;
}) {
  const [tab, setTab] = useState<LeaveTab>(
    LEAVE_TABS.some((t) => t.id === initialTab) ? (initialTab as LeaveTab) : "overview",
  );
  const [q, setQ] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [open, setOpen] = useState<LeaveRequest | null>(null);

  useEffect(() => {
    const url = new URL(window.location.href);
    url.searchParams.set("tab", tab);
    window.history.replaceState(null, "", url);
  }, [tab]);

  const needle = q.trim().toLowerCase();
  const filtered = useMemo(
    () =>
      leaves.filter(
        (l) =>
          (!typeFilter || (l.leaveType || "") === typeFilter) &&
          (!needle ||
            l.staffName.toLowerCase().includes(needle) ||
            l.reason.toLowerCase().includes(needle) ||
            l.fromDate.includes(needle) ||
            l.toDate.includes(needle)),
      ),
    [leaves, needle, typeFilter],
  );

  const today = todayISO();
  const pending = leaves.filter((l) => l.status === "pending");
  const onLeaveToday = leaves.filter((l) => l.status === "approved" && l.fromDate <= today && l.toDate >= today);
  const upcoming = leaves.filter((l) => l.status === "approved" && l.fromDate > today);
  const pendingWithConflicts = pending.filter((l) => leaveDutyConflicts(l, bookings).length > 0);

  const listFor = (status?: LeaveRequest["status"]) =>
    status ? filtered.filter((l) => l.status === status) : filtered;

  return (
    <div className="space-y-3">
      <nav aria-label="Leave sections" className="section-tabs flex gap-1 overflow-x-auto rounded-[var(--radius-lg)] border border-[var(--line)] bg-surface p-1">
        {LEAVE_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            aria-current={tab === t.id ? "page" : undefined}
            className={cn(
              "shrink-0 rounded-[var(--radius-md)] px-3 py-1.5 text-xs font-semibold transition",
              tab === t.id ? "bg-primary text-white shadow-sm" : "text-muted hover:bg-paper-2 hover:text-heading",
            )}
          >
            {t.label}
            {t.id === "pending" && pending.length ? (
              <span className="ml-1 rounded-full bg-[var(--danger)] px-1.5 text-[10px] text-white">{pending.length}</span>
            ) : null}
          </button>
        ))}
      </nav>

      {tab === "overview" ? (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
            <DeskKpi label="Pending" value={String(pending.length)} hint="Waiting for decision" />
            <DeskKpi label="With duty conflicts" value={String(pendingWithConflicts.length)} hint="Need cover before approval" />
            <DeskKpi label="On leave today" value={String(onLeaveToday.length)} hint={formatDate(today)} />
            <DeskKpi label="Upcoming approved" value={String(upcoming.length)} hint="Future dates" />
          </div>
          <LeaveTable
            title="Needs a decision"
            rows={pending.slice(0, 8)}
            bookings={bookings}
            onOpen={setOpen}
            empty="No pending leave requests."
          />
          <LeaveTable
            title="On leave today"
            rows={onLeaveToday}
            bookings={bookings}
            onOpen={setOpen}
            empty="Nobody is on approved leave today."
          />
        </div>
      ) : null}

      {tab === "pending" || tab === "approved" || tab === "rejected" || tab === "history" ? (
        <div className="space-y-2">
          <div className="grid gap-2 sm:grid-cols-[1fr_12rem]">
            <SearchInput value={q} onChange={setQ} placeholder="Search staff, dates or reason" />
            <select className="field text-sm" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} aria-label="Leave type">
              <option value="">All types</option>
              {LEAVE_TYPES.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>
          <LeaveTable
            title={LEAVE_TABS.find((t) => t.id === tab)?.label || ""}
            rows={listFor(tab === "history" ? undefined : tab)}
            bookings={bookings}
            onOpen={setOpen}
            empty="No leave requests here."
            showDecision={tab !== "pending"}
          />
        </div>
      ) : null}

      {tab === "calendar" ? <LeaveCalendar leaves={leaves} onOpen={setOpen} /> : null}

      {tab === "availability" ? (
        <StaffAvailability staff={staff} bookings={bookings} leaves={leaves} availability={availability} />
      ) : null}

      {tab === "policy" ? <PolicyEditor policy={policy} canEdit={canEditPolicy} /> : null}

      {open ? (
        <Drawer open wide title={`Leave · ${open.staffName}`} description={`${formatDate(open.fromDate)} → ${formatDate(open.toDate)}`} onClose={() => setOpen(null)}>
          <LeaveDecisionPanel
            leave={open}
            staff={staff}
            bookings={bookings}
            leaves={leaves}
            availability={availability}
            canDecide={canDecide}
          />
          <Link href={`/dashboard/admin/ops/leaves/${open.id}`} className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-primary">
            Open full record <ExternalLink className="h-3 w-3" />
          </Link>
        </Drawer>
      ) : null}
    </div>
  );
}

function LeaveTable({
  title,
  rows,
  bookings,
  onOpen,
  empty,
  showDecision = false,
}: {
  title: string;
  rows: LeaveRequest[];
  bookings: Booking[];
  onOpen: (l: LeaveRequest) => void;
  empty: string;
  showDecision?: boolean;
}) {
  return (
    <section className="soft-panel rounded-[var(--radius-2xl)] p-4">
      <h2 className="font-display text-xl text-heading">{title}</h2>
      {rows.length === 0 ? (
        <div className="mt-3">
          <EmptyState title={empty} />
        </div>
      ) : (
        <>
          <ul className="mt-3 space-y-2 md:hidden">
            {rows.map((l) => {
              const conflicts = l.status === "rejected" ? 0 : leaveDutyConflicts(l, bookings).length;
              return (
                <li
                  key={l.id}
                  onClick={() => onOpen(l)}
                  className="cursor-pointer rounded-[var(--radius-lg)] border border-[var(--line)] bg-surface p-3 text-sm"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-heading">{l.staffName}</p>
                      <p className="text-xs text-muted">
                        {leaveTypeLabel(l.leaveType)} · {leaveTotalDays(l)} day(s)
                      </p>
                    </div>
                    <StatusBadge status={l.status} />
                  </div>
                  <p className="mt-1.5 text-xs text-heading">
                    {formatDate(l.fromDate)} → {formatDate(l.toDate)}
                  </p>
                  <p className="mt-0.5 line-clamp-2 text-xs text-muted">{l.reason}</p>
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <span className={cn("text-xs", conflicts ? "font-semibold text-warning" : "text-muted")}>
                      {conflicts ? `${conflicts} duty conflict(s)` : "No conflicts"}
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpen(l);
                      }}
                    >
                      {l.status === "pending" ? "Review" : "View"}
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
          <div className="mt-3 hidden overflow-x-auto rounded-[var(--radius-lg)] border border-[var(--line)] md:block">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="bg-paper-2 text-left text-xs uppercase tracking-wide text-muted">
              <tr>
                <th className="px-3 py-2">Staff</th>
                <th className="px-3 py-2">Type</th>
                <th className="px-3 py-2">Dates</th>
                <th className="px-3 py-2">Days</th>
                <th className="px-3 py-2">Duty conflicts</th>
                <th className="px-3 py-2">Status</th>
                {showDecision ? <th className="px-3 py-2">Decision</th> : null}
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--line)]">
              {rows.map((l) => {
                const conflicts = l.status === "rejected" ? 0 : leaveDutyConflicts(l, bookings).length;
                return (
                  <tr key={l.id} className="cursor-pointer hover:bg-paper-2" onClick={() => onOpen(l)}>
                    <td className="px-3 py-2">
                      <p className="font-semibold text-heading">{l.staffName}</p>
                      <p className="line-clamp-1 text-xs text-muted">{l.reason}</p>
                    </td>
                    <td className="px-3 py-2">{leaveTypeLabel(l.leaveType)}</td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      {formatDate(l.fromDate)} → {formatDate(l.toDate)}
                    </td>
                    <td className="px-3 py-2">{leaveTotalDays(l)}</td>
                    <td className="px-3 py-2">
                      {conflicts ? (
                        <span className="font-semibold text-warning">{conflicts} duty(s)</span>
                      ) : (
                        <span className="text-muted">None</span>
                      )}
                    </td>
                    <td className="px-3 py-2">
                      <StatusBadge status={l.status} />
                    </td>
                    {showDecision ? (
                      <td className="px-3 py-2 text-xs text-muted">
                        {l.decidedAt ? `${formatDateTime(l.decidedAt)}${l.decidedByName ? ` · ${l.decidedByName}` : ""}` : "—"}
                        {l.remarks ? <span className="block line-clamp-1">{l.remarks}</span> : null}
                      </td>
                    ) : null}
                    <td className="px-3 py-2 text-right">
                      <Button type="button" size="sm" variant="secondary" onClick={(e) => { e.stopPropagation(); onOpen(l); }}>
                        {l.status === "pending" ? "Review" : "View"}
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        </>
      )}
    </section>
  );
}

function LeaveCalendar({ leaves, onOpen }: { leaves: LeaveRequest[]; onOpen: (l: LeaveRequest) => void }) {
  const now = new Date();
  const [ym, setYm] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const first = new Date(ym.y, ym.m, 1);
  const days = new Date(ym.y, ym.m + 1, 0).getDate();
  const offset = (first.getDay() + 6) % 7;
  const pad = (n: number) => String(n).padStart(2, "0");
  const iso = (d: number) => `${ym.y}-${pad(ym.m + 1)}-${pad(d)}`;
  const visible = leaves.filter((l) => l.status !== "rejected");
  const today = todayISO();

  const shift = (delta: number) =>
    setYm(({ y, m }) => {
      const d = new Date(y, m + delta, 1);
      return { y: d.getFullYear(), m: d.getMonth() };
    });

  return (
    <section className="soft-panel rounded-[var(--radius-2xl)] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-xl text-heading">
          {MONTH_NAMES[ym.m]} {ym.y}
        </h2>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-primary" /> Approved</span>
          <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-[var(--warning)]" /> Pending</span>
          <div className="flex items-center gap-1">
            <button type="button" aria-label="Previous month" className="btn btn-outline btn-sm shrink-0 px-2" onClick={() => shift(-1)}>
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button type="button" aria-label="Next month" className="btn btn-outline btn-sm shrink-0 px-2" onClick={() => shift(1)}>
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
      <div className="mt-3 overflow-x-auto">
        <div className="grid min-w-[640px] grid-cols-7 gap-1 text-xs">
          {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
            <div key={d} className="px-1 py-1 font-semibold uppercase text-muted">
              {d}
            </div>
          ))}
          {Array.from({ length: offset }).map((_, i) => (
            <div key={`pad-${i}`} />
          ))}
          {Array.from({ length: days }).map((_, i) => {
            const day = iso(i + 1);
            const items = visible.filter((l) => l.fromDate <= day && l.toDate >= day);
            return (
              <div
                key={day}
                className={cn(
                  "min-h-[5.5rem] rounded-[var(--radius-md)] border border-[var(--line)] bg-surface p-1.5",
                  day === today && "border-primary",
                )}
              >
                <p className={cn("text-[11px] font-semibold", day === today ? "text-primary" : "text-muted")}>{i + 1}</p>
                <div className="mt-1 space-y-0.5">
                  {items.slice(0, 3).map((l) => (
                    <button
                      key={l.id}
                      type="button"
                      onClick={() => onOpen(l)}
                      className={cn(
                        "block w-full truncate rounded px-1 py-0.5 text-left text-[11px] font-medium",
                        l.status === "approved" ? "bg-primary/10 text-primary" : "bg-[var(--warning)]/15 text-heading",
                      )}
                    >
                      {l.staffName}
                    </button>
                  ))}
                  {items.length > 3 ? <p className="text-[10px] text-muted">+{items.length - 3} more</p> : null}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function StaffAvailability({
  staff,
  bookings,
  leaves,
  availability,
}: {
  staff: LeaveStaff[];
  bookings: Booking[];
  leaves: LeaveRequest[];
  availability: NurseAvailability[];
}) {
  const [day, setDay] = useState(todayISO());
  const [q, setQ] = useState("");
  const rows = staff
    .filter((s) => !q.trim() || s.name.toLowerCase().includes(q.trim().toLowerCase()))
    .map((s) => {
      const st = nurseStatusOnDay({
        staff: s as Parameters<typeof nurseStatusOnDay>[0]["staff"],
        day,
        bookings,
        leaves,
        availability,
      });
      const pendingLeave = leaves.find((l) => l.staffId === s.id && l.status === "pending" && l.fromDate <= day && l.toDate >= day);
      return { s, st, pendingLeave };
    });
  const counts = rows.reduce<Record<string, number>>((acc, r) => {
    acc[r.st.status] = (acc[r.st.status] || 0) + 1;
    return acc;
  }, {});

  return (
    <section className="soft-panel rounded-[var(--radius-2xl)] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-xl text-heading">Staff availability</h2>
        <div className="grid w-full gap-2 sm:w-auto sm:grid-cols-[11rem_14rem]">
          <input type="date" className="field text-sm" value={day} onChange={(e) => setDay(e.target.value || todayISO())} aria-label="Day" />
          <SearchInput value={q} onChange={setQ} placeholder="Search staff" />
        </div>
      </div>
      <p className="mt-1 text-xs text-muted">
        {counts.available || 0} available · {counts["on-duty"] || 0} on duty · {counts.leave || 0} on leave · {counts.unavailable || 0} unavailable
      </p>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {rows.map(({ s, st, pendingLeave }) => (
          <li key={s.id} className="rounded-[var(--radius-lg)] border border-[var(--line)] px-3 py-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="truncate font-semibold text-heading">{s.name}</p>
              <StatusBadge status={st.status === "leave" ? "on_leave" : st.status} />
            </div>
            <p className="text-xs text-muted">
              {s.role}
              {s.dutyShift ? ` · ${s.dutyShift}` : ""}
              {st.duties.length ? ` · ${st.duties.map((d) => d.id).join(", ")}` : ""}
              {st.note ? ` · ${st.note}` : ""}
            </p>
            {pendingLeave ? <p className="mt-1 text-xs font-semibold text-warning">Pending leave request</p> : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

function PolicyEditor({ policy, canEdit }: { policy: string; canEdit: boolean }) {
  const [text, setText] = useState(policy);
  const [saving, setSaving] = useState(false);

  async function save() {
    setSaving(true);
    const res = await fetch("/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ leavePolicy: text }),
    });
    const data = await res.json().catch(() => ({}));
    setSaving(false);
    if (!res.ok) {
      toast.error("Policy not saved", data.error);
      return;
    }
    toast.success("Leave policy saved");
    reloadAfterSave();
  }

  return (
    <section className="soft-panel rounded-[var(--radius-2xl)] p-4">
      <h2 className="font-display text-xl text-heading">Leave policy</h2>
      <p className="mt-1 text-sm text-muted">Shown to staff on their leave request form.</p>
      {canEdit ? (
        <div className="mt-3 space-y-2">
          <textarea
            className="field min-h-[14rem]"
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={4000}
            placeholder="e.g. Apply at least 3 days before planned leave. Sick leave needs a medical note for 2+ days…"
          />
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-muted">{text.length}/4000</span>
            <Button type="button" onClick={() => void save()} loading={saving} disabled={saving || text === policy}>
              Save policy
            </Button>
          </div>
        </div>
      ) : policy ? (
        <p className="mt-3 whitespace-pre-wrap text-sm text-heading">{policy}</p>
      ) : (
        <div className="mt-3">
          <EmptyState title="No leave policy set" description="An admin can add the policy here." />
        </div>
      )}
    </section>
  );
}
