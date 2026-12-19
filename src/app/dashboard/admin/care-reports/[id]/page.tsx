import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireOps } from "@/lib/auth";
import { readDb } from "@/lib/db";
import { formatDate, formatDateTime } from "@/lib/format";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { DeskKpi, RecordFacts, SectionNav, clinicalNav } from "@/components/dashboard/DeskUi";

export default async function AdminCareReportDetailPage({
  params,
}: {
  params: Promise<{ id: string }> | { id: string };
}) {
  await requireOps();
  const { id } = await Promise.resolve(params);
  const db = await readDb();
  const report = (db.careReports || []).find((row) => row.id === id);
  if (!report) notFound();
  const patient = (db.patients || []).find((p) => p.id === report.patientId);

  return (
    <div className="dash-stack">
      <PageHeader
        eyebrow="Clinical · Care report"
        title={patient?.name || report.patientId}
        subtitle={`${report.reportType === "complete" ? "Complete report" : "Daily report"} · ${formatDate(report.dutyDate)}`}
        action={
          <Link href="/dashboard/admin/care-plans" className="btn btn-outline btn-sm">
            <ArrowLeft className="h-3.5 w-3.5" /> Care desk
          </Link>
        }
      />
      <SectionNav label="Clinical" items={clinicalNav} />
      <div className="grid grid-cols-2 gap-2 xl:grid-cols-3">
        <DeskKpi label="Duty date" value={formatDate(report.dutyDate)} hint={report.createdByName} />
        <DeskKpi label="Type" value={report.reportType === "complete" ? "Complete" : "Daily"} hint="Report kind" />
        <DeskKpi label="Doctor" value={report.doctorChecked ? "Checked" : "Pending"} hint={report.doctorName || "No review yet"} />
      </div>
      <section className="soft-panel space-y-3 rounded-[var(--radius-2xl)] p-4">
        <h2 className="font-display text-2xl text-heading">Report</h2>
        <p className="text-sm leading-relaxed text-heading">{report.summary}</p>
        <RecordFacts
          rows={[
            {
              label: "Patient",
              value: patient ? (
                <Link href={`/dashboard/admin/patients/${patient.id}`} className="hover:text-primary">
                  {patient.name}
                </Link>
              ) : (
                report.patientId
              ),
            },
            { label: "Condition", value: report.conditionNote || "—" },
            { label: "Vitals", value: report.vitalsNote || "—" },
            { label: "Meds", value: report.medsNote || "—" },
            { label: "Tasks", value: report.tasksDone || "—" },
            { label: "Recorded", value: formatDateTime(report.createdAt) },
          ]}
        />
        {report.attachmentUrl ? (
          <a href={report.attachmentUrl} target="_blank" rel="noreferrer" className="btn btn-outline btn-sm">
            Open attachment
          </a>
        ) : null}
      </section>
    </div>
  );
}
