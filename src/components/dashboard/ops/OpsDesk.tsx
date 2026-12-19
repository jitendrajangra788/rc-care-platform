"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { opsHubNav } from "@/components/dashboard/DeskUi";
import { Pagination } from "@/components/ui/Pagination";
import { usePagedList } from "@/hooks/usePagedList";

export function OpsHubNav() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Ops desk"
      className="flex flex-wrap gap-1 rounded-[var(--radius-md)] border border-[var(--line)] bg-surface p-1"
    >
      {opsHubNav.map((item) => {
        const active =
          item.href === "/dashboard/admin/ops"
            ? pathname === item.href
            : pathname === item.href || pathname.startsWith(`${item.href}/`);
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

export function OpsModuleCard({
  href,
  title,
  hint,
  value,
  tone = "default",
}: {
  href: string;
  title: string;
  hint: string;
  value: string;
  tone?: "default" | "warn";
}) {
  return (
    <Link
      href={href}
      className="soft-panel block rounded-[var(--radius-2xl)] p-4 transition hover:border-primary/30"
    >
      <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-ink-soft">{title}</p>
      <p className={cn("font-display mt-2 text-3xl tracking-[-0.03em]", tone === "warn" && "text-danger")}>
        {value}
      </p>
      <p className="mt-1 text-sm text-muted">{hint}</p>
      <p className="mt-3 text-xs font-semibold text-primary">Open desk</p>
    </Link>
  );
}

export function OpsList({ children }: { children: React.ReactNode }) {
  return (
    <ul className="divide-y divide-[var(--line)] overflow-hidden rounded-2xl border border-[var(--line)] bg-white">
      {children}
    </ul>
  );
}

export function OpsRow({
  href,
  title,
  meta,
  side,
}: {
  href: string;
  title: string;
  meta: string;
  side?: React.ReactNode;
}) {
  return (
    <li>
      <Link href={href} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-paper-2">
        <div className="min-w-0">
          <p className="truncate font-semibold text-heading">{title}</p>
          <p className="truncate text-xs text-muted">{meta}</p>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          {side}
          <span className="text-xs font-semibold text-primary">Open</span>
        </div>
      </Link>
    </li>
  );
}

export type OpsListItem = {
  href: string;
  title: string;
  meta: string;
  side?: string;
};

export function OpsPagedList({
  items,
  noun = "records",
  searchPlaceholder = "Search this list",
  pageSize = 10,
}: {
  items: OpsListItem[];
  noun?: string;
  searchPlaceholder?: string;
  pageSize?: number;
}) {
  const [query, setQuery] = useState("");
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter((item) => `${item.title} ${item.meta} ${item.side || ""}`.toLowerCase().includes(q));
  }, [items, query]);
  const paged = usePagedList(filtered, pageSize);

  return (
    <div className="space-y-3">
      <input
        className="field"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          paged.resetPage();
        }}
        placeholder={searchPlaceholder}
        aria-label={searchPlaceholder}
      />
      {paged.rows.length === 0 ? (
        <p className="rounded-2xl border border-[var(--line)] bg-white px-4 py-6 text-sm text-muted">
          No matching {noun}.
        </p>
      ) : (
        <OpsList>
          {paged.rows.map((item) => (
            <OpsRow
              key={item.href}
              href={item.href}
              title={item.title}
              meta={item.meta}
              side={item.side ? <span className="text-xs font-semibold text-muted">{item.side}</span> : undefined}
            />
          ))}
        </OpsList>
      )}
      <Pagination
        page={paged.page}
        pageCount={paged.pageCount}
        total={items.length}
        filteredCount={filtered.length}
        pageSize={paged.pageSize}
        onPageChange={paged.setPage}
        onPageSizeChange={paged.setPageSize}
        pageSizeOptions={[10, 20, 50]}
        noun={noun}
      />
    </div>
  );
}
