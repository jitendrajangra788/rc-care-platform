"use client";

import { FormEvent, useMemo, useState } from "react";
import Link from "next/link";
import { FileText, LayoutGrid, List, Plus, Printer, Search } from "lucide-react";
import type { Booking, Invoice, Patient } from "@/lib/types";
import { formatCurrency, formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { usePagedList } from "@/hooks/usePagedList";
import { toast } from "@/components/ui/toast";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState } from "@/components/ui/ErrorState";
import { FilterTabs } from "@/components/ui/FilterTabs";
import { FormField, Input, Select } from "@/components/ui/Input";
import { Pagination } from "@/components/ui/Pagination";
import { ViewToggle } from "@/components/ui/ViewToggle";
import { Drawer } from "@/components/ui/Drawer";
import { reloadAfterSave } from "@/lib/client-refresh";

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

function isOverdue(inv: Invoice) {
  return inv.status !== "paid" && inv.dueDate < todayISO();
}

function invoiceHref(id: string) {
  return `/dashboard/admin/billing/${encodeURIComponent(id)}`;
}

export function BillingManager({
  invoices,
  bookings = [],
  patients = [],
}: {
  invoices: Invoice[];
  bookings?: Booking[];
  patients?: Patient[];
}) {
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<"all" | Invoice["status"] | "overdue">("all");
  const [layout, setLayout] = useState<"list" | "grid">("list");
  const [showCreate, setShowCreate] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createForm, setCreateForm] = useState({
    bookingId: "",
    amount: "",
    dueDate: "",
  });

  const unbilledBookings = useMemo(() => {
    const billed = new Set(invoices.map((i) => i.bookingId));
    return bookings.filter((b) => !billed.has(b.id) && b.status !== "cancelled");
  }, [bookings, invoices]);

  const counts = useMemo(() => {
    return {
      all: invoices.length,
      unpaid: invoices.filter((i) => i.status === "unpaid").length,
      partial: invoices.filter((i) => i.status === "partial").length,
      paid: invoices.filter((i) => i.status === "paid").length,
      overdue: invoices.filter(isOverdue).length,
    };
  }, [invoices]);

  const filtered = useMemo(() => {
    return invoices.filter((inv) => {
      const q = query.trim().toLowerCase();
      const matchQ =
        !q ||
        inv.id.toLowerCase().includes(q) ||
        inv.patientName.toLowerCase().includes(q) ||
        inv.bookingId.toLowerCase().includes(q);
      const matchS =
        status === "all" ? true : status === "overdue" ? isOverdue(inv) : inv.status === status;
      return matchQ && matchS;
    });
  }, [invoices, query, status]);

  const { page, pageCount, pageSize, rows, setPage, setPageSize, resetPage } =
    usePagedList(filtered, 10);

  function patientHref(inv: Invoice) {
    const booking = bookings.find((b) => b.id === inv.bookingId);
    const patient =
      patients.find((p) => p.id === booking?.patientId) ||
      patients.find(
        (p) =>
          p.name.toLowerCase() === inv.patientName.toLowerCase() ||
          (booking && p.phone.replace(/\s/g, "") === booking.phone.replace(/\s/g, "")),
      );
    return patient ? `/dashboard/admin/patients/${patient.id}` : null;
  }

  function openCreate() {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    setCreateForm((f) => ({ ...f, dueDate: d.toISOString().slice(0, 10) }));
    setShowCreate(true);
  }

  async function createInvoice(e: FormEvent) {
    e.preventDefault();
    setCreating(true);
    setError("");
    const res = await fetch("/api/billing", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        bookingId: createForm.bookingId,
        amount: createForm.amount ? Number(createForm.amount) : undefined,
        dueDate: createForm.dueDate,
      }),
    });
    const data = await res.json();
    setCreating(false);
    if (!res.ok) {
      setError(data.error || "Create failed");
      toast.error("Invoice create failed", data.error);
      return;
    }
    toast.success("Invoice created", data.invoice?.id);
    setShowCreate(false);
    setCreateForm({ bookingId: "", amount: "", dueDate: "" });
    reloadAfterSave();
  }

  return (
    <div className="soft-panel space-y-3 rounded-[var(--radius-2xl)] p-3">
      {error ? (
        <ErrorState
          title="Billing request failed"
          description={error}
          onRetry={() => setError("")}
          retryLabel="Dismiss"
        />
      ) : null}

      <div className="flex flex-col gap-2 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">
            Receivables
          </p>
          <h2 className="font-display text-2xl text-heading">Invoice register</h2>
          <p className="mt-0.5 text-sm text-muted">
            Open an invoice for collections, payment history, and print.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ViewToggle
            value={layout}
            onChange={setLayout}
            options={[
              { id: "list", label: "List view", icon: List },
              { id: "grid", label: "Grid view", icon: LayoutGrid },
            ]}
          />
          <Button type="button" size="sm" onClick={openCreate}>
            <Plus className="h-3.5 w-3.5" />
            Create invoice
          </Button>
        </div>
      </div>

      <FilterTabs
        tabs={[
          { id: "all", label: "All", count: counts.all },
          { id: "unpaid", label: "Unpaid", count: counts.unpaid },
          { id: "partial", label: "Partial", count: counts.partial },
          { id: "paid", label: "Paid", count: counts.paid },
          { id: "overdue", label: "Overdue", count: counts.overdue },
        ]}
        value={status}
        onChange={(id) => {
          setStatus(id as "all" | Invoice["status"] | "overdue");
          resetPage();
        }}
      />

      <label className="relative block">
        <span className="sr-only">Search invoices</span>
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" />
        <input
          className="field field-with-icon"
          placeholder="Search invoice, patient, booking…"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            resetPage();
          }}
        />
      </label>

      {invoices.length === 0 ? (
        <EmptyState
          icon={<FileText className="h-5 w-5" />}
          title="No invoices yet"
          description="Create an invoice from an unbilled booking to start receivables."
          actionLabel="Create invoice"
          onAction={openCreate}
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<Search className="h-5 w-5" />}
          title="No invoices match"
          description="Try another search or status filter."
        />
      ) : layout === "list" ? (
        <div className="overflow-hidden rounded-2xl border border-[var(--line)]">
          <div className="hidden grid-cols-[7rem_minmax(0,1.2fr)_6.5rem_6.5rem_6.5rem_6.5rem_7rem_5.5rem] gap-3 border-b border-[var(--line)] bg-paper-2 px-4 py-2 text-[11px] font-semibold uppercase tracking-wide text-muted xl:grid">
            <span>Invoice</span>
            <span>Patient</span>
            <span>Amount</span>
            <span>Collected</span>
            <span>Balance</span>
            <span>Status</span>
            <span>Due</span>
            <span>Open</span>
          </div>
          <ul>
            {rows.map((inv) => (
              <InvoiceRow key={inv.id} inv={inv} patientHref={patientHref(inv)} />
            ))}
          </ul>
        </div>
      ) : (
        <div className="grid gap-2 md:grid-cols-2">
          {rows.map((inv) => (
            <InvoiceCard key={inv.id} inv={inv} patientHref={patientHref(inv)} />
          ))}
        </div>
      )}

      {filtered.length > 0 ? (
        <Pagination
          page={page}
          pageCount={pageCount}
          pageSize={pageSize}
          total={invoices.length}
          filteredCount={filtered.length}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
          noun="invoices"
        />
      ) : null}

      <Drawer
        open={showCreate}
        title="Create invoice"
        description={
          unbilledBookings.length
            ? `${unbilledBookings.length} bookings without invoice`
            : "All active bookings already billed"
        }
        onClose={() => setShowCreate(false)}
      >
        {unbilledBookings.length === 0 ? (
          <EmptyState
            title="Nothing to bill"
            description="Every non-cancelled booking already has an invoice."
          />
        ) : (
          <form onSubmit={createInvoice} className="space-y-3">
            <FormField label="Booking *">
              <Select
                required
                value={createForm.bookingId}
                onChange={(e) => {
                  const b = unbilledBookings.find((x) => x.id === e.target.value);
                  setCreateForm({
                    ...createForm,
                    bookingId: e.target.value,
                    amount: b ? String(b.amount) : createForm.amount,
                  });
                }}
              >
                <option value="">Select booking</option>
                {unbilledBookings.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.id} · {b.patientName} · {b.careType} · {formatCurrency(b.amount)}
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField label="Amount (₹)">
              <Input
                type="number"
                min={1}
                value={createForm.amount}
                onChange={(e) => setCreateForm({ ...createForm, amount: e.target.value })}
              />
            </FormField>
            <FormField label="Due date">
              <Input
                type="date"
                value={createForm.dueDate}
                onChange={(e) => setCreateForm({ ...createForm, dueDate: e.target.value })}
              />
            </FormField>
            <Button type="submit" loading={creating} disabled={creating}>
              Create invoice
            </Button>
          </form>
        )}
      </Drawer>
    </div>
  );
}

