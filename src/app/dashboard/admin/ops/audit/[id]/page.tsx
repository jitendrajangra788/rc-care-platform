import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireOps } from "@/lib/auth";
import { readDb } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { DeskKpi, RecordFacts, SectionNav, opsNav } from "@/components/dashboard/DeskUi";
import { OpsHubNav } from "@/components/dashboard/ops/OpsDesk";

export default async function OpsAuditDetailPage({
  params,
}: {
  params: Promise<{ id: string }> | { id: string };
}) {
  await requireOps();
  const { id } = await Promise.resolve(params);
  const db = await readDb();
  const log = (db.auditLogs || []).find((row) => row.id === id);
  if (!log) notFound();

  return (
    <div className="dash-stack">
      <PageHeader
        eyebrow="Ops desk · Activity"
        title={log.action}
        subtitle={log.entity}
        action={
          <Link href="/dashboard/admin/ops/audit" className="btn btn-outline btn-sm">
            <ArrowLeft className="h-3.5 w-3.5" /> Activity log
          </Link>
        }
      />
      <SectionNav label="Operations" items={opsNav} />
      <OpsHubNav />
      <div className="grid grid-cols-2 gap-2 xl:grid-cols-3">
        <DeskKpi label="Action" value={log.action} hint="What changed" />
        <DeskKpi label="Actor" value={log.actorName || "system"} hint="Who did it" />
        <DeskKpi label="When" value={formatDateTime(log.createdAt)} hint="Desk time" />
      </div>
      <section className="soft-panel space-y-3 rounded-[var(--radius-2xl)] p-4">
        <h2 className="font-display text-2xl text-heading">Activity record</h2>
        <RecordFacts
          rows={[
            { label: "Entity", value: log.entity },
            { label: "Detail", value: log.detail || "—" },
            { label: "Actor ID", value: log.actorId || "—" },
          ]}
        />
      </section>
    </div>
  );
}
