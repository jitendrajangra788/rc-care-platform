"use client";

import { FormEvent, useMemo, useState } from "react";
import Link from "next/link";
import { MessageSquareWarning, SearchX } from "lucide-react";
import type { Complaint } from "@/lib/types";
import { toast } from "@/components/ui/toast";
import { Button } from "@/components/ui/Button";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { EmptyState } from "@/components/ui/EmptyState";
import { ListToolbar } from "@/components/ui/ListToolbar";
import { FormField, Input, Textarea } from "@/components/ui/Input";
import { ListTile, ListTileHeader, ListTileMeta } from "@/components/ui/ListTile";
import { Panel } from "@/components/dashboard/DashboardShell";
import { reloadAfterSave } from "@/lib/client-refresh";

export function ComplaintsPanel({
  complaints,
  canManage = false,
}: {
  complaints: Complaint[];
  canManage?: boolean;
}) {
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [form, setForm] = useState({ subject: "", message: "" });
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | Complaint["status"]>("all");

  const filters = useMemo(() => {
    const count = (s: Complaint["status"]) => complaints.filter((c) => c.status === s).length;
    return [
      { id: "all", label: `All (${complaints.length})` },
      { id: "open", label: `Open (${count("open")})` },
      { id: "in_progress", label: `In progress (${count("in_progress")})` },
      { id: "resolved", label: `Resolved (${count("resolved")})` },
      { id: "closed", label: `Closed (${count("closed")})` },
    ];
  }, [complaints]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return complaints.filter((c) => {
      if (statusFilter !== "all" && c.status !== statusFilter) return false;
      if (!q) return true;
      return `${c.id} ${c.subject} ${c.message} ${c.raisedByName} ${c.bookingId || ""}`
        .toLowerCase()
        .includes(q);
    });
  }, [complaints, query, statusFilter]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    const res = await fetch("/api/complaints", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    const data = await res.json();
    setSaving(false);
    if (!res.ok) {
      toast.error("Failed", data.error);
      return;
    }
    toast.success("Complaint submitted");
    setForm({ subject: "", message: "" });
    reloadAfterSave();
  }

  async function updateStatus(id: string, status: Complaint["status"]) {
    setBusyId(id);
    const res = await fetch("/api/complaints", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status }),
    });
    setBusyId(null);
    if (!res.ok) {
      const data = await res.json();
      toast.error("Update failed", data.error);
      return;
    }
    toast.success("Updated");
    reloadAfterSave();
  }

  return (
    <div className="space-y-2">
      <Panel title="Raise a complaint" subtitle="Desk will track status until resolved.">
        <form onSubmit={onSubmit} className="space-y-1.5">
          <FormField label="Subject *">
            <Input
              required
              value={form.subject}
              onChange={(e) => setForm({ ...form, subject: e.target.value })}
            />
          </FormField>
          <FormField label="Describe the issue *">
            <Textarea
              required
              className="min-h-28"
              value={form.message}
              onChange={(e) => setForm({ ...form, message: e.target.value })}
            />
          </FormField>
          <Button type="submit" loading={saving} disabled={saving}>
            Submit complaint
          </Button>
        </form>
      </Panel>

      <Panel title="Complaint inbox" subtitle={`${visible.length} of ${complaints.length} shown`}>
        {complaints.length > 0 ? (
          <ListToolbar
            className="mb-2"
            query={query}
            onQueryChange={setQuery}
            placeholder="Subject, name, booking no…"
            filters={filters}
            activeFilter={statusFilter}
            onFilterChange={(id) => setStatusFilter(id as typeof statusFilter)}
          />
        ) : null}
        {complaints.length === 0 ? (
          <EmptyState
            icon={<MessageSquareWarning className="h-5 w-5" />}
            title="No complaints"
            description="Submitted issues will show here with live status."
          />
        ) : visible.length === 0 ? (
          <EmptyState
            icon={<SearchX className="h-4 w-4" />}
            title="No matching complaints"
            description="Try a different search or status."
          />
        ) : (
          <div className="space-y-1.5">
            {visible.map((c) => (
              <ListTile key={c.id} className="animate-dash-in">
                <ListTileHeader>
                  <Link href={`/dashboard/admin/complaints/${c.id}`} className="font-display text-lg text-heading hover:text-primary">
                    {c.subject}
                  </Link>
                  <StatusBadge status={c.status} />
                </ListTileHeader>
                <p className="mt-2 text-sm leading-relaxed text-muted">{c.message}</p>
                <ListTileMeta>
                  {c.raisedByName} · {new Date(c.createdAt).toLocaleString()}
                </ListTileMeta>
                {canManage ? (
                  <div className="mt-3 flex flex-wrap gap-2 border-t border-[var(--line)] pt-3">
                    <Link href={`/dashboard/admin/complaints/${c.id}`} className="btn btn-outline btn-sm">
                      Open
                    </Link>
                    {c.status === "open" ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        disabled={busyId === c.id}
                        onClick={() => updateStatus(c.id, "in_progress")}
                      >
                        In progress
                      </Button>
                    ) : null}
                    {c.status === "open" || c.status === "in_progress" ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        loading={busyId === c.id}
                        disabled={busyId === c.id}
                        onClick={() => updateStatus(c.id, "resolved")}
                      >
                        Resolve
                      </Button>
                    ) : null}
                  </div>
                ) : null}
              </ListTile>
            ))}
          </div>
        )}
      </Panel>
    </div>
  );
}
