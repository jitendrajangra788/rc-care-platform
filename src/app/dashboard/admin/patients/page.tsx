import { requireOps } from "@/lib/auth";
import { readDb } from "@/lib/db";
import { PageHeader } from "@/components/ui/PageHeader";
import { PatientsManager } from "@/components/patients/PatientsManager";
import { DeskKpi, SectionNav, crmNav } from "@/components/dashboard/DeskUi";

export default async function AdminPatientsPage() {
  await requireOps();
  const db = await readDb();
  const patients = db.patients || [];
  const bookingCounts: Record<string, number> = {};
  for (const b of db.bookings) {
    if (b.patientId) {
      bookingCounts[b.patientId] = (bookingCounts[b.patientId] || 0) + 1;
      continue;
    }
    const hit = patients.find(
      (p) =>
        p.phone.replace(/\s/g, "") === b.phone.replace(/\s/g, "") ||
        p.name.toLowerCase() === b.patientName.toLowerCase(),
    );
    if (hit) bookingCounts[hit.id] = (bookingCounts[hit.id] || 0) + 1;
  }
  const active = patients.filter((p) => p.status === "active").length;

  return (
    <div className="dash-stack">
      <PageHeader
        eyebrow="CRM"
        title="Patients"
        subtitle="Directory first. Open a patient for bookings, clinical notes, billing, and care history."
      />
      <SectionNav label="CRM" items={crmNav} />
      <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
        <DeskKpi label="Patients" value={String(patients.length)} hint="Open a row for the profile" />
        <DeskKpi label="Active" value={String(active)} hint="Currently in care" />
        <DeskKpi label="Inactive" value={String(patients.length - active)} hint="Paused profiles" />
        <DeskKpi label="Bookings" value={String(db.bookings.length)} hint="Linked care duties" />
      </div>
      <PatientsManager patients={patients} bookingCounts={bookingCounts} />
    </div>
  );
}
