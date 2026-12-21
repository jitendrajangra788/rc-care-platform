import { getSession } from "@/lib/auth";
import { readDb } from "@/lib/db";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { FamilyMedicineChart, type MedicineLogRow } from "@/components/dashboard/FamilyMedicineChart";

export default async function FamilyMedicationsPage() {
  const user = await getSession();
  const db = await readDb();
  const bookings = db.bookings.filter((b) => b.familyUserId === user?.id);
  const bookingIds = new Set(bookings.map((b) => b.id));
  const logs: MedicineLogRow[] = db.medications
    .filter((m) => bookingIds.has(m.bookingId))
    .map((m) => ({
      ...m,
      nurseName: db.staff.find((s) => s.id === m.staffId || s.userId === m.nurseId)?.name,
    }));
  const schedules = (db.medSchedules || []).filter((s) => bookingIds.has(s.bookingId));

  return (
    <div className="dash-stack">
      <PageHeader
        eyebrow="Patient care"
        title="Medicine chart"
        subtitle="Medicine plan and every dose recorded by the assigned nurse."
      />
      <FamilyMedicineChart schedules={schedules} logs={logs} />
    </div>
  );
}
