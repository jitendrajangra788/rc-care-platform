"use client";

import { DeskKpi, SectionNav } from "@/components/dashboard/DeskUi";

const items = [
  { href: "/dashboard/admin/billing", label: "Billing" },
  { href: "/dashboard/admin/payments", label: "Payments" },
  { href: "/dashboard/admin/expenses", label: "Expenses" },
];

export function FinanceNav() {
  return <SectionNav label="Finance" items={items} />;
}

export function FinanceKpi({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint?: string;
}) {
  return <DeskKpi label={label} value={value} hint={hint} />;
}
