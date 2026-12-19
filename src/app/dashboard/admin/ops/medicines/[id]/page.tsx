import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, MessageCircle } from "lucide-react";
import { requireOps } from "@/lib/auth";
import { readDb } from "@/lib/db";
import { formatDateTime, titleCase } from "@/lib/format";
import { waLink, waTemplates } from "@/lib/whatsapp";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { DeskKpi, RecordFacts, SectionNav, opsNav } from "@/components/dashboard/DeskUi";
import { OpsHubNav } from "@/components/dashboard/ops/OpsDesk";

export default async function OpsMedicineDetailPage({
  params,
}: {
  params: Promise<{ id: string }> | { id: string };
}) {
  await requireOps();
  const { id } = await Promise.resolve(params);
  const db = await readDb();
  const med = (db.medSchedules || []).find((row) => row.id === id);
  if (!med) notFound();
  const booking = db.bookings.find((b) => b.id === med.bookingId);

  return (
    <div className="dash-stack">
      <PageHeader
        eyebrow="Ops desk · Medicine"
        title={med.medicineName}
        subtitle={`${med.patientName} · ${med.dose}`}
        action={
          <Link href="/dashboard/admin/ops/medicines" className="btn btn-outline btn-sm">
            <ArrowLeft className="h-3.5 w-3.5" /> All reminders
          </Link>
        }
      />
      <SectionNav label="Operations" items={opsNav} />
      <OpsHubNav />
      <div className="grid grid-cols-2 gap-2 xl:grid-cols-3">
        <DeskKpi label="Patient" value={med.patientName} hint={med.bookingId} />
        <DeskKpi label="Type" value={titleCase(med.type)} hint="Dose form" />
        <DeskKpi label="Times" value={String(med.times.length)} hint={med.times.join(" · ") || "No times"} />
      </div>
      <section className="soft-panel space-y-3 rounded-[var(--radius-2xl)] p-4">
        <h2 className="font-display text-2xl text-heading">Reminder record</h2>
        <RecordFacts
          rows={[
            { label: "Medicine", value: med.medicineName },
            { label: "Dose", value: med.dose },
            { label: "Times", value: med.times.join(" · ") || "—" },
            { label: "Notes", value: med.notes || "—" },
            { label: "Active", value: med.active ? "Yes" : "No" },
            { label: "Created", value: formatDateTime(med.createdAt) },
          ]}
        />
        <div className="flex flex-wrap gap-2">
          {booking ? (
            <Link href={`/dashboard/admin/bookings/${booking.id}`} className="btn btn-outline btn-sm">
              Open booking page
            </Link>
          ) : null}
          <a
            href={waLink(
              booking?.phone || "7073231360",
              waTemplates.medicineDue(med.patientName, med.medicineName, med.times[0] || ""),
            )}
            target="_blank"
            rel="noreferrer"
            className="btn btn-outline btn-sm"
          >
            <MessageCircle className="h-3.5 w-3.5" /> Send reminder
          </a>
        </div>
      </section>
    </div>
  );
}
