import { requireOps } from "@/lib/auth";
import { readDb } from "@/lib/db";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { DeskKpi, SectionNav, opsNav } from "@/components/dashboard/DeskUi";
import { EmptyState } from "@/components/ui/EmptyState";
import { OpsHubNav, OpsPagedList } from "@/components/dashboard/ops/OpsDesk";
import { MedicineForm } from "@/components/dashboard/ops/OpsActions";

export default async function OpsMedicinesPage() {
  await requireOps();
  const db = await readDb();
  const rows = [...(db.medSchedules || [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return (
    <div className="dash-stack">
      <PageHeader
        eyebrow="Ops desk · Medicines"
        title="Medicine reminders"
        subtitle="Open a reminder for patient, dose, and times."
      />
      <SectionNav label="Operations" items={opsNav} />
      <OpsHubNav />
      <div className="grid grid-cols-2 gap-2 xl:grid-cols-3">
        <DeskKpi label="Reminders" value={String(rows.length)} hint="Open a row for the record" />
        <DeskKpi label="Active" value={String(rows.filter((m) => m.active).length)} hint="Still in use" />
        <DeskKpi label="Patients" value={String(new Set(rows.map((m) => m.patientName)).size)} hint="On a schedule" />
      </div>
      <MedicineForm bookings={db.bookings} />
      {rows.length === 0 ? (
        <EmptyState title="No medicine reminders" description="Add a schedule for a booked patient." />
      ) : (
        <OpsPagedList
          noun="reminders"
          searchPlaceholder="Search medicine, patient, or time"
          items={rows.map((m) => ({
            href: `/dashboard/admin/ops/medicines/${m.id}`,
            title: m.medicineName,
            meta: `${m.patientName} · ${m.dose} · ${m.times.join(" · ")}`,
            side: m.active ? "active" : "paused",
          }))}
        />
      )}
    </div>
  );
}
