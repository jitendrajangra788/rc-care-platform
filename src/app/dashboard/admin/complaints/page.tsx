import { requireOps } from "@/lib/auth";
import { readDb } from "@/lib/db";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { ComplaintsPanel } from "@/components/dashboard/ComplaintsPanel";
import { DeskKpi, SectionNav, supportNav } from "@/components/dashboard/DeskUi";

export default async function AdminComplaintsPage() {
  await requireOps();
  const db = await readDb();
  const complaints = db.complaints || [];
  const open = complaints.filter((c) => c.status === "open" || c.status === "in_progress").length;
  return (
    <div className="dash-stack">
      <PageHeader eyebrow="Support" title="Complaints" subtitle="Open a complaint for the full issue, status, and desk response." />
      <SectionNav label="Support" items={supportNav} />
      <div className="grid grid-cols-2 gap-2 xl:grid-cols-3">
        <DeskKpi label="Total" value={String(complaints.length)} hint="Open a row for the record" />
        <DeskKpi label="Open" value={String(open)} hint="Needs desk action" />
        <DeskKpi label="Resolved" value={String(complaints.filter((c) => c.status === "resolved" || c.status === "closed").length)} hint="Closed issues" />
      </div>
      <ComplaintsPanel complaints={complaints} canManage />
    </div>
  );
}
