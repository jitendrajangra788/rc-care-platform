import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireOps } from "@/lib/auth";
import { readDb } from "@/lib/db";
import { formatCurrency, formatDate, formatDateTime } from "@/lib/format";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { FinanceKpi, FinanceNav } from "@/components/billing/FinanceNav";

export default async function AdminExpenseDetailPage({
  params,
}: {
  params: Promise<{ id: string }> | { id: string };
}) {
  await requireOps();
  const { id } = await Promise.resolve(params);
  const db = await readDb();
  const expense = (db.expenses || []).find((e) => e.id === id);
  if (!expense) notFound();
  const staff = db.staff.find((s) => s.id === expense.staffId);

  return (
    <div className="dash-stack">
      <PageHeader
        eyebrow="Finance · Expense"
        title={formatCurrency(expense.amount)}
        subtitle={`${expense.category} · ${formatDate(expense.date)}`}
        action={
          <Link href="/dashboard/admin/expenses" className="btn btn-outline btn-sm">
            <ArrowLeft className="h-3.5 w-3.5" /> All expenses
          </Link>
        }
      />
      <FinanceNav />
      <div className="grid grid-cols-2 gap-2 xl:grid-cols-3">
        <FinanceKpi label="Amount" value={formatCurrency(expense.amount)} hint="Ops cost" />
        <FinanceKpi label="Category" value={expense.category} hint={formatDate(expense.date)} />
        <FinanceKpi label="Staff" value={staff?.name || "—"} hint={staff ? staff.role : "No staff linked"} />
      </div>
      <section className="soft-panel space-y-3 rounded-[var(--radius-2xl)] p-4">
        <h2 className="font-display text-2xl text-heading">Expense record</h2>
        <dl className="space-y-2 text-sm">
          <Fact label="Date" value={formatDate(expense.date)} />
          <Fact label="Note" value={expense.note || "—"} />
          <Fact label="Created by" value={expense.createdBy} />
          <Fact label="Recorded" value={formatDateTime(expense.createdAt)} />
          <Fact label="Expense ID" value={expense.id} />
        </dl>
        {staff ? (
          <Link href={`/dashboard/admin/staff/${staff.id}`} className="btn btn-outline btn-sm">
            Open staff profile
          </Link>
        ) : null}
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
