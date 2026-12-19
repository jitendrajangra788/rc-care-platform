"use client";

import { FormEvent, useState } from "react";
import { Gift, Plus } from "lucide-react";
import type { SalaryPaymentMethod, StaffReferral } from "@/lib/types";
import { SALARY_PAYMENT_METHODS } from "@/lib/payroll";
import { formatINR } from "@/lib/utils";
import { reloadAfterSave } from "@/lib/client-refresh";
import { toast } from "@/components/ui/toast";
import { Button } from "@/components/ui/Button";
import { Drawer } from "@/components/ui/Drawer";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { StatusBadge } from "@/components/ui/StatusBadge";
import type { PayrollStaff } from "@/components/dashboard/payroll/PayrollWorkspace";

async function send(method: string, body: unknown) {
  const res = await fetch("/api/extra", {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, data };
}

export function ReferralsPanel({
  staff,
  referrals,
}: {
  staff: PayrollStaff[];
  referrals: StaffReferral[];
}) {
  const [saving, setSaving] = useState(false);
  const [referredStaffId, setReferredStaffId] = useState("");
  const [paying, setPaying] = useState<StaffReferral | null>(null);

  const totalPaid = referrals.filter((r) => r.status === "paid").reduce((s, r) => s + r.amount, 0);
  const pendingCount = referrals.filter((r) => r.status === "pending").length;

  async function create(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    const referrerStaffId = String(fd.get("referrerStaffId") || "");
    const referredName = String(fd.get("referredName") || "").trim();
    if (!referrerStaffId) {
      toast.error("Choose referring staff");
      return;
    }
    if (!referredStaffId && !referredName) {
      toast.error("Select referred staff or enter their name");
      return;
    }
    setSaving(true);
    const amountRaw = Number(fd.get("amount") || 0);
    const { ok, data } = await send("POST", {
      resource: "referral",
      referrerStaffId,
      referredStaffId: referredStaffId || undefined,
      referredName: referredName || undefined,
      referredPhone: String(fd.get("referredPhone") || "").trim() || undefined,
      note: String(fd.get("note") || "").trim() || undefined,
      amount: amountRaw > 0 ? amountRaw : undefined,
    });
    setSaving(false);
    if (!ok) {
      toast.error("Referral not saved", data.error);
      return;
    }
    toast.success("Referral recorded");
    form.reset();
    setReferredStaffId("");
    reloadAfterSave();
  }

  return (
    <div className="grid gap-3 xl:grid-cols-[1fr_2fr]">
      <section className="soft-panel rounded-[var(--radius-2xl)] p-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-2xl text-heading">Record referral</h2>
          <Gift className="h-5 w-5 text-primary" />
        </div>
        <p className="mt-1 text-xs text-muted">
          Track when a staff member refers another staff member, then pay their referral bonus.
        </p>
        <form onSubmit={create} className="mt-3 space-y-2">
          <label className="block text-sm font-medium text-heading">
            Referred by (staff)
            <select name="referrerStaffId" className="field mt-1.5" required defaultValue="">
              <option value="" disabled>
                Choose staff
              </option>
              {staff.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} · {s.role}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-medium text-heading">
            Referred staff (existing, optional)
            <select
              className="field mt-1.5"
              value={referredStaffId}
              onChange={(e) => setReferredStaffId(e.target.value)}
            >
              <option value="">Not in roster yet (enter name below)</option>
              {staff.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} · {s.role}
                </option>
              ))}
            </select>
          </label>
          {!referredStaffId ? (
            <>
              <label className="block text-sm font-medium text-heading">
                Referred person name
                <input name="referredName" className="field mt-1.5" placeholder="New staff name" required />
              </label>
              <label className="block text-sm font-medium text-heading">
                Mobile (optional)
                <input name="referredPhone" className="field mt-1.5" placeholder="10-digit mobile" />
              </label>
            </>
          ) : null}
          <label className="block text-sm font-medium text-heading">
            Expected bonus (₹, optional)
            <input name="amount" type="number" min={0} step="1" className="field mt-1.5" placeholder="e.g. 500" />
          </label>
          <label className="block text-sm font-medium text-heading">
            Note (optional)
            <input name="note" className="field mt-1.5" placeholder="Joined date / remarks" />
          </label>
          <Button type="submit" className="w-full sm:w-auto" loading={saving} disabled={saving}>
            <Plus className="h-4 w-4" /> Save referral
          </Button>
        </form>
      </section>

      <section className="soft-panel rounded-[var(--radius-2xl)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-2xl text-heading">Staff referrals</h2>
            <p className="text-xs text-muted">
              {pendingCount} pending · {formatINR(totalPaid)} paid total
            </p>
          </div>
        </div>
        {referrals.length === 0 ? (
          <div className="mt-3">
            <EmptyState title="No referrals yet" description="Staff referrals will appear here for payout." />
          </div>
        ) : (
          <>
            <ul className="mt-3 space-y-2 md:hidden">
              {referrals.map((r) => (
                <li key={r.id} className="rounded-[var(--radius-lg)] border border-[var(--line)] bg-surface p-3 text-sm">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-heading">{r.referrerStaffName}</p>
                      <p className="text-xs text-muted">
                        Referred: <strong className="text-heading">{r.referredName}</strong>
                        {r.referredPhone ? ` · ${r.referredPhone}` : ""}
                      </p>
                    </div>
                    <StatusBadge status={r.status} />
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-heading">
                      {r.amount > 0 ? formatINR(r.amount) : "Amount not set"}
                    </span>
                    <span className="text-muted">
                      {r.paidAt ? `Paid ${r.paidAt.slice(0, 10)}` : r.createdAt.slice(0, 10)}
                    </span>
                  </div>
                  {r.paymentMethod ? (
                    <p className="mt-1 text-xs text-muted">
                      {r.paymentMethod.toUpperCase()}
                      {r.paymentReference ? ` · Ref ${r.paymentReference}` : ""}
                    </p>
                  ) : null}
                  {r.status === "pending" ? (
                    <div className="mt-2.5">
                      <Button type="button" size="sm" onClick={() => setPaying(r)}>
                        Pay referral
                      </Button>
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
            <div className="mt-3 hidden overflow-x-auto rounded-[var(--radius-lg)] border border-[var(--line)] md:block">
              <table className="w-full min-w-[680px] text-sm">
                <thead className="bg-paper-2 text-left text-xs uppercase tracking-wide text-muted">
                  <tr>
                    <th className="px-3 py-2">Referred by</th>
                    <th className="px-3 py-2">Referred staff</th>
                    <th className="px-3 py-2 text-right">Amount</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2">Payment</th>
                    <th className="px-3 py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--line)]">
                  {referrals.map((r) => (
                    <tr key={r.id}>
                      <td className="px-3 py-2 font-semibold text-heading">{r.referrerStaffName}</td>
                      <td className="px-3 py-2">
                        <p className="font-medium text-heading">{r.referredName}</p>
                        {r.referredPhone || r.note ? (
                          <p className="text-xs text-muted">
                            {[r.referredPhone, r.note].filter(Boolean).join(" · ")}
                          </p>
                        ) : null}
                      </td>
                      <td className="px-3 py-2 text-right font-semibold text-heading">
                        {r.amount > 0 ? formatINR(r.amount) : "—"}
                      </td>
                      <td className="px-3 py-2">
                        <StatusBadge status={r.status} />
                      </td>
                      <td className="px-3 py-2 text-xs text-muted">
                        {r.status === "paid" ? (
                          <>
                            {r.paidAt?.slice(0, 10)} · {(r.paymentMethod || "other").toUpperCase()}
                            {r.paymentReference ? ` · ${r.paymentReference}` : ""}
                          </>
                        ) : (
                          r.createdAt.slice(0, 10)
                        )}
                      </td>
                      <td className="px-3 py-2 text-right">
                        {r.status === "pending" ? (
                          <Button type="button" size="sm" onClick={() => setPaying(r)}>
                            Pay
                          </Button>
                        ) : (
                          <span className="text-xs text-muted">Paid</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      {paying ? <PayReferralDrawer row={paying} onClose={() => setPaying(null)} /> : null}
    </div>
  );
}

function PayReferralDrawer({ row, onClose }: { row: StaffReferral; onClose: () => void }) {
  const [amount, setAmount] = useState(row.amount > 0 ? String(row.amount) : "");
  const [method, setMethod] = useState<SalaryPaymentMethod>("upi");
  const [reference, setReference] = useState("");
  const [paidOn, setPaidOn] = useState(new Date().toISOString().slice(0, 10));
  const [note, setNote] = useState(row.note || "");
  const [confirm, setConfirm] = useState(false);
  const [saving, setSaving] = useState(false);
  const amt = Number(amount);
  const needsRef = method !== "cash";

  function review(e: FormEvent) {
    e.preventDefault();
    if (!(amt > 0)) {
      toast.error("Enter a valid amount above ₹0");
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
    const { ok, data } = await send("PATCH", {
      resource: "referral",
      id: row.id,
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
    toast.success("Referral payment recorded", `${row.referrerStaffName} · ${formatINR(amt)}`);
    reloadAfterSave();
  }

  return (
    <Drawer
      open
      title={`Pay referral · ${row.referrerStaffName}`}
      description={`For referring ${row.referredName}`}
      onClose={onClose}
    >
      <form onSubmit={review} className="space-y-3">
        <label className="block text-sm font-medium text-heading">
          Referral amount (₹)
          <input
            type="number"
            min={1}
            step="0.01"
            className="field mt-1.5"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="e.g. 500"
            required
          />
        </label>
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="block text-sm font-medium text-heading">
            Method
            <select
              className="field mt-1.5"
              value={method}
              onChange={(e) => setMethod(e.target.value as SalaryPaymentMethod)}
            >
              {SALARY_PAYMENT_METHODS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-medium text-heading">
            Payment date
            <input
              type="date"
              className="field mt-1.5"
              value={paidOn}
              onChange={(e) => setPaidOn(e.target.value)}
              required
            />
          </label>
        </div>
        <label className="block text-sm font-medium text-heading">
          Transaction reference{needsRef ? "" : " (optional)"}
          <input
            className="field mt-1.5"
            value={reference}
            onChange={(e) => setReference(e.target.value)}
            placeholder="UTR / UPI ref / cheque no."
            required={needsRef}
          />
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
        title={`Pay ${formatINR(amt || 0)} referral to ${row.referrerStaffName}?`}
        description={`For referring ${row.referredName} · ${method.toUpperCase()}${reference ? ` · ref ${reference}` : ""}. Staff will be notified and will see this amount on their My Salary page.`}
        confirmLabel="Confirm & pay"
        busy={saving}
        onConfirm={() => void pay()}
        onCancel={() => setConfirm(false)}
      />
    </Drawer>
  );
}
