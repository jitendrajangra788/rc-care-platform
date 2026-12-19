import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireOps } from "@/lib/auth";
import { readDb } from "@/lib/db";
import { formatDate, formatDateTime } from "@/lib/format";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { DeskKpi, RecordFacts, SectionNav, opsNav } from "@/components/dashboard/DeskUi";
import { OpsHubNav } from "@/components/dashboard/ops/OpsDesk";

export default async function OpsDoctorNotePage({
  params,
}: {
  params: Promise<{ id: string }> | { id: string };
}) {
  await requireOps();
  const { id } = await Promise.resolve(params);
  const db = await readDb();
  const note = (db.doctorNotes || []).find((row) => row.id === id);
  if (!note) notFound();

  return (
    <div className="dash-stack">
      <PageHeader
        eyebrow="Ops desk · Doctor note"
        title={note.patientName}
        subtitle={`Dr. ${note.doctorName}`}
        action={
          <Link href="/dashboard/admin/ops/clinical" className="btn btn-outline btn-sm">
            <ArrowLeft className="h-3.5 w-3.5" /> Doctor & calls
          </Link>
        }
      />
      <SectionNav label="Operations" items={opsNav} />
      <OpsHubNav />
      <div className="grid grid-cols-2 gap-2 xl:grid-cols-3">
        <DeskKpi label="Doctor" value={note.doctorName} hint="Visit clinician" />
        <DeskKpi label="Visit" value={formatDate(note.visitDate)} hint="Visit date" />
        <DeskKpi label="Booking" value={note.bookingId} hint="Linked duty" />
      </div>
      <section className="soft-panel space-y-3 rounded-[var(--radius-2xl)] p-4">
        <h2 className="font-display text-2xl text-heading">Note record</h2>
        <RecordFacts
          rows={[
            { label: "Patient", value: note.patientName },
            { label: "Notes", value: note.notes },
            { label: "Saved", value: formatDateTime(note.createdAt) },
          ]}
        />
        <Link href={`/dashboard/admin/bookings/${note.bookingId}`} className="btn btn-outline btn-sm">
          Open booking page
        </Link>
      </section>
    </div>
  );
}
