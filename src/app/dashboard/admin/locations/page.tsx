import { readDb } from "@/lib/db";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { LocationsManager } from "@/components/dashboard/LocationsManager";
import { DeskKpi, SectionNav, opsNav } from "@/components/dashboard/DeskUi";

export default async function AdminLocationsPage() {
  const db = await readDb();
  const activeAllot = (db.siteAllotments || []).filter((a) => a.status === "active").length;

  return (
    <div className="dash-stack">
      <PageHeader
        eyebrow="Sites"
        title="Care locations"
        subtitle="Open a care site for GPS, allotments, and the full location record."
      />
      <SectionNav label="Operations" items={opsNav} />
      <div className="grid grid-cols-2 gap-2 xl:grid-cols-3">
        <DeskKpi label="Locations" value={String((db.careLocations || []).length)} hint="Open a site for the record" />
        <DeskKpi label="Active allotments" value={String(activeAllot)} hint="Staff currently placed" />
        <DeskKpi label="Staff roster" value={String(db.staff.length)} hint="Available for allotment" />
      </div>
      <LocationsManager
        locations={db.careLocations || []}
        allotments={db.siteAllotments || []}
        staff={db.staff.map((s) => ({
          id: s.id,
          name: s.name,
          role: s.role,
          status: s.status,
        }))}
        bookings={db.bookings.map((b) => ({
          id: b.id,
          patientName: b.patientName,
          address: b.address,
          status: b.status,
          assignedStaffId: b.assignedStaffId,
        }))}
      />
    </div>
  );
}
