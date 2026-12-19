import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireOps } from "@/lib/auth";
import { readDb } from "@/lib/db";
import { formatCurrency, formatDateTime } from "@/lib/format";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { FinanceKpi, FinanceNav } from "@/components/billing/FinanceNav";

export default async function AdminPaymentDetailPage({
  params,
}: {
  params: Promise<{ id: string }> | { id: string };
}) {
  await requireOps();
  const { id } = await Promise.resolve(params);
  const db = await readDb();
  const payment = (db.payments || []).find((p) => p.id === id);
  if (!payment) notFound();
  const invoice = db.invoices.find((i) => i.id === payment.invoiceId);
  const booking = invoice ? db.bookings.find((b) => b.id === invoice.bookingId) : undefined;

  return (
    <div className="dash-stack">
      <PageHeader
        eyebrow="Finance · Payment"
        title={formatCurrency(payment.amount)}
        subtitle={`${payment.invoiceId} · ${payment.method.toUpperCase()}`}
        action={
          <Link href="/dashboard/admin/payments" className="btn btn-outline btn-sm">
            <ArrowLeft className="h-3.5 w-3.5" /> All payments
          </Link>
        }
      />
      <FinanceNav />
      <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
        <FinanceKpi label="Amount" value={formatCurrency(payment.amount)} hint="Posted to the ledger" />
        <FinanceKpi label="Method" value={payment.method.toUpperCase()} hint="Collection channel" />
        <FinanceKpi label="Invoice" value={payment.invoiceId} hint={invoice?.patientName || "Not in register"} />
        <FinanceKpi
          label="Invoice balance"
          value={invoice ? formatCurrency(Math.max(0, invoice.amount - invoice.paid)) : "—"}
          hint={invoice ? invoice.status : "Invoice missing"}
        />
      </div>
      <section className="soft-panel space-y-3 rounded-[var(--radius-2xl)] p-4">
        <h2 className="font-display text-2xl text-heading">Payment record</h2>
        <dl className="space-y-2 text-sm">
          <Fact label="Recorded by" value={payment.recordedByName} />
          <Fact label="When" value={formatDateTime(payment.createdAt)} />
          <Fact label="Note" value={payment.note || "—"} />
          <Fact label="Patient" value={invoice?.patientName || "—"} />
          <Fact label="Booking" value={booking?.id || invoice?.bookingId || "—"} />
          <Fact label="Payment ID" value={payment.id} />
        </dl>
        <div className="flex flex-wrap gap-2">
          {invoice ? (
            <Link
              href={`/dashboard/admin/billing/${encodeURIComponent(invoice.id)}`}
              className="btn btn-primary btn-sm"
            >
              Open invoice
            </Link>
          ) : null}
          <Link href="/dashboard/admin/billing" className="btn btn-outline btn-sm">
            Open billing
          </Link>
        </div>
      </section>
    </div>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-[var(--line)] pb-2 last:border-0">
      <dt className="text-muted">{label}</dt>
      <dd className="text-right font-medium text-heading">{value}</dd>
    </div>
  );
}
