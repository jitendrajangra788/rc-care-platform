"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { STAFF_DUTY_SHIFTS } from "@/lib/schedule";
import type { Staff } from "@/lib/types";
import { reloadAfterSave } from "@/lib/client-refresh";
import { toast } from "@/components/ui/toast";
import { focusOverlay } from "@/components/ui/overlay-focus";

export type StaffRow = Staff & { loginEmail?: string; hasLogin?: boolean };

export const emptyStaffForm = {
  name: "",
  role: "Nurse" as Staff["role"],
  phone: "",
  area: "",
  skills: "",
  status: "available" as Staff["status"],
  email: "",
  password: "",
  dutyShift: "Morning" as NonNullable<Staff["dutyShift"]>,
  salaryMonthly: "20000",
  salaryPerShift: "700",
};

export type StaffFormState = typeof emptyStaffForm;

export function staffToForm(s: StaffRow): StaffFormState {
  return {
    name: s.name,
    role: s.role,
    phone: s.phone,
    area: s.area,
    skills: s.skills.join(", "),
    status: s.status,
    email: s.email || s.loginEmail || "",
    password: "",
    dutyShift: s.dutyShift || "Morning",
    salaryMonthly: String(s.salaryMonthly ?? 20000),
    salaryPerShift: String(s.salaryPerShift ?? 700),
  };
}

