import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireOps } from "@/lib/auth";
import { readDb } from "@/lib/db";
import { formatDateTime, titleCase } from "@/lib/format";
import { waLink, waTemplates } from "@/lib/whatsapp";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { DeskKpi, RecordFacts, SectionNav, opsNav } from "@/components/dashboard/DeskUi";
import { OpsHubNav } from "@/components/dashboard/ops/OpsDesk";
import { SosActions } from "@/components/dashboard/ops/OpsActions";

export default async function OpsSosDetailPage({
  params,
}: {
  params: Promise<{ id: string }> | { id: string };
}) {
  await requireOps();
  const { id } = await Promise.resolve(params);
  const db = await readDb();
  const alert = (db.sosAlerts || []).find((row) => row.id === id);
  if (!alert) notFound();

  return (
    <div className="dash-stack">
      <PageHeader
        eyebrow="Ops desk · Emergency"
        title={titleCase(alert.patientName)}
        subtitle={alert.message}
        action={
          <Link href="/dashboard/admin/ops/sos" className="btn btn-outline btn-sm">
            <ArrowLeft className="h-3.5 w-3.5" /> All emergencies
          </Link>
        }
      />
      <SectionNav label="Operations" items={opsNav} />
      <OpsHubNav />
      <div className="grid grid-cols-2 gap-2 xl:grid-cols-3">
        <DeskKpi label="Status" value={titleCase(alert.status)} hint="Desk stage" />
        <DeskKpi label="Raised by" value={alert.raisedByName} hint={alert.raisedByRole} />
        <DeskKpi label="When" value={formatDateTime(alert.createdAt)} hint="Alert time" />
      </div>
      <section className="soft-panel space-y-3 rounded-[var(--radius-2xl)] p-4">
        <h2 className="font-display text-2xl text-heading">Alert record</h2>
        <RecordFacts
          rows={[
            { label: "Patient", value: titleCase(alert.patientName) },
            { label: "Booking", value: alert.bookingId },
            { label: "Message", value: alert.message },
            { label: "Raised by", value: `${alert.raisedByName} · ${alert.raisedByRole}` },
            { label: "Status", value: titleCase(alert.status) },
          ]}
        />
        <div className="flex flex-wrap gap-2">
          <SosActions id={alert.id} status={alert.status} />
          <Link href={`/dashboard/admin/bookings/${alert.bookingId}`} className="btn btn-outline btn-sm">
            Open booking page
          </Link>
          <a
            href={waLink("7073231360", waTemplates.sos(alert.patientName, alert.message))}
            target="_blank"
            rel="noreferrer"
            className="btn btn-outline btn-sm"
          >
            WhatsApp desk
          </a>
        </div>
      </section>
    </div>
  );
}
