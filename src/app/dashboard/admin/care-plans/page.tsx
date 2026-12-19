import { requireOps } from "@/lib/auth";
import { readDb } from "@/lib/db";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { CarePlansPanel } from "@/components/care/CarePlansPanel";
import { CareReportsPanel } from "@/components/care/CareReportsPanel";
import { DeskKpi, SectionNav, clinicalNav } from "@/components/dashboard/DeskUi";

export default async function AdminCarePlansPage() {
  await requireOps();
  const db = await readDb();
  return (
    <div className="dash-stack">
      <PageHeader
        eyebrow="Clinical"
        title="Care plans"
        subtitle="Open a plan or report for the full clinical record."
      />
      <SectionNav label="Clinical" items={clinicalNav} />
      <div className="grid grid-cols-2 gap-2 xl:grid-cols-3">
        <DeskKpi label="Care plans" value={String((db.carePlans || []).length)} hint="Open a plan for tasks" />
        <DeskKpi label="Care reports" value={String((db.careReports || []).length)} hint="Daily and complete notes" />
        <DeskKpi label="Patients" value={String((db.patients || []).length)} hint="Profiles on the desk" />
      </div>
      <CarePlansPanel carePlans={db.carePlans || []} patients={db.patients || []} />
      <CareReportsPanel reports={db.careReports || []} patients={db.patients || []} />
    </div>
  );
}
