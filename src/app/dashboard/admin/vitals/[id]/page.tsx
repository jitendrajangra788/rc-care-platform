import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireOps } from "@/lib/auth";
import { readDb } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { DeskKpi, RecordFacts, SectionNav, clinicalNav } from "@/components/dashboard/DeskUi";

export default async function AdminVitalDetailPage({
  params,
}: {
  params: Promise<{ id: string }> | { id: string };
}) {
  await requireOps();
  const { id } = await Promise.resolve(params);
  const db = await readDb();
  const vital = (db.vitals || []).find((row) => row.id === id);
  if (!vital) notFound();
  const patient = (db.patients || []).find((p) => p.id === vital.patientId);

  return (
    <div className="dash-stack">
      <PageHeader
        eyebrow="Clinical · Vital"
        title={patient?.name || vital.patientId}
        subtitle={formatDateTime(vital.recordedAt)}
        action={
          <Link href="/dashboard/admin/vitals" className="btn btn-outline btn-sm">
            <ArrowLeft className="h-3.5 w-3.5" /> All vitals
          </Link>
        }
      />
      <SectionNav label="Clinical" items={clinicalNav} />
      <div className="grid grid-cols-2 gap-2 xl:grid-cols-5">
        <DeskKpi label="BP" value={vital.bp || "—"} hint="Blood pressure" />
        <DeskKpi label="Sugar" value={vital.sugar || "—"} hint="mg/dL" />
        <DeskKpi label="Pulse" value={vital.pulse || "—"} hint="bpm" />
        <DeskKpi label="Temp" value={vital.temp || "—"} hint="Body temperature" />
        <DeskKpi label="SpO2" value={vital.spo2 || "—"} hint="Oxygen" />
      </div>
      <section className="soft-panel space-y-3 rounded-[var(--radius-2xl)] p-4">
        <h2 className="font-display text-2xl text-heading">Reading record</h2>
        <RecordFacts
          rows={[
            {
              label: "Patient",
              value: patient ? (
                <Link href={`/dashboard/admin/patients/${patient.id}`} className="hover:text-primary">
                  {patient.name}
                </Link>
              ) : (
                vital.patientId
              ),
            },
            { label: "Recorded by", value: vital.recordedByName },
            { label: "Notes", value: vital.notes || "—" },
            { label: "Recorded", value: formatDateTime(vital.recordedAt) },
          ]}
        />
      </section>
    </div>
  );
}
