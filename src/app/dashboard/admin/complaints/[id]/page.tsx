import { notFound } from "next/navigation";
import { requireOps } from "@/lib/auth";
import { readDb } from "@/lib/db";
import { ComplaintDetail } from "@/components/dashboard/ComplaintDetail";

export default async function AdminComplaintDetailPage({
  params,
}: {
  params: Promise<{ id: string }> | { id: string };
}) {
  await requireOps();
  const { id } = await Promise.resolve(params);
  const db = await readDb();
  const complaint = (db.complaints || []).find((row) => row.id === id);
  if (!complaint) notFound();
  return <ComplaintDetail complaint={complaint} />;
}
