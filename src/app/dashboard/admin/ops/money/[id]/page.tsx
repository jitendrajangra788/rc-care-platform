import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireOps } from "@/lib/auth";
import { readDb } from "@/lib/db";
import { formatCurrency, titleCase } from "@/lib/format";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { DeskKpi, RecordFacts, SectionNav, opsNav } from "@/components/dashboard/DeskUi";
import { OpsHubNav } from "@/components/dashboard/ops/OpsDesk";

export default async function OpsMoneyDetailPage({
  params,
}: {
  params: Promise<{ id: string }> | { id: string };
}) {
  await requireOps();
  const { id } = await Promise.resolve(params);
  const db = await readDb();
  const booking = db.bookings.find((row) => row.id === id);
  if (!booking) notFound();
  const nurse = db.staff.find((s) => s.id === booking.assignedStaffId);
  const pay = booking.staffPayPerShift ?? nurse?.salaryPerShift ?? 0;
  const invoice = db.invoices.find((i) => i.bookingId === booking.id);

  return (
    <div className="dash-stack">
      <PageHeader
        eyebrow="Ops desk · Money"
        title={titleCase(booking.patientName)}
        subtitle={`${booking.id} · package vs staff pay`}
        action={
          <Link href="/dashboard/admin/ops/money" className="btn btn-outline btn-sm">
            <ArrowLeft className="h-3.5 w-3.5" /> Money desk
          </Link>
        }
      />
      <SectionNav label="Operations" items={opsNav} />
      <OpsHubNav />
      <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
        <DeskKpi label="Package" value={formatCurrency(booking.amount)} hint="Per day" />
        <DeskKpi label="Staff pay" value={formatCurrency(pay)} hint={nurse?.name || "Unassigned"} />
        <DeskKpi label="Margin" value={formatCurrency(booking.amount - pay)} hint="Package minus staff" />
        <DeskKpi
          label="Invoice"
          value={invoice ? titleCase(invoice.status) : "None"}
          hint={invoice ? `${formatCurrency(invoice.amount - invoice.paid)} due` : "Not billed"}
        />
      </div>
      <section className="soft-panel space-y-3 rounded-[var(--radius-2xl)] p-4">
        <h2 className="font-display text-2xl text-heading">Money record</h2>
        <RecordFacts
          rows={[
            { label: "Patient", value: titleCase(booking.patientName) },
            { label: "Booking", value: booking.id },
            { label: "Nurse", value: nurse?.name || "Unassigned" },
            { label: "Invoice", value: invoice?.id || "—" },
          ]}
        />
        <div className="flex flex-wrap gap-2">
          <Link href={`/dashboard/admin/bookings/${booking.id}`} className="btn btn-outline btn-sm">
            Open booking page
          </Link>
          {invoice ? (
            <Link href={`/dashboard/admin/billing/${invoice.id}`} className="btn btn-outline btn-sm">
              Open invoice {invoice.id}
            </Link>
          ) : null}
        </div>
      </section>
    </div>
  );
}
