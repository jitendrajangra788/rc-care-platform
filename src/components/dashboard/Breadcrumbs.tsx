"use client";

import Link from "next/link";
import { ChevronRight, Home } from "lucide-react";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const labelMap: Record<string, string> = {
  dashboard: "Dashboard",
  admin: "Admin",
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

export function Breadcrumbs() {
  const pathname = usePathname();
  const parts = pathname.split("/").filter(Boolean);
  if (parts.length === 0) return null;

  const crumbs = parts.map((part, i) => {
    const href = "/" + parts.slice(0, i + 1).join("/");
    const label =
      (part === "notes" && parts[i - 1] === "clinical" ? "Doctor notes" : labelMap[part]) ||
      (/^(INV-|pay-|EXP-|exp-|L-|loc-|med-|cp-|vit-|cr-|cmp-|HCR-|BK-|leave-|lv-|ms-|sos-|doc-|adv-|aud-)/i.test(part)
        ? part
        : /^(s-|pat-|u-|bk-)/i.test(part)
          ? "Profile"
          : part.replace(/-/g, " "));
    const keepCase = /^(INV-|pay-|EXP-|exp-|L-|loc-|med-|cp-|vit-|cr-|cmp-|HCR-|BK-|s-|pat-|u-|bk-|leave-|lv-|ms-|sos-|doc-|adv-|aud-)/i.test(part);
    return { href, label, last: i === parts.length - 1, keepCase };
  });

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
            <span className={cn("font-semibold text-heading", !c.keepCase && "capitalize")}>{c.label}</span>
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
