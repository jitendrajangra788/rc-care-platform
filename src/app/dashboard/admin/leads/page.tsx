import { readDb } from "@/lib/db";
import { LeadsManager } from "@/components/dashboard/LeadsManager";
import { PageHeader } from "@/components/ui/PageHeader";
import { DeskKpi, SectionNav, crmNav } from "@/components/dashboard/DeskUi";

export default async function AdminLeadsPage() {
  const db = await readDb();
  const neu = db.leads.filter((l) => l.status === "new").length;
  const contacted = db.leads.filter((l) => l.status === "contacted").length;
  const converted = db.leads.filter((l) => l.status === "converted").length;
  const rate = db.leads.length === 0 ? 0 : Math.round((converted / db.leads.length) * 100);

  return (
    <div className="dash-stack">
      <PageHeader
        eyebrow="CRM · Pipeline"
        title="Leads"
        subtitle="Capture enquiries, then open a lead for contact, conversion, and the full record."
      />
      <SectionNav label="CRM" items={crmNav} />
      <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
        <DeskKpi label="New" value={String(neu)} hint="Waiting for first contact" />
        <DeskKpi label="Contacted" value={String(contacted)} hint="In conversation" />
        <DeskKpi label="Converted" value={String(converted)} hint="Moved to patients" />
        <DeskKpi label="Conversion" value={`${rate}%`} hint="Converted share of pipeline" />
      </div>
      <LeadsManager leads={db.leads} activities={db.activities || []} />
    </div>
  );
}
