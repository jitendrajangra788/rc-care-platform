import { requireOps } from "@/lib/auth";
import { readDb } from "@/lib/db";
import { formatCurrency, titleCase } from "@/lib/format";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { DeskKpi, SectionNav, opsNav } from "@/components/dashboard/DeskUi";
import { EmptyState } from "@/components/ui/EmptyState";
import { OpsHubNav, OpsPagedList } from "@/components/dashboard/ops/OpsDesk";
import { AdvanceForm } from "@/components/dashboard/ops/OpsActions";

export default async function OpsMoneyPage() {
  await requireOps();
  const db = await readDb();
  const unpaid = (db.invoices || []).filter((i) => i.status !== "paid");
  const dues = unpaid.reduce((s, i) => s + (i.amount - i.paid), 0);
  const advances = [...(db.advances || [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return (
    <div className="dash-stack">
      <PageHeader
        eyebrow="Ops desk · Money"
        title="Money"
        subtitle="Open a booking for margin, or an invoice for family dues."
      />
      <SectionNav label="Operations" items={opsNav} />
      <OpsHubNav />
      <div className="grid grid-cols-2 gap-2 xl:grid-cols-3">
        <DeskKpi label="Family dues" value={formatCurrency(dues)} hint="Unpaid invoice balance" />
        <DeskKpi label="Unpaid invoices" value={String(unpaid.length)} hint="Open a row for billing" />
        <DeskKpi label="Advances" value={String(advances.length)} hint="Staff salary advances" />
      </div>

      <section className="soft-panel rounded-[var(--radius-2xl)] p-4">
        <h2 className="font-display text-2xl text-heading">Family dues</h2>
        {unpaid.length === 0 ? (
          <p className="mt-2 text-sm text-muted">No outstanding invoices.</p>
        ) : (
          <div className="mt-3">
            <OpsPagedList
              noun="invoices"
              searchPlaceholder="Search invoice, patient, or booking"
              items={unpaid.map((inv) => ({
                href: `/dashboard/admin/billing/${inv.id}`,
                title: `${inv.id} · ${titleCase(inv.patientName)}`,
                meta: `${inv.bookingId} · due ${inv.dueDate}`,
                side: formatCurrency(inv.amount - inv.paid),
              }))}
            />
          </div>
        )}
      </section>

      <section className="soft-panel rounded-[var(--radius-2xl)] p-4">
        <h2 className="font-display text-2xl text-heading">Package vs staff margin</h2>
        <div className="mt-3">
          <OpsPagedList
            noun="bookings"
            searchPlaceholder="Search patient or booking"
            items={db.bookings.map((b) => {
              const pay = b.staffPayPerShift ?? db.staff.find((s) => s.id === b.assignedStaffId)?.salaryPerShift ?? 0;
              return {
                href: `/dashboard/admin/ops/money/${b.id}`,
                title: titleCase(b.patientName),
                meta: `${b.id} · package ${formatCurrency(b.amount)} · staff ${formatCurrency(pay)}`,
                side: formatCurrency(b.amount - pay),
              };
            })}
          />
        </div>
      </section>

      <AdvanceForm staff={db.staff} />
      <section className="soft-panel rounded-[var(--radius-2xl)] p-4">
        <h2 className="font-display text-2xl text-heading">Salary advances</h2>
        {advances.length === 0 ? (
          <EmptyState title="No advances" description="Staff advances will show here." />
        ) : (
          <div className="mt-3">
            <OpsPagedList
              noun="advances"
              searchPlaceholder="Search staff, amount, or reason"
              items={advances.map((a) => {
                const staff = db.staff.find((s) => s.id === a.staffId);
                return {
                  href: `/dashboard/admin/ops/advances/${a.id}`,
                  title: staff?.name || a.staffId,
                  meta: `${formatCurrency(a.amount)} · ${a.reason || "No reason"}`,
                  side: a.status,
                };
              })}
            />
          </div>
        )}
      </section>
    </div>
  );
}
