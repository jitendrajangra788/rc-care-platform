import Link from "next/link";
import { requireOps } from "@/lib/auth";
import { readDb } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { DeskKpi, SectionNav, clinicalNav } from "@/components/dashboard/DeskUi";

const typeTone: Record<string, BadgeTone> = {
  injection: "danger",
  tablet: "primary",
  syrup: "success",
  iv: "accent",
  ointment: "warning",
  other: "neutral",
};

export default async function AdminMedicationsPage() {
  await requireOps();
  const db = await readDb();
  const meds = [...(db.medications || [])].sort((a, b) => b.timeGiven.localeCompare(a.timeGiven));
  const injections = meds.filter((m) => m.type === "injection" || m.type === "iv").length;
  const nurseIds = new Set(meds.map((m) => m.staffId || m.nurseId).filter(Boolean));

  return (
    <div className="dash-stack">
      <PageHeader
        eyebrow="Clinical · MAR"
        title="Medicine Chart"
        subtitle="Open a dose for patient, nurse, route, and notes."
      />
      <SectionNav label="Clinical" items={clinicalNav} />
      <div className="grid grid-cols-2 gap-2 xl:grid-cols-3">
        <DeskKpi label="Entries" value={String(meds.length)} hint="Open a row for the dose record" />
        <DeskKpi label="Inject / IV" value={String(injections)} hint="Higher-risk doses" />
        <DeskKpi label="Nurses logging" value={String(nurseIds.size)} hint="Staff who recorded doses" />
      </div>

      <section className="soft-panel space-y-3 rounded-[var(--radius-2xl)] p-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">MAR</p>
          <h2 className="font-display text-2xl text-heading">All chart entries</h2>
        </div>
        {meds.length === 0 ? (
          <EmptyState
            title="No medicine chart entries yet"
            description="Nurses log doses from their duty medicines screen."
          />
        ) : (
          <div className="overflow-hidden rounded-2xl border border-[var(--line)]">
            <div className="hidden grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_8rem_minmax(0,1fr)_9rem_5rem] gap-3 border-b border-[var(--line)] bg-paper-2 px-4 py-2 text-[11px] font-semibold uppercase tracking-wide text-muted xl:grid">
              <span>Drug</span>
              <span>Patient</span>
              <span>Dose</span>
              <span>Nurse</span>
              <span>When</span>
              <span>View</span>
            </div>
            <ul>
              {meds.map((m) => {
                const staff = db.staff.find((s) => s.id === m.staffId);
                const nurseUser = db.users.find((u) => u.id === m.nurseId);
                return (
                  <li key={m.id} className="border-b border-[var(--line)] last:border-0">
                    <Link
                      href={`/dashboard/admin/medications/${m.id}`}
                      className="grid gap-2 px-3 py-3 hover:bg-paper-2 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_8rem_minmax(0,1fr)_9rem_5rem] xl:items-center xl:gap-3 xl:px-4"
                    >
                      <div>
                        <p className="font-semibold text-heading">{m.medicineName}</p>
                        <Badge className="mt-1" tone={typeTone[m.type] || "neutral"}>
                          {m.type}
                        </Badge>
                      </div>
                      <div>
                        <p className="font-medium text-heading">{m.patientName}</p>
                        <p className="text-xs text-muted">{m.bookingId}</p>
                      </div>
                      <p className="text-sm text-heading">
                        {m.dose}
                        {m.route ? ` · ${m.route}` : ""}
                      </p>
                      <p className="text-sm text-muted">{staff?.name || nurseUser?.name || "—"}</p>
                      <p className="text-xs text-muted">{formatDateTime(m.timeGiven)}</p>
                      <span className="text-xs font-semibold text-primary">View</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
}
