import { requireOps } from "@/lib/auth";
import { readDb } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { DeskKpi, SectionNav, opsNav } from "@/components/dashboard/DeskUi";
import { EmptyState } from "@/components/ui/EmptyState";
import { OpsHubNav, OpsPagedList } from "@/components/dashboard/ops/OpsDesk";

export default async function OpsDocumentsPage() {
  await requireOps();
  const db = await readDb();
  const docs = [...(db.documents || [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return (
    <div className="dash-stack">
      <PageHeader
        eyebrow="Ops desk · Documents"
        title="Staff documents"
        subtitle="Open a file for staff name, type, and expiry."
      />
      <SectionNav label="Operations" items={opsNav} />
      <OpsHubNav />
      <div className="grid grid-cols-2 gap-2 xl:grid-cols-3">
        <DeskKpi label="Files" value={String(docs.length)} hint="Open a row for the record" />
        <DeskKpi label="With expiry" value={String(docs.filter((d) => d.expiryDate).length)} hint="Needs date watch" />
        <DeskKpi label="Staff" value={String(new Set(docs.map((d) => d.staffId)).size)} hint="People with a file" />
      </div>
      {docs.length === 0 ? (
        <EmptyState title="No documents" description="Staff can upload ID or certificates from Leave & Docs." />
      ) : (
        <OpsPagedList
          noun="documents"
          searchPlaceholder="Search file, staff, or type"
          items={docs.map((d) => {
            const staff = db.staff.find((s) => s.id === d.staffId);
            return {
              href: `/dashboard/admin/ops/documents/${d.id}`,
              title: d.title,
              meta: `${staff?.name || d.staffId} · ${d.kind}${d.expiryDate ? ` · exp ${formatDate(d.expiryDate)}` : ""}`,
            };
          })}
        />
      )}
    </div>
  );
}
