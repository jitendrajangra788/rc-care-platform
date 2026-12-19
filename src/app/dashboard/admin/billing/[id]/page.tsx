import { notFound } from "next/navigation";
import { requireOps } from "@/lib/auth";
import { readDb } from "@/lib/db";
import { InvoiceDetail } from "@/components/billing/InvoiceDetail";

export default async function AdminInvoiceDetailPage({
  params,
}: {
  params: Promise<{ id: string }> | { id: string };
}) {
  await requireOps();
  const { id } = await Promise.resolve(params);
  const db = await readDb();
  const invoice = db.invoices.find((i) => i.id === id);
  if (!invoice) notFound();
  const booking = db.bookings.find((b) => b.id === invoice.bookingId);
  const patient =
    db.patients?.find((p) => p.id === booking?.patientId) ||
    db.patients?.find((p) => p.name.toLowerCase() === invoice.patientName.toLowerCase());
  const payments = (db.payments || [])
    .filter((p) => p.invoiceId === invoice.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return (
    <InvoiceDetail
      invoice={invoice}
      booking={booking}
      patient={patient}
      payments={payments}
    />
  );
}
