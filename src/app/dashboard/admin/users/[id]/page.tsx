import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireOps } from "@/lib/auth";
import { readDb } from "@/lib/db";
import { normalizeRole } from "@/lib/permissions";
import { titleCase } from "@/lib/format";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { DeskKpi, RecordFacts, SectionNav, systemNav } from "@/components/dashboard/DeskUi";

export default async function AdminUserDetailPage({
  params,
}: {
  params: Promise<{ id: string }> | { id: string };
}) {
  await requireOps();
  const { id } = await Promise.resolve(params);
  const db = await readDb();
  const user = db.users.find((row) => row.id === id);
  if (!user) notFound();
  const role = normalizeRole(user.role);
  const staff = db.staff.find((s) => s.userId === user.id);
  const realEmail = user.email.endsWith("@phone.roshancare.in") ? null : user.email;

  return (
    <div className="dash-stack">
      <PageHeader
        eyebrow="System · User"
        title={titleCase(user.name)}
        subtitle={user.phone || realEmail || ""}
        action={
          <Link href="/dashboard/admin/users" className="btn btn-outline btn-sm">
            <ArrowLeft className="h-3.5 w-3.5" /> All users
          </Link>
        }
      />
      <SectionNav label="System" items={systemNav} />
      <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
        <DeskKpi label="Role" value={role.replace(/_/g, " ")} hint="Access level" />
        <DeskKpi label="Status" value={user.active === false ? "Disabled" : "Active"} hint="Login allowed" />
        <DeskKpi label="Phone" value={user.phone || "—"} hint="Contact" />
        <DeskKpi label="User ID" value={user.id} hint="Password stays hashed" />
      </div>
      <section className="soft-panel space-y-3 rounded-[var(--radius-2xl)] p-4">
        <h2 className="font-display text-2xl text-heading">Account record</h2>
        <RecordFacts
          rows={[
            { label: "Name", value: titleCase(user.name) },
            { label: "Email", value: realEmail || "Not set · login with mobile" },
            { label: "Role", value: role.replace(/_/g, " ") },
            { label: "Phone", value: user.phone || "—" },
            { label: "Login", value: user.active === false ? "Disabled" : "Active" },
          ]}
        />
        <div className="flex flex-wrap gap-2">
          <Link href="/dashboard/admin/users" className="btn btn-outline btn-sm">
            Edit from directory
          </Link>
          {staff ? (
            <Link href={`/dashboard/admin/staff/${staff.id}`} className="btn btn-primary btn-sm">
              Open staff profile
            </Link>
          ) : null}
        </div>
      </section>
    </div>
  );
}
