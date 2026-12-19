import { getSession, requireRole } from "@/lib/auth";
import { readDb } from "@/lib/db";
import { nurseView, staffForUser } from "@/lib/scope";
import { ProfileEditor } from "@/components/dashboard/ProfileEditor";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { NurseMobileDock } from "@/components/dashboard/NurseMobileDock";
import { NotificationsPanel } from "@/components/dashboard/NotificationsPanel";
import { NotificationPrefsPanel } from "@/components/dashboard/NotificationPrefsPanel";
import { EmptyState } from "@/components/ui/EmptyState";

export default async function NurseProfilePage() {
  await requireRole("nurse");
  const user = await getSession();
  if (!user) return null;
  const raw = await readDb();
  const db = nurseView(raw, user);
  const staff = staffForUser(db, user);
  const notifications = (raw.notifications || []).filter((n) => n.userId === user.id);
  const alerts = (
    <div id="notifications" className="grid scroll-mt-24 gap-3 xl:grid-cols-[1.3fr_1fr]">
      <NotificationsPanel notifications={notifications} />
      <NotificationPrefsPanel events={["attendance", "duty", "leave_decision", "general"]} />
    </div>
  );

  if (!staff) {
    return (
      <div className="dash-stack pb-20 md:pb-0">
        <PageHeader
          eyebrow="Nurse ops · Account"
          title="My profile"
          subtitle="Photo, contact details, skills, bio, and password."
        />
        <EmptyState
          title="Staff profile not linked"
          description="Ask admin to create or link your staff record to this login."
        />
        {alerts}
        <NurseMobileDock />
      </div>
    );
  }

  return (
    <div className="dash-stack pb-20 md:pb-0">
      <PageHeader
        eyebrow="Nurse ops · Account"
        title="My profile"
        subtitle="Photo, contact details, skills, bio, and password — keep your desk identity current."
      />
      <ProfileEditor name={user.name} email={user.email} staff={staff} />
      {alerts}
      <NurseMobileDock />
    </div>
  );
}
