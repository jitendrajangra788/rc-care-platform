import Link from "next/link";
import { requireOps } from "@/lib/auth";
import { readDb } from "@/lib/db";
import { dutyProgress, todayDutyDate } from "@/lib/duty";
import { formatCurrency, titleCase } from "@/lib/format";
import { refreshAllPerformance } from "@/lib/performance";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { DeskKpi, SectionNav, opsNav } from "@/components/dashboard/DeskUi";
import { OpsHubNav, OpsList, OpsModuleCard, OpsRow } from "@/components/dashboard/ops/OpsDesk";

export default async function AdminOpsPage() {
  await requireOps();
  const db = await readDb();
  refreshAllPerformance(db);
  const today = todayDutyDate();
  const active = db.bookings.filter((b) => b.status === "active" || b.status === "assigned");
  let morning = 0;
  let night = 0;
  for (const b of active) {
    const p = dutyProgress(db.attendance, b.id, today, b.shift);
    if (p.morningDone) morning += 1;
    if (p.eveningDone) night += 1;
  }
  const openSos = (db.sosAlerts || []).filter((s) => s.status === "open").length;
  const pendingLeaves = (db.leaves || []).filter((l) => l.status === "pending").length;
  const dues = (db.invoices || [])
    .filter((i) => i.status !== "paid")
    .reduce((s, i) => s + (i.amount - i.paid), 0);

  return (
    <div className="dash-stack">
      <PageHeader
        eyebrow="Operations"
        title="Ops desk"
        subtitle="Pick a desk, then open a row for the full record. Today's duties, emergencies, leave, and money stay on separate pages."
      />
      <SectionNav label="Operations" items={opsNav} />
      <OpsHubNav />
      <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
        <DeskKpi label="Today's duties" value={String(active.length)} hint={`${morning} morning · ${night} night done`} />
        <DeskKpi label="Emergencies" value={String(openSos)} hint="Open SOS alerts" />
        <DeskKpi label="Leave pending" value={String(pendingLeaves)} hint="Waiting for desk decision" />
        <DeskKpi label="Family dues" value={formatCurrency(dues)} hint="Unpaid invoice balance" />
      </div>

      <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-4">
        <OpsModuleCard href="/dashboard/admin/ops/duties" title="Today's duties" value={String(active.length)} hint="Who is on duty, morning and night marks" />
        <OpsModuleCard href="/dashboard/admin/ops/sos" title="Emergencies" value={String(openSos)} hint="SOS alerts from family or staff" tone={openSos ? "warn" : "default"} />
        <OpsModuleCard href="/dashboard/admin/ops/leaves" title="Leave requests" value={String((db.leaves || []).length)} hint="Approve or reject staff leave" />
        <OpsModuleCard href="/dashboard/admin/ops/documents" title="Staff documents" value={String((db.documents || []).length)} hint="ID, certificates, and expiry" />
        <OpsModuleCard href="/dashboard/admin/ops/medicines" title="Medicine reminders" value={String((db.medSchedules || []).length)} hint="Daily medicine times for a patient" />
        <OpsModuleCard href="/dashboard/admin/ops/money" title="Money" value={formatCurrency(dues)} hint="Family dues, margin, and advances" />
        <OpsModuleCard
          href="/dashboard/admin/ops/clinical"
          title="Doctor & calls"
          value={String((db.doctorNotes || []).length + (db.callLogs || []).length)}
          hint="Visit notes and care call log"
        />
        <OpsModuleCard href="/dashboard/admin/ops/audit" title="Activity log" value={String((db.auditLogs || []).length)} hint="Who changed what on the desk" />
      </div>

      <section className="soft-panel rounded-[var(--radius-2xl)] p-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-2xl text-heading">On duty today</h2>
            <p className="text-sm text-muted">Open a duty for nurse, backup, and morning / night marks.</p>
          </div>
          <Link href="/dashboard/admin/ops/duties" className="text-xs font-semibold text-primary">
            All duties
          </Link>
        </div>
        {active.length === 0 ? (
          <p className="mt-3 text-sm text-muted">No assigned duties right now.</p>
        ) : (
          <div className="mt-3">
            <OpsList>
              {active.map((b) => {
                const nurse = db.staff.find((s) => s.id === b.assignedStaffId);
                const p = dutyProgress(db.attendance, b.id, today, b.shift);
                return (
                  <OpsRow
                    key={b.id}
                    href={`/dashboard/admin/ops/duties/${b.id}`}
                    title={titleCase(b.patientName)}
                    meta={`${b.id} · ${b.shift} · ${nurse?.name || "Unassigned"}`}
                    side={
                      <span className="text-xs text-muted">
                        Morning {p.morningDone ? "done" : "pending"} · Night {p.eveningDone ? "done" : "pending"}
                      </span>
                    }
                  />
                );
              })}
            </OpsList>
          </div>
        )}
      </section>
    </div>
  );
}
