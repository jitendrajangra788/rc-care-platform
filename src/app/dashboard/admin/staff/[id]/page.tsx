import { notFound } from "next/navigation";
import { readDb } from "@/lib/db";
import { StaffProfile } from "@/components/dashboard/StaffProfile";

export default async function AdminStaffDetailPage({
  params,
}: {
  params: Promise<{ id: string }> | { id: string };
}) {
  const { id } = await Promise.resolve(params);
  const db = await readDb();
  const raw = db.staff.find((s) => s.id === id);
  if (!raw) notFound();
  const user = db.users.find((u) => u.id === raw.userId);
  const staff = {
    ...raw,
    email: raw.email || user?.email || "",
    loginEmail: user?.email || raw.email || "",
    hasLogin: Boolean(user),
  };

  return (
    <StaffProfile
      staff={staff}
      attendance={db.attendance}
      payouts={db.salaryPayouts || []}
      bookings={db.bookings}
    />
  );
}
