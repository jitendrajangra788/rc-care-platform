import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireOps } from "@/lib/auth";
import { readDb } from "@/lib/db";
import { formatCurrency, formatDate } from "@/lib/format";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { DeskKpi, RecordFacts, SectionNav, staffNav } from "@/components/dashboard/DeskUi";

export default async function AdminPayoutDetailPage({
  params,
}: {
  params: Promise<{ id: string }> | { id: string };
}) {
  await requireOps();
  const { id } = await Promise.resolve(params);
  const db = await readDb();
  const payout = (db.salaryPayouts || []).find((row) => row.id === id);
  if (!payout) notFound();
  const staff = db.staff.find((s) => s.id === payout.staffId);

  return (
    <div className="dash-stack">
      <PageHeader
        eyebrow="Staff & HR · Payout"
        title={formatCurrency(payout.amount)}
        subtitle={`${staff?.name || payout.staffId} · ${payout.dutyDate}`}
        action={
          <Link href="/dashboard/admin/payroll" className="btn btn-outline btn-sm">
            <ArrowLeft className="h-3.5 w-3.5" /> Payroll
          </Link>
        }
      />
      <SectionNav label="Staff & HR" items={staffNav} />
      <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
        <DeskKpi label="Amount" value={formatCurrency(payout.amount)} hint="Duty payout" />
        <DeskKpi label="Status" value={payout.status} hint="Earned or paid" />
        <DeskKpi label="Staff" value={staff?.name || payout.staffId} hint={staff?.role || "Staff"} />
        <DeskKpi label="Duty date" value={formatDate(payout.dutyDate)} hint={payout.bookingId} />
      </div>
      <section className="soft-panel space-y-3 rounded-[var(--radius-2xl)] p-4">
        <h2 className="font-display text-2xl text-heading">Payout record</h2>
        <RecordFacts
          rows={[
            {
              label: "Staff",
              value: staff ? (
                <Link href={`/dashboard/admin/staff/${staff.id}`} className="hover:text-primary">
                  {staff.name}
                </Link>
              ) : (
                payout.staffId
              ),
            },
            { label: "Patient", value: payout.patientName },
            {
              label: "Booking",
              value: (
                <Link href={`/dashboard/admin/bookings/${payout.bookingId}`} className="hover:text-primary">
                  {payout.bookingId}
                </Link>
              ),
            },
            { label: "Duty date", value: formatDate(payout.dutyDate) },
            { label: "Status", value: payout.status },
          ]}
        />
      </section>
    </div>
  );
}
