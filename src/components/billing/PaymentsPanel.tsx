"use client";

import { FormEvent, useMemo, useState } from "react";
import Link from "next/link";
import { Plus, Search, Wallet } from "lucide-react";
import type { Invoice, PaymentRecord } from "@/lib/types";
import { formatCurrency, formatDateTime } from "@/lib/format";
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

export function PaymentsPanel({
  payments,
  invoices,
}: {
  payments: PaymentRecord[];
  invoices: Invoice[];
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [method, setMethod] = useState<"all" | PaymentRecord["method"]>("all");
  const [recordOpen, setRecordOpen] = useState(false);
  const openInvoices = invoices.filter((i) => i.status !== "paid");
  const [form, setForm] = useState({
    invoiceId: openInvoices[0]?.id || invoices[0]?.id || "",
    amount: "",
    method: "upi" as PaymentRecord["method"],
    note: "",
  });

  const total = payments.reduce((s, p) => s + p.amount, 0);
  const byMethod = useMemo(() => {
    const map: Record<string, number> = {};
    for (const p of payments) map[p.method] = (map[p.method] || 0) + p.amount;
    return map;
  }, [payments]);

  const filtered = useMemo(() => {
    return payments
      .filter((p) => {
      const q = query.trim().toLowerCase();
      const inv = invoices.find((i) => i.id === p.invoiceId);
      const matchQ =
        !q ||
        p.invoiceId.toLowerCase().includes(q) ||
        p.recordedByName.toLowerCase().includes(q) ||
        (inv?.patientName || "").toLowerCase().includes(q) ||
        (p.note || "").toLowerCase().includes(q);
      const matchM = method === "all" || p.method === method;
      return matchQ && matchM;
      })
      .slice()
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [payments, invoices, query, method]);

  const { page, pageCount, pageSize, rows, setPage, setPageSize, resetPage } =
    usePagedList(filtered, 10);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    const res = await fetch("/api/payments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        invoiceId: form.invoiceId,
        amount: Number(form.amount),
        method: form.method,
        note: form.note,
      }),
    });
    const data = await res.json();
    setSaving(false);
    if (!res.ok) {
      setError(data.error || "Could not record payment");
      toast.error("Failed", data.error);
      return;
    }
    toast.success("Payment recorded", formatCurrency(Number(form.amount)));
    setForm((prev) => ({ ...prev, amount: "", note: "" }));
    setRecordOpen(false);
    reloadAfterSave();
  }

  function openRecord() {
    const inv = invoices.find((i) => i.id === form.invoiceId);
    if (inv && !form.amount) {
      setForm((f) => ({ ...f, amount: String(Math.max(0, inv.amount - inv.paid)) }));
    }
    setRecordOpen(true);
  }

  function fillBalance() {
    const inv = invoices.find((i) => i.id === form.invoiceId);
    if (!inv) return;
    setForm((f) => ({ ...f, amount: String(Math.max(0, inv.amount - inv.paid)) }));
  }

  return (
    <div className="space-y-3">
      {error ? (
        <ErrorState
          title="Payment failed"
          description={error}
          onRetry={() => setError("")}
          retryLabel="Dismiss"
        />
      ) : null}

      <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
        <FinanceKpi label="Ledger total" value={formatCurrency(total)} hint="All recorded collections" />
        <FinanceKpi label="Entries" value={String(payments.length)} hint="Open a row for the payment page" />
        <FinanceKpi label="UPI" value={formatCurrency(byMethod.upi || 0)} hint="UPI collections" />
        <FinanceKpi label="Cash" value={formatCurrency(byMethod.cash || 0)} hint="Cash collections" />
      </div>

      <section className="soft-panel space-y-3 rounded-[var(--radius-2xl)] p-3">
        <div className="flex flex-col gap-2 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">
              Payment ledger
            </p>
            <h2 className="font-display text-2xl text-heading">Collections</h2>
            <p className="mt-0.5 text-sm text-muted">
              Search, filter by method, then open a payment for the full record.
            </p>
          </div>
          <Button type="button" size="sm" onClick={openRecord}>
            <Plus className="h-3.5 w-3.5" />
            Record payment
          </Button>
        </div>

        <FilterTabs
          tabs={[
            { id: "all", label: "All", count: payments.length },
            { id: "upi", label: "UPI", count: payments.filter((p) => p.method === "upi").length },
            { id: "cash", label: "Cash", count: payments.filter((p) => p.method === "cash").length },
            { id: "bank", label: "Bank", count: payments.filter((p) => p.method === "bank").length },
            { id: "other", label: "Other", count: payments.filter((p) => p.method === "other").length },
          ]}
          value={method}
          onChange={(id) => {
            setMethod(id as "all" | PaymentRecord["method"]);
            resetPage();
          }}
        />

        <label className="relative block">
          <span className="sr-only">Search payments</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" />
          <input
            className="field field-with-icon"
            placeholder="Search invoice, patient, note…"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              resetPage();
            }}
          />
        </label>

        {payments.length === 0 ? (
          <EmptyState
            icon={<Wallet className="h-5 w-5" />}
            title="No payments yet"
            description="Collections from Billing or Record payment appear here."
            actionLabel="Record payment"
            onAction={openRecord}
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={<Search className="h-5 w-5" />}
            title="No payments match"
            description="Try another search or method filter."
          />
        ) : (
          <div className="overflow-hidden rounded-2xl border border-[var(--line)]">
            <div className="hidden grid-cols-[7rem_minmax(0,1.2fr)_6rem_minmax(0,1fr)_9rem_5rem] gap-3 border-b border-[var(--line)] bg-paper-2 px-4 py-2 text-[11px] font-semibold uppercase tracking-wide text-muted xl:grid">
              <span>Amount</span>
              <span>Invoice</span>
              <span>Method</span>
              <span>Recorded by</span>
              <span>When</span>
              <span>View</span>
            </div>
            <ul>
              {rows.map((p) => {
                const inv = invoices.find((i) => i.id === p.invoiceId);
                return (
                  <li key={p.id} className="border-b border-[var(--line)] last:border-0">
                    <Link
                      href={`/dashboard/admin/payments/${encodeURIComponent(p.id)}`}
                      className="grid gap-2 px-3 py-3 hover:bg-paper-2 xl:grid-cols-[7rem_minmax(0,1.2fr)_6rem_minmax(0,1fr)_9rem_5rem] xl:items-center xl:gap-3 xl:px-4"
                    >
                      <p className="font-display text-lg text-heading">{formatCurrency(p.amount)}</p>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-heading">{p.invoiceId}</p>
                        <p className="truncate text-xs text-muted">
                          {inv?.patientName || "Invoice not in register"}
                          {p.note ? ` · ${p.note}` : ""}
                        </p>
                      </div>
                      <span className="w-fit rounded-full bg-[var(--primary-soft)] px-2 py-0.5 text-[10px] font-semibold uppercase text-primary">
                        {p.method}
                      </span>
                      <p className="text-sm text-muted">{p.recordedByName}</p>
                      <p className="text-xs text-muted">{formatDateTime(p.createdAt)}</p>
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
            total={payments.length}
            filteredCount={filtered.length}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
            noun="payments"
          />
        ) : null}
      </section>

      <Drawer
        open={recordOpen}
        title="Record payment"
        description="Posts to the ledger and updates the invoice balance."
        onClose={() => setRecordOpen(false)}
      >
          {invoices.length === 0 ? (
            <EmptyState
              title="No invoices to collect"
              description="Create an invoice in Billing before recording a payment."
            />
          ) : (
          <form onSubmit={onSubmit} className="space-y-3">
              <FormField label="Invoice *">
                <Select
                  required
                  value={form.invoiceId}
                  onChange={(e) => {
                    const inv = invoices.find((i) => i.id === e.target.value);
                    setForm({
                      ...form,
                      invoiceId: e.target.value,
                      amount: inv ? String(Math.max(0, inv.amount - inv.paid)) : form.amount,
                    });
                  }}
                >
                  {invoices.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.id} · {i.patientName} · due {formatCurrency(i.amount - i.paid)}
                    </option>
                  ))}
                </Select>
              </FormField>
              <FormField label="Amount *" hint="Use Fill balance for remaining dues">
                <div className="flex gap-2">
                  <Input
                    type="number"
                    min={1}
                    required
                    value={form.amount}
                    onChange={(e) => setForm({ ...form, amount: e.target.value })}
                  />
                  <Button type="button" variant="secondary" onClick={fillBalance}>
                    Fill
                  </Button>
                </div>
              </FormField>
              <FormField label="Method">
                <Select
                  value={form.method}
                  onChange={(e) =>
                    setForm({ ...form, method: e.target.value as PaymentRecord["method"] })
                  }
                >
                  <option value="upi">UPI</option>
                  <option value="cash">Cash</option>
                  <option value="bank">Bank</option>
                  <option value="other">Other</option>
                </Select>
              </FormField>
              <FormField label="Note">
                <Input
                  value={form.note}
                  onChange={(e) => setForm({ ...form, note: e.target.value })}
                />
              </FormField>
                <Button type="submit" loading={saving} disabled={saving}>
                  Save payment
                </Button>
            </form>
          )}
      </Drawer>
    </div>
  );
}
