"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input, Select, Textarea } from "@/components/ui/Input";
import { toast } from "@/components/ui/toast";
import {
  CAREER_STATUS_LABEL,
  CAREER_STATUSES,
} from "@/lib/enquiry-options";
import type { CareerApplication, CareerApplicationStatus, DocumentMeta } from "@/lib/types";
import { reloadAfterSave } from "@/lib/client-refresh";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { DeskKpi, RecordFacts, SectionNav, enquiryNav } from "@/components/dashboard/DeskUi";

type Row = Omit<CareerApplication, "documents"> & { documents: DocumentMeta[] };

const tone: Record<CareerApplicationStatus, "warning" | "primary" | "accent" | "success" | "danger" | "neutral"> = {
  new: "warning",
  under_review: "neutral",
  shortlisted: "primary",
  interview_scheduled: "accent",
  selected: "success",
  rejected: "danger",
  joined: "success",
};

function label(status: string) {
  return CAREER_STATUS_LABEL[status as CareerApplicationStatus] || status;
}

export function CareerApplicationDetail({
  application,
  canHire,
}: {
  application: Row;
  canHire: boolean;
}) {
  const [remarks, setRemarks] = useState(application.adminRemarks || "");
  const [nextStatus, setNextStatus] = useState<CareerApplicationStatus>(application.status);
  const [interviewAt, setInterviewAt] = useState(application.interviewAt || "");
  const [interviewNote, setInterviewNote] = useState(application.interviewNote || "");
  const [password, setPassword] = useState("");
  const [staffRole, setStaffRole] = useState<"Nurse" | "Attendant" | "Physio">(
    application.applyingFor === "Physiotherapist"
      ? "Physio"
      : application.applyingFor === "Nurse" || application.applyingFor === "ICU Nurse"
        ? "Nurse"
        : "Attendant",
  );
  const [salary, setSalary] = useState("700");
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    const res = await fetch("/api/career-applications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: application.id,
        action: "update",
        status: nextStatus,
        adminRemarks: remarks,
        interviewAt,
        interviewNote,
      }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      toast.error("Could not update application", data.error || "Try again");
      return;
    }
    toast.success("Application updated");
    reloadAfterSave();
  }

  async function hire() {
    setBusy(true);
    const res = await fetch("/api/career-applications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: application.id,
        action: "hire",
        password,
        staffRole,
        salaryPerShift: Number(salary),
      }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      toast.error("Could not add to staff", data.error || "Try again");
      return;
    }
    toast.success("Added to staff");
    reloadAfterSave("/dashboard/admin/staff");
  }

  return (
    <div className="dash-stack">
      <PageHeader
        eyebrow="CRM & Enquiries · Application"
        title={application.fullName}
        subtitle={`${application.id} · ${application.applyingFor} · ${application.city}`}
        action={
          <Link href="/dashboard/admin/career-applications" className="btn btn-outline btn-sm">
            <ArrowLeft className="h-3.5 w-3.5" /> All applications
          </Link>
        }
      />
      <SectionNav label="Enquiries" items={enquiryNav} />
      <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
        <DeskKpi label="Status" value={label(application.status)} hint="Hiring stage" />
        <DeskKpi label="Role" value={application.applyingFor} hint={application.nursingQualification} />
        <DeskKpi label="Experience" value={application.experienceLevel} hint={application.experienceLevel === "Experienced" ? `${application.yearsOfExperience} yrs` : "Fresher"} />
        <DeskKpi label="Mobile" value={application.mobile} hint={application.email} />
      </div>
      <div className="grid gap-3 lg:grid-cols-[1.1fr_0.9fr]">
        <section className="soft-panel space-y-3 rounded-[var(--radius-2xl)] p-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-2xl text-heading">Application</h2>
            <Badge tone={tone[application.status]}>{label(application.status)}</Badge>
          </div>
          <RecordFacts
            rows={[
              { label: "Contact", value: `${application.mobile} · ${application.email}` },
              { label: "Profile", value: `${application.gender} · DOB ${application.dateOfBirth}` },
              { label: "Address", value: `${application.address}, ${application.city}, ${application.state} ${application.pinCode}` },
              { label: "Education", value: `${application.highestEducation} · ${application.institutionName} (${application.passingYear})` },
              { label: "Skills", value: application.skills.join(", ") || "—" },
              { label: "Availability", value: `${application.availabilityType} · ${application.availabilityShift} · joining ${application.joiningDate}` },
              { label: "About", value: application.about || "—" },
            ]}
          />
          <div className="flex flex-wrap gap-2">
            <a className="btn btn-outline btn-sm" href={`tel:${application.mobile}`}>Call</a>
            <a className="btn btn-outline btn-sm" href={`mailto:${application.email}`}>Email</a>
          </div>
          <ul className="space-y-1 text-sm">
            {application.documents.map((doc) => (
              <li key={doc.id}>
                <a className="font-semibold text-primary hover:underline" href={`/api/career-applications/file?id=${application.id}&file=${doc.id}`}>
                  {doc.label} · {doc.originalName}
                </a>
              </li>
            ))}
          </ul>
        </section>
        <section className="soft-panel space-y-3 rounded-[var(--radius-2xl)] p-4">
          <h2 className="font-display text-2xl text-heading">Desk update</h2>
          <label className="block text-sm font-medium text-heading">
            Status
            <Select
              className="mt-1"
              value={application.status === "joined" ? "joined" : nextStatus}
              onChange={(e) => setNextStatus(e.target.value as CareerApplicationStatus)}
              disabled={application.status === "joined"}
            >
              {CAREER_STATUSES.filter((item) => item !== "joined" || application.status === "joined").map((item) => (
                <option key={item} value={item}>{CAREER_STATUS_LABEL[item]}</option>
              ))}
            </Select>
          </label>
          <label className="block text-sm font-medium text-heading">
            Interview
            <Input className="mt-1" type="datetime-local" value={interviewAt} onChange={(e) => setInterviewAt(e.target.value)} />
          </label>
          <label className="block text-sm font-medium text-heading">
            Interview note
            <Input className="mt-1" value={interviewNote} onChange={(e) => setInterviewNote(e.target.value)} />
          </label>
          <label className="block text-sm font-medium text-heading">
            Admin remarks
            <Textarea className="mt-1" rows={3} value={remarks} onChange={(e) => setRemarks(e.target.value)} />
          </label>
          <Button type="button" onClick={() => void save()} loading={busy} disabled={busy}>
            Save update
          </Button>
          {canHire && application.status === "selected" && !application.staffId ? (
            <div className="space-y-3 border-t border-[var(--line)] pt-3">
              <p className="text-sm font-semibold text-heading">Add to staff</p>
              <Select value={staffRole} onChange={(e) => setStaffRole(e.target.value as "Nurse" | "Attendant" | "Physio")}>
                <option>Nurse</option>
                <option>Attendant</option>
                <option>Physio</option>
              </Select>
              <Input type="number" min={1} value={salary} onChange={(e) => setSalary(e.target.value)} />
              <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Temporary password" autoComplete="new-password" />
              <Button type="button" variant="secondary" onClick={() => void hire()} loading={busy} disabled={busy}>
                Add to Staff Management
              </Button>
            </div>
          ) : null}
        </section>
      </div>
    </div>
  );
}
