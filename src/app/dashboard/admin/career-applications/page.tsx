import { requireOps } from "@/lib/auth";
import { CareerApplicationsManager } from "@/components/dashboard/CareerApplicationsManager";
import { PageHeader } from "@/components/ui/PageHeader";
import { readDb } from "@/lib/db";
import { toCareerDTO } from "@/lib/enquiries";
import { SectionNav, enquiryNav } from "@/components/dashboard/DeskUi";

export default async function CareerApplicationsPage() {
  await requireOps();
  const db = await readDb();

  return (
    <div className="dash-stack">
      <PageHeader
        eyebrow="CRM & Enquiries"
        title="Career Applications"
        subtitle="Open an applicant for documents, interview notes, and hiring after verification."
      />
      <SectionNav label="Enquiries" items={enquiryNav} />
      <CareerApplicationsManager applications={(db.careerApplications || []).map(toCareerDTO)} />
    </div>
  );
}
