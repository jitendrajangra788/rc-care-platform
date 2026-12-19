import { readDb } from "@/lib/db";
import { BookingsWorkspace } from "@/components/dashboard/BookingsWorkspace";
import { SectionNav, crmNav } from "@/components/dashboard/DeskUi";

export default async function AdminBookingsPage({
  searchParams,
}: {
  searchParams?:
    | Promise<{ patientId?: string; q?: string }>
    | { patientId?: string; q?: string };
}) {
  const db = await readDb();
  const params = await Promise.resolve(searchParams);

  return (
    <div className="dash-stack">
      <SectionNav label="CRM" items={crmNav} />
      <BookingsWorkspace
        bookings={db.bookings}
        staff={db.staff}
        locations={db.careLocations || []}
        patients={db.patients || []}
        initialPatientId={params?.patientId}
        initialQuery={params?.q}
      />
    </div>
  );
}
