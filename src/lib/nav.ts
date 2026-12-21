import { can, isStaffOpsRole, normalizeRole, type Permission } from "@/lib/permissions";
import type { Role, SessionUser } from "@/lib/types";

export type NavIcon =
  | "overview"
  | "bookings"
  | "staff"
  | "billing"
  | "leads"
  | "duties"
  | "notes"
  | "profile"
  | "updates"
  | "request"
  | "attendance"
  | "medications"
  | "payroll"
  | "ops"
  | "hr"
  | "live"
  | "locations"
  | "salary"
  | "schedule"
  | "patients"
  | "care"
  | "vitals"
  | "complaints"
  | "expenses"
  | "reports"
  | "notifications"
  | "settings"
  | "users"
  | "clinical"
  | "finance"
  | "operations"
  | "system"
  | "enquiries"
  | "clients"
  | "management"
  | "support"
  | "documents"
  | "sos"
  | "money"
  | "audit"
  | "jobs";

export type NavItem = {
  href: string;
  label: string;
  icon: NavIcon;
  permission?: Permission | Permission[];
  /** Extra path prefixes that belong to this item (detail pages living elsewhere). */
  match?: string[];
};

export type NavGroup = {
  id: string;
  label: string;
  icon: NavIcon;
  children: NavItem[];
};

export type NavEntry = NavItem | NavGroup;

export function isNavGroup(entry: NavEntry): entry is NavGroup {
  return "children" in entry;
}

const adminNav: NavEntry[] = [
  { href: "/dashboard/admin", label: "Dashboard", icon: "overview" },
  {
    id: "enquiries",
    label: "Enquiries & Bookings",
    icon: "enquiries",
    children: [
      {
        href: "/dashboard/admin/home-care-requests",
        label: "Home Care Requests",
        icon: "request",
        permission: "enquiries.read",
      },
      { href: "/dashboard/admin/leads", label: "Callback Leads", icon: "leads", permission: "leads.read" },
      { href: "/dashboard/admin/bookings", label: "Bookings", icon: "bookings", permission: "bookings.read" },
    ],
  },
  {
    id: "clients",
    label: "Clients & Families",
    icon: "clients",
    children: [
      { href: "/dashboard/admin/patients", label: "Patients & Families", icon: "patients", permission: "patients.read" },
    ],
  },
  {
    id: "operations",
    label: "Care Operations",
    icon: "operations",
    children: [
      { href: "/dashboard/admin/ops", label: "Ops Overview", icon: "ops", permission: "ops.read" },
      { href: "/dashboard/admin/schedule", label: "Schedule", icon: "schedule", permission: "schedule.read" },
      { href: "/dashboard/admin/ops/duties", label: "Today's Duties", icon: "duties", permission: "ops.read" },
      { href: "/dashboard/admin/ops/sos", label: "Emergencies (SOS)", icon: "sos", permission: "ops.read" },
      { href: "/dashboard/admin/locations", label: "Care Locations", icon: "locations", permission: "locations.write" },
    ],
  },
  {
    id: "care",
    label: "Care Management",
    icon: "management",
    children: [
      {
        href: "/dashboard/admin/care-plans",
        label: "Care Plans",
        icon: "care",
        permission: "clinical.read",
        match: ["/dashboard/admin/care-reports"],
      },
      { href: "/dashboard/admin/vitals", label: "Vitals", icon: "vitals", permission: "clinical.read" },
      { href: "/dashboard/admin/medications", label: "Medicine Chart", icon: "medications", permission: "clinical.read" },
      { href: "/dashboard/admin/ops/medicines", label: "Medicine Reminders", icon: "medications", permission: "ops.read" },
      { href: "/dashboard/admin/ops/clinical", label: "Doctor & Calls", icon: "clinical", permission: "ops.read" },
    ],
  },
  {
    id: "staff",
    label: "Staff & HR",
    icon: "staff",
    children: [
      { href: "/dashboard/admin/staff", label: "Staff", icon: "staff", permission: "staff.read" },
      { href: "/dashboard/admin/attendance", label: "Attendance", icon: "attendance", permission: "attendance.read" },
      { href: "/dashboard/admin/ops/leaves", label: "Leave Requests", icon: "hr", permission: "ops.read" },
      { href: "/dashboard/admin/ops/documents", label: "Staff Documents", icon: "documents", permission: "ops.read" },
      {
        href: "/dashboard/admin/career-applications",
        label: "Job Applications",
        icon: "jobs",
        permission: "enquiries.read",
      },
    ],
  },
  {
    id: "finance",
    label: "Finance & Payroll",
    icon: "finance",
    children: [
      { href: "/dashboard/admin/billing", label: "Billing", icon: "billing", permission: "billing.read" },
      { href: "/dashboard/admin/payments", label: "Payments", icon: "billing", permission: "payments.read" },
      { href: "/dashboard/admin/expenses", label: "Expenses", icon: "expenses", permission: "expenses.read" },
      { href: "/dashboard/admin/payroll", label: "Payroll", icon: "payroll", permission: "payroll.read" },
      {
        href: "/dashboard/admin/ops/money",
        label: "Dues & Advances",
        icon: "money",
        permission: "ops.read",
        match: ["/dashboard/admin/ops/advances"],
      },
    ],
  },
  {
    id: "support",
    label: "Support & Complaints",
    icon: "support",
    children: [
      { href: "/dashboard/admin/complaints", label: "Complaints", icon: "complaints", permission: "complaints.read" },
      { href: "/dashboard/admin/notifications", label: "Notifications", icon: "notifications", permission: "notifications.read" },
    ],
  },
  {
    id: "system",
    label: "System Settings",
    icon: "system",
    children: [
      { href: "/dashboard/admin/users", label: "Users & Roles", icon: "users", permission: "users.manage" },
      { href: "/dashboard/admin/settings", label: "Settings", icon: "settings", permission: "settings.read" },
      { href: "/dashboard/admin/reports", label: "Reports", icon: "reports", permission: "reports.read" },
      { href: "/dashboard/admin/ops/audit", label: "Activity Log", icon: "audit", permission: "ops.read" },
    ],
  },
];

