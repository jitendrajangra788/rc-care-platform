"use client";

import { createContext, useContext } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { findNavGroup, isNavActive, type NavEntry } from "@/lib/nav";
import { cn } from "@/lib/utils";

const SectionNavContext = createContext<NavEntry[] | null>(null);

/** Supplies the permission-filtered sidebar so page section tabs mirror it. */
export function SectionNavProvider({
  links,
  children,
}: {
  links: NavEntry[];
  children: React.ReactNode;
}) {
  return <SectionNavContext.Provider value={links}>{children}</SectionNavContext.Provider>;
}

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
    <div className="soft-panel rounded-xl p-2.5">
      <p className="truncate text-[10px] font-semibold uppercase tracking-[0.06em] text-ink-soft sm:text-[11px]">{label}</p>
      <p className="font-display mt-0.5 text-lg font-semibold tabular-nums tracking-[-0.02em] text-heading sm:text-xl">{value}</p>
      {hint ? <p className="mt-0.5 text-xs text-ink-soft">{hint}</p> : null}
    </div>
  );
}

export function SectionNav({
  label,
  items,
}: {
  label: string;
  items: { href: string; label: string; match?: string[] }[];
}) {
  const pathname = usePathname();
  const links = useContext(SectionNavContext);
  const group = links ? findNavGroup(links, pathname) : undefined;
  const navItems = group ? group.children : items;
  if (navItems.length < 2) return null;
  return (
    <nav
      aria-label={group?.label ?? label}
      className="section-tabs scrollbar-thin flex gap-1 overflow-x-auto rounded-[var(--radius-md)] border border-[var(--line)] bg-surface p-1"
    >
      {navItems.map((item) => {
        const active = isNavActive(pathname, item.href, item.match);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "shrink-0 whitespace-nowrap rounded-[calc(var(--radius-md)-4px)] px-3 py-1.5 text-xs font-semibold transition",
              active
                ? "bg-primary text-white shadow-sm"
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
          <dt className="shrink-0 text-muted">{row.label}</dt>
          <dd className="min-w-0 break-words text-right font-medium text-heading">{row.value}</dd>
        </div>
      ))}
    </dl>
  );
}
