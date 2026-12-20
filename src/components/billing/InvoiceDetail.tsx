"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Printer } from "lucide-react";
import type { Booking, Invoice, Patient, PaymentRecord } from "@/lib/types";
import { formatCurrency, formatDate, formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { toast } from "@/components/ui/toast";
import { Button } from "@/components/ui/Button";
import { FormField, Input, Select } from "@/components/ui/Input";
import { EmptyState } from "@/components/ui/EmptyState";
import { reloadAfterSave } from "@/lib/client-refresh";
import { FinanceKpi, FinanceNav } from "@/components/billing/FinanceNav";
import { PageHeader } from "@/components/dashboard/PageHeader";

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

export function InvoiceDetail({
  invoice,
  booking,
  patient,
  payments,
}: {
  invoice: Invoice;
  booking?: Booking;
  patient?: Patient;
  payments: PaymentRecord[];
}) {
  const balance = Math.max(0, invoice.amount - invoice.paid);
  const overdue = invoice.status !== "paid" && invoice.dueDate < todayISO();
  const pct = invoice.amount > 0 ? Math.round((invoice.paid / invoice.amount) * 100) : 0;
  const [busy, setBusy] = useState(false);
  const [amount, setAmount] = useState(String(balance || ""));
  const [method, setMethod] = useState("upi");

  async function update(payload: Record<string, unknown>) {
    setBusy(true);
    const res = await fetch("/api/billing", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: invoice.id, ...payload }),
    });
    const data = await res.json();
    setBusy(false);
    if (!res.ok) {
      toast.error("Billing update failed", data.error);
      return;
    }
    toast.success(payload.markPaid ? "Invoice marked paid" : "Payment collected", invoice.id);
    reloadAfterSave();
  }

  return (
    <div className="dash-stack">
      <PageHeader
        eyebrow="Finance · Invoice"
        title={invoice.id}
        subtitle={`${invoice.patientName} · ${invoice.bookingId}`}
        action={
          <div className="flex flex-wrap gap-2">
            <Link href="/dashboard/admin/billing" className="btn btn-outline btn-sm">
              <ArrowLeft className="h-3.5 w-3.5" /> All invoices
            </Link>
            <Link
              href={`/print/invoice/${encodeURIComponent(invoice.id)}?auto=1&back=${encodeURIComponent(`/dashboard/admin/billing/${invoice.id}`)}`}
              className="btn btn-outline btn-sm"
            >
              <Printer className="h-3.5 w-3.5" /> Print
            </Link>
          </div>
        }
      />
      <FinanceNav />

      <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
        <FinanceKpi label="Amount" value={formatCurrency(invoice.amount)} hint="Invoice total" />
        <FinanceKpi label="Collected" value={formatCurrency(invoice.paid)} hint={`${pct}% collected`} />
        <FinanceKpi
          label="Balance"
          value={formatCurrency(balance)}
          hint={balance > 0 ? "Still due" : "Settled"}
        />
        <FinanceKpi
          label="Status"
          value={overdue ? "Overdue" : invoice.status}
          hint={`Due ${formatDate(invoice.dueDate)}`}
        />
      </div>

      <div className="grid gap-3 lg:grid-cols-[1.1fr_0.9fr]">
        <section className="soft-panel space-y-3 rounded-[var(--radius-2xl)] p-4">
          <h2 className="font-display text-2xl text-heading">Invoice details</h2>
          <dl className="space-y-2 text-sm">
            <Row label="Patient" value={invoice.patientName} href={patient ? `/dashboard/admin/patients/${patient.id}` : undefined} />
            <Row label="Booking" value={invoice.bookingId} />
            <Row label="Care" value={booking ? `${booking.careType} · ${booking.shift}` : "—"} />
            <Row label="Area" value={booking?.area || booking?.address || "—"} />
            <Row label="Due date" value={formatDate(invoice.dueDate)} />
            <Row label="Status" value={overdue ? `${invoice.status} · overdue` : invoice.status} />
          </dl>
          <div className="h-2 overflow-hidden rounded-full bg-paper-2">
            <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
          </div>
        </section>

        <section className="soft-panel space-y-3 rounded-[var(--radius-2xl)] p-4">
          <h2 className="font-display text-2xl text-heading">Collect</h2>
          {invoice.status === "paid" ? (
            <p className="text-sm text-mint">This invoice is settled.</p>
          ) : (
            <div className="space-y-3">
              <FormField label="Amount">
                <Input
                  type="number"
                  min={1}
                  max={balance}
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                />
              </FormField>
              <FormField label="Method">
                <Select value={method} onChange={(e) => setMethod(e.target.value)}>
                  <option value="upi">UPI</option>
                  <option value="cash">Cash</option>
                  <option value="bank">Bank</option>
                  <option value="other">Other</option>
                </Select>
              </FormField>
              <div className="flex flex-wrap gap-2">
                <Button
                  disabled={busy}
                  onClick={() => update({ collectAmount: Number(amount), method })}
                >
                  Save collection
                </Button>
                <Button
                  variant="secondary"
                  disabled={busy}
                  onClick={() => update({ markPaid: true, method })}
                >
                  Mark paid
                </Button>
              </div>
            </div>
          )}
        </section>
      </div>

      <section className="soft-panel rounded-[var(--radius-2xl)] p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-2xl text-heading">Payment history</h2>
            <p className="text-sm text-muted">Collections posted against this invoice.</p>
          </div>
          <Link href="/dashboard/admin/payments" className="btn btn-outline btn-sm">
            Open ledger
          </Link>
        </div>
        {payments.length === 0 ? (
          <EmptyState title="No payments yet" description="Collections for this invoice will show here." />
        ) : (
          <ul className="divide-y divide-[var(--line)] overflow-hidden rounded-2xl border border-[var(--line)]">
            {payments.map((p) => (
              <li key={p.id}>
                <Link
                  href={`/dashboard/admin/payments/${encodeURIComponent(p.id)}`}
                  className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-paper-2"
                >
                  <div>
                    <p className="font-semibold text-heading">{formatCurrency(p.amount)}</p>
                    <p className="text-xs text-muted">
                      {p.method.toUpperCase()} · {p.recordedByName} · {formatDateTime(p.createdAt)}
                    </p>
                  </div>
                  <span className="text-xs font-semibold text-primary">View</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function Row({ label, value, href }: { label: string; value: string; href?: string }) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-[var(--line)] pb-2 last:border-0">
      <dt className="text-muted">{label}</dt>
      <dd className={cn("text-right font-medium text-heading")}>
        {href ? (
          <Link href={href} className="hover:text-primary">
            {value}
          </Link>
        ) : (
          value
        )}
      </dd>
    </div>
  );
}
