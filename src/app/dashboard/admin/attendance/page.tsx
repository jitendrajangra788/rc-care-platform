import { readDb } from "@/lib/db";
import { AdminAttendanceWorkspace } from "@/components/dashboard/AdminAttendanceWorkspace";
import { SectionNav, staffNav } from "@/components/dashboard/DeskUi";

export default async function AdminAttendancePage() {
  const db = await readDb();

  return (
    <div className="dash-stack">
      <SectionNav label="Staff & HR" items={staffNav} />
      <AdminAttendanceWorkspace
        attendance={db.attendance}
        bookings={db.bookings}
        staff={db.staff}
      />
    </div>
  );
}
