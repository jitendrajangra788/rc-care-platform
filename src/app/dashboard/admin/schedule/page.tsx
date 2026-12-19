import { requireRole } from "@/lib/auth";
import { readDb } from "@/lib/db";
import { ScheduleWorkspace } from "@/components/dashboard/ScheduleWorkspace";
import { SectionNav, opsNav } from "@/components/dashboard/DeskUi";

export default async function AdminSchedulePage() {
  await requireRole("admin");
  const db = await readDb();

  return (
    <div className="dash-stack">
      <SectionNav label="Operations" items={opsNav} />
      <ScheduleWorkspace
        bookings={db.bookings}
        staff={db.staff}
        leaves={db.leaves || []}
        availability={db.nurseAvailability || []}
      />
    </div>
  );
}
