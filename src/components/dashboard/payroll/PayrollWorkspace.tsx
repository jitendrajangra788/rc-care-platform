"use client";

import { FormEvent, ReactNode, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Download, FileText, Lock, Play, Plus, Wallet } from "lucide-react";
import type { MonthlySalary, SalaryAdvance, SalaryPaymentMethod, StaffReferral } from "@/lib/types";
import {
  MONTH_NAMES,
  PAYROLL_TABS,
  SALARY_PAYMENT_METHODS,
  type PayrollTab,
  advanceLinkedElsewhere,
  allSalaryPayments,
  attendanceDeductions,
  balanceDue,
  computeNet,
  isSalaryLocked,
  monthLabel,
  otherDeductions,
  paidAmount,
  salaryPayState,
} from "@/lib/payroll";
import { formatINR, cn } from "@/lib/utils";
import { reloadAfterSave } from "@/lib/client-refresh";
import { toast } from "@/components/ui/toast";
import { Button } from "@/components/ui/Button";
import { Drawer } from "@/components/ui/Drawer";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { SearchInput } from "@/components/ui/SearchInput";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { DeskKpi } from "@/components/dashboard/DeskUi";
import { ReferralsPanel } from "@/components/dashboard/payroll/ReferralsPanel";

export type PayrollStaff = {
  id: string;
  name: string;
  role: string;
  phone?: string;
  status: string;
  salaryMonthly?: number;
  salaryPerShift: number;
};

async function send(url: string, method: string, body: unknown) {
  const res = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, data };
}

