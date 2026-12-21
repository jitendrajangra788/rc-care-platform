import Link from "next/link";
import { HeartPulse, MapPinned } from "lucide-react";
import { getSession, requireRole } from "@/lib/auth";
import { readDb } from "@/lib/db";
import { nursePatients } from "@/lib/nurse-desk";
import { nurseView } from "@/lib/scope";
import { formatDate } from "@/lib/format";
import { NursePatientsList } from "@/components/dashboard/NursePatientsList";
import { RefreshButton } from "@/components/dashboard/RefreshButton";
import { Badge } from "@/components/ui/Badge";

export default async function NursePatientsPage({
  searchParams,
}: {
  searchParams?: Promise<{ focus?: string }> | { focus?: string };
}) {
  await requireRole("nurse");
  const user = await getSession();
  if (!user) return null;
  const db = nurseView(await readDb(), user);
  const rows = nursePatients(db, user);
  const sp = await Promise.resolve(searchParams || {});
  const focusRaw = typeof sp.focus === "string" ? sp.focus : "all";
  const initialFocus =
    focusRaw === "today" ||
    focusRaw === "report" ||
    focusRaw === "doctor" ||
    focusRaw === "attendance" ||
    focusRaw === "urgent" ||
    focusRaw === "upcoming"
      ? focusRaw
      : "all";

  const today = rows[0]?.today || new Date().toISOString().slice(0, 10);
  const dayName = new Date(`${today}T12:00:00`).toLocaleDateString("en-IN", {
    weekday: "long",
  });
  const urgentCount = rows.filter((r) => r.urgent).length;

  return (
    <div className="dash-stack max-w-[1480px]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge tone="neutral" className="normal-case tracking-normal">
            {dayName} · {formatDate(today)}
          </Badge>
          {urgentCount > 0 ? (
            <Badge tone="danger" className="normal-case tracking-normal">
              {urgentCount} urgent
            </Badge>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Link href="/dashboard/nurse/attendance" className="btn btn-outline btn-sm">
            <MapPinned className="h-3.5 w-3.5" /> Attendance
          </Link>
          <Link href="/dashboard/nurse/vitals" className="btn btn-outline btn-sm">
            <HeartPulse className="h-3.5 w-3.5" /> Vitals
          </Link>
          <RefreshButton label="Refresh" />
        </div>
      </div>

      <NursePatientsList key={initialFocus} rows={rows} initialFocus={initialFocus} />
    </div>
  );
}
