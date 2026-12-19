import { requireOps } from "@/lib/auth";
import { readDb } from "@/lib/db";
import { can, isAdminLike, normalizeRole } from "@/lib/permissions";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { SectionNav, opsNav } from "@/components/dashboard/DeskUi";
import { LeaveWorkspace } from "@/components/dashboard/leave/LeaveWorkspace";

export default async function OpsLeavesPage({
  searchParams,
}: {
  searchParams?: Promise<{ tab?: string }>;
}) {
  const user = await requireOps();
  const params = (await searchParams) || {};
  const db = await readDb();
  const leaves = [...(db.leaves || [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const bookings = db.bookings.filter(
    (b) => b.assignedStaffId && b.status !== "completed" && b.status !== "cancelled",
  );

  return (
    <div className="dash-stack">
      <PageHeader
        eyebrow="Staff & HR · Leave"
        title="Leave management"
        subtitle="Review requests, check duty conflicts and cover, and keep the leave calendar current."
      />
      <SectionNav label="Operations" items={opsNav} />
      <LeaveWorkspace
        leaves={leaves}
        staff={db.staff.map((s) => ({
          id: s.id,
          name: s.name,
          role: s.role,
          phone: s.phone,
          status: s.status,
          dutyShift: s.dutyShift,
          performanceScore: s.performanceScore,
        }))}
        bookings={bookings}
        availability={db.nurseAvailability || []}
        policy={db.settings?.leavePolicy || ""}
        initialTab={params.tab || "overview"}
        canDecide={isAdminLike(normalizeRole(user.role))}
        canEditPolicy={can(user, "settings.write")}
      />
    </div>
  );
}
