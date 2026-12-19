import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireOps } from "@/lib/auth";
import { readDb } from "@/lib/db";
import { formatCurrency, formatDateTime, titleCase } from "@/lib/format";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { DeskKpi, RecordFacts, SectionNav, opsNav } from "@/components/dashboard/DeskUi";
import { OpsHubNav } from "@/components/dashboard/ops/OpsDesk";
import { AdvanceDeductButton } from "@/components/dashboard/ops/OpsActions";

export default async function OpsAdvanceDetailPage({
  params,
}: {
  params: Promise<{ id: string }> | { id: string };
}) {
  await requireOps();
  const { id } = await Promise.resolve(params);
  const db = await readDb();
  const advance = (db.advances || []).find((row) => row.id === id);
  if (!advance) notFound();
  const staff = db.staff.find((s) => s.id === advance.staffId);

  return (
    <div className="dash-stack">
      <PageHeader
        eyebrow="Ops desk · Advance"
        title={staff?.name || advance.staffId}
        subtitle={formatCurrency(advance.amount)}
        action={
          <Link href="/dashboard/admin/ops/money" className="btn btn-outline btn-sm">
            <ArrowLeft className="h-3.5 w-3.5" /> Money desk
          </Link>
        }
      />
      <SectionNav label="Operations" items={opsNav} />
      <OpsHubNav />
      <div className="grid grid-cols-2 gap-2 xl:grid-cols-3">
        <DeskKpi label="Amount" value={formatCurrency(advance.amount)} hint="Advance paid" />
        <DeskKpi label="Status" value={titleCase(advance.status)} hint="Open or deducted" />
        <DeskKpi label="Staff" value={staff?.name || advance.staffId} hint="Who received it" />
      </div>
      <section className="soft-panel space-y-3 rounded-[var(--radius-2xl)] p-4">
        <h2 className="font-display text-2xl text-heading">Advance record</h2>
        <RecordFacts
          rows={[
            { label: "Reason", value: advance.reason || "—" },
            { label: "Created", value: formatDateTime(advance.createdAt) },
            {
              label: "Staff",
              value: staff ? (
                <Link href={`/dashboard/admin/staff/${staff.id}`} className="hover:text-primary">
                  {staff.name}
                </Link>
              ) : (
                advance.staffId
              ),
            },
          ]}
        />
        <AdvanceDeductButton id={advance.id} status={advance.status} />
      </section>
    </div>
  );
}
