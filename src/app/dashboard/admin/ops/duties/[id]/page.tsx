import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, MapPin, MessageCircle } from "lucide-react";
import { requireOps } from "@/lib/auth";
import { readDb } from "@/lib/db";
import { dutyProgress, todayDutyDate } from "@/lib/duty";
import { formatDate, formatPhone, titleCase } from "@/lib/format";
import { waLink, waTemplates } from "@/lib/whatsapp";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { DeskKpi, RecordFacts, SectionNav, opsNav } from "@/components/dashboard/DeskUi";
import { OpsHubNav } from "@/components/dashboard/ops/OpsDesk";
import { DutyBackupForm } from "@/components/dashboard/ops/OpsActions";

export default async function OpsDutyDetailPage({
  params,
}: {
  params: Promise<{ id: string }> | { id: string };
}) {
  await requireOps();
  const { id } = await Promise.resolve(params);
  const db = await readDb();
  const booking = db.bookings.find((row) => row.id === id);
  if (!booking) notFound();
  const nurse = db.staff.find((s) => s.id === booking.assignedStaffId);
  const backup = db.staff.find((s) => s.id === booking.backupStaffId);
  const today = todayDutyDate();
  const progress = dutyProgress(db.attendance, booking.id, today, booking.shift);

  return (
    <div className="dash-stack">
      <PageHeader
        eyebrow="Ops desk · Duty"
        title={titleCase(booking.patientName)}
        subtitle={`${booking.id} · ${booking.shift} · ${formatDate(today)}`}
        action={
          <Link href="/dashboard/admin/ops/duties" className="btn btn-outline btn-sm">
            <ArrowLeft className="h-3.5 w-3.5" /> All duties
          </Link>
        }
      />
      <SectionNav label="Operations" items={opsNav} />
      <OpsHubNav />
      <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
        <DeskKpi label="Status" value={titleCase(booking.status)} hint="Booking stage" />
        <DeskKpi label="Morning" value={progress.morningDone ? "Done" : "Pending"} hint="First mark today" />
        <DeskKpi label="Night" value={progress.eveningDone ? "Done" : "Pending"} hint="Second mark today" />
        <DeskKpi label="Nurse" value={nurse?.name || "Unassigned"} hint={nurse?.role || "Needs assignment"} />
      </div>
      <div className="grid gap-3 lg:grid-cols-[1.1fr_0.9fr]">
        <section className="soft-panel space-y-3 rounded-[var(--radius-2xl)] p-4">
          <h2 className="font-display text-2xl text-heading">Duty record</h2>
          <RecordFacts
            rows={[
              { label: "Patient", value: titleCase(booking.patientName) },
              { label: "Phone", value: formatPhone(booking.phone) },
              { label: "Care", value: `${booking.careType} · ${booking.shift}` },
              { label: "Address", value: `${booking.address}${booking.area ? ` · ${booking.area}` : ""}` },
              {
                label: "Nurse",
                value: nurse ? (
                  <Link href={`/dashboard/admin/staff/${nurse.id}`} className="hover:text-primary">
                    {nurse.name}
                  </Link>
                ) : (
                  "Unassigned"
                ),
              },
              { label: "Backup", value: backup?.name || "Not set" },
            ]}
          />
          <div className="flex flex-wrap gap-2">
            <Link href={`/dashboard/admin/bookings/${booking.id}`} className="btn btn-outline btn-sm">
              Open booking page
            </Link>
            {booking.lat != null && booking.lng != null ? (
              <a
                className="btn btn-outline btn-sm"
                href={`https://www.google.com/maps?q=${booking.lat},${booking.lng}`}
                target="_blank"
                rel="noreferrer"
              >
                <MapPin className="h-3.5 w-3.5" /> Open care pin
              </a>
            ) : null}
            {nurse?.phone ? (
              <a
                className="btn btn-outline btn-sm"
                href={waLink(nurse.phone, waTemplates.bookingAssigned(booking.patientName, booking.shift))}
                target="_blank"
                rel="noreferrer"
              >
                <MessageCircle className="h-3.5 w-3.5" /> WhatsApp nurse
              </a>
            ) : null}
          </div>
        </section>
        <section className="soft-panel space-y-3 rounded-[var(--radius-2xl)] p-4">
          <h2 className="font-display text-2xl text-heading">Backup cover</h2>
          <p className="text-sm text-muted">Set a replacement nurse if the assigned staff cannot reach the home.</p>
          <DutyBackupForm booking={booking} staff={db.staff} />
        </section>
      </div>
    </div>
  );
}
