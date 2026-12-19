import { requireOps } from "@/lib/auth";
import { readDb } from "@/lib/db";
import { normalizeRole } from "@/lib/permissions";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { RolesPermissionsMatrix } from "@/components/dashboard/RolesPermissionsMatrix";
import { UsersManager } from "@/components/dashboard/UsersManager";
import { DeskKpi, SectionNav, systemNav } from "@/components/dashboard/DeskUi";

export default async function AdminUsersPage() {
  const me = await requireOps();
  const db = await readDb();
  const users = db.users.map(({ password: _, ...safe }) => {
    void _;
    return { ...safe, role: normalizeRole(safe.role) };
  });
  return (
    <div className="dash-stack !gap-1.5 md:!gap-2">
      <PageHeader
        eyebrow="Access"
        title="Users & roles"
        subtitle="Open an account for role, login status, and linked staff profile."
      />
      <SectionNav label="System" items={systemNav} />
      <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
        <DeskKpi label="Accounts" value={String(users.length)} hint="Open a row for the record" />
        <DeskKpi label="Admins" value={String(users.filter((u) => u.role === "admin" || u.role === "super_admin").length)} hint="Desk operators" />
        <DeskKpi label="Nurses" value={String(users.filter((u) => u.role === "nurse").length)} hint="Duty logins" />
        <DeskKpi label="Family" value={String(users.filter((u) => u.role === "family").length)} hint="Family portal" />
      </div>
      <UsersManager users={users} currentUserId={me.id} />
      <RolesPermissionsMatrix />
    </div>
  );
}
