import { requireOps } from "@/lib/auth";
import { readDb } from "@/lib/db";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { VitalsPanel } from "@/components/care/VitalsPanel";
import { DeskKpi, SectionNav, clinicalNav } from "@/components/dashboard/DeskUi";

export default async function AdminVitalsPage() {
  await requireOps();
  const db = await readDb();
  return (
    <div className="dash-stack">
      <PageHeader eyebrow="Clinical" title="Vitals" subtitle="Open a reading for BP, sugar, pulse, temp, and SpO2." />
      <SectionNav label="Clinical" items={clinicalNav} />
      <div className="grid grid-cols-2 gap-2 xl:grid-cols-3">
        <DeskKpi label="Readings" value={String((db.vitals || []).length)} hint="Open a row for the record" />
        <DeskKpi label="Patients" value={String(new Set((db.vitals || []).map((v) => v.patientId)).size)} hint="With at least one reading" />
        <DeskKpi label="Latest" value={(db.vitals || [])[0] ? "On file" : "None"} hint="Newest clinical marks" />
      </div>
      <VitalsPanel vitals={db.vitals || []} patients={db.patients || []} />
    </div>
  );
}
