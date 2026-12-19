import { notFound } from "next/navigation";
import { requireOps } from "@/lib/auth";
import { readDb } from "@/lib/db";
import { LeadDetail } from "@/components/dashboard/LeadDetail";

export default async function AdminLeadDetailPage({
  params,
}: {
  params: Promise<{ id: string }> | { id: string };
}) {
  await requireOps();
  const { id } = await Promise.resolve(params);
  const db = await readDb();
  const lead = db.leads.find((row) => row.id === id);
  if (!lead) notFound();
  const phoneKey = lead.phone.replace(/\s/g, "");
  const patient =
    (db.patients || []).find((p) => p.phone.replace(/\s/g, "") === phoneKey) ||
    (db.patients || []).find((p) => p.name.toLowerCase() === lead.name.toLowerCase());

  return <LeadDetail lead={lead} activities={db.activities || []} patientId={patient?.id} />;
}
