import { requireOps } from "@/lib/auth";
import { readDb } from "@/lib/db";
import { dutyProgress, todayDutyDate } from "@/lib/duty";
import { titleCase } from "@/lib/format";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { DeskKpi, SectionNav, opsNav } from "@/components/dashboard/DeskUi";
import { EmptyState } from "@/components/ui/EmptyState";
import { OpsHubNav, OpsPagedList } from "@/components/dashboard/ops/OpsDesk";

export default async function OpsDutiesPage() {
  await requireOps();
  const db = await readDb();
  const today = todayDutyDate();
  const duties = db.bookings.filter((b) => b.status === "active" || b.status === "assigned");
  const morning = duties.filter((b) => dutyProgress(db.attendance, b.id, today, b.shift).morningDone).length;
  const night = duties.filter((b) => dutyProgress(db.attendance, b.id, today, b.shift).eveningDone).length;

  return (
    <div className="dash-stack">
      <PageHeader
        eyebrow="Ops desk · Duties"
        title="Today's duties"
        subtitle="Open a duty for the nurse, backup cover, and morning / night marks."
      />
      <SectionNav label="Operations" items={opsNav} />
      <OpsHubNav />
      <div className="grid grid-cols-2 gap-2 xl:grid-cols-3">
        <DeskKpi label="On duty" value={String(duties.length)} hint="Assigned or active bookings" />
        <DeskKpi label="Morning done" value={`${morning}/${duties.length || 0}`} hint="First mark of the day" />
        <DeskKpi label="Night done" value={`${night}/${duties.length || 0}`} hint="Second mark of the day" />
      </div>
      {duties.length === 0 ? (
        <EmptyState title="No duties today" description="Assign a booking to see it on this desk." />
      ) : (
        <OpsPagedList
          noun="duties"
          searchPlaceholder="Search patient, booking, or nurse"
          items={duties.map((b) => {
            const nurse = db.staff.find((s) => s.id === b.assignedStaffId);
            const p = dutyProgress(db.attendance, b.id, today, b.shift);
            return {
              href: `/dashboard/admin/ops/duties/${b.id}`,
              title: titleCase(b.patientName),
              meta: `${b.id} · ${b.careType} · ${b.shift} · ${nurse?.name || "Unassigned"}`,
              side: `Morning ${p.morningDone ? "done" : "pending"} · Night ${p.eveningDone ? "done" : "pending"}`,
            };
          })}
        />
      )}
    </div>
  );
}