function StatusPills({ inv }: { inv: Invoice }) {
  const overdue = isOverdue(inv);
  return (
    <div className="flex flex-wrap gap-1">
      <span
        className={cn(
          "rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase",
          inv.status === "paid" && "bg-[var(--success-soft)] text-mint",
          inv.status === "partial" && "bg-[var(--warning-soft)] text-warning",
          inv.status === "unpaid" && "bg-[var(--danger-soft)] text-danger",
        )}
      >
        {inv.status}
      </span>
      {overdue ? (
        <span className="rounded-full bg-[var(--danger-soft)] px-2 py-0.5 text-[10px] font-semibold uppercase text-danger">
          Overdue
        </span>
      ) : null}
    </div>
  );
}

function InvoiceRow({ inv, patientHref }: { inv: Invoice; patientHref: string | null }) {
  const balance = Math.max(0, inv.amount - inv.paid);
  const overdue = isOverdue(inv);
  return (
    <li className="border-b border-[var(--line)] last:border-0">
      <div className="space-y-2.5 px-3 py-3 xl:hidden">
        <div className="flex items-start justify-between gap-2">
          <Link href={invoiceHref(inv.id)} className="min-w-0 font-semibold text-heading hover:text-primary">
            <span className="block truncate">{inv.id}</span>
            <span className="mt-0.5 block text-xs font-normal text-muted">
              {inv.bookingId} · {inv.patientName}
            </span>
          </Link>
          <StatusPills inv={inv} />
        </div>
        <div className="grid grid-cols-3 gap-2 rounded-lg bg-[#F4F7FA] px-2.5 py-2 text-xs">
          <div>
            <p className="text-[10px] uppercase tracking-wide text-muted">Total</p>
            <p className="font-semibold text-heading">{formatCurrency(inv.amount)}</p>
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-wide text-muted">Paid</p>
            <p className="font-semibold text-heading">{formatCurrency(inv.paid)}</p>
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-wide text-muted">Due</p>
            <p className={cn("font-semibold", balance > 0 ? "text-warning" : "text-mint")}>
              {formatCurrency(balance)}
            </p>
          </div>
        </div>
        <div className="flex items-center justify-between gap-2">
          <p className={cn("text-xs", overdue ? "font-semibold text-danger" : "text-muted")}>
            Due {formatDate(inv.dueDate)}
          </p>
          <div className="flex items-center gap-1.5">
            <Link href={invoiceHref(inv.id)} className="btn btn-outline btn-sm">
              Open
            </Link>
            <Link
              href={`/print/invoice/${encodeURIComponent(inv.id)}?auto=1&back=${encodeURIComponent(invoiceHref(inv.id))}`}
              className="btn btn-ghost btn-sm"
              aria-label={`Print ${inv.id}`}
            >
              <Printer className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </div>
      <div className="hidden gap-2 px-3 py-3 xl:grid xl:grid-cols-[7rem_minmax(0,1.2fr)_6.5rem_6.5rem_6.5rem_6.5rem_7rem_5.5rem] xl:items-center xl:gap-3 xl:px-4">
        <Link href={invoiceHref(inv.id)} className="font-semibold text-heading hover:text-primary">
          {inv.id}
          <span className="mt-0.5 block text-xs font-normal text-muted">{inv.bookingId}</span>
        </Link>
        <div className="min-w-0">
          {patientHref ? (
            <Link href={patientHref} className="truncate text-sm font-medium text-heading hover:text-primary">
              {inv.patientName}
            </Link>
          ) : (
            <p className="truncate text-sm font-medium text-heading">{inv.patientName}</p>
          )}
        </div>
        <p className="text-sm font-semibold text-heading">{formatCurrency(inv.amount)}</p>
        <p className="text-sm text-heading">{formatCurrency(inv.paid)}</p>
        <p className={cn("text-sm font-semibold", balance > 0 ? "text-warning" : "text-mint")}>
          {formatCurrency(balance)}
        </p>
        <StatusPills inv={inv} />
        <p className={cn("text-xs", overdue ? "font-semibold text-danger" : "text-muted")}>
          {formatDate(inv.dueDate)}
        </p>
        <div className="flex flex-wrap gap-1.5">
          <Link href={invoiceHref(inv.id)} className="btn btn-outline btn-sm">
            Open
          </Link>
          <Link
            href={`/print/invoice/${encodeURIComponent(inv.id)}?auto=1&back=${encodeURIComponent(invoiceHref(inv.id))}`}
            className="btn btn-ghost btn-sm"
            aria-label={`Print ${inv.id}`}
          >
            <Printer className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </li>
  );
}

