import { requireOps } from "@/lib/auth";
import { readDb } from "@/lib/db";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { ExpensesPanel } from "@/components/billing/ExpensesPanel";
import { FinanceNav } from "@/components/billing/FinanceNav";

export default async function AdminExpensesPage() {
  await requireOps();
  const db = await readDb();
  return (
    <div className="dash-stack">
      <PageHeader
        eyebrow="Finance"
        title="Expenses"
        subtitle="Transport, supplies, marketing, and other ops costs. Open a row for the expense page."
      />
      <FinanceNav />
      <ExpensesPanel expenses={db.expenses || []} staff={db.staff} />
    </div>
  );
}
