"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CalendarPlus, MessageCircle, UserPlus } from "lucide-react";
import type { ActivityEvent, Lead } from "@/lib/types";
import { formatDateTime, formatPhone, titleCase } from "@/lib/format";
import { toast } from "@/components/ui/toast";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { reloadAfterSave } from "@/lib/client-refresh";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { DeskKpi, RecordFacts, SectionNav, crmNav } from "@/components/dashboard/DeskUi";

function whatsappHref(lead: Lead) {
  const digits = lead.phone.replace(/\D/g, "").slice(-10);
  const text = encodeURIComponent(`Hi ${lead.name}, Roshan Care here regarding ${lead.careType}.`);
  return `https://wa.me/91${digits}?text=${text}`;
}

export function LeadDetail({
  lead,
  activities,
  patientId,
}: {
  lead: Lead;
  activities: ActivityEvent[];
  patientId?: string;
}) {
  const [busy, setBusy] = useState(false);
  const timeline = useMemo(() => {
    return activities
      .filter(
        (a) =>
          a.href?.includes(lead.id) ||
          a.title.toLowerCase().includes(lead.name.toLowerCase()) ||
          (a.detail || "").includes(lead.phone),
      )
      .slice(0, 20);
  }, [activities, lead]);

  async function setStatus(status: Lead["status"]) {
    setBusy(true);
    const res = await fetch("/api/leads", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: lead.id, status }),
    });
    const data = await res.json();
    setBusy(false);
    if (!res.ok) {
      toast.error("Lead update failed", data.error);
      return;
    }
    toast.success("Lead status saved", titleCase(status));
    reloadAfterSave();
  }

  async function convert() {
    setBusy(true);
    const res = await fetch("/api/leads", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "convert", id: lead.id }),
    });
    const data = await res.json();
    setBusy(false);
    if (!res.ok) {
      toast.error("Convert failed", data.error);
      return;
    }
    toast.success("Converted to patient", titleCase(data.patient?.name || lead.name));
    if (data.patient?.id) {
      reloadAfterSave(`/dashboard/admin/patients/${data.patient.id}`);
      return;
    }
    reloadAfterSave();
  }

  return (
    <div className="dash-stack">
      <PageHeader
        eyebrow="CRM · Lead"
        title={titleCase(lead.name)}
        subtitle={`${lead.careType} · ${formatPhone(lead.phone)}`}
        action={
          <Link href="/dashboard/admin/leads" className="btn btn-outline btn-sm">
            <ArrowLeft className="h-3.5 w-3.5" /> All leads
          </Link>
        }
      />
      <SectionNav label="CRM" items={crmNav} />
      <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
        <DeskKpi label="Status" value={titleCase(lead.status)} hint="Pipeline stage" />
        <DeskKpi label="Care type" value={lead.careType} hint="Requested service" />
        <DeskKpi label="Phone" value={formatPhone(lead.phone)} hint="Primary contact" />
        <DeskKpi label="Lead ID" value={lead.id} hint={formatDateTime(lead.createdAt)} />
      </div>
      <div className="grid gap-3 lg:grid-cols-[1.1fr_0.9fr]">
        <section className="soft-panel space-y-3 rounded-[var(--radius-2xl)] p-4">
          <h2 className="font-display text-2xl text-heading">Lead record</h2>
          <RecordFacts
            rows={[
              { label: "Name", value: titleCase(lead.name) },
              { label: "Phone", value: formatPhone(lead.phone) },
              { label: "Email", value: lead.email || "—" },
              { label: "Care type", value: lead.careType },
              { label: "Message", value: lead.message || "—" },
              { label: "Status", value: <StatusBadge status={lead.status} /> },
              { label: "Created", value: formatDateTime(lead.createdAt) },
            ]}
          />
        </section>
        <section className="soft-panel space-y-3 rounded-[var(--radius-2xl)] p-4">
          <h2 className="font-display text-2xl text-heading">Desk actions</h2>
          <div className="flex flex-wrap gap-2">
            {lead.status === "new" ? (
              <Button type="button" size="sm" disabled={busy} onClick={() => void setStatus("contacted")}>
                Mark contacted
              </Button>
            ) : null}
            {lead.status !== "converted" ? (
              <Button type="button" size="sm" disabled={busy} onClick={() => void convert()}>
                <UserPlus className="h-3.5 w-3.5" /> Convert to patient
              </Button>
            ) : null}
            {patientId ? (
              <Link href={`/dashboard/admin/patients/${patientId}`} className="btn btn-outline btn-sm">
                Open patient
              </Link>
            ) : null}
            {lead.status === "converted" ? (
              <Link href="/dashboard/admin/bookings" className="btn btn-secondary btn-sm">
                <CalendarPlus className="h-3.5 w-3.5" /> Book care
              </Link>
            ) : null}
            <a href={whatsappHref(lead)} target="_blank" rel="noreferrer" className="btn btn-outline btn-sm">
              <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
            </a>
          </div>
        </section>
      </div>
      <section className="soft-panel rounded-[var(--radius-2xl)] p-4">
        <h2 className="font-display text-2xl text-heading">Activity</h2>
        {timeline.length === 0 ? (
          <EmptyState title="No activity yet" description="Status changes for this lead will show here." />
        ) : (
          <ol className="mt-3 space-y-2">
            {timeline.map((item) => (
              <li key={item.id} className="rounded-xl border border-[var(--line)] px-3 py-2">
                <p className="text-sm font-semibold text-heading">{item.title}</p>
                {item.detail ? <p className="text-sm text-muted">{item.detail}</p> : null}
                <p className="mt-1 text-[11px] text-muted">{formatDateTime(item.createdAt)}</p>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
