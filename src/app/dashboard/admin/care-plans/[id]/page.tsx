import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireOps } from "@/lib/auth";
import { readDb } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { DeskKpi, RecordFacts, SectionNav, clinicalNav } from "@/components/dashboard/DeskUi";

export default async function AdminCarePlanDetailPage({
  params,
}: {
  params: Promise<{ id: string }> | { id: string };
}) {
  await requireOps();
  const { id } = await Promise.resolve(params);
  const db = await readDb();
  const plan = (db.carePlans || []).find((row) => row.id === id);
  if (!plan) notFound();
  const patient = (db.patients || []).find((p) => p.id === plan.patientId);

  return (
    <div className="dash-stack">
      <PageHeader
        eyebrow="Clinical · Care plan"
        title={plan.title}
        subtitle={patient?.name || plan.patientId}
        action={
          <Link href="/dashboard/admin/care-plans" className="btn btn-outline btn-sm">
            <ArrowLeft className="h-3.5 w-3.5" /> All care plans
          </Link>
        }
      />
      <SectionNav label="Clinical" items={clinicalNav} />
      <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
        <DeskKpi label="Status" value={plan.status} hint="Plan stage" />
        <DeskKpi label="Tasks" value={String(plan.tasks.length)} hint="Daily care tasks" />
        <DeskKpi label="Patient" value={patient?.name || plan.patientId} hint="Linked profile" />
        <DeskKpi label="Booking" value={plan.bookingId || "—"} hint="Linked duty" />
      </div>
      <section className="soft-panel space-y-3 rounded-[var(--radius-2xl)] p-4">
        <h2 className="font-display text-2xl text-heading">Plan record</h2>
        <RecordFacts
          rows={[
            {
              label: "Patient",
              value: patient ? (
                <Link href={`/dashboard/admin/patients/${patient.id}`} className="hover:text-primary">
                  {patient.name}
                </Link>
              ) : (
                plan.patientId
              ),
            },
            {
              label: "Booking",
              value: plan.bookingId ? (
                <Link href={`/dashboard/admin/bookings/${plan.bookingId}`} className="hover:text-primary">
                  {plan.bookingId}
                </Link>
              ) : (
                "—"
              ),
            },
            { label: "Goals", value: plan.goals || "—" },
            { label: "Created", value: formatDateTime(plan.createdAt) },
          ]}
        />
        {plan.tasks.length ? (
          <ul className="space-y-1.5 text-sm text-heading">
            {plan.tasks.map((task) => (
              <li key={task} className="rounded-xl bg-paper-2 px-3 py-2">
                {task}
              </li>
            ))}
          </ul>
        ) : null}
      </section>
    </div>
  );
}
