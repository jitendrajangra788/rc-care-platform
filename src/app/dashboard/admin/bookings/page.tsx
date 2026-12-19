import { readDb } from "@/lib/db";
import { BookingsWorkspace } from "@/components/dashboard/BookingsWorkspace";
import { SectionNav, crmNav } from "@/components/dashboard/DeskUi";

export default async function AdminBookingsPage({
  searchParams,
}: {
  searchParams?:
    | Promise<{ patientId?: string; q?: string; new?: string }>
    | { patientId?: string; q?: string; new?: string };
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
        initialNew={params?.new === "1"}
      />
    </div>
  );
}
