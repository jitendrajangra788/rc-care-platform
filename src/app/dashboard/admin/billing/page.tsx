import Link from "next/link";
import { Settings } from "lucide-react";
import { requireOps } from "@/lib/auth";
import { defaultSettings } from "@/lib/defaults";
import { readDb } from "@/lib/db";
import { formatCurrency } from "@/lib/format";
import { BillingManager } from "@/components/dashboard/BillingManager";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { FinanceKpi, FinanceNav } from "@/components/billing/FinanceNav";

export default async function AdminBillingPage() {
  await requireOps();
  const db = await readDb();
  const settings = { ...defaultSettings, ...(db.settings || {}) };
  const collected = db.invoices.reduce((s, i) => s + i.paid, 0);
  const billed = db.invoices.reduce((s, i) => s + i.amount, 0);
  const due = db.invoices.reduce((s, i) => s + (i.amount - i.paid), 0);
  const today = new Date().toISOString().slice(0, 10);
  const overdue = db.invoices.filter(
    (i) => i.status !== "paid" && i.dueDate < today,
  ).length;
  const rate = billed > 0 ? Math.round((collected / billed) * 100) : 0;

  return (
    <div className="dash-stack">
      <PageHeader
        eyebrow="Finance"
        title="Billing"
        subtitle={`${settings.orgName} receivables. Open an invoice for the full ledger, collections, and print.`}
        action={
          <Link href="/dashboard/admin/settings" className="btn btn-outline btn-sm">
            <Settings className="h-3.5 w-3.5" /> Branding
          </Link>
        }
      />

      <FinanceNav />

      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-[var(--line)] bg-surface px-3 py-2.5">
        <div className="grid h-10 w-10 place-items-center overflow-hidden rounded-xl bg-[var(--primary-soft)]">
          {settings.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={settings.logoUrl} alt="" className="h-full w-full object-contain p-1" />
          ) : (
            <span className="font-display text-sm font-semibold text-primary">
              {settings.orgName.slice(0, 1)}
            </span>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-heading">{settings.orgName}</p>
          <p className="truncate text-xs text-muted">
            {[settings.supportPhone, settings.supportEmail, settings.gstin ? `GST ${settings.gstin}` : null]
              .filter(Boolean)
              .join(" · ") || "Add logo and contacts in Settings"}
          </p>
        </div>
        {settings.upiId ? (
          <span className="rounded-full bg-[var(--primary-soft)] px-2.5 py-1 text-[11px] font-semibold text-primary">
            UPI {settings.upiId}
          </span>
        ) : null}
      </div>

      <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
        <FinanceKpi label="Collected" value={formatCurrency(collected)} hint={`${rate}% of billed`} />
        <FinanceKpi label="Outstanding" value={formatCurrency(due)} hint="Open invoice balances" />
        <FinanceKpi label="Overdue" value={String(overdue)} hint="Past due and unpaid" />
        <FinanceKpi label="Invoices" value={String(db.invoices.length)} hint="Open a row for the invoice page" />
      </div>

      <BillingManager
        invoices={db.invoices}
        bookings={db.bookings}
        patients={db.patients || []}
      />
    </div>
  );
}
