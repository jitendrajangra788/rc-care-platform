import { requireOps } from "@/lib/auth";
import { HomeCareRequestsManager } from "@/components/dashboard/HomeCareRequestsManager";
import { PageHeader } from "@/components/ui/PageHeader";
import { readDb } from "@/lib/db";
import { toHomeCareDTO } from "@/lib/enquiries";
import { SectionNav, enquiryNav } from "@/components/dashboard/DeskUi";
export default async function HomeCareRequestsPage() {
  await requireOps();
  const db = await readDb();
  const requests = (db.homeCareRequests || []).map(toHomeCareDTO);
  const staff = db.staff.map((member) => ({
    id: member.id,
    name: member.name,
    role: member.role,
  }));

  return (
    <div className="dash-stack">
      <PageHeader
        eyebrow="CRM & Enquiries"
        title="Home Care Requests"
        subtitle="Open a request for contact, assignment, documents, and conversion to a booking."
      />
      <SectionNav label="Enquiries" items={enquiryNav} />
      <HomeCareRequestsManager requests={requests} staff={staff} />
    </div>
  );
}
