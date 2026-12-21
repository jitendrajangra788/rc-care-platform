import { getSession } from "@/lib/auth";
import { readDb } from "@/lib/db";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { FamilyUpdatesList, type FamilyTimelineItem } from "@/components/dashboard/FamilyUpdatesList";

export default async function FamilyUpdatesPage() {
  const user = await getSession();
  const db = await readDb();
  const bookings = db.bookings.filter((b) => b.familyUserId === user?.id);
  const bookingIds = new Set(bookings.map((b) => b.id));
  const patientIds = new Set<string>([
    ...bookings.map((b) => b.patientId).filter((id): id is string => Boolean(id)),
    ...(db.patients || [])
      .filter((p) => user && p.familyUserIds.includes(user.id))
      .map((p) => p.id),
  ]);

  const patientNameFor = (bookingId?: string, patientId?: string) =>
    bookings.find((b) => b.id === bookingId)?.patientName ||
    (db.patients || []).find((p) => p.id === patientId)?.name ||
    bookingId ||
    "Patient";

  const noteItems: FamilyTimelineItem[] = db.careNotes
    .filter((n) => bookingIds.has(n.bookingId))
    .map((n) => ({
      kind: "note",
      id: `note-${n.id}`,
      createdAt: n.createdAt,
      patientName: patientNameFor(n.bookingId),
      nurseName: db.staff.find((s) => s.id === n.nurseId || s.userId === n.nurseId)?.name,
      vitals: n.vitals,
      notes: n.notes,
    }));

  const reportItems: FamilyTimelineItem[] = (db.careReports || [])
    .filter((r) => (r.bookingId && bookingIds.has(r.bookingId)) || patientIds.has(r.patientId))
    .map((r) => {
      const attachments =
        r.attachments && r.attachments.length > 0
          ? r.attachments
          : r.attachmentUrl
            ? [{ url: r.attachmentUrl, name: r.attachmentName || "Report attachment" }]
            : [];
      return {
        kind: "report",
        id: `report-${r.id}`,
        createdAt: r.createdAt,
        patientName: patientNameFor(r.bookingId, r.patientId),
        nurseName: r.createdByName,
        reportType: r.reportType || "daily",
        summary: r.summary,
        vitalsNote: r.vitalsNote,
        medsNote: r.medsNote,
        conditionNote: r.conditionNote,
        tasksDone: r.tasksDone,
        familyUpdate: r.familyUpdate,
        doctorChecked: r.doctorChecked,
        doctorName: r.doctorCheckedByName || r.doctorName,
        doctorRemarks: r.doctorRemarks,
        attachments,
      };
    });

  return (
    <div className="dash-stack">
      <PageHeader
        eyebrow="Family updates"
        title="Daily updates"
        subtitle="Vitals, shift notes, care reports, and attached PDFs shared by the nurse."
      />
      <FamilyUpdatesList items={[...noteItems, ...reportItems]} />
    </div>
  );
}
