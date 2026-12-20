"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { LayoutGrid, List } from "lucide-react";
import { ViewToggle } from "@/components/ui/ViewToggle";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { Select } from "@/components/ui/Input";
import { SearchInput } from "@/components/ui/SearchInput";
import {
  CAREER_STATUS_LABEL,
  CAREER_STATUSES,
  JOB_ROLES,
  NURSING_QUALIFICATIONS,
} from "@/lib/enquiry-options";
import type { CareerApplication, CareerApplicationStatus, DocumentMeta } from "@/lib/types";
import { DeskKpi } from "@/components/dashboard/DeskUi";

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

export function CareerApplicationsManager({
  applications,
}: {
  applications: Row[];
  canHire?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [position, setPosition] = useState("all");
  const [qualification, setQualification] = useState("all");
  const [experience, setExperience] = useState("all");
  const [layout, setLayout] = useState<"list" | "grid">("list");

  const stats = useMemo(
    () => ({
      total: applications.length,
      fresh: applications.filter((row) => row.status === "new").length,
      pipeline: applications.filter((row) => ["shortlisted", "interview_scheduled", "selected"].includes(row.status)).length,
      joined: applications.filter((row) => row.status === "joined").length,
    }),
    [applications],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return applications.filter((row) => {
      if (status !== "all" && row.status !== status) return false;
      if (position !== "all" && row.applyingFor !== position) return false;
      if (qualification !== "all" && row.nursingQualification !== qualification) return false;
      if (experience !== "all" && row.experienceLevel !== experience) return false;
      if (!q) return true;
      return [row.id, row.fullName, row.mobile, row.email, row.city, row.applyingFor, row.nursingQualification]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [applications, query, status, position, qualification, experience]);

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
        <DeskKpi label="Applications" value={String(stats.total)} hint="Open a row for the full file" />
        <DeskKpi label="New" value={String(stats.fresh)} hint="Waiting for review" />
        <DeskKpi label="In pipeline" value={String(stats.pipeline)} hint="Shortlisted to selected" />
        <DeskKpi label="Joined" value={String(stats.joined)} hint="Added to staff" />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted">Open an application for documents, interview notes, and hiring.</p>
        <ViewToggle
          value={layout}
          onChange={setLayout}
          options={[
            { id: "list", label: "List view", icon: List },
            { id: "grid", label: "Grid view", icon: LayoutGrid },
          ]}
        />
      </div>

      <div className="grid gap-3 rounded-xl border border-[var(--line)] bg-white p-3 md:grid-cols-2 xl:grid-cols-5">
        <SearchInput value={query} onChange={setQuery} placeholder="Search name, mobile, email" aria-label="Search applicants" />
        <Select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Application status">
          <option value="all">All statuses</option>
          {CAREER_STATUSES.map((item) => (
            <option key={item} value={item}>
              {CAREER_STATUS_LABEL[item]}
            </option>
          ))}
        </Select>
        <Select value={position} onChange={(e) => setPosition(e.target.value)} aria-label="Role">
          <option value="all">All roles</option>
          {JOB_ROLES.map((item) => (
            <option key={item}>{item}</option>
          ))}
        </Select>
        <Select value={qualification} onChange={(e) => setQualification(e.target.value)} aria-label="Qualification">
          <option value="all">All qualifications</option>
          {NURSING_QUALIFICATIONS.map((item) => (
            <option key={item}>{item}</option>
          ))}
        </Select>
        <Select value={experience} onChange={(e) => setExperience(e.target.value)} aria-label="Experience">
          <option value="all">Fresher and experienced</option>
          <option value="Fresher">Fresher</option>
          <option value="Experienced">Experienced</option>
        </Select>
      </div>

      <div className="overflow-hidden rounded-xl border border-[var(--line)] bg-white">
        {filtered.length === 0 ? (
          <EmptyState title="No applications" description="Try another search or filter." />
        ) : (
          <ul className={layout === "grid" ? "grid gap-2 p-2 sm:grid-cols-2 xl:grid-cols-3" : "divide-y divide-[var(--line)]"}>
            {filtered.map((row) => (
              <li key={row.id}>
                <Link
                  href={`/dashboard/admin/career-applications/${row.id}`}
                  className={
                    layout === "grid"
                      ? "flex h-full flex-col gap-2 rounded-xl border border-[var(--line)] bg-white p-3 transition hover:border-primary hover:bg-[#F7FAF9]"
                      : "flex items-start justify-between gap-3 px-3 py-3 transition hover:bg-[#F7FAF9]"
                  }
                >
                  <div>
                    <p className="text-sm font-semibold text-heading">{row.fullName}</p>
                    <p className="text-xs text-muted">
                      {row.id} · {row.applyingFor} · {row.nursingQualification}
                    </p>
                    <p className="mt-1 text-xs text-muted">
                      {row.experienceLevel}
                      {row.experienceLevel === "Experienced" ? ` · ${row.yearsOfExperience} yrs` : ""} · {row.mobile}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    <Badge tone={tone[row.status]}>{label(row.status)}</Badge>
                    <span className="text-xs font-semibold text-primary">View</span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
