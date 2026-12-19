"use client";

import { FormEvent } from "react";
import type { Booking, Staff } from "@/lib/types";
import { toast } from "@/components/ui/toast";
import { reloadAfterSave } from "@/lib/client-refresh";

async function post(resource: string, payload: Record<string, unknown>) {
  const res = await fetch("/api/extra", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ resource, ...payload }),
  });
  const data = await res.json();
  if (!res.ok) {
    toast.error("Save failed", data.error);
    return false;
  }
  toast.success("Saved successfully");
  reloadAfterSave();
  return true;
}

async function patch(resource: string, payload: Record<string, unknown>) {
  const res = await fetch("/api/extra", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ resource, ...payload }),
  });
  const data = await res.json();
  if (!res.ok) {
    toast.error("Update failed", data.error);
    return false;
  }
  toast.success("Updated successfully");
  reloadAfterSave();
  return true;
}

export function DutyBackupForm({
  booking,
  staff,
}: {
  booking: Booking;
  staff: Staff[];
}) {
  return (
    <form
      className="space-y-2"
      onSubmit={async (e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        await patch("backup", {
          bookingId: booking.id,
          backupStaffId: String(fd.get("backupStaffId") || ""),
        });
      }}
    >
      <label className="text-xs font-semibold text-muted" htmlFor="backupStaffId">
        Backup staff
      </label>
      <select
        id="backupStaffId"
        name="backupStaffId"
        className="field"
        defaultValue={booking.backupStaffId || ""}
      >
        <option value="">Not set</option>
        {staff
          .filter((s) => s.id !== booking.assignedStaffId)
          .map((s) => (
            <option key={s.id} value={s.id}>
              {s.name} · {s.role}
            </option>
          ))}
      </select>
      <button type="submit" className="btn btn-primary btn-sm">
        Save backup
      </button>
      {booking.backupStaffId ? (
        <button
          type="button"
          className="btn btn-outline btn-sm"
          onClick={() => void patch("backup", { bookingId: booking.id, swapToBackup: true })}
        >
          Swap to backup now
        </button>
      ) : null}
    </form>
  );
}

export function SosActions({ id, status }: { id: string; status: string }) {
  if (status === "resolved") return null;
  return (
    <div className="flex flex-wrap gap-2">
      <button
        type="button"
        className="btn btn-outline btn-sm"
        onClick={() => void patch("sos", { id, status: "acknowledged" })}
      >
        Acknowledge
      </button>
      <button
        type="button"
        className="btn btn-primary btn-sm"
        onClick={() => void patch("sos", { id, status: "resolved" })}
      >
        Resolve
      </button>
    </div>
  );
}

export function LeaveActions({ id, status }: { id: string; status: string }) {
  if (status !== "pending") return null;
  return (
    <div className="flex flex-wrap gap-2">
      <button
        type="button"
        className="btn btn-primary btn-sm"
        onClick={() => void patch("leave", { id, status: "approved" })}
      >
        Approve leave
      </button>
      <button
        type="button"
        className="btn btn-outline btn-sm"
        onClick={() => void patch("leave", { id, status: "rejected" })}
      >
        Reject leave
      </button>
    </div>
  );
}

export function AdvanceDeductButton({ id, status }: { id: string; status: string }) {
  return (
    <button
      type="button"
      disabled={status !== "open"}
      className="btn btn-outline btn-sm"
      onClick={() => void patch("advance", { id, status: "deducted" })}
    >
      {status === "open" ? "Mark deducted" : status}
    </button>
  );
}

