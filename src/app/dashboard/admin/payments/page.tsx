import { requireOps } from "@/lib/auth";
import { readDb } from "@/lib/db";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { PaymentsPanel } from "@/components/billing/PaymentsPanel";
import { FinanceNav } from "@/components/billing/FinanceNav";

export default async function AdminPaymentsPage() {
  await requireOps();
  const db = await readDb();
  return (
    <div className="dash-stack">
      <PageHeader
        eyebrow="Finance"
        title="Payments"
        subtitle="Every collection against an invoice. Open a row for the payment page."
      />
      <FinanceNav />
      <PaymentsPanel payments={db.payments || []} invoices={db.invoices} />
    </div>
  );
}