export function StaffFormModal({
  open,
  editing,
  onClose,
  afterCreateHref,
}: {
  open: boolean;
  editing: StaffRow | null;
  onClose: () => void;
  afterCreateHref?: (staffId: string) => string;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  const editingRef = useRef(editing);
  const savingRef = useRef(false);
  onCloseRef.current = onClose;
  editingRef.current = editing;
  const [form, setForm] = useState<StaffFormState>(emptyStaffForm);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [created, setCreated] = useState<{
    id: string;
    email: string;
    password: string;
  } | null>(null);
  savingRef.current = saving;

  useEffect(() => {
    if (!open) return;
    setForm(editingRef.current ? staffToForm(editingRef.current) : emptyStaffForm);
    setError("");
    setCreated(null);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const t = window.setTimeout(() => focusOverlay(dialogRef.current, null), 0);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !savingRef.current) onCloseRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.clearTimeout(t);
      window.removeEventListener("keydown", onKey);
    };
  }, [open, editing?.id]);

  if (!open) return null;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    const payload = {
      ...form,
      id: editing?.id,
      salaryMonthly: form.salaryMonthly ? Number(form.salaryMonthly) : undefined,
      salaryPerShift: form.salaryPerShift ? Number(form.salaryPerShift) : undefined,
    };
    const res = await fetch("/api/staff", {
      method: editing ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    setSaving(false);
    if (!res.ok) {
      setError(data.error || "Save failed");
      toast.error("Staff save failed", data.error || "Check required fields");
      return;
    }
    if (!editing && form.password) {
      setCreated({
        id: String(data.staff?.id || ""),
        email: form.email,
        password: form.password,
      });
      toast.success("Staff saved successfully", "Login credentials ready below");
      return;
    }
    toast.success(editing ? "Staff updated successfully" : "Staff saved successfully");
    reloadAfterSave();
  }

  function finishCreate() {
    if (created?.id && afterCreateHref) {
      reloadAfterSave(afterCreateHref(created.id));
      return;
    }
    reloadAfterSave();
  }

  return (
    <div className="fixed inset-0 z-[70] grid place-items-stretch p-0 sm:place-items-center sm:p-6" role="presentation">
      <button
        type="button"
        className="absolute inset-0 bg-[color-mix(in_srgb,var(--heading)_45%,transparent)] backdrop-blur-[2px]"
        aria-label="Close dialog"
        onClick={() => {
          if (saving) return;
          if (created) finishCreate();
          else onClose();
        }}
      />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="staff-form-title"
        className="relative z-10 h-[100dvh] w-full overflow-y-auto overscroll-contain bg-surface px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))] shadow-[var(--shadow-lg)] sm:h-auto sm:max-h-[min(92vh,820px)] sm:max-w-lg sm:rounded-[var(--radius-2xl)] sm:border sm:border-[var(--line)] sm:p-5"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 id="staff-form-title" className="font-display text-lg font-semibold text-heading sm:text-2xl">
            {editing ? "Edit staff" : "Add staff + login"}
          </h2>
          <button
            type="button"
            onClick={() => {
              if (created) finishCreate();
              else onClose();
            }}
            className="rounded-full p-2 text-muted hover:bg-paper-2 hover:text-heading"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {created ? (
          <div className="mt-3 space-y-2 rounded-2xl bg-paper-2 p-4">
            <p className="font-semibold text-mint">Staff created</p>
            <p className="text-sm">Share these login details with the staff member:</p>
            <p className="text-sm">
              <strong>Email:</strong> {created.email}
            </p>
            <p className="text-sm">
              <strong>Password:</strong> {created.password}
            </p>
            <button
              type="button"
              onClick={finishCreate}
              className="rounded-full bg-sea px-4 py-2 text-sm font-semibold text-[var(--sidebar-fg)]"
            >
              Open profile
            </button>
          </div>
        ) : (
          <form onSubmit={onSubmit} className="mt-3 space-y-2">
            <input
              className="field"
              placeholder="Full name *"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              required
            />
            <div className="grid gap-2 sm:grid-cols-2">
              <select
                className="field"
                value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value as Staff["role"] })}
              >
                <option value="Nurse">Nurse</option>
                <option value="Attendant">Attendant</option>
                <option value="Physio">Physio</option>
              </select>
              <select
                className="field"
                value={form.status}
                onChange={(e) =>
                  setForm({ ...form, status: e.target.value as Staff["status"] })
                }
              >
                <option value="available">available</option>
                <option value="on-duty">on-duty</option>
                <option value="leave">leave</option>
              </select>
            </div>
            <label className="block text-sm">
              <span className="mb-1.5 block text-ink-soft">Shift</span>
              <select
                className="field"
                value={form.dutyShift}
                onChange={(e) =>
                  setForm({
                    ...form,
                    dutyShift: e.target.value as NonNullable<Staff["dutyShift"]>,
                  })
                }
              >
                {STAFF_DUTY_SHIFTS.map((shift) => (
                  <option key={shift} value={shift}>
                    {shift}
                  </option>
                ))}
              </select>
            </label>
            <input
              className="field"
              placeholder="Phone *"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              required
            />
            <input
              className="field"
              placeholder="Area"
              value={form.area}
              onChange={(e) => setForm({ ...form, area: e.target.value })}
            />
            <input
              className="field"
              placeholder="Skills (comma separated)"
              value={form.skills}
              onChange={(e) => setForm({ ...form, skills: e.target.value })}
            />
            <div className="grid gap-2 sm:grid-cols-2">
              <input
                className="field"
                type="number"
                min={0}
                placeholder="Monthly salary"
                value={form.salaryMonthly}
                onChange={(e) => {
                  const monthly = Number(e.target.value);
                  setForm({
                    ...form,
                    salaryMonthly: e.target.value,
                    salaryPerShift: monthly > 0 ? String(Math.round(monthly / 30)) : form.salaryPerShift,
                  });
                }}
              />
              <input
                className="field"
                type="number"
                min={0}
                placeholder="Per-shift salary (optional)"
                value={form.salaryPerShift}
                onChange={(e) => setForm({ ...form, salaryPerShift: e.target.value })}
              />
            </div>
            <input
              className="field"
              type="email"
              placeholder="Login email (optional)"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
            <input
              className="field"
              type="text"
              placeholder={editing ? "New password (optional)" : "Login password *"}
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              required={!editing}
            />
            {error ? <p className="text-sm text-danger">{error}</p> : null}
            <button
              type="submit"
              disabled={saving}
              className="w-full rounded-full bg-sea px-4 py-3 text-sm font-semibold text-[var(--sidebar-fg)] disabled:opacity-60"
            >
              {saving ? "Saving..." : editing ? "Update staff" : "Create staff + login"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
