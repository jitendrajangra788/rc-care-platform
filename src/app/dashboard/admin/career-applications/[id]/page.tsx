import { notFound } from "next/navigation";
import { requireOps } from "@/lib/auth";
import { readDb } from "@/lib/db";
import { toCareerDTO } from "@/lib/enquiries";
import { can } from "@/lib/permissions";
import { CareerApplicationDetail } from "@/components/dashboard/CareerApplicationDetail";

export default async function CareerApplicationDetailPage({
  params,
}: {
  params: Promise<{ id: string }> | { id: string };
}) {
  const user = await requireOps();
  const { id } = await Promise.resolve(params);
  const db = await readDb();
  const application = (db.careerApplications || []).map(toCareerDTO).find((row) => row.id === id);
  if (!application) notFound();
  return <CareerApplicationDetail application={application} canHire={can(user, "staff.write")} />;
}
