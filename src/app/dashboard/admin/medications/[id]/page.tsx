import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireOps } from "@/lib/auth";
import { readDb } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { DeskKpi, RecordFacts, SectionNav, clinicalNav } from "@/components/dashboard/DeskUi";

export default async function AdminMedicationDetailPage({
  params,
}: {
  params: Promise<{ id: string }> | { id: string };
}) {
  await requireOps();
  const { id } = await Promise.resolve(params);
  const db = await readDb();
  const med = (db.medications || []).find((row) => row.id === id);
  if (!med) notFound();
  const staff = db.staff.find((s) => s.id === med.staffId);
  const booking = db.bookings.find((b) => b.id === med.bookingId);

  return (
    <div className="dash-stack">
      <PageHeader
        eyebrow="Clinical · Medicine"
        title={med.medicineName}
        subtitle={`${med.patientName} · ${med.dose}`}
        action={
          <Link href="/dashboard/admin/medications" className="btn btn-outline btn-sm">
            <ArrowLeft className="h-3.5 w-3.5" /> Medicine chart
          </Link>
        }
      />
      <SectionNav label="Clinical" items={clinicalNav} />
      <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
        <DeskKpi label="Type" value={med.type} hint="Dose form" />
        <DeskKpi label="Dose" value={med.dose} hint={med.route || "Route not set"} />
        <DeskKpi label="Patient" value={med.patientName} hint={med.bookingId} />
        <DeskKpi label="Nurse" value={staff?.name || "—"} hint={formatDateTime(med.timeGiven)} />
      </div>
      <section className="soft-panel space-y-3 rounded-[var(--radius-2xl)] p-4">
        <h2 className="font-display text-2xl text-heading">Dose record</h2>
        <RecordFacts
          rows={[
            { label: "Medicine", value: med.medicineName },
            { label: "Patient", value: med.patientName },
            {
              label: "Booking",
              value: booking ? (
                <Link href={`/dashboard/admin/bookings/${booking.id}`} className="hover:text-primary">
                  {booking.id}
                </Link>
              ) : (
                med.bookingId
              ),
            },
            {
              label: "Nurse",
              value: staff ? (
                <Link href={`/dashboard/admin/staff/${staff.id}`} className="hover:text-primary">
                  {staff.name}
                </Link>
              ) : (
                med.staffId
              ),
            },
            { label: "Given", value: formatDateTime(med.timeGiven) },
            { label: "Notes", value: med.notes || "—" },
          ]}
        />
      </section>
    </div>
  );
}
