import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireOps } from "@/lib/auth";
import { readDb } from "@/lib/db";
import { formatDate, formatDateTime, titleCase } from "@/lib/format";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { DeskKpi, RecordFacts, SectionNav, opsNav } from "@/components/dashboard/DeskUi";
import { OpsHubNav } from "@/components/dashboard/ops/OpsDesk";

export default async function OpsDocumentDetailPage({
  params,
}: {
  params: Promise<{ id: string }> | { id: string };
}) {
  await requireOps();
  const { id } = await Promise.resolve(params);
  const db = await readDb();
  const doc = (db.documents || []).find((row) => row.id === id);
  if (!doc) notFound();
  const staff = db.staff.find((s) => s.id === doc.staffId);

  return (
    <div className="dash-stack">
      <PageHeader
        eyebrow="Ops desk · Document"
        title={doc.title}
        subtitle={staff?.name || doc.staffId}
        action={
          <Link href="/dashboard/admin/ops/documents" className="btn btn-outline btn-sm">
            <ArrowLeft className="h-3.5 w-3.5" /> All documents
          </Link>
        }
      />
      <SectionNav label="Operations" items={opsNav} />
      <OpsHubNav />
      <div className="grid grid-cols-2 gap-2 xl:grid-cols-3">
        <DeskKpi label="Type" value={titleCase(doc.kind)} hint="File kind" />
        <DeskKpi label="Staff" value={staff?.name || doc.staffId} hint="Owner" />
        <DeskKpi label="Expiry" value={doc.expiryDate ? formatDate(doc.expiryDate) : "None"} hint="Watch date" />
      </div>
      <section className="soft-panel space-y-3 rounded-[var(--radius-2xl)] p-4">
        <h2 className="font-display text-2xl text-heading">Document record</h2>
        <RecordFacts
          rows={[
            { label: "Title", value: doc.title },
            {
              label: "Staff",
              value: staff ? (
                <Link href={`/dashboard/admin/staff/${staff.id}`} className="hover:text-primary">
                  {staff.name}
                </Link>
              ) : (
                doc.staffId
              ),
            },
            { label: "Uploaded", value: formatDateTime(doc.createdAt) },
          ]}
        />
        <a href={doc.fileUrl} target="_blank" rel="noreferrer" className="btn btn-outline btn-sm">
          Open file
        </a>
      </section>
    </div>
  );
}
