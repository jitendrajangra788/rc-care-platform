"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Download,
  Eye,
  LayoutGrid,
  List,
  Pencil,
  Phone,
  Plus,
  Search,
  Trash2,
  UserRound,
} from "lucide-react";
import type { Attendance, SalaryPayout } from "@/lib/types";
import { monthKey, staffAttendanceStats, staffSalaryStats } from "@/lib/staffStats";
import { formatCurrency, formatPhone, telHref } from "@/lib/format";
import { cn } from "@/lib/utils";
import { usePagedList } from "@/hooks/usePagedList";
import { toast } from "@/components/ui/toast";
import { reloadAfterSave } from "@/lib/client-refresh";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Pagination } from "@/components/ui/Pagination";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { ViewToggle } from "@/components/ui/ViewToggle";
import { FilterTabs } from "@/components/ui/FilterTabs";
import {
  StaffFormModal,
  type StaffRow,
} from "@/components/dashboard/StaffFormModal";

const statusStyle: Record<StaffRow["status"], string> = {
  available: "bg-[var(--success-soft)] text-mint",
  "on-duty": "bg-[var(--info-soft)] text-sea",
  leave: "bg-[var(--warning-soft)] text-warning",
};

function statusLabel(status: StaffRow["status"]) {
  if (status === "on-duty") return "On duty";
  if (status === "available") return "Available";
  return "Leave";
}

