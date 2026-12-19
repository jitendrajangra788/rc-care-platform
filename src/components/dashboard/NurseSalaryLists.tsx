"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import type { MonthlySalary, SalaryPayout, StaffReferral } from "@/lib/types";
import { formatINR } from "@/lib/utils";
import { balanceDue, paidAmount, salaryPayState } from "@/lib/payroll";
import { reloadAfterSave } from "@/lib/client-refresh";
import { usePagedList } from "@/hooks/usePagedList";
import { toast } from "@/components/ui/toast";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { ListTile, ListTileHeader, ListTileMeta } from "@/components/ui/ListTile";
import { Pagination } from "@/components/ui/Pagination";
import { Panel } from "@/components/dashboard/DashboardShell";

export function NurseSalaryLists({
  monthly,
  payouts,
  referrals = [],
}: {
  monthly: MonthlySalary[];
  payouts: SalaryPayout[];
  referrals?: StaffReferral[];
}) {
  const slips = usePagedList(monthly, 6);
  const duties = usePagedList(payouts, 8);
  const [showRefForm, setShowRefForm] = useState(false);
  const [savingRef, setSavingRef] = useState(false);

  async function submitReferral(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    const referredName = String(fd.get("referredName") || "").trim();
    if (!referredName) {
      toast.error("Enter the staff member's name");
      return;
    }
    setSavingRef(true);
    const res = await fetch("/api/extra", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        resource: "referral",
        referredName,
        referredPhone: String(fd.get("referredPhone") || "").trim() || undefined,
        referredRole: String(fd.get("referredRole") || "").trim() || undefined,
        note: String(fd.get("note") || "").trim() || undefined,
      }),
    });
    const data = await res.json().catch(() => ({}));
    setSavingRef(false);
    if (!res.ok) {
      toast.error("Could not submit referral", data.error);
      return;
    }
    toast.success("Referral submitted", "Admin will review and pay once verified");
    form.reset();
    setShowRefForm(false);
    reloadAfterSave();
  }

  return (
    <>
      <Panel
        title="Referral payments"
        subtitle="Bonus received when you refer another staff member"
        action={
          <Button
            type="button"
            size="sm"
            variant={showRefForm ? "secondary" : "primary"}
            onClick={() => setShowRefForm((v) => !v)}
          >
            {showRefForm ? "Close" : "Refer staff"}
          </Button>
        }
      >
        {showRefForm ? (
          <form
            onSubmit={submitReferral}
            className="mb-3 grid gap-2 rounded-[var(--radius-lg)] border border-[var(--line)] bg-paper-2 p-3 sm:grid-cols-2"
          >
            <input
              name="referredName"
              className="field"
              placeholder="New staff name *"
              required
            />
            <input
              name="referredPhone"
              className="field"
              placeholder="Mobile number (optional)"
            />
            <select name="referredRole" className="field" defaultValue="Nurse">
              <option value="Nurse">Nurse</option>
              <option value="Attendant">Attendant</option>
              <option value="Physio">Physio</option>
            </select>
            <input
              name="note"
              className="field"
              placeholder="Note (optional)"
            />
            <div className="sm:col-span-2">
              <Button type="submit" size="sm" loading={savingRef} disabled={savingRef}>
                Submit referral
              </Button>
            </div>
          </form>
        ) : null}

        {referrals.length === 0 ? (
          <EmptyState
            title="No referrals yet"
            description="Refer a nurse, attendant or physio — when admin pays your referral bonus, the amount will show here."
          />
        ) : (
          <div className="space-y-1.5">
            {referrals.map((r) => (
              <ListTile key={r.id} className="animate-dash-in">
                <ListTileHeader>
                  <div className="min-w-0">
                    <p className="font-display text-base text-heading">{r.referredName}</p>
                    <ListTileMeta>
                      {[
                        r.referredRole,
                        r.status === "paid" && r.paidAt ? `Paid ${r.paidAt.slice(0, 10)}` : `Referred ${r.createdAt.slice(0, 10)}`,
                        r.paymentMethod ? r.paymentMethod.toUpperCase() : null,
                        r.paymentReference ? `Ref ${r.paymentReference}` : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </ListTileMeta>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Badge tone={r.status === "paid" ? "success" : "warning"}>{r.status}</Badge>
                    <p className="text-sm font-semibold text-heading">
                      {r.status === "paid"
                        ? formatINR(r.amount)
                        : r.amount > 0
                          ? formatINR(r.amount)
                          : "Pending"}
                    </p>
                  </div>
                </ListTileHeader>
              </ListTile>
            ))}
          </div>
        )}
      </Panel>
      <Panel title="Monthly slips" subtitle="Processed by admin for each month">
        {monthly.length === 0 ? (
          <EmptyState
            title="No monthly slips yet"
            description="When admin processes payroll, your slip will appear here."
          />
        ) : (
          <div className="space-y-1.5">
            {slips.rows.map((s) => (
              <ListTile key={s.id} className="animate-dash-in">
                <ListTileHeader>
                  <div>
                    <p className="font-display text-base text-heading">
                      {new Date(s.year, s.month - 1, 1).toLocaleString("en-IN", {
                        month: "long",
                        year: "numeric",
                      })}
                    </p>
                    <ListTileMeta>
                      Present {s.presentDays}/{s.workingDays}
                      {s.lateDays ? ` · Late ${s.lateDays}` : ""}
                      {s.halfDays ? ` · Half ${s.halfDays}` : ""}
                      {" · "}Net {formatINR(s.netSalary)}
                      {salaryPayState(s) === "partial"
                        ? ` · Paid ${formatINR(paidAmount(s))} · Balance ${formatINR(balanceDue(s))}`
                        : ""}
                    </ListTileMeta>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone={s.status === "paid" ? "success" : "warning"}>
                      {salaryPayState(s) === "partial" ? "part paid" : s.status}
                    </Badge>
                    <Link
                      href={`/dashboard/nurse/salary/slip/${s.id}`}
                      className="btn btn-outline btn-sm"
                    >
                      View slip
                    </Link>
                  </div>
                </ListTileHeader>
              </ListTile>
            ))}
            <Pagination
              page={slips.page}
              pageCount={slips.pageCount}
              pageSize={slips.pageSize}
              total={monthly.length}
              filteredCount={monthly.length}
              onPageChange={slips.setPage}
              onPageSizeChange={slips.setPageSize}
              pageSizeOptions={[3, 6, 12]}
              noun="slips"
            />
          </div>
        )}
      </Panel>

      <Panel title="Duty payouts" subtitle="Morning + night complete earnings">
        {payouts.length === 0 ? (
          <EmptyState title="No duty payouts" description="Complete AM + PM present to earn." />
        ) : (
          <div className="space-y-1.5">
            {duties.rows.map((p) => (
              <ListTile key={p.id} className="animate-dash-in">
                <ListTileHeader>
                  <div>
                    <p className="font-display text-base text-heading">{p.patientName}</p>
                    <ListTileMeta>{p.dutyDate}</ListTileMeta>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone={p.status === "paid" ? "success" : "warning"}>{p.status}</Badge>
                    <p className="text-sm font-semibold text-heading">{formatINR(p.amount)}</p>
                  </div>
                </ListTileHeader>
              </ListTile>
            ))}
            <Pagination
              page={duties.page}
              pageCount={duties.pageCount}
              pageSize={duties.pageSize}
              total={payouts.length}
              filteredCount={payouts.length}
              onPageChange={duties.setPage}
              onPageSizeChange={duties.setPageSize}
              pageSizeOptions={[5, 8, 15, 30]}
              noun="payouts"
            />
          </div>
        )}
      </Panel>
    </>
  );
}
