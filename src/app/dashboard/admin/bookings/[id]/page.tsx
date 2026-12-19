import { notFound } from "next/navigation";
import { requireOps } from "@/lib/auth";
import { readDb } from "@/lib/db";
import { BookingDetail } from "@/components/dashboard/BookingDetail";

function relatedToBooking<T extends { bookingId?: string; patientId?: string }>(
  rows: T[],
  bookingId: string,
  patientId?: string,
) {
  return rows.filter((row) => {
    if (row.bookingId) return row.bookingId === bookingId;
    return Boolean(patientId && row.patientId === patientId);
  });
}

export default async function AdminBookingDetailPage({
  params,
}: {
  params: Promise<{ id: string }> | { id: string };
}) {
  await requireOps();
  const { id } = await Promise.resolve(params);
  const db = await readDb();
  const booking = db.bookings.find((row) => row.id === id);
  if (!booking) notFound();
  const patient =
    db.patients?.find((p) => p.id === booking.patientId) ||
    db.patients?.find((p) => p.name.toLowerCase() === booking.patientName.toLowerCase());
  const invoice = db.invoices.find((i) => i.bookingId === booking.id);
  const attendance = db.attendance
    .filter((a) => a.bookingId === booking.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const payments = (db.payments || [])
    .filter((p) => invoice && p.invoiceId === invoice.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const activities = (db.activities || [])
    .filter(
      (a) =>
        (a.href || "").includes(booking.id) ||
        (a.detail || "").includes(booking.id) ||
        (a.title || "").includes(booking.id),
    )
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 20);

  return (
    <BookingDetail
      booking={booking}
      staff={db.staff}
      patient={patient}
      invoice={invoice}
      attendance={attendance}
      payments={payments}
      carePlans={relatedToBooking(db.carePlans || [], booking.id, patient?.id)}
      vitals={relatedToBooking(db.vitals || [], booking.id, patient?.id).sort((a, b) =>
        b.recordedAt.localeCompare(a.recordedAt),
      )}
      medications={(db.medications || [])
        .filter((m) => m.bookingId === booking.id)
        .sort((a, b) => b.timeGiven.localeCompare(a.timeGiven))}
      careReports={relatedToBooking(db.careReports || [], booking.id, patient?.id).sort((a, b) =>
        b.createdAt.localeCompare(a.createdAt),
      )}
      activities={activities}
      otherBookings={db.bookings.filter(
        (b) =>
          b.id !== booking.id &&
          b.assignedStaffId &&
          b.status !== "completed" &&
          b.status !== "cancelled",
      )}
      leaves={(db.leaves || []).filter((l) => l.status === "approved")}
      availability={db.nurseAvailability || []}
    />
  );
}
