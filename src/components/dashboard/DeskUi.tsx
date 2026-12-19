"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

export function DeskKpi({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <div className="soft-panel rounded-2xl p-3">
      <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-ink-soft">{label}</p>
      <p className="font-display mt-2 text-3xl tracking-[-0.03em]">{value}</p>
      {hint ? <p className="mt-1 text-xs text-ink-soft">{hint}</p> : null}
    </div>
  );
}

export function SectionNav({
  label,
  items,
}: {
  label: string;
  items: { href: string; label: string }[];
}) {
  const pathname = usePathname();
  return (
    <nav
      aria-label={label}
      className="flex flex-wrap gap-1 rounded-[var(--radius-md)] border border-[var(--line)] bg-surface p-1"
    >
      {items.map((item) => {
        const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "rounded-[var(--radius-sm)] px-3 py-1.5 text-xs font-semibold transition",
              active
                ? "bg-primary text-[var(--sidebar-fg)] shadow-sm"
                : "text-muted hover:bg-[var(--surface-muted)] hover:text-heading",
            )}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

export const crmNav = [
  { href: "/dashboard/admin/patients", label: "Patients" },
  { href: "/dashboard/admin/leads", label: "Leads" },
  { href: "/dashboard/admin/bookings", label: "Bookings" },
];

export const enquiryNav = [
  { href: "/dashboard/admin/home-care-requests", label: "Home Care Requests" },
  { href: "/dashboard/admin/career-applications", label: "Career Applications" },
];

export const opsNav = [
  { href: "/dashboard/admin/schedule", label: "Schedule" },
  { href: "/dashboard/admin/locations", label: "Locations" },
  { href: "/dashboard/admin/ops", label: "Ops Hub" },
];

export const opsHubNav = [
  { href: "/dashboard/admin/ops", label: "Overview" },
  { href: "/dashboard/admin/ops/duties", label: "Today's duties" },
  { href: "/dashboard/admin/ops/sos", label: "Emergencies" },
  { href: "/dashboard/admin/ops/leaves", label: "Leave" },
  { href: "/dashboard/admin/ops/documents", label: "Documents" },
  { href: "/dashboard/admin/ops/medicines", label: "Medicines" },
  { href: "/dashboard/admin/ops/money", label: "Money" },
  { href: "/dashboard/admin/ops/clinical", label: "Doctor & calls" },
  { href: "/dashboard/admin/ops/audit", label: "Activity log" },
];

export const clinicalNav = [
  { href: "/dashboard/admin/care-plans", label: "Care Plans" },
  { href: "/dashboard/admin/vitals", label: "Vitals" },
  { href: "/dashboard/admin/medications", label: "Medicine Chart" },
];

export const staffNav = [
  { href: "/dashboard/admin/staff", label: "Staff" },
  { href: "/dashboard/admin/attendance", label: "Attendance" },
  { href: "/dashboard/admin/payroll", label: "Payroll" },
];

export const supportNav = [
  { href: "/dashboard/admin/complaints", label: "Complaints" },
  { href: "/dashboard/admin/notifications", label: "Notifications" },
  { href: "/dashboard/admin/reports", label: "Reports" },
];

export const systemNav = [
  { href: "/dashboard/admin/users", label: "Users" },
  { href: "/dashboard/admin/settings", label: "Settings" },
];

export function RecordFacts({
  rows,
}: {
  rows: { label: string; value: React.ReactNode }[];
}) {
  return (
    <dl className="space-y-2 text-sm">
      {rows.map((row) => (
        <div
          key={row.label}
          className="flex items-start justify-between gap-3 border-b border-[var(--line)] pb-2 last:border-0"
        >
          <dt className="text-muted">{row.label}</dt>
          <dd className="text-right font-medium text-heading">{row.value}</dd>
        </div>
      ))}
    </dl>
  );
}
