"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const items = [
  { href: "/dashboard/admin/billing", label: "Billing" },
  { href: "/dashboard/admin/payments", label: "Payments" },
  { href: "/dashboard/admin/expenses", label: "Expenses" },
];

export function FinanceNav() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Finance"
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

export function FinanceKpi({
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
