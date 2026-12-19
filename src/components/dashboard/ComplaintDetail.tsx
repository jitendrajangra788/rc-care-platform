"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import type { Complaint } from "@/lib/types";
import { formatDateTime } from "@/lib/format";
import { toast } from "@/components/ui/toast";
import { Button } from "@/components/ui/Button";
import { reloadAfterSave } from "@/lib/client-refresh";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { DeskKpi, RecordFacts, SectionNav, supportNav } from "@/components/dashboard/DeskUi";

export function ComplaintDetail({ complaint }: { complaint: Complaint }) {
  const [busy, setBusy] = useState(false);

  async function updateStatus(status: Complaint["status"]) {
    setBusy(true);
    const res = await fetch("/api/complaints", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: complaint.id, status }),
    });
    const data = await res.json();
    setBusy(false);
    if (!res.ok) {
      toast.error("Update failed", data.error);
      return;
    }
    toast.success("Complaint updated");
    reloadAfterSave();
  }

  return (
    <div className="dash-stack">
      <PageHeader
        eyebrow="Support · Complaint"
        title={complaint.subject}
        subtitle={`${complaint.raisedByName} · ${formatDateTime(complaint.createdAt)}`}
        action={
          <Link href="/dashboard/admin/complaints" className="btn btn-outline btn-sm">
            <ArrowLeft className="h-3.5 w-3.5" /> All complaints
          </Link>
        }
      />
      <SectionNav label="Support" items={supportNav} />
      <div className="grid grid-cols-2 gap-2 xl:grid-cols-3">
        <DeskKpi label="Status" value={complaint.status.replace("_", " ")} hint="Desk stage" />
        <DeskKpi label="Raised by" value={complaint.raisedByName} hint={complaint.raisedByRole} />
        <DeskKpi label="Booking" value={complaint.bookingId || "—"} hint="Linked duty" />
      </div>
      <section className="soft-panel space-y-3 rounded-[var(--radius-2xl)] p-4">
        <h2 className="font-display text-2xl text-heading">Issue</h2>
        <p className="text-sm leading-relaxed text-heading">{complaint.message}</p>
        <RecordFacts
          rows={[
            { label: "Response", value: complaint.response || "—" },
            { label: "Updated", value: complaint.updatedAt ? formatDateTime(complaint.updatedAt) : "—" },
          ]}
        />
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" variant="secondary" disabled={busy} onClick={() => void updateStatus("in_progress")}>
            In progress
          </Button>
          <Button type="button" size="sm" variant="secondary" disabled={busy} onClick={() => void updateStatus("resolved")}>
            Resolve
          </Button>
          <Button type="button" size="sm" variant="secondary" disabled={busy} onClick={() => void updateStatus("closed")}>
            Close
          </Button>
        </div>
      </section>
    </div>
  );
}