export function MedicineForm({ bookings }: { bookings: Booking[] }) {
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const ok = await post("med-schedule", {
      bookingId: fd.get("bookingId"),
      medicineName: fd.get("medicineName"),
      dose: fd.get("dose"),
      type: fd.get("type"),
      times: String(fd.get("times") || "")
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean),
      notes: fd.get("notes"),
    });
    if (ok) e.currentTarget.reset();
  }
  return (
    <form onSubmit={submit} className="grid gap-2 rounded-[var(--radius-2xl)] border border-[var(--line)] bg-white p-4 md:grid-cols-2">
      <p className="font-display text-xl md:col-span-2">Add medicine reminder</p>
      <select name="bookingId" className="field" required>
        {bookings.map((b) => (
          <option key={b.id} value={b.id}>
            {b.patientName} · {b.id}
          </option>
        ))}
      </select>
      <input name="medicineName" className="field" placeholder="Medicine name" required />
      <input name="dose" className="field" placeholder="Dose" required />
      <input name="times" className="field" placeholder="Times e.g. 08:00, 20:00" required />
      <select name="type" className="field" defaultValue="tablet">
        <option value="tablet">Tablet</option>
        <option value="injection">Injection</option>
        <option value="syrup">Syrup</option>
        <option value="iv">IV</option>
      </select>
      <button type="submit" className="btn btn-primary">
        Add reminder
      </button>
    </form>
  );
}

export function AdvanceForm({ staff }: { staff: Staff[] }) {
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const ok = await post("advance", {
      staffId: fd.get("staffId"),
      amount: Number(fd.get("amount")),
      reason: fd.get("reason"),
    });
    if (ok) e.currentTarget.reset();
  }
  return (
    <form onSubmit={submit} className="grid gap-2 rounded-[var(--radius-2xl)] border border-[var(--line)] bg-white p-4 md:grid-cols-4">
      <p className="font-display text-xl md:col-span-4">Salary advance</p>
      <select name="staffId" className="field" required>
        {staff.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
      </select>
      <input name="amount" type="number" className="field" placeholder="Amount" required />
      <input name="reason" className="field" placeholder="Reason" />
      <button type="submit" className="btn btn-primary">
        Add advance
      </button>
    </form>
  );
}

export function DoctorForm({ bookings }: { bookings: Booking[] }) {
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const ok = await post("doctor-note", {
      bookingId: fd.get("bookingId"),
      doctorName: fd.get("doctorName"),
      visitDate: fd.get("visitDate"),
      notes: fd.get("notes"),
    });
    if (ok) e.currentTarget.reset();
  }
  return (
    <form onSubmit={submit} className="space-y-2 rounded-[var(--radius-2xl)] border border-[var(--line)] bg-white p-4">
      <p className="font-display text-xl">Doctor visit note</p>
      <select name="bookingId" className="field" required>
        {bookings.map((b) => (
          <option key={b.id} value={b.id}>
            {b.patientName}
          </option>
        ))}
      </select>
      <input name="doctorName" className="field" placeholder="Doctor name" required />
      <input name="visitDate" type="date" className="field" />
      <textarea name="notes" className="field" rows={3} placeholder="Notes" required />
      <button type="submit" className="btn btn-primary">
        Save note
      </button>
    </form>
  );
}

export function CallForm({ bookings }: { bookings: Booking[] }) {
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const ok = await post("call-log", {
      bookingId: fd.get("bookingId"),
      direction: fd.get("direction"),
      summary: fd.get("summary"),
    });
    if (ok) e.currentTarget.reset();
  }
  return (
    <form onSubmit={submit} className="space-y-2 rounded-[var(--radius-2xl)] border border-[var(--line)] bg-white p-4">
      <p className="font-display text-xl">Care call log</p>
      <select name="bookingId" className="field" required>
        {bookings.map((b) => (
          <option key={b.id} value={b.id}>
            {b.patientName}
          </option>
        ))}
      </select>
      <select name="direction" className="field" defaultValue="outbound">
        <option value="outbound">Outbound</option>
        <option value="inbound">Inbound</option>
      </select>
      <input name="summary" className="field" placeholder="Call summary" required />
      <button type="submit" className="btn btn-primary">
        Save call
      </button>
    </form>
  );
}