function downloadCsv(name: string, rows: (string | number)[][]) {
  const csv = rows
    .map((r) => r.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(","))
    .join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

export function PayrollWorkspace({
  salaries,
  staff,
  advances,
  referrals = [],
  initialTab,
  initialMonth,
  initialYear,
  initialStaff,
  dutyPayouts,
}: {
  salaries: MonthlySalary[];
  staff: PayrollStaff[];
  advances: SalaryAdvance[];
  referrals?: StaffReferral[];
  initialTab: PayrollTab;
  initialMonth: number;
  initialYear: number;
  initialStaff?: string;
  dutyPayouts?: ReactNode;
}) {
  const [tab, setTab] = useState<PayrollTab>(initialTab);
  const [month, setMonth] = useState(initialMonth);
  const [year, setYear] = useState(initialYear);
  const [staffFilter, setStaffFilter] = useState(initialStaff || "");
  const [q, setQ] = useState("");
  const [adjusting, setAdjusting] = useState<MonthlySalary | null>(null);
  const [paying, setPaying] = useState<MonthlySalary | null>(null);
  const [confirmProcess, setConfirmProcess] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const url = new URL(window.location.href);
    url.searchParams.set("tab", tab);
    url.searchParams.set("month", String(month));
    url.searchParams.set("year", String(year));
    if (staffFilter) url.searchParams.set("staff", staffFilter);
    else url.searchParams.delete("staff");
    window.history.replaceState(null, "", url);
  }, [tab, month, year, staffFilter]);

  const staffById = useMemo(() => new Map(staff.map((s) => [s.id, s])), [staff]);
  const nameOf = (id: string) => staffById.get(id)?.name || id;
  const needle = q.trim().toLowerCase();
  const matchStaff = (id: string) =>
    (!staffFilter || id === staffFilter) &&
    (!needle || nameOf(id).toLowerCase().includes(needle) || id.toLowerCase().includes(needle));

  const monthRows = useMemo(
    () =>
      salaries
        .filter((s) => s.month === month && s.year === year)
        .filter((s) => matchStaff(s.staffId))
        .sort((a, b) => nameOf(a.staffId).localeCompare(nameOf(b.staffId))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [salaries, month, year, staffFilter, needle, staffById],
  );

  const totals = useMemo(() => {
    const net = monthRows.reduce((s, r) => s + r.netSalary, 0);
    const paid = monthRows.reduce((s, r) => s + paidAmount(r), 0);
    return { net, paid, balance: Math.max(0, net - paid) };
  }, [monthRows]);

  const openAdvanceTotal = advances
    .filter((a) => a.status === "open" && matchStaff(a.staffId))
    .reduce((s, a) => s + a.amount, 0);

  const years = useMemo(() => {
    const set = new Set<number>([new Date().getFullYear(), year]);
    for (const s of salaries) set.add(s.year);
    return Array.from(set).sort((a, b) => b - a);
  }, [salaries, year]);

  async function processMonth() {
    setBusy(true);
    const { ok, data } = await send("/api/salary/monthly", "POST", {
      month,
      year,
      staffId: staffFilter || undefined,
    });
    setBusy(false);
    setConfirmProcess(false);
    if (!ok) {
      toast.error("Could not process payroll", data.error);
      return;
    }
    toast.success(
      `Processed ${data.salaries?.length ?? 0} record(s)`,
      data.skipped ? `${data.skipped} paid record(s) left unchanged` : monthLabel(month, year),
    );
    reloadAfterSave();
  }

  return (
    <div className="space-y-3">
      <nav aria-label="Payroll sections" className="section-tabs flex gap-1 overflow-x-auto rounded-[var(--radius-lg)] border border-[var(--line)] bg-surface p-1">
        {PAYROLL_TABS.map((t) => (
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
          </button>
        ))}
      </nav>

      <div className="grid grid-cols-2 gap-2 md:grid-cols-[10rem_7rem_14rem_1fr]">
        {tab !== "records" && tab !== "advances" && tab !== "referrals" ? (
          <>
            <select
              className="field text-sm"
              value={month}
              onChange={(e) => setMonth(Number(e.target.value))}
              aria-label="Month"
              disabled={tab === "reports"}
            >
              {MONTH_NAMES.map((m, i) => (
                <option key={m} value={i + 1}>
                  {m}
                </option>
              ))}
            </select>
            <select
              className="field text-sm"
              value={year}
              onChange={(e) => setYear(Number(e.target.value))}
              aria-label="Year"
            >
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </>
        ) : null}
        <select
          className="field col-span-2 text-sm md:col-span-1"
          value={staffFilter}
          onChange={(e) => setStaffFilter(e.target.value)}
          aria-label="Staff"
        >
          <option value="">All staff</option>
          {staff.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <SearchInput value={q} onChange={setQ} placeholder="Search staff" className="col-span-2 md:col-span-1" />
      </div>

      {tab === "overview" ? (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2 xl:grid-cols-5">
            <DeskKpi label="Records" value={String(monthRows.length)} hint={monthLabel(month, year)} />
            <DeskKpi label="Net payable" value={formatINR(totals.net)} hint="After deductions & advances" />
            <DeskKpi label="Paid" value={formatINR(totals.paid)} hint="Recorded payments" />
            <DeskKpi label="Balance" value={formatINR(totals.balance)} hint="Still to pay" />
            <DeskKpi label="Open advances" value={formatINR(openAdvanceTotal)} hint="Not yet recovered" />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={() => setTab("monthly")}>
              <Wallet className="h-4 w-4" /> Open monthly payroll
            </Button>
            <Button type="button" variant="secondary" onClick={() => setTab("payments")}>
              Payment history
            </Button>
          </div>
          {dutyPayouts}
        </div>
      ) : null}

      {tab === "records" ? <SalaryRecords staff={staff.filter((s) => matchStaff(s.id))} salaries={salaries} /> : null}

      {tab === "monthly" ? (
        <section className="soft-panel rounded-[var(--radius-2xl)] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-2xl text-heading">Monthly payroll · {monthLabel(month, year)}</h2>
              <p className="text-sm text-muted">
                Process builds salary from attendance. Paid or part-paid rows are locked.
              </p>
            </div>
            <Button type="button" className="w-full sm:w-auto" onClick={() => setConfirmProcess(true)} disabled={busy}>
              <Play className="h-4 w-4" /> Process {staffFilter ? nameOf(staffFilter) : "month"}
            </Button>
          </div>
          {monthRows.length === 0 ? (
            <div className="mt-3">
              <EmptyState title="No salary records for this month" description="Click Process to build them from attendance." />
            </div>
          ) : (
            <>
              <ul className="mt-3 space-y-2 md:hidden">
                {monthRows.map((r) => {
                  const locked = isSalaryLocked(r);
                  const due = balanceDue(r);
                  return (
                    <li key={r.id} className="rounded-[var(--radius-lg)] border border-[var(--line)] bg-surface p-3 text-sm">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-heading">{nameOf(r.staffId)}</p>
                          <p className="text-xs text-muted">
                            {r.presentDays}/{r.workingDays} days
                            {r.lateDays ? ` · ${r.lateDays} late` : ""}
                          </p>
                        </div>
                        <StatusBadge status={salaryPayState(r)} />
                      </div>
                      <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
                        <div>
                          <span className="text-muted">Net</span>
                          <p className="font-semibold text-heading">{formatINR(r.netSalary)}</p>
                        </div>
                        <div>
                          <span className="text-muted">Balance</span>
                          <p className="font-semibold text-heading">{formatINR(due)}</p>
                        </div>
                      </div>
                      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                        {locked ? (
                          <span className="inline-flex items-center gap-1 text-xs text-muted">
                            <Lock className="h-3.5 w-3.5" /> Locked
                          </span>
                        ) : (
                          <Button type="button" size="sm" variant="secondary" onClick={() => setAdjusting(r)}>
                            Adjust
                          </Button>
                        )}
                        {due > 0 && r.status !== "paid" ? (
                          <Button type="button" size="sm" onClick={() => setPaying(r)}>
                            Pay
                          </Button>
                        ) : null}
                        <Link href={`/dashboard/admin/payroll/slip/${r.id}`} className="btn btn-outline btn-sm">
                          Slip
                        </Link>
                      </div>
                    </li>
                  );
                })}
              </ul>
              <div className="mt-3 hidden overflow-x-auto rounded-[var(--radius-lg)] border border-[var(--line)] md:block">
              <table className="w-full min-w-[960px] text-sm">
                <thead className="bg-paper-2 text-left text-xs uppercase tracking-wide text-muted">
                  <tr>
                    <th className="px-3 py-2">Staff</th>
                    <th className="px-3 py-2">Days</th>
                    <th className="px-3 py-2 text-right">Basic</th>
                    <th className="px-3 py-2 text-right">Extra + bonus</th>
                    <th className="px-3 py-2 text-right">Deductions</th>
                    <th className="px-3 py-2 text-right">Advance</th>
                    <th className="px-3 py-2 text-right">Net</th>
                    <th className="px-3 py-2 text-right">Balance</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--line)]">
                  {monthRows.map((r) => {
                    const locked = isSalaryLocked(r);
                    const due = balanceDue(r);
                    return (
                      <tr key={r.id} className="align-middle">
                        <td className="px-3 py-2 font-semibold text-heading">{nameOf(r.staffId)}</td>
                        <td className="px-3 py-2 text-muted">
                          {r.presentDays}/{r.workingDays}
                          {r.lateDays ? ` · ${r.lateDays} late` : ""}
                        </td>
                        <td className="px-3 py-2 text-right">{formatINR(r.basicSalary)}</td>
                        <td className="px-3 py-2 text-right">{formatINR((r.extraDutyPay || 0) + (r.bonus || 0))}</td>
                        <td className="px-3 py-2 text-right">{formatINR(r.deductions)}</td>
                        <td className="px-3 py-2 text-right">{formatINR(r.advanceAdjustment || 0)}</td>
                        <td className="px-3 py-2 text-right font-semibold text-heading">{formatINR(r.netSalary)}</td>
                        <td className="px-3 py-2 text-right">{formatINR(due)}</td>
                        <td className="px-3 py-2">
                          <StatusBadge status={salaryPayState(r)} />
                        </td>
                        <td className="px-3 py-2">
                          <div className="flex justify-end gap-1.5">
                            {locked ? (
                              <span className="inline-flex items-center gap-1 text-xs text-muted" title="Payments recorded — locked">
                                <Lock className="h-3.5 w-3.5" />
                              </span>
                            ) : (
                              <Button type="button" size="sm" variant="secondary" onClick={() => setAdjusting(r)}>
                                Adjust
                              </Button>
                            )}
                            {due > 0 && r.status !== "paid" ? (
                              <Button type="button" size="sm" onClick={() => setPaying(r)}>
                                Pay
                              </Button>
                            ) : null}
                            <Link href={`/dashboard/admin/payroll/slip/${r.id}`} className="btn btn-outline btn-sm">
                              Slip
                            </Link>
                          </div>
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
      ) : null}

      {tab === "advances" ? (
        <AdvancesView
          staff={staff}
          advances={advances.filter((a) => matchStaff(a.staffId))}
          salaries={salaries}
          nameOf={nameOf}
        />
      ) : null}

      {tab === "deductions" ? (
        <SimpleTable
          title={`Deductions · ${monthLabel(month, year)}`}
          empty="No salary records this month."
          head={["Staff", "Late / half days", "Attendance", "Other (authorised)", "Note", "Total"]}
          rows={monthRows.map((r) => [
            nameOf(r.staffId),
            `${r.lateDays} / ${r.halfDays}`,
            formatINR(attendanceDeductions(r)),
            formatINR(otherDeductions(r)),
            r.deductionNote || "—",
            formatINR(r.deductions),
          ])}
        />
      ) : null}

      {tab === "bonus" ? (
        <SimpleTable
          title={`Bonus & incentives · ${monthLabel(month, year)}`}
          empty="No salary records this month."
          head={["Staff", "Extra duty pay", "Bonus", "Note", "Status"]}
          rows={monthRows.map((r) => [
            nameOf(r.staffId),
            formatINR(r.extraDutyPay || 0),
            formatINR(r.bonus || 0),
            r.bonusNote || "—",
            salaryPayState(r),
          ])}
        />
      ) : null}

      {tab === "referrals" ? (
        <ReferralsPanel
          staff={staff}
          referrals={referrals.filter((r) => matchStaff(r.referrerStaffId))}
        />
      ) : null}

      {tab === "payments" ? (
        <PaymentsView salaries={salaries} matchStaff={matchStaff} nameOf={nameOf} />
      ) : null}

      {tab === "slips" ? (
        <section className="soft-panel rounded-[var(--radius-2xl)] p-4">
          <h2 className="font-display text-2xl text-heading">Salary slips · {monthLabel(month, year)}</h2>
          {monthRows.length === 0 ? (
            <div className="mt-3">
              <EmptyState title="No slips yet" description="Process the month to generate slips." />
            </div>
          ) : (
            <ul className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {monthRows.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-2 rounded-[var(--radius-lg)] border border-[var(--line)] px-3 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-heading">{nameOf(r.staffId)}</p>
                    <p className="text-xs text-muted">
                      Net {formatINR(r.netSalary)} · {salaryPayState(r)}
                    </p>
                  </div>
                  <Link href={`/dashboard/admin/payroll/slip/${r.id}`} className="btn btn-outline btn-sm">
                    <FileText className="h-3.5 w-3.5" /> PDF
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      {tab === "reports" ? (
        <ReportsView salaries={salaries.filter((s) => matchStaff(s.staffId))} year={year} nameOf={nameOf} monthRows={monthRows} month={month} />
      ) : null}

      <ConfirmDialog
        open={confirmProcess}
        tone="primary"
        title={`Process payroll for ${monthLabel(month, year)}?`}
        description={`Builds salary from attendance for ${staffFilter ? nameOf(staffFilter) : "all active staff"}. Pending rows are recalculated (bonus, extra pay, advances and authorised deductions are kept). Paid or part-paid rows are not touched.`}
        confirmLabel="Process"
        busy={busy}
        onConfirm={() => void processMonth()}
        onCancel={() => setConfirmProcess(false)}
      />
      {adjusting ? (
        <AdjustDrawer
          row={adjusting}
          staffName={nameOf(adjusting.staffId)}
          advances={advances}
          salaries={salaries}
          onClose={() => setAdjusting(null)}
        />
      ) : null}
      {paying ? (
        <PayDrawer row={paying} staffName={nameOf(paying.staffId)} onClose={() => setPaying(null)} />
      ) : null}
    </div>
  );
}

function SimpleTable({
  title,
  head,
  rows,
  empty,
}: {
  title: string;
  head: string[];
  rows: ReactNode[][];
  empty: string;
}) {
  return (
    <section className="soft-panel rounded-[var(--radius-2xl)] p-4">
      <h2 className="font-display text-2xl text-heading">{title}</h2>
      {rows.length === 0 ? (
        <div className="mt-3">
          <EmptyState title={empty} />
        </div>
      ) : (
        <>
        <ul className="mt-3 space-y-2 md:hidden">
          {rows.map((r, i) => (
            <li key={i} className="rounded-[var(--radius-lg)] border border-[var(--line)] bg-white p-3 text-sm">
              <p className="font-semibold text-heading">{r[0]}</p>
              <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5">
                {r.slice(1).map((c, j) => (
                  <div key={j} className="min-w-0">
                    <dt className="text-[11px] uppercase tracking-wide text-muted">{head[j + 1]}</dt>
                    <dd className="break-words">{c}</dd>
                  </div>
                ))}
              </dl>
            </li>
          ))}
        </ul>
        <div className="mt-3 hidden overflow-x-auto rounded-[var(--radius-lg)] border border-[var(--line)] md:block">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="bg-paper-2 text-left text-xs uppercase tracking-wide text-muted">
              <tr>
                {head.map((h) => (
                  <th key={h} className="px-3 py-2">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--line)]">
              {rows.map((r, i) => (
                <tr key={i}>
                  {r.map((c, j) => (
                    <td key={j} className={cn("px-3 py-2", j === 0 && "font-semibold text-heading")}>
                      {c}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        </>
      )}
    </section>
  );
}

function SalaryRecords({ staff, salaries }: { staff: PayrollStaff[]; salaries: MonthlySalary[] }) {
  return (
    <SimpleTable
      title="Staff salary records"
      empty="No staff match the filter."
      head={["Staff", "Role", "Monthly salary", "Per shift", "Last processed", "Last net", "Profile"]}
      rows={staff.map((s) => {
        const last = salaries
          .filter((r) => r.staffId === s.id)
          .sort((a, b) => b.year - a.year || b.month - a.month)[0];
        return [
          s.name,
          s.role,
          s.salaryMonthly ? formatINR(s.salaryMonthly) : <span className="text-muted">Not set · {formatINR(s.salaryPerShift * 26)} (26 shifts)</span>,
          formatINR(s.salaryPerShift),
          last ? monthLabel(last.month, last.year) : "—",
          last ? `${formatINR(last.netSalary)} · ${salaryPayState(last)}` : "—",
          <Link key="l" href={`/dashboard/admin/staff/${s.id}`} className="text-xs font-semibold text-primary">
            Edit pay
          </Link>,
        ];
      })}
    />
  );
}

function AdvancesView({
  staff,
  advances,
  salaries,
  nameOf,
}: {
  staff: PayrollStaff[];
  advances: SalaryAdvance[];
  salaries: MonthlySalary[];
  nameOf: (id: string) => string;
}) {
  const [saving, setSaving] = useState(false);
  const [closing, setClosing] = useState<SalaryAdvance | null>(null);

  async function create(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    const amount = Number(fd.get("amount"));
    if (!(amount > 0)) {
      toast.error("Enter an amount above 0");
      return;
    }
    setSaving(true);
    const { ok, data } = await send("/api/extra", "POST", {
      resource: "advance",
      staffId: fd.get("staffId"),
      amount,
      reason: String(fd.get("reason") || "").trim() || "Advance",
    });
    setSaving(false);
    if (!ok) {
      toast.error("Advance not saved", data.error);
      return;
    }
    toast.success("Advance recorded");
    form.reset();
    reloadAfterSave();
  }

  async function close(a: SalaryAdvance) {
    setSaving(true);
    const { ok, data } = await send("/api/extra", "PATCH", { resource: "advance", id: a.id, status: "closed" });
    setSaving(false);
    setClosing(null);
    if (!ok) {
      toast.error("Update failed", data.error);
      return;
    }
    toast.success("Advance closed");
    reloadAfterSave();
  }

  return (
    <div className="grid gap-3 xl:grid-cols-[1fr_2fr]">
      <section className="soft-panel rounded-[var(--radius-2xl)] p-4">
        <h2 className="font-display text-2xl text-heading">New advance</h2>
        <form onSubmit={create} className="mt-3 space-y-2">
          <label className="block text-sm font-medium text-heading">
            Staff
            <select name="staffId" className="field mt-1.5" required defaultValue="">
              <option value="" disabled>
                Choose staff
              </option>
              {staff.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-medium text-heading">
            Amount (₹)
            <input name="amount" type="number" min={1} step="1" className="field mt-1.5" required />
          </label>
          <label className="block text-sm font-medium text-heading">
            Reason
            <input name="reason" className="field mt-1.5" placeholder="Medical, family, festival…" />
          </label>
          <Button type="submit" loading={saving} disabled={saving}>
            <Plus className="h-4 w-4" /> Record advance
          </Button>
          <p className="text-xs text-muted">Recover it from a month in Monthly payroll → Adjust.</p>
        </form>
      </section>
      <SimpleTable
        title="Salary advances"
        empty="No advances recorded."
        head={["Staff", "Amount", "Reason", "Given", "Recovery", "Status", ""]}
        rows={advances.map((a) => {
          const linked = advanceLinkedElsewhere(salaries, a.id, "");
          return [
            nameOf(a.staffId),
            formatINR(a.amount),
            a.reason,
            a.createdAt.slice(0, 10),
            linked ? monthLabel(linked.month, linked.year) : "—",
            <StatusBadge key="s" status={a.status} />,
            a.status === "open" && !linked ? (
              <Button key="b" type="button" size="sm" variant="secondary" onClick={() => setClosing(a)}>
                Close
              </Button>
            ) : (
              ""
            ),
          ];
        })}
      />
      <ConfirmDialog
        open={Boolean(closing)}
        title="Close this advance?"
        description="Use this when the advance was settled outside payroll. It will no longer be available for salary adjustment."
        confirmLabel="Close advance"
        busy={saving}
        onConfirm={() => closing && void close(closing)}
        onCancel={() => setClosing(null)}
      />
    </div>
  );
}

function PaymentsView({
  salaries,
  matchStaff,
  nameOf,
}: {
  salaries: MonthlySalary[];
  matchStaff: (id: string) => boolean;
  nameOf: (id: string) => string;
}) {
  const payments = allSalaryPayments(salaries).filter((p) => matchStaff(p.staffId));
  const legacy = salaries.filter((r) => r.status === "paid" && !r.payments?.length && matchStaff(r.staffId));
  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={!payments.length}
          onClick={() =>
            downloadCsv("salary-payments.csv", [
              ["Paid on", "Staff", "Month", "Amount", "Method", "Reference", "Recorded by", "Recorded at"],
              ...payments.map((p) => [p.paidOn, nameOf(p.staffId), monthLabel(p.month, p.year), p.amount, p.method, p.reference || "", p.recordedByName, p.createdAt]),
            ])
          }
        >
          <Download className="h-4 w-4" /> Export CSV
        </Button>
      </div>
      <SimpleTable
        title="Payment history"
        empty="No salary payments recorded yet."
        head={["Paid on", "Staff", "Month", "Amount", "Method", "Reference", "Recorded by"]}
        rows={payments.map((p) => [
          p.paidOn,
          nameOf(p.staffId),
          monthLabel(p.month, p.year),
          formatINR(p.amount),
          p.method.toUpperCase(),
          p.reference || "—",
          p.recordedByName,
        ])}
      />
      {legacy.length ? (
        <SimpleTable
          title="Marked paid before payment tracking"
          empty=""
          head={["Staff", "Month", "Net", "Paid at"]}
          rows={legacy.map((r) => [
            nameOf(r.staffId),
            monthLabel(r.month, r.year),
            formatINR(r.netSalary),
            r.paidAt ? r.paidAt.slice(0, 10) : "—",
          ])}
        />
      ) : null}
    </div>
  );
}

function ReportsView({
  salaries,
  year,
  month,
  monthRows,
  nameOf,
}: {
  salaries: MonthlySalary[];
  year: number;
  month: number;
  monthRows: MonthlySalary[];
  nameOf: (id: string) => string;
}) {
  const byMonth = MONTH_NAMES.map((name, i) => {
    const rows = salaries.filter((s) => s.year === year && s.month === i + 1);
    const net = rows.reduce((s, r) => s + r.netSalary, 0);
    const paid = rows.reduce((s, r) => s + paidAmount(r), 0);
    const bonus = rows.reduce((s, r) => s + (r.bonus || 0) + (r.extraDutyPay || 0), 0);
    const deductions = rows.reduce((s, r) => s + r.deductions + (r.advanceAdjustment || 0), 0);
    return { name, count: rows.length, net, paid, bonus, deductions };
  }).filter((m) => m.count > 0);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap justify-end gap-2">
        <Button
          type="button"
          size="sm"
          variant="secondary"
          disabled={!monthRows.length}
          onClick={() =>
            downloadCsv(`payroll-${year}-${String(month).padStart(2, "0")}.csv`, [
              ["Staff", "Working days", "Present", "Late", "Half", "Basic", "Extra duty", "Bonus", "Deductions", "Advance", "Net", "Paid", "Balance", "Status"],
              ...monthRows.map((r) => [
                nameOf(r.staffId), r.workingDays, r.presentDays, r.lateDays, r.halfDays, r.basicSalary,
                r.extraDutyPay || 0, r.bonus || 0, r.deductions, r.advanceAdjustment || 0, r.netSalary,
                paidAmount(r), balanceDue(r), salaryPayState(r),
              ]),
            ])
          }
        >
          <Download className="h-4 w-4" /> {monthLabel(month, year)} CSV
        </Button>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          disabled={!byMonth.length}
          onClick={() =>
            downloadCsv(`payroll-summary-${year}.csv`, [
              ["Month", "Records", "Net", "Paid", "Balance", "Bonus + extra", "Deductions + advances"],
              ...byMonth.map((m) => [m.name, m.count, m.net, m.paid, Math.max(0, m.net - m.paid), m.bonus, m.deductions]),
            ])
          }
        >
          <Download className="h-4 w-4" /> {year} summary CSV
        </Button>
      </div>
      <SimpleTable
        title={`Payroll summary · ${year}`}
        empty="No payroll processed this year."
        head={["Month", "Records", "Net payable", "Paid", "Balance", "Bonus + extra", "Deductions + advances"]}
        rows={byMonth.map((m) => [
          m.name,
          String(m.count),
          formatINR(m.net),
          formatINR(m.paid),
          formatINR(Math.max(0, m.net - m.paid)),
          formatINR(m.bonus),
          formatINR(m.deductions),
        ])}
      />
    </div>
  );
}

function AdjustDrawer({
  row,
  staffName,
  advances,
  salaries,
  onClose,
}: {
  row: MonthlySalary;
  staffName: string;
  advances: SalaryAdvance[];
  salaries: MonthlySalary[];
  onClose: () => void;
}) {
  const [bonus, setBonus] = useState(String(row.bonus || 0));
  const [bonusNote, setBonusNote] = useState(row.bonusNote || "");
  const [extra, setExtra] = useState(String(row.extraDutyPay || 0));
  const [other, setOther] = useState(String(otherDeductions(row)));
  const [deductionNote, setDeductionNote] = useState(row.deductionNote || "");
  const [advanceIds, setAdvanceIds] = useState<string[]>(row.advanceIds || []);
  const [saving, setSaving] = useState(false);

  const usable = advances.filter(
    (a) =>
      a.staffId === row.staffId &&
      (a.status === "open" || (row.advanceIds || []).includes(a.id)) &&
      !advanceLinkedElsewhere(salaries, a.id, row.id),
  );
  const advanceTotal = usable.filter((a) => advanceIds.includes(a.id)).reduce((s, a) => s + a.amount, 0);
  const preview = computeNet({
    basicSalary: row.basicSalary,
    deductions: attendanceDeductions(row) + (Number(other) || 0),
    bonus: Number(bonus) || 0,
    extraDutyPay: Number(extra) || 0,
    advanceAdjustment: advanceTotal,
  });

  async function save(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    const { ok, data } = await send("/api/salary/monthly", "PATCH", {
      id: row.id,
      action: "adjust",
      bonus: Number(bonus) || 0,
      bonusNote,
      extraDutyPay: Number(extra) || 0,
      otherDeductions: Number(other) || 0,
      deductionNote,
      advanceIds,
    });
    setSaving(false);
    if (!ok) {
      toast.error("Adjustment not saved", data.error);
      return;
    }
    toast.success("Salary updated", `${staffName} · net ${formatINR(data.salary?.netSalary ?? preview)}`);
    reloadAfterSave();
  }

  return (
    <Drawer open title={`Adjust · ${staffName}`} description={monthLabel(row.month, row.year)} onClose={onClose}>
      <form onSubmit={save} className="space-y-3">
        <div className="grid grid-cols-2 gap-2 text-sm">
          <Fact label="Basic" value={formatINR(row.basicSalary)} />
          <Fact label="Attendance deductions" value={formatINR(attendanceDeductions(row))} />
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <MoneyField label="Extra duty pay" value={extra} onChange={setExtra} />
          <MoneyField label="Approved bonus / incentive" value={bonus} onChange={setBonus} />
        </div>
        <label className="block text-sm font-medium text-heading">
          Bonus note
          <input className="field mt-1.5" value={bonusNote} onChange={(e) => setBonusNote(e.target.value)} placeholder="Approved by / reason" />
        </label>
        <MoneyField label="Other authorised deductions" value={other} onChange={setOther} />
        <label className="block text-sm font-medium text-heading">
          Deduction note
          <input className="field mt-1.5" value={deductionNote} onChange={(e) => setDeductionNote(e.target.value)} placeholder="Reason / authorisation" />
        </label>
        <fieldset className="rounded-[var(--radius-lg)] border border-[var(--line)] p-3">
          <legend className="px-1 text-sm font-medium text-heading">Recover advances</legend>
          {usable.length === 0 ? (
            <p className="text-xs text-muted">No open advances for this staff.</p>
          ) : (
            <ul className="space-y-1.5">
              {usable.map((a) => (
                <li key={a.id}>
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-[var(--primary)]"
                      checked={advanceIds.includes(a.id)}
                      onChange={(e) =>
                        setAdvanceIds((ids) => (e.target.checked ? [...ids, a.id] : ids.filter((x) => x !== a.id)))
                      }
                    />
                    {formatINR(a.amount)} · {a.reason} · {a.createdAt.slice(0, 10)}
                  </label>
                </li>
              ))}
            </ul>
          )}
        </fieldset>
        <div className="flex items-center justify-between rounded-[var(--radius-lg)] bg-paper-2 px-3 py-2.5">
          <span className="text-sm text-muted">Net payable</span>
          <span className="text-lg font-semibold text-primary">{formatINR(preview)}</span>
        </div>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={saving} disabled={saving}>
            Save adjustment
          </Button>
        </div>
      </form>
    </Drawer>
  );
}

function PayDrawer({ row, staffName, onClose }: { row: MonthlySalary; staffName: string; onClose: () => void }) {
  const due = balanceDue(row);
  const [amount, setAmount] = useState(String(due));
  const [method, setMethod] = useState<SalaryPaymentMethod>("bank");
  const [reference, setReference] = useState("");
  const [paidOn, setPaidOn] = useState(new Date().toISOString().slice(0, 10));
  const [note, setNote] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [saving, setSaving] = useState(false);
  const amt = Number(amount);
  const needsRef = method !== "cash";

  function review(e: FormEvent) {
    e.preventDefault();
    if (!(amt > 0) || amt > due) {
      toast.error("Check the amount", `Enter between ₹1 and ${formatINR(due)}`);
      return;
    }
    if (needsRef && !reference.trim()) {
      toast.error("Transaction reference required");
      return;
    }
    setConfirm(true);
  }

  async function pay() {
    if (saving) return;
    setSaving(true);
    const { ok, data } = await send("/api/salary/monthly", "PATCH", {
      id: row.id,
      action: "pay",
      amount: amt,
      method,
      reference: reference.trim() || undefined,
      paidOn,
      note: note.trim() || undefined,
    });
    setSaving(false);
    setConfirm(false);
    if (!ok) {
      toast.error("Payment not recorded", data.error);
      return;
    }
    toast.success(data.salary?.status === "paid" ? "Salary fully paid" : "Part payment recorded", `${staffName} · ${formatINR(amt)}`);
    reloadAfterSave();
  }

  return (
    <Drawer open title={`Pay · ${staffName}`} description={`${monthLabel(row.month, row.year)} · balance ${formatINR(due)}`} onClose={onClose}>
      <form onSubmit={review} className="space-y-3">
        <div className="grid grid-cols-3 gap-2 text-sm">
          <Fact label="Net" value={formatINR(row.netSalary)} />
          <Fact label="Paid" value={formatINR(paidAmount(row))} />
          <Fact label="Balance" value={formatINR(due)} />
        </div>
        <MoneyField label="Amount" value={amount} onChange={setAmount} max={due} />
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="block text-sm font-medium text-heading">
            Method
            <select className="field mt-1.5" value={method} onChange={(e) => setMethod(e.target.value as SalaryPaymentMethod)}>
              {SALARY_PAYMENT_METHODS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-medium text-heading">
            Payment date
            <input type="date" className="field mt-1.5" value={paidOn} onChange={(e) => setPaidOn(e.target.value)} required />
          </label>
        </div>
        <label className="block text-sm font-medium text-heading">
          Transaction reference{needsRef ? "" : " (optional)"}
          <input className="field mt-1.5" value={reference} onChange={(e) => setReference(e.target.value)} placeholder="UTR / UPI ref / cheque no." required={needsRef} />
        </label>
        <label className="block text-sm font-medium text-heading">
          Note (optional)
          <input className="field mt-1.5" value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit">Review payment</Button>
        </div>
      </form>
      <ConfirmDialog
        open={confirm}
        tone="primary"
        title={`Record ${formatINR(amt || 0)} for ${staffName}?`}
        description={`${SALARY_PAYMENT_METHODS.find((m) => m.id === method)?.label}${reference ? ` · ref ${reference}` : ""} · ${paidOn}. Recorded payments cannot be edited.`}
        confirmLabel="Record payment"
        busy={saving}
        onConfirm={() => void pay()}
        onCancel={() => setConfirm(false)}
      />
    </Drawer>
  );
}

function MoneyField({
  label,
  value,
  onChange,
  max,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  max?: number;
}) {
  return (
    <label className="block text-sm font-medium text-heading">
      {label} (₹)
      <input
        type="number"
        min={0}
        max={max}
        step="0.01"
        className="field mt-1.5"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[var(--radius-lg)] border border-[var(--line)] px-3 py-2">
      <p className="text-[11px] uppercase tracking-wide text-muted">{label}</p>
      <p className="font-semibold text-heading">{value}</p>
    </div>
  );
}