const nurseNav: NavEntry[] = [
  { href: "/dashboard/nurse", label: "Overview", icon: "overview" },
  { href: "/dashboard/nurse/duties", label: "My Duties", icon: "duties" },
  {
    id: "nurse-duty",
    label: "Duty desk",
    icon: "schedule",
    children: [
      { href: "/dashboard/nurse/schedule", label: "My Schedule", icon: "schedule" },
      { href: "/dashboard/nurse/attendance", label: "Attendance", icon: "attendance" },
      { href: "/dashboard/nurse/attendance/history", label: "History", icon: "attendance" },
      { href: "/dashboard/nurse/patients", label: "My Patients", icon: "patients" },
    ],
  },
  {
    id: "nurse-clinical",
    label: "Clinical",
    icon: "clinical",
    children: [
      { href: "/dashboard/nurse/care-plans", label: "Care Plans", icon: "care" },
      { href: "/dashboard/nurse/reports", label: "Care Reports", icon: "notes" },
      { href: "/dashboard/nurse/vitals", label: "Vitals", icon: "vitals" },
      { href: "/dashboard/nurse/medications", label: "Medicine", icon: "medications" },
      { href: "/dashboard/nurse/notes", label: "Care Notes", icon: "notes" },
    ],
  },
  {
    id: "nurse-account",
    label: "My account",
    icon: "profile",
    children: [
      { href: "/dashboard/nurse/salary", label: "My Salary", icon: "salary" },
      { href: "/dashboard/nurse/hr", label: "Leave & Docs", icon: "hr" },
      { href: "/dashboard/nurse/profile", label: "Profile", icon: "profile" },
    ],
  },
];

const familyNav: NavEntry[] = [
  { href: "/dashboard/family", label: "Overview", icon: "overview" },
  {
    id: "family-care",
    label: "Care",
    icon: "live",
    children: [
      { href: "/dashboard/family/live", label: "Live care", icon: "live" },
      { href: "/dashboard/family/updates", label: "Updates", icon: "updates" },
      { href: "/dashboard/family/medications", label: "Medicine chart", icon: "medications" },
    ],
  },
  {
    id: "family-account",
    label: "Account",
    icon: "billing",
    children: [
      { href: "/dashboard/family/billing", label: "Billing", icon: "billing" },
      { href: "/dashboard/family/complaints", label: "Complaints", icon: "complaints" },
      { href: "/book", label: "Request Care", icon: "request" },
    ],
  },
];

