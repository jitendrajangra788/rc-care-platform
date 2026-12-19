import { readDb } from "@/lib/db";
import { StaffDirectory } from "@/components/dashboard/StaffDirectory";
import { SectionNav, staffNav } from "@/components/dashboard/DeskUi";

export default async function AdminStaffPage({
  searchParams,
}: {
  searchParams?: Promise<{ q?: string }> | { q?: string };
}) {
  const db = await readDb();
  const params = await Promise.resolve(searchParams);
  const staff = db.staff.map((s) => {
    const user = db.users.find((u) => u.id === s.userId);
    return {
      ...s,
      email: s.email || user?.email || "",
      loginEmail: user?.email || s.email || "",
      hasLogin: Boolean(user),
    };
  });

  return (
    <div className="dash-stack">
      <SectionNav label="Staff & HR" items={staffNav} />
      <StaffDirectory
        staff={staff}
        attendance={db.attendance}
        payouts={db.salaryPayouts || []}
        initialQuery={params?.q}
      />
    </div>
  );
}