function InvoiceCard({ inv, patientHref }: { inv: Invoice; patientHref: string | null }) {
  const balance = Math.max(0, inv.amount - inv.paid);
  const pct = inv.amount > 0 ? Math.round((inv.paid / inv.amount) * 100) : 0;
  return (
    <article className="rounded-2xl border border-[var(--line)] bg-surface p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <Link href={invoiceHref(inv.id)} className="font-display text-xl text-heading hover:text-primary">
            {inv.id}
          </Link>
          <p className="mt-0.5 truncate text-sm text-muted">
            {patientHref ? (
              <Link href={patientHref} className="hover:text-primary">
                {inv.patientName}
              </Link>
            ) : (
              inv.patientName
            )}{" "}
            · {inv.bookingId}
          </p>
        </div>
        <StatusPills inv={inv} />
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2 text-sm">
        <div>
          <p className="text-[11px] uppercase tracking-wide text-muted">Amount</p>
          <p className="font-semibold text-heading">{formatCurrency(inv.amount)}</p>
        </div>
        <div>
          <p className="text-[11px] uppercase tracking-wide text-muted">Collected</p>
          <p className="font-semibold text-heading">{formatCurrency(inv.paid)}</p>
        </div>
        <div>
          <p className="text-[11px] uppercase tracking-wide text-muted">Balance</p>
          <p className={cn("font-semibold", balance > 0 ? "text-warning" : "text-mint")}>
            {formatCurrency(balance)}
          </p>
        </div>
      </div>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-paper-2">
        <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
      </div>
      <div className="mt-3 flex items-center justify-between gap-2">
        <p className="text-xs text-muted">Due {formatDate(inv.dueDate)}</p>
        <Link href={invoiceHref(inv.id)} className="btn btn-outline btn-sm">
          Open invoice
        </Link>
      </div>
    </article>
  );
}
