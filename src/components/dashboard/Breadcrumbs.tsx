"use client";

import Link from "next/link";
import { ChevronRight, Home } from "lucide-react";
import { usePathname } from "next/navigation";
import { findNavGroup, flattenNav, type NavEntry } from "@/lib/nav";
import { cn } from "@/lib/utils";

/** Path segments that group records but have no index page of their own. */
const noIndexPaths = [
  /\/ops\/clinical\/(calls|notes)$/,
  /\/ops\/advances$/,
  /\/admin\/care-reports$/,
  /\/billing\/invoice$/,
  /\/payroll\/(payout|slip)$/,
  /\/salary\/slip$/,
];

const labelMap: Record<string, string> = {
  dashboard: "Dashboard",
  admin: "Dashboard",
  nurse: "Nurse",
  family: "Family",
  bookings: "Bookings",
  staff: "Staff",
  attendance: "Attendance",
  medications: "Medicine Chart",
  billing: "Billing",
  payments: "Payments",
  expenses: "Expenses",
  invoice: "Invoice",
  payroll: "Payroll",
  ops: "Ops Hub",
  duties: "Today's duties",
  sos: "Emergencies",
  leaves: "Leave",
  documents: "Documents",
  medicines: "Medicines",
  money: "Money",
  clinical: "Doctor & calls",
  calls: "Call logs",
  audit: "Activity log",
  advances: "Advances",
  leads: "Leads",
  notes: "Care Notes",
  profile: "Profile",
  hr: "Leave & Docs",
  live: "Live Care",
  updates: "Updates",
  patients: "Patients",
  locations: "Locations",
  "care-plans": "Care Plans",
  "care-reports": "Care Reports",
  vitals: "Vitals",
  complaints: "Complaints",
  notifications: "Notifications",
  reports: "Reports",
  users: "Users",
  settings: "Settings",
  schedule: "Schedule",
  "home-care-requests": "Home Care Requests",
  "career-applications": "Career Applications",
  payout: "Payout",
};

type Crumb = { href: string; label: string; last: boolean; keepCase: boolean; link: boolean };

export function Breadcrumbs({ links = [] }: { links?: NavEntry[] }) {
  const pathname = usePathname();
  const parts = pathname.split("/").filter(Boolean);
  if (parts.length === 0) return null;

  const navItems = flattenNav(links);
  const group = findNavGroup(links, pathname);

  const all = parts.map((part, i): Crumb => {
    const href = "/" + parts.slice(0, i + 1).join("/");
    const navLabel = navItems.find((n) => n.href === href)?.label;
    const label =
      navLabel ||
      (part === "notes" && parts[i - 1] === "clinical" ? "Doctor notes" : labelMap[part]) ||
      (/^(INV-|pay-|EXP-|exp-|L-|loc-|med-|cp-|vit-|cr-|cmp-|HCR-|BK-|leave-|lv-|ms-|sos-|doc-|adv-|aud-)/i.test(part)
        ? part
        : /^(s-|pat-|u-|bk-)/i.test(part)
          ? "Profile"
          : part.replace(/-/g, " "));
    const keepCase = /^(INV-|pay-|EXP-|exp-|L-|loc-|med-|cp-|vit-|cr-|cmp-|HCR-|BK-|s-|pat-|u-|bk-|leave-|lv-|ms-|sos-|doc-|adv-|aud-)/i.test(part);
    const last = i === parts.length - 1;
    return {
      href,
      label,
      last,
      keepCase: keepCase || Boolean(navLabel),
      link: !last && !noIndexPaths.some((re) => re.test(href)),
    };
  });

  // "/dashboard" only redirects; the Ops overview segment is noise once a desk sits in its own section.
  const crumbs: Crumb[] = all.filter(
    (c) =>
      !(c.href === "/dashboard" && parts.length > 1) &&
      !(c.href === "/dashboard/admin/ops" && !c.last && group && group.id !== "operations"),
  );
  if (group && crumbs.length > 1) {
    crumbs.splice(1, 0, {
      href: `#${group.id}`,
      label: group.label,
      last: false,
      keepCase: true,
      link: false,
    });
  }

  return (
    <nav aria-label="Breadcrumb" className="hidden items-center gap-1 text-xs text-muted sm:flex">
      <Link
        href={crumbs[0]?.href?.startsWith("/dashboard") ? crumbs[0].href : "/dashboard"}
        className="grid h-6 w-6 place-items-center rounded-md hover:bg-paper-2 hover:text-heading"
      >
        <Home className="h-3.5 w-3.5" />
      </Link>
      {crumbs.map((c) => (
        <span key={c.href} className="inline-flex items-center gap-1">
          <ChevronRight className="h-3.5 w-3.5 text-[var(--line-strong)]" />
          {c.last ? (
            <span aria-current="page" className={cn("font-semibold text-heading", !c.keepCase && "capitalize")}>
              {c.label}
            </span>
          ) : !c.link ? (
            <span className={cn(!c.keepCase && "capitalize")}>{c.label}</span>
          ) : (
            <Link
              href={c.href}
              className={cn("transition hover:text-heading", !c.keepCase && "capitalize")}
            >
              {c.label}
            </Link>
          )}
        </span>
      ))}
    </nav>
  );
}
