import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireOps } from "@/lib/auth";
import { readDb } from "@/lib/db";
import { formatDate, titleCase } from "@/lib/format";
import { leaveTotalDays } from "@/lib/leave";
import { isAdminLike, normalizeRole } from "@/lib/permissions";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { DeskKpi, SectionNav, opsNav } from "@/components/dashboard/DeskUi";
import { LeaveDecisionPanel } from "@/components/dashboard/leave/LeaveDecisionPanel";

export default async function OpsLeaveDetailPage({
  params,
}: {
  params: Promise<{ id: string }> | { id: string };
}) {
  const user = await requireOps();
  const { id } = await Promise.resolve(params);
  const db = await readDb();
  const leave = (db.leaves || []).find((row) => row.id === id);
  if (!leave) notFound();
  const staff = db.staff.find((s) => s.id === leave.staffId);

  return (
    <div className="dash-stack">
      <PageHeader
        eyebrow="Staff & HR · Leave"
        title={leave.staffName}
        subtitle={`${formatDate(leave.fromDate)} → ${formatDate(leave.toDate)}`}
        action={
          <div className="flex flex-wrap gap-2">
            {staff ? (
              <Link href={`/dashboard/admin/staff/${staff.id}`} className="btn btn-outline btn-sm">
                Staff profile
              </Link>
            ) : null}
            <Link href="/dashboard/admin/ops/leaves" className="btn btn-outline btn-sm">
              <ArrowLeft className="h-3.5 w-3.5" /> All leave
            </Link>
          </div>
        }
      />
      <SectionNav label="Operations" items={opsNav} />
      <div className="grid grid-cols-2 gap-2 xl:grid-cols-3">
        <DeskKpi label="Status" value={titleCase(leave.status)} hint="Desk decision" />
        <DeskKpi label="Days" value={String(leaveTotalDays(leave))} hint={`${leave.fromDate} → ${leave.toDate}`} />
        <DeskKpi
          label="Requests this year"
          value={String(
            (db.leaves || []).filter(
              (l) => l.staffId === leave.staffId && l.fromDate.slice(0, 4) === leave.fromDate.slice(0, 4),
            ).length,
          )}
          hint="Same staff"
        />
      </div>
      <section className="soft-panel rounded-[var(--radius-2xl)] p-4">
        <LeaveDecisionPanel
          leave={leave}
          staff={db.staff.map((s) => ({
            id: s.id,
            name: s.name,
            role: s.role,
            phone: s.phone,
            status: s.status,
            dutyShift: s.dutyShift,
            performanceScore: s.performanceScore,
          }))}
          bookings={db.bookings.filter(
            (b) => b.assignedStaffId && b.status !== "completed" && b.status !== "cancelled",
          )}
          leaves={db.leaves || []}
          availability={db.nurseAvailability || []}
          canDecide={isAdminLike(normalizeRole(user.role))}
        />
      </section>
    </div>
  );
}