export function StaffDirectory({
  staff,
  attendance,
  payouts,
  initialQuery = "",
}: {
  staff: StaffRow[];
  attendance: Attendance[];
  payouts: SalaryPayout[];
  initialQuery?: string;
}) {
  const thisMonth = monthKey();
  const [query, setQuery] = useState(initialQuery);
  const [statusFilter, setStatusFilter] = useState<"all" | StaffRow["status"]>("all");
  const [layout, setLayout] = useState<"list" | "grid">("list");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<StaffRow | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<StaffRow | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const filtered = useMemo(() => {
    return staff.filter((s) => {
      const q = query.trim().toLowerCase();
      const matchQ =
        !q ||
        s.name.toLowerCase().includes(q) ||
        s.phone.includes(q) ||
        s.area.toLowerCase().includes(q) ||
        s.role.toLowerCase().includes(q) ||
        (s.email || "").toLowerCase().includes(q) ||
        (s.dutyShift || "").toLowerCase().includes(q);
      const matchS = statusFilter === "all" || s.status === statusFilter;
      return matchQ && matchS;
    });
  }, [staff, query, statusFilter]);

  const { page, pageCount, pageSize, rows, setPage, setPageSize, resetPage } =
    usePagedList(filtered, 12);

  const teamMonth = useMemo(() => {
    let presents = 0;
    let earned = 0;
    let complete = 0;
    for (const s of staff) {
      const a = staffAttendanceStats(attendance, s.id, thisMonth);
      presents += a.totalMarks;
      complete += a.completeDays;
      earned += staffSalaryStats(payouts, s.id, thisMonth).earned;
    }
    return {
      presents,
      earned,
      complete,
      onDuty: staff.filter((s) => s.status === "on-duty").length,
      available: staff.filter((s) => s.status === "available").length,
    };
  }, [staff, attendance, payouts, thisMonth]);

  const statusTabs = useMemo(
    () => [
      { id: "all", label: "All", count: staff.length },
      {
        id: "available",
        label: "Available",
        count: staff.filter((s) => s.status === "available").length,
      },
      {
        id: "on-duty",
        label: "On duty",
        count: staff.filter((s) => s.status === "on-duty").length,
      },
      {
        id: "leave",
        label: "Leave",
        count: staff.filter((s) => s.status === "leave").length,
      },
    ],
    [staff],
  );

  function exportStaffCsv() {
    const lines = [
      "name,role,status,shift,area,phone,presentsMonth,completeDaysMonth,salaryEarnedMonth,salaryPaidMonth,perShift,monthly",
    ];
    for (const s of staff) {
      const a = staffAttendanceStats(attendance, s.id, thisMonth);
      const p = staffSalaryStats(payouts, s.id, thisMonth);
      lines.push(
        [
          s.name,
          s.role,
          s.status,
          s.dutyShift || "",
          s.area,
          s.phone,
          a.totalMarks,
          a.completeDays,
          p.earned,
          p.paid,
          s.salaryPerShift,
          s.salaryMonthly ?? "",
        ].join(","),
      );
    }
    const blob = new Blob([lines.join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `staff-${thisMonth}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("CSV downloaded");
  }

  async function confirmRemove() {
    if (!confirmDelete) return;
    setDeleteBusy(true);
    const res = await fetch(`/api/staff?id=${encodeURIComponent(confirmDelete.id)}`, {
      method: "DELETE",
    });
    setDeleteBusy(false);
    if (!res.ok) {
      const data = await res.json();
      toast.error("Delete failed", data.error);
      return;
    }
    toast.success("Staff deleted successfully", confirmDelete.name);
    setConfirmDelete(null);
    reloadAfterSave();
  }

  return (
    <div className="dash-stack">
      <PageHeader
        eyebrow="Care desk"
        title="Staff directory"
        subtitle="All team members in one list. Open a profile for attendance, salary, duties, and desk mark."
        action={
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={exportStaffCsv} className="btn btn-outline">
              <Download className="h-4 w-4" /> Export
            </button>
            <button
              type="button"
              onClick={() => {
                setEditing(null);
                setFormOpen(true);
              }}
              className="btn btn-primary"
            >
              <Plus className="h-4 w-4" /> Add staff
            </button>
          </div>
        }
      />

      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi
          label="Presents this month"
          value={String(teamMonth.presents)}
          hint={`${teamMonth.complete} complete days`}
        />
        <Kpi
          label="Salary earned"
          value={formatCurrency(teamMonth.earned)}
          hint="Duty-complete payouts"
        />
        <Kpi
          label="On duty now"
          value={String(teamMonth.onDuty)}
          hint={`${teamMonth.available} available`}
        />
        <Kpi
          label="Team size"
          value={String(staff.length)}
          hint={`${filtered.length} showing`}
        />
      </div>

      <div className="soft-panel space-y-3 rounded-[var(--radius-2xl)] p-3">
        <FilterTabs
          tabs={statusTabs}
          value={statusFilter}
          onChange={(id) => {
            setStatusFilter(id as "all" | StaffRow["status"]);
            resetPage();
          }}
        />
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_auto]">
          <label className="relative block">
            <span className="sr-only">Search staff</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" />
            <input
              className="field field-with-icon"
              placeholder="Search name, phone, area, role…"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                resetPage();
              }}
            />
          </label>
          <ViewToggle
            value={layout}
            onChange={setLayout}
            options={[
              { id: "list", label: "List view", icon: List },
              { id: "grid", label: "Grid view", icon: LayoutGrid },
            ]}
          />
        </div>

        {staff.length === 0 ? (
          <EmptyState
            icon={<UserRound className="h-5 w-5" />}
            title="No staff yet"
            description="Add the first teammate to open the directory."
            actionLabel="Add staff"
            onAction={() => {
              setEditing(null);
              setFormOpen(true);
            }}
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={<Search className="h-5 w-5" />}
            title="No staff match"
            description="Try another search or status filter."
          />
        ) : layout === "list" ? (
          <ul className="space-y-2">
            {rows.map((s) => {
              const att = staffAttendanceStats(attendance, s.id, thisMonth);
              const sal = staffSalaryStats(payouts, s.id, thisMonth);
              const href = `/dashboard/admin/staff/${s.id}`;
              const call = telHref(s.phone);
              return (
                <li
                  key={s.id}
                  className="rounded-2xl border border-[var(--line)] bg-surface p-3"
                >
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
                    <Link href={href} className="flex min-w-0 flex-1 items-center gap-3">
                      <Avatar name={s.name} photoUrl={s.photoUrl} />
                      <div className="min-w-0">
                        <p className="font-name text-[15px] text-heading hover:text-primary">
                          {s.name}
                        </p>
                        <p className="text-xs text-ink-soft">
                          {s.role} · {s.area} · {formatPhone(s.phone)}
                          {s.dutyShift ? ` · ${s.dutyShift}` : ""}
                        </p>
                      </div>
                    </Link>
                    <div className="flex flex-wrap items-center gap-3 lg:justify-end">
                      <span
                        className={cn(
                          "rounded-full px-2.5 py-1 text-[11px] font-semibold",
                          statusStyle[s.status],
                        )}
                      >
                        {statusLabel(s.status)}
                      </span>
                      <p className="text-sm text-heading">
                        {att.totalMarks} marks
                        <span className="ml-2 text-xs text-ink-soft">
                          {att.completeDays} complete
                        </span>
                      </p>
                      <p className="min-w-16 text-sm font-semibold text-heading">
                        {formatCurrency(sal.earned)}
                      </p>
                      <div className="flex flex-wrap items-center gap-1">
                        {call ? (
                          <a href={call} className="btn btn-outline btn-sm" aria-label={`Call ${s.name}`}>
                            <Phone className="h-3.5 w-3.5" />
                          </a>
                        ) : null}
                        <Link href={href} className="btn btn-outline btn-sm" aria-label={`Open ${s.name}`}>
                          <Eye className="h-3.5 w-3.5" />
                          <span>Open</span>
                        </Link>
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          aria-label={`Edit ${s.name}`}
                          onClick={() => {
                            setEditing(s);
                            setFormOpen(true);
                          }}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          aria-label={`Delete ${s.name}`}
                          onClick={() => setConfirmDelete(s)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {rows.map((s) => {
              const att = staffAttendanceStats(attendance, s.id, thisMonth);
              const sal = staffSalaryStats(payouts, s.id, thisMonth);
              const href = `/dashboard/admin/staff/${s.id}`;
              return (
                <Link
                  key={s.id}
                  href={href}
                  className="rounded-2xl border border-[var(--line)] bg-surface p-4 transition hover:border-sea/30 hover:shadow-sm"
                >
                  <div className="flex items-start gap-3">
                    <Avatar name={s.name} photoUrl={s.photoUrl} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-name truncate text-[15px] text-heading">{s.name}</p>
                        <span
                          className={cn(
                            "shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase",
                            statusStyle[s.status],
                          )}
                        >
                          {statusLabel(s.status)}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-ink-soft">
                        {s.role} · {s.dutyShift || "Shift not set"} · {s.area}
                      </p>
                      <p className="mt-2 text-xs text-ink-soft">{formatPhone(s.phone)}</p>
                      <p className="mt-3 text-sm text-heading">
                        <span className="font-semibold">{att.totalMarks}</span> marks ·{" "}
                        <span className="font-semibold">{formatCurrency(sal.earned)}</span>
                      </p>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}

        {filtered.length > 0 ? (
          <Pagination
            page={page}
            pageCount={pageCount}
            pageSize={pageSize}
            total={staff.length}
            filteredCount={filtered.length}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
            pageSizeOptions={[6, 12, 24]}
            noun="staff"
          />
        ) : null}
      </div>

      <StaffFormModal
        open={formOpen}
        editing={editing}
        onClose={() => {
          setFormOpen(false);
          setEditing(null);
        }}
        afterCreateHref={(id) => `/dashboard/admin/staff/${id}`}
      />

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        title="Delete staff?"
        description={
          confirmDelete
            ? `${confirmDelete.name} and their login will be removed.`
            : undefined
        }
        confirmLabel="Delete"
        busy={deleteBusy}
        onConfirm={() => void confirmRemove()}
        onCancel={() => setConfirmDelete(null)}
      />
    </div>
  );
}

function Avatar({ name, photoUrl }: { name: string; photoUrl?: string }) {
  return (
    <div className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-full bg-paper-2 text-sm font-semibold text-sea">
      {photoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={photoUrl} alt="" className="h-full w-full object-cover" />
      ) : (
        name.slice(0, 1)
      )}
    </div>
  );
}

function Kpi({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="soft-panel rounded-2xl p-3">
      <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-ink-soft">
        {label}
      </p>
      <p className="font-display mt-2 text-3xl tracking-[-0.03em]">{value}</p>
      <p className="mt-1 text-xs text-ink-soft">{hint}</p>
    </div>
  );
}
