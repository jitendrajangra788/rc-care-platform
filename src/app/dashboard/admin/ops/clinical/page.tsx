import { requireOps } from "@/lib/auth";
import { readDb } from "@/lib/db";
import { formatDate, formatDateTime } from "@/lib/format";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { DeskKpi, SectionNav, opsNav } from "@/components/dashboard/DeskUi";
import { EmptyState } from "@/components/ui/EmptyState";
import { OpsHubNav, OpsPagedList } from "@/components/dashboard/ops/OpsDesk";
import { CallForm, DoctorForm } from "@/components/dashboard/ops/OpsActions";

export default async function OpsClinicalPage() {
  await requireOps();
  const db = await readDb();
  const notes = [...(db.doctorNotes || [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const calls = [...(db.callLogs || [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return (
    <div className="dash-stack">
      <PageHeader
        eyebrow="Ops desk · Clinical"
        title="Doctor & calls"
        subtitle="Open a visit note or call log for the full record."
      />
      <SectionNav label="Operations" items={opsNav} />
      <OpsHubNav />
      <div className="grid grid-cols-2 gap-2 xl:grid-cols-3">
        <DeskKpi label="Doctor notes" value={String(notes.length)} hint="Open a row for the visit" />
        <DeskKpi label="Call logs" value={String(calls.length)} hint="Open a row for the call" />
        <DeskKpi label="Patients" value={String(new Set([...notes, ...calls].map((r) => r.patientName)).size)} hint="On this log" />
      </div>
      <div className="grid gap-2 xl:grid-cols-2">
        <DoctorForm bookings={db.bookings} />
        <CallForm bookings={db.bookings} />
      </div>
      <section className="soft-panel rounded-[var(--radius-2xl)] p-4">
        <h2 className="font-display text-2xl text-heading">Doctor notes</h2>
        {notes.length === 0 ? (
          <EmptyState title="No doctor notes" description="Saved visit notes will show here." />
        ) : (
          <div className="mt-3">
            <OpsPagedList
              noun="notes"
              searchPlaceholder="Search patient, doctor, or note"
              items={notes.map((n) => ({
                href: `/dashboard/admin/ops/clinical/notes/${n.id}`,
                title: `${n.patientName} · Dr. ${n.doctorName}`,
                meta: `${formatDate(n.visitDate)} · ${n.notes}`,
              }))}
            />
          </div>
        )}
      </section>
      <section className="soft-panel rounded-[var(--radius-2xl)] p-4">
        <h2 className="font-display text-2xl text-heading">Call logs</h2>
        {calls.length === 0 ? (
          <EmptyState title="No call logs" description="Saved care calls will show here." />
        ) : (
          <div className="mt-3">
            <OpsPagedList
              noun="calls"
              searchPlaceholder="Search patient, direction, or staff"
              items={calls.map((c) => ({
                href: `/dashboard/admin/ops/clinical/calls/${c.id}`,
                title: `${c.patientName} · ${c.direction}`,
                meta: `${c.createdByName} · ${formatDateTime(c.createdAt)}`,
              }))}
            />
          </div>
        )}
      </section>
    </div>
  );
}
