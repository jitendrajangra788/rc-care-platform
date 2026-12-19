import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireOps } from "@/lib/auth";
import { readDb } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { DeskKpi, RecordFacts, SectionNav, opsNav } from "@/components/dashboard/DeskUi";

export default async function AdminLocationDetailPage({
  params,
}: {
  params: Promise<{ id: string }> | { id: string };
}) {
  await requireOps();
  const { id } = await Promise.resolve(params);
  const db = await readDb();
  const location = (db.careLocations || []).find((row) => row.id === id);
  if (!location) notFound();
  const allotments = (db.siteAllotments || []).filter((a) => a.locationId === location.id);

  return (
    <div className="dash-stack">
      <PageHeader
        eyebrow="Operations · Location"
        title={location.locationName}
        subtitle={location.address}
        action={
          <Link href="/dashboard/admin/locations" className="btn btn-outline btn-sm">
            <ArrowLeft className="h-3.5 w-3.5" /> All locations
          </Link>
        }
      />
      <SectionNav label="Operations" items={opsNav} />
      <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
        <DeskKpi label="City" value={location.city || "Bhilwara"} hint="Care site" />
        <DeskKpi label="Radius" value={`${location.geofenceRadiusM || 250}m`} hint="Geofence" />
        <DeskKpi label="Allotments" value={String(allotments.length)} hint="Staff assigned here" />
        <DeskKpi label="GPS" value={`${location.lat.toFixed(4)}`} hint={`${location.lng.toFixed(4)}`} />
      </div>
      <section className="soft-panel space-y-3 rounded-[var(--radius-2xl)] p-4">
        <h2 className="font-display text-2xl text-heading">Site record</h2>
        <RecordFacts
          rows={[
            { label: "Name", value: location.locationName },
            { label: "Address", value: location.address },
            { label: "GPS", value: `${location.lat}, ${location.lng}` },
            { label: "Notes", value: location.notes || "—" },
            { label: "Created", value: formatDate(location.createdAt) },
          ]}
        />
        <a
          className="btn btn-outline btn-sm"
          href={`https://www.google.com/maps?q=${location.lat},${location.lng}`}
          target="_blank"
          rel="noreferrer"
        >
          Open map
        </a>
      </section>
      <section className="soft-panel rounded-[var(--radius-2xl)] p-4">
        <h2 className="font-display text-2xl text-heading">Allotments</h2>
        {allotments.length === 0 ? (
          <p className="mt-2 text-sm text-muted">No staff allotted to this site yet.</p>
        ) : (
          <ul className="mt-3 divide-y divide-[var(--line)] overflow-hidden rounded-2xl border border-[var(--line)]">
            {allotments.map((a) => {
              const member = db.staff.find((s) => s.id === a.staffId);
              return (
                <li key={a.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div>
                    <p className="font-semibold text-heading">{member?.name || a.staffId}</p>
                    <p className="text-xs text-muted">
                      {a.shift === "Evening" ? "Night" : a.shift} · {a.startDate}
                      {a.bookingId ? ` · ${a.bookingId}` : ""}
                    </p>
                  </div>
                  {member ? (
                    <Link href={`/dashboard/admin/staff/${member.id}`} className="text-xs font-semibold text-primary">
                      Open staff
                    </Link>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