export const navByRole: Record<Role, NavEntry[]> = {
  super_admin: adminNav,
  admin: adminNav,
  care_coordinator: adminNav,
  nurse: nurseNav,
  family: familyNav,
  // Legacy — normalizeRole maps patient → family
  patient: familyNav,
};

function itemAllowed(user: SessionUser, item: NavItem) {
  if (!item.permission) return true;
  const perms = Array.isArray(item.permission) ? item.permission : [item.permission];
  return perms.some((p) => can(user, p));
}

export function navForUser(user: SessionUser): NavEntry[] {
  const role = normalizeRole(user.role);
  const items = navByRole[role] || familyNav;
  if (!isStaffOpsRole(role)) return items;

  return items
    .map((entry) => {
      if (!isNavGroup(entry)) {
        return itemAllowed(user, entry) ? entry : null;
      }
      const children = entry.children.filter((c) => itemAllowed(user, c));
      if (!children.length) return null;
      return { ...entry, children };
    })
    .filter(Boolean) as NavEntry[];
}

/** Flat links for search / command palette */
export function flattenNav(entries: NavEntry[]): NavItem[] {
  const out: NavItem[] = [];
  for (const entry of entries) {
    if (isNavGroup(entry)) out.push(...entry.children);
    else out.push(entry);
  }
  return out;
}

const MOBILE_TAB_HREFS: Record<"staff" | "nurse" | "family", string[]> = {
  staff: [
    "/dashboard/admin",
    "/dashboard/admin/bookings",
    "/dashboard/admin/schedule",
    "/dashboard/admin/attendance",
    "/dashboard/admin/patients",
    "/dashboard/admin/billing",
  ],
  nurse: [
    "/dashboard/nurse",
    "/dashboard/nurse/duties",
    "/dashboard/nurse/attendance",
    "/dashboard/nurse/patients",
  ],
  family: [
    "/dashboard/family",
    "/dashboard/family/live",
    "/dashboard/family/updates",
    "/dashboard/family/billing",
  ],
};

const MOBILE_TAB_LABELS: Record<string, string> = {
  "/dashboard/admin": "Home",
  "/dashboard/nurse": "Home",
  "/dashboard/family": "Home",
  "/dashboard/nurse/duties": "Duties",
  "/dashboard/nurse/attendance": "Present",
  "/dashboard/nurse/patients": "Patients",
  "/dashboard/family/live": "Live",
  "/dashboard/admin/patients": "Patients",
};

/** Up to 4 primary destinations for the mobile bottom tab bar (rest live under "More"). */
export function mobileTabsFor(user: SessionUser): NavItem[] {
  const role = normalizeRole(user.role);
  const key = isStaffOpsRole(role) ? "staff" : role === "nurse" ? "nurse" : "family";
  const allowed = flattenNav(navForUser(user));
  return MOBILE_TAB_HREFS[key]
    .map((href) => allowed.find((item) => item.href === href))
    .filter((item): item is NavItem => Boolean(item))
    .slice(0, 4)
    .map((item) => ({ ...item, label: MOBILE_TAB_LABELS[item.href] || item.label }));
}

function underPath(pathname: string, base: string) {
  return pathname === base || pathname.startsWith(`${base}/`);
}

export function isNavActive(pathname: string, href: string, match?: string[]) {
  if (pathname === href) return true;
  if (href === "/book") return false;
  if (match?.some((m) => underPath(pathname, m))) return true;
  const bases = [
    "/dashboard/admin",
    "/dashboard/admin/ops",
    "/dashboard/nurse",
    "/dashboard/family",
    "/dashboard/patient",
  ];
  if (bases.includes(href)) return false;
  return pathname.startsWith(href);
}

export function groupHasActive(pathname: string, group: NavGroup) {
  return group.children.some((c) => isNavActive(pathname, c.href, c.match));
}

/** Sidebar group that owns the current page, if any. */
export function findNavGroup(entries: NavEntry[], pathname: string): NavGroup | undefined {
  return entries.find(
    (entry): entry is NavGroup => isNavGroup(entry) && groupHasActive(pathname, entry),
  );
}
