import { getSession, requireOps } from "@/lib/auth";
import { readDb } from "@/lib/db";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { AuditLogPanel } from "@/components/dashboard/AuditLogPanel";
import { NotificationsPanel } from "@/components/dashboard/NotificationsPanel";
import { NotificationPrefsPanel } from "@/components/dashboard/NotificationPrefsPanel";
import { DeskKpi, SectionNav, supportNav } from "@/components/dashboard/DeskUi";

export default async function AdminNotificationsPage() {
  await requireOps();
  const user = await getSession();
  const db = await readDb();
  const notifications = (db.notifications || []).filter((n) => n.userId === user?.id);
  return (
    <div className="dash-stack">
      <PageHeader eyebrow="Support" title="Notifications" subtitle="Desk alerts, with the related record one click away." />
      <SectionNav label="Support" items={supportNav} />
      <div className="grid grid-cols-2 gap-2 xl:grid-cols-3">
        <DeskKpi label="Inbox" value={String(notifications.length)} hint="Alerts for this login" />
        <DeskKpi label="Unread" value={String(notifications.filter((n) => !n.readAt).length)} hint="Still waiting" />
        <DeskKpi label="Read" value={String(notifications.filter((n) => n.readAt).length)} hint="Already opened" />
      </div>
      <div className="grid gap-3 xl:grid-cols-[1.3fr_1fr]">
        <NotificationsPanel notifications={notifications} />
        <NotificationPrefsPanel
          events={["sos", "leave_request", "duty", "attendance", "general"]}
        />
      </div>
      <AuditLogPanel />
    </div>
  );
}
