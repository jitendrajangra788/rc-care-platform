import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireOps } from "@/lib/auth";
import { readDb } from "@/lib/db";
import { formatDateTime, titleCase } from "@/lib/format";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { DeskKpi, RecordFacts, SectionNav, opsNav } from "@/components/dashboard/DeskUi";
import { OpsHubNav } from "@/components/dashboard/ops/OpsDesk";

export default async function OpsCallLogPage({
  params,
}: {
  params: Promise<{ id: string }> | { id: string };
}) {
  await requireOps();
  const { id } = await Promise.resolve(params);
  const db = await readDb();
  const call = (db.callLogs || []).find((row) => row.id === id);
  if (!call) notFound();

  return (
    <div className="dash-stack">
      <PageHeader
        eyebrow="Ops desk · Call"
        title={call.patientName}
        subtitle={call.summary}
        action={
          <Link href="/dashboard/admin/ops/clinical" className="btn btn-outline btn-sm">
            <ArrowLeft className="h-3.5 w-3.5" /> Doctor & calls
          </Link>
        }
      />
      <SectionNav label="Operations" items={opsNav} />
      <OpsHubNav />
      <div className="grid grid-cols-2 gap-2 xl:grid-cols-3">
        <DeskKpi label="Direction" value={titleCase(call.direction)} hint="Inbound or outbound" />
        <DeskKpi label="Logged by" value={call.createdByName} hint="Desk user" />
        <DeskKpi label="When" value={formatDateTime(call.createdAt)} hint="Call time" />
      </div>
      <section className="soft-panel space-y-3 rounded-[var(--radius-2xl)] p-4">
        <h2 className="font-display text-2xl text-heading">Call record</h2>
        <RecordFacts
          rows={[
            { label: "Patient", value: call.patientName },
            { label: "Summary", value: call.summary },
            { label: "Booking", value: call.bookingId },
          ]}
        />
        <Link href={`/dashboard/admin/bookings/${call.bookingId}`} className="btn btn-outline btn-sm">
          Open booking page
        </Link>
      </section>
    </div>
  );
}
