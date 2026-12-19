import { requireOps } from "@/lib/auth";
import { readDb } from "@/lib/db";
import { formatDateTime, titleCase } from "@/lib/format";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { DeskKpi, SectionNav, opsNav } from "@/components/dashboard/DeskUi";
import { EmptyState } from "@/components/ui/EmptyState";
import { OpsHubNav, OpsPagedList } from "@/components/dashboard/ops/OpsDesk";

export default async function OpsSosPage() {
  await requireOps();
  const db = await readDb();
  const alerts = [...(db.sosAlerts || [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const open = alerts.filter((s) => s.status === "open").length;

  return (
    <div className="dash-stack">
      <PageHeader
        eyebrow="Ops desk · Emergencies"
        title="Emergencies"
        subtitle="Open an SOS alert for the patient, message, and desk action."
      />
      <SectionNav label="Operations" items={opsNav} />
      <OpsHubNav />
      <div className="grid grid-cols-2 gap-2 xl:grid-cols-3">
        <DeskKpi label="All alerts" value={String(alerts.length)} hint="Open a row for the record" />
        <DeskKpi label="Open" value={String(open)} hint="Needs desk action" />
        <DeskKpi label="Resolved" value={String(alerts.filter((s) => s.status === "resolved").length)} hint="Closed emergencies" />
      </div>
      {alerts.length === 0 ? (
        <EmptyState title="All clear" description="No SOS alerts right now." />
      ) : (
        <OpsPagedList
          noun="alerts"
          searchPlaceholder="Search patient or who raised it"
          items={alerts.map((s) => ({
            href: `/dashboard/admin/ops/sos/${s.id}`,
            title: titleCase(s.patientName),
            meta: `${s.raisedByName} · ${formatDateTime(s.createdAt)}`,
            side: s.status,
          }))}
        />
      )}
    </div>
  );
}
