import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireOps } from "@/lib/auth";
import { readDb } from "@/lib/db";
import { formatDate, formatDateTime, titleCase } from "@/lib/format";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { DeskKpi, RecordFacts, SectionNav, opsNav } from "@/components/dashboard/DeskUi";
import { OpsHubNav } from "@/components/dashboard/ops/OpsDesk";
import { LeaveActions } from "@/components/dashboard/ops/OpsActions";

export default async function OpsLeaveDetailPage({
  params,
}: {
  params: Promise<{ id: string }> | { id: string };
}) {
  await requireOps();
  const { id } = await Promise.resolve(params);
  const db = await readDb();
  const leave = (db.leaves || []).find((row) => row.id === id);
  if (!leave) notFound();
  const staff = db.staff.find((s) => s.id === leave.staffId);

  return (
    <div className="dash-stack">
      <PageHeader
        eyebrow="Ops desk · Leave"
        title={leave.staffName}
        subtitle={`${formatDate(leave.fromDate)} → ${formatDate(leave.toDate)}`}
        action={
          <Link href="/dashboard/admin/ops/leaves" className="btn btn-outline btn-sm">
            <ArrowLeft className="h-3.5 w-3.5" /> All leave
          </Link>
        }
      />
      <SectionNav label="Operations" items={opsNav} />
      <OpsHubNav />
      <div className="grid grid-cols-2 gap-2 xl:grid-cols-3">
        <DeskKpi label="Status" value={titleCase(leave.status)} hint="Desk decision" />
        <DeskKpi label="From" value={formatDate(leave.fromDate)} hint="Leave start" />
        <DeskKpi label="To" value={formatDate(leave.toDate)} hint="Leave end" />
      </div>
      <section className="soft-panel space-y-3 rounded-[var(--radius-2xl)] p-4">
        <h2 className="font-display text-2xl text-heading">Leave record</h2>
        <RecordFacts
          rows={[
            {
              label: "Staff",
              value: staff ? (
                <Link href={`/dashboard/admin/staff/${staff.id}`} className="hover:text-primary">
                  {leave.staffName}
                </Link>
              ) : (
                leave.staffName
              ),
            },
            { label: "Reason", value: leave.reason },
            { label: "Requested", value: formatDateTime(leave.createdAt) },
            { label: "Decided", value: leave.decidedAt ? formatDateTime(leave.decidedAt) : "—" },
            { label: "Status", value: titleCase(leave.status) },
          ]}
        />
        <LeaveActions id={leave.id} status={leave.status} />
      </section>
    </div>
  );
}
