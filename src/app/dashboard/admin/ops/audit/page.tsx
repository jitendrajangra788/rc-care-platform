import { requireOps } from "@/lib/auth";
import { readDb } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { DeskKpi, SectionNav, opsNav } from "@/components/dashboard/DeskUi";
import { EmptyState } from "@/components/ui/EmptyState";
import { OpsHubNav, OpsPagedList } from "@/components/dashboard/ops/OpsDesk";

export default async function OpsAuditPage() {
  await requireOps();
  const db = await readDb();
  const logs = [...(db.auditLogs || [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return (
    <div className="dash-stack">
      <PageHeader
        eyebrow="Ops desk · Activity"
        title="Activity log"
        subtitle="Open a row to see who changed what, and when."
      />
      <SectionNav label="Operations" items={opsNav} />
      <OpsHubNav />
      <div className="grid grid-cols-2 gap-2 xl:grid-cols-3">
        <DeskKpi label="Events" value={String(logs.length)} hint="Open a row for the record" />
        <DeskKpi label="Actors" value={String(new Set(logs.map((l) => l.actorName || "system")).size)} hint="People on the log" />
        <DeskKpi label="Latest" value={logs[0] ? formatDateTime(logs[0].createdAt) : "—"} hint="Most recent change" />
      </div>
      {logs.length === 0 ? (
        <EmptyState title="Activity log empty" description="Create and update actions will appear here." />
      ) : (
        <OpsPagedList
          noun="events"
          searchPlaceholder="Search action, person, or record"
          items={logs.map((a) => ({
            href: `/dashboard/admin/ops/audit/${a.id}`,
            title: a.action,
            meta: `${a.entity} · ${a.actorName || "system"} · ${formatDateTime(a.createdAt)}`,
          }))}
        />
      )}
    </div>
  );
}
