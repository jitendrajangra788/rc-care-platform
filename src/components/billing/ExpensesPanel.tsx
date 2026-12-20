"use client";

import { FormEvent, useMemo, useState } from "react";
import Link from "next/link";
import { Plus, Receipt, Search } from "lucide-react";
import type { Expense, Staff } from "@/lib/types";
import { formatCurrency, formatDate } from "@/lib/format";
import { todayISO } from "@/lib/schedule";
import { usePagedList } from "@/hooks/usePagedList";
import { toast } from "@/components/ui/toast";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState } from "@/components/ui/ErrorState";
import { FilterTabs } from "@/components/ui/FilterTabs";
import { FormField, Input, Select } from "@/components/ui/Input";
import { Pagination } from "@/components/ui/Pagination";
import { Drawer } from "@/components/ui/Drawer";
import { reloadAfterSave } from "@/lib/client-refresh";
import { FinanceKpi } from "@/components/billing/FinanceNav";

const categories = [
  "Transport",
  "Supplies",
  "Medicine stock",
  "Staff advance",
  "Office",
  "Marketing",
  "Other",
];

export function ExpensesPanel({ expenses, staff }: { expenses: Expense[]; staff: Staff[] }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [addOpen, setAddOpen] = useState(false);
  const [form, setForm] = useState({
    category: "Transport",
    amount: "",
    date: todayISO(),
    note: "",
    staffId: "",
  });

  const total = expenses.reduce((s, e) => s + e.amount, 0);
  const thisMonth = todayISO().slice(0, 7);
  const monthTotal = expenses
    .filter((e) => e.date.startsWith(thisMonth))
    .reduce((s, e) => s + e.amount, 0);

  const byCategory = useMemo(() => {
    const map: Record<string, number> = {};
    for (const e of expenses) map[e.category] = (map[e.category] || 0) + e.amount;
    return Object.entries(map).sort((a, b) => b[1] - a[1]);
  }, [expenses]);

  const filtered = useMemo(() => {
    return expenses
      .filter((e) => {
        const q = query.trim().toLowerCase();
        const matchQ =
          !q ||
          e.category.toLowerCase().includes(q) ||
          (e.note || "").toLowerCase().includes(q) ||
          e.date.includes(q);
        const matchC = categoryFilter === "all" || e.category === categoryFilter;
        return matchQ && matchC;
      })
      .slice()
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  }, [expenses, query, categoryFilter]);

  const { page, pageCount, pageSize, rows, setPage, setPageSize, resetPage } =
    usePagedList(filtered, 10);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    const res = await fetch("/api/expenses", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...form,
        amount: Number(form.amount),
        staffId: form.staffId || undefined,
      }),
    });
    const data = await res.json();
    setSaving(false);
    if (!res.ok) {
      setError(data.error || "Could not record expense");
      toast.error("Failed", data.error);
      return;
    }
    toast.success("Expense recorded");
    setForm((prev) => ({ ...prev, amount: "", note: "" }));
    setAddOpen(false);
    reloadAfterSave();
  }

  return (
    <div className="space-y-3">
      {error ? (
        <ErrorState
          title="Expense failed"
          description={error}
          onRetry={() => setError("")}
          retryLabel="Dismiss"
        />
      ) : null}

      <div className="grid grid-cols-2 gap-2 xl:grid-cols-3">
        <FinanceKpi label="All-time" value={formatCurrency(total)} hint="Every recorded cost" />
        <FinanceKpi label="This month" value={formatCurrency(monthTotal)} hint={thisMonth} />
        <FinanceKpi label="Entries" value={String(expenses.length)} hint="Open a row for the expense page" />
      </div>

      {byCategory.length ? (
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {byCategory.slice(0, 6).map(([cat, amt]) => (
            <button
              key={cat}
              type="button"
              onClick={() => {
                setCategoryFilter(cat);
                resetPage();
              }}
              className="soft-panel rounded-2xl p-3 text-left"
            >
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-ink-soft">{cat}</p>
              <p className="font-display mt-1 text-2xl">{formatCurrency(amt)}</p>
            </button>
          ))}
        </div>
      ) : null}

      <section className="soft-panel space-y-3 rounded-[var(--radius-2xl)] p-3">
        <div className="flex flex-col gap-2 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">
              Expense log
            </p>
            <h2 className="font-display text-2xl text-heading">Ops costs</h2>
            <p className="mt-0.5 text-sm text-muted">
              Filter by category, then open an expense for the full record.
            </p>
          </div>
          <Button type="button" size="sm" onClick={() => setAddOpen(true)}>
            <Plus className="h-3.5 w-3.5" />
            Add expense
          </Button>
        </div>

        <FilterTabs
          tabs={[
            { id: "all", label: "All", count: expenses.length },
            ...byCategory.map(([cat]) => ({
              id: cat,
              label: cat,
              count: expenses.filter((e) => e.category === cat).length,
            })),
          ]}
          value={categoryFilter}
          onChange={(id) => {
            setCategoryFilter(id);
            resetPage();
          }}
        />

        <label className="relative block">
          <span className="sr-only">Search expenses</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" />
          <input
            className="field field-with-icon"
            placeholder="Search category, note, date…"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              resetPage();
            }}
          />
        </label>

        {expenses.length === 0 ? (
          <EmptyState
            icon={<Receipt className="h-5 w-5" />}
            title="No expenses"
            description="Ops costs will show here once recorded."
            actionLabel="Add expense"
            onAction={() => setAddOpen(true)}
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={<Search className="h-5 w-5" />}
            title="No expenses match"
            description="Try another search or category filter."
          />
        ) : (
          <div className="overflow-hidden rounded-2xl border border-[var(--line)]">
            <div className="hidden grid-cols-[minmax(0,1fr)_8rem_minmax(0,1.2fr)_7rem_5rem] gap-3 border-b border-[var(--line)] bg-paper-2 px-4 py-2 text-[11px] font-semibold uppercase tracking-wide text-muted xl:grid">
              <span>Category</span>
              <span>Date</span>
              <span>Note</span>
              <span>Amount</span>
              <span>View</span>
            </div>
            <ul>
              {rows.map((e) => {
                const who = staff.find((s) => s.id === e.staffId);
                return (
                  <li key={e.id} className="border-b border-[var(--line)] last:border-0">
                    <Link
                      href={`/dashboard/admin/expenses/${encodeURIComponent(e.id)}`}
                      className="grid gap-2 px-3 py-3 hover:bg-paper-2 xl:grid-cols-[minmax(0,1fr)_8rem_minmax(0,1.2fr)_7rem_5rem] xl:items-center xl:gap-3 xl:px-4"
                    >
                      <p className="font-semibold text-heading">{e.category}</p>
                      <p className="text-sm text-muted">{formatDate(e.date)}</p>
                      <p className="truncate text-sm text-muted">
                        {e.note || "—"}
                        {who ? ` · ${who.name}` : ""}
                      </p>
                      <p className="font-display text-lg text-heading">{formatCurrency(e.amount)}</p>
                      <span className="text-xs font-semibold text-primary">View</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {filtered.length > 0 ? (
          <Pagination
            page={page}
            pageCount={pageCount}
            pageSize={pageSize}
            total={expenses.length}
            filteredCount={filtered.length}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
            noun="expenses"
          />
        ) : null}
      </section>

      <Drawer
        open={addOpen}
        title="Add expense"
        description="Ops costs against the month."
        onClose={() => setAddOpen(false)}
      >
        <form onSubmit={onSubmit} className="space-y-3">
          <FormField label="Category *">
            <Select
              required
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
            >
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField label="Amount *">
            <Input
              required
              type="number"
              min={1}
              value={form.amount}
              onChange={(e) => setForm({ ...form, amount: e.target.value })}
            />
          </FormField>
          <FormField label="Date">
            <Input
              type="date"
              value={form.date}
              onChange={(e) => setForm({ ...form, date: e.target.value })}
            />
          </FormField>
          <FormField label="Staff">
            <Select
              value={form.staffId}
              onChange={(e) => setForm({ ...form, staffId: e.target.value })}
            >
              <option value="">Optional</option>
              {staff.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField label="Note">
            <Input
              value={form.note}
              onChange={(e) => setForm({ ...form, note: e.target.value })}
            />
          </FormField>
          <Button type="submit" loading={saving} disabled={saving}>
            Add expense
          </Button>
        </form>
      </Drawer>
    </div>
  );
}
