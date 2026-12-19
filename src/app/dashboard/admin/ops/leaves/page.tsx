import { requireOps } from "@/lib/auth";
import { readDb } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { DeskKpi, SectionNav, opsNav } from "@/components/dashboard/DeskUi";
import { EmptyState } from "@/components/ui/EmptyState";
import { OpsHubNav, OpsPagedList } from "@/components/dashboard/ops/OpsDesk";

export default async function OpsLeavesPage() {
  await requireOps();
  const db = await readDb();
  const leaves = [...(db.leaves || [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return (
    <div className="dash-stack">
      <PageHeader
        eyebrow="Ops desk · Leave"
        title="Leave requests"
        subtitle="Open a request for dates, reason, and approve or reject."
      />
      <SectionNav label="Operations" items={opsNav} />
      <OpsHubNav />
      <div className="grid grid-cols-2 gap-2 xl:grid-cols-3">
        <DeskKpi label="All requests" value={String(leaves.length)} hint="Open a row for the record" />
        <DeskKpi label="Pending" value={String(leaves.filter((l) => l.status === "pending").length)} hint="Waiting for desk" />
        <DeskKpi label="Approved" value={String(leaves.filter((l) => l.status === "approved").length)} hint="Staff on leave" />
      </div>
      {leaves.length === 0 ? (
        <EmptyState title="No leave requests" description="Staff leave applications will show here." />
      ) : (
        <OpsPagedList
          noun="leave requests"
          searchPlaceholder="Search staff, dates, or reason"
          items={leaves.map((l) => ({
            href: `/dashboard/admin/ops/leaves/${l.id}`,
            title: l.staffName,
            meta: `${formatDate(l.fromDate)} → ${formatDate(l.toDate)} · ${l.reason}`,
            side: l.status,
          }))}
        />
      )}
    </div>
  );
}
