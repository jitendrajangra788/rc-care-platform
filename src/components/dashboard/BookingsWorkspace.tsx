"use client";

import {
  FormEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { ANNOUNCE_RELOAD_MS, reloadAfterSave } from "@/lib/client-refresh";
import { notifyEvent } from "@/lib/notification-sound";
import {
  addDays,
  format,
  isSameDay,
  parseISO,
  startOfWeek,
} from "date-fns";
import {
  CalendarDays,
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Clock,
  Crosshair,
  List,
  Moon,
  MapPin,
  Navigation,
  Pencil,
  RefreshCw,
  Search,
  Sparkles,
  Sun,
  Trash2,
  UserRound,
  X,
  type LucideIcon,
} from "lucide-react";
import type {
  Booking,
  BookingStatus,
  CareLocation,
  Patient,
  SessionUser,
  Staff,
} from "@/lib/types";
import { formatCurrency, formatDate, formatPhone } from "@/lib/format";
import {
  autoBookingStatus,
  findAssignmentConflicts,
  todayISO,
  type ScheduleConflict,
} from "@/lib/schedule";
import { cn } from "@/lib/utils";
import { usePagedList } from "@/hooks/usePagedList";
import { toast } from "@/components/ui/toast";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Alert } from "@/components/ui/Alert";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { FormField, Input, Select, Textarea } from "@/components/ui/Input";
import { ListToolbar } from "@/components/ui/ListToolbar";
import { ViewToggle } from "@/components/ui/ViewToggle";
import { Pagination } from "@/components/ui/Pagination";
import { StatusBadge } from "@/components/ui/StatusBadge";
import {
  emptyPatientForm,
  PatientFormFields,
  type PatientFormValues,
} from "@/components/patients/PatientFormFields";

const BookingMap = dynamic(() => import("@/components/dashboard/BookingMap"), {
  ssr: false,
  loading: () => (
    <div className="grid h-56 place-items-center rounded-[var(--radius-xl)] border border-[var(--line)] bg-paper-2 text-sm text-muted">
      Loading map…
    </div>
  ),
});

type Filter = "all" | BookingStatus | "urgent";
type ViewMode = "list" | "roster";
type WizardStep = 1 | 2 | 3;

const careTypes = [
  "Elderly Care",
  "Skilled Nursing",
  "Post-Surgery Nursing",
  "Wound Care",
  "Mother & Baby",
  "Physiotherapy",
  "Critical Bed Care",
  "24hr Nursing",
];

const SHIFT_OPTIONS: {
  value: Booking["shift"];
  label: string;
  start: string;
  end: string;
}[] = [
  { value: "Morning", label: "Morning", start: "07:00", end: "13:00" },
  { value: "Night", label: "Night", start: "19:00", end: "07:00" },
  { value: "Visit", label: "Visit", start: "10:00", end: "12:00" },
  { value: "24hr", label: "24 Hours", start: "08:00", end: "08:00" },
];

function StepCard({
  icon: Icon,
  title,
  description,
  action,
  children,
}: {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="rounded-[var(--radius-xl)] border border-[var(--line)] bg-surface p-3 shadow-[var(--shadow-sm)] sm:p-4">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-2.5">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[var(--radius-lg)] bg-[var(--primary-soft)] text-primary">
            <Icon className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <h3 className="text-[15px] font-semibold text-heading">{title}</h3>
            {description ? (
              <p className="mt-0.5 text-xs text-muted">{description}</p>
            ) : null}
          </div>
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

function Segmented<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string }[];
}) {
  return (
    <div className="inline-flex rounded-full border border-[var(--line)] bg-paper-2 p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={cn(
            "rounded-full px-3.5 py-1.5 text-xs font-semibold transition",
            value === o.value
              ? "bg-surface text-primary shadow-[var(--shadow-sm)]"
              : "text-muted hover:text-heading",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function suggestedRate(shift: Booking["shift"]) {
  if (shift === "24hr") return 2200;
  if (shift === "Night" || shift === "12hr") return 1200;
  if (shift === "10hr") return 1000;
  if (shift === "Visit") return 500;
  return 900;
}

function matchesText(hay: string | undefined, needle: string) {
  const a = (hay || "").trim().toLowerCase();
  const b = needle.trim().toLowerCase();
  return !!a && !!b && (a.includes(b) || b.includes(a));
}

function initials(name: string) {
  return (
    name
      .trim()
      .split(/\s+/)
      .map((w) => w.charAt(0))
      .join("")
      .slice(0, 2)
      .toUpperCase() || "?"
  );
}

function patientKey(b: Pick<Booking, "patientName" | "phone">) {
  const name = b.patientName.trim().toLowerCase();
  const phone = b.phone.replace(/\D/g, "");
  return name ? `${name}|${phone}` : phone;
}

function isManualStatus(s: BookingStatus) {
  return s === "completed" || s === "cancelled";
}

function shiftHours(start: string, end: string) {
  if (!/^\d{2}:\d{2}$/.test(start) || !/^\d{2}:\d{2}$/.test(end)) return null;
  const [sh, sm] = start.split(":").map(Number);
  const [eh, em] = end.split(":").map(Number);
  let mins = eh * 60 + em - (sh * 60 + sm);
  if (mins <= 0) mins += 24 * 60;
  return Math.round((mins / 60) * 10) / 10;
}

const emptyForm = {
  patientId: "",
  patientMode: "existing" as "existing" | "new",
  patient: emptyPatientForm(),
  guardianName: "",
  careType: "Elderly Care",
  shift: "Morning" as Booking["shift"],
  startDate: new Date().toISOString().slice(0, 10),
  endDate: "",
  amount: "",
  priority: "normal" as NonNullable<Booking["priority"]>,
  notes: "",
  assignedStaffId: "",
  status: "pending" as BookingStatus,
  lat: "",
  lng: "",
  geofenceRadiusM: "500",
  sitePin: "",
  locationId: "",
  shiftStartTime: "07:00",
  shiftEndTime: "13:00",
};

function patientToForm(p: Patient): PatientFormValues {
  return {
    name: p.name,
    phone: p.phone,
    age: p.age?.toString() || "",
    gender: p.gender || "Male",
    address: p.address || "",
    area: p.area || "Bhilwara",
    notes: p.notes || "",
  };
}

function bookingTouchesDay(b: Booking, dayIso: string, asOf: string) {
  const from = b.startDate;
  const to =
    b.endDate ||
    (b.status === "active" || b.status === "assigned"
      ? asOf > from
        ? asOf
        : from
      : from);
  return dayIso >= from && dayIso <= to;
}

const STATUS_RANK: Record<BookingStatus, number> = {
  active: 0,
  pending: 1,
  assigned: 2,
  completed: 3,
  cancelled: 4,
};

export function BookingsWorkspace({
  bookings,
  staff,
  locations = [],
  patients = [],
  familyUsers = [],
  initialPatientId,
  initialQuery = "",
  initialNew = false,
}: {
  bookings: Booking[];
  staff: Staff[];
  locations?: CareLocation[];
  patients?: Patient[];
  familyUsers?: SessionUser[];
  initialPatientId?: string;
  initialQuery?: string;
  /** Open the create form on load (e.g. from a "New booking" link). */
  initialNew?: boolean;
}) {
  const [items, setItems] = useState<Booking[]>(bookings);
  const [staffList, setStaffList] = useState<Staff[]>(staff);
  const [syncing, setSyncing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [query, setQuery] = useState(initialQuery);
  const [filter, setFilter] = useState<Filter>("all");
  const [view, setView] = useState<ViewMode>("list");
  const [open, setOpen] = useState(false);
  const [wizardStep, setWizardStep] = useState<WizardStep>(1);
  const [editing, setEditing] = useState<Booking | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [patientSearch, setPatientSearch] = useState("");
  const [staffSearch, setStaffSearch] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [conflicts, setConflicts] = useState<ScheduleConflict[]>([]);
  const [gpsBusy, setGpsBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<Booking | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [rosterAnchor, setRosterAnchor] = useState(() =>
    parseISO(todayISO() + "T12:00:00"),
  );

  useEffect(() => {
    setItems(bookings);
  }, [bookings]);

  useEffect(() => {
    setStaffList(staff);
  }, [staff]);

  const syncBookings = useCallback(async (silent = true) => {
    if (!silent) setSyncing(true);
    try {
      const res = await fetch("/api/bookings", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.bookings)) setItems(data.bookings);
      if (Array.isArray(data.staff)) setStaffList(data.staff);
    } catch {
      // Keep current list on transient network error.
    } finally {
      if (!silent) setSyncing(false);
    }
  }, []);

  // Auto-sync every 30s when tab is visible and modal is closed.
  useEffect(() => {
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible" && !open) {
        void syncBookings(true);
      }
    }, 30000);
    return () => window.clearInterval(id);
  }, [open, syncBookings]);

  useEffect(() => {
    if (!initialPatientId) return;
    const p = patients.find((x) => x.id === initialPatientId);
    if (!p) return;
    const id = window.setTimeout(() => {
      setEditing(null);
      setForm({
        ...emptyForm,
        patientId: p.id,
        patientMode: "existing",
        patient: patientToForm(p),
        notes: p.notes || "",
      });
      setPatientSearch("");
      setWizardStep(1);
      setConflicts([]);
      setError("");
      setOpen(true);
    }, 0);
    return () => window.clearTimeout(id);
  }, [initialPatientId, patients]);

  useEffect(() => {
    if (!initialQuery) return;
    const id = window.setTimeout(() => {
      setQuery(initialQuery);
    }, 0);
    return () => window.clearTimeout(id);
  }, [initialQuery]);

  useEffect(() => {
    if (!initialNew || initialPatientId) return;
    const id = window.setTimeout(() => {
      setEditing(null);
      setForm({
        ...emptyForm,
        patientMode: patients.length ? "existing" : "new",
        patientId: "",
        patient: emptyPatientForm(),
      });
      setPatientSearch("");
      setWizardStep(1);
      setConflicts([]);
      setError("");
      setOpen(true);
    }, 0);
    return () => window.clearTimeout(id);
    // Open once on load only — not when the patient list refreshes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialNew, initialPatientId]);

  const counts = useMemo(() => {
    return {
      all: items.length,
      pending: items.filter((b) => b.status === "pending").length,
      assigned: items.filter((b) => b.status === "assigned").length,
      active: items.filter((b) => b.status === "active").length,
      completed: items.filter((b) => b.status === "completed").length,
      urgent: items.filter((b) => b.priority === "urgent").length,
    };
  }, [items]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items
      .filter((b) => {
        const matchQ =
          !q ||
          b.patientName.toLowerCase().includes(q) ||
          b.id.toLowerCase().includes(q) ||
          b.phone.includes(q) ||
          b.area.toLowerCase().includes(q) ||
          b.careType.toLowerCase().includes(q);
        const matchF =
          filter === "all"
            ? true
            : filter === "urgent"
              ? b.priority === "urgent"
              : b.status === filter;
        return matchQ && matchF;
      })
      .sort((a, b) => {
        const urgDiff =
          (b.priority === "urgent" ? 1 : 0) - (a.priority === "urgent" ? 1 : 0);
        if (urgDiff !== 0) return urgDiff;
        const rankDiff = STATUS_RANK[a.status] - STATUS_RANK[b.status];
        if (rankDiff !== 0) return rankDiff;
        return (b.createdAt || "").localeCompare(a.createdAt || "");
      });
  }, [items, query, filter]);

  const teamByPatient = useMemo(() => {
    const map = new Map<string, Booking[]>();
    for (const b of items) {
      if (b.status === "cancelled" || b.status === "completed") continue;
      const key = patientKey(b);
      if (!key) continue;
      map.set(key, [...(map.get(key) || []), b]);
    }
    return map;
  }, [items]);

  const { page, pageCount, pageSize, rows, setPage, setPageSize, resetPage } =
    usePagedList(filtered, 10);

  const patientMatches = useMemo(() => {
    const q = patientSearch.trim().toLowerCase();
    if (!q) return patients.slice(0, 12);
    return patients
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.phone.includes(q) ||
          (p.area || "").toLowerCase().includes(q) ||
          p.id.toLowerCase().includes(q),
      )
      .slice(0, 20);
  }, [patients, patientSearch]);

  const asOf = todayISO();
  const rosterDays = useMemo(() => {
    const start = startOfWeek(rosterAnchor, { weekStartsOn: 1 });
    return Array.from({ length: 7 }, (_, i) => addDays(start, i));
  }, [rosterAnchor]);

  const draftBooking = useMemo<Booking>(() => {
    const latNum = form.lat ? Number(form.lat) : undefined;
    const lngNum = form.lng ? Number(form.lng) : undefined;
    return {
      id: editing?.id || "DRAFT",
      patientName: form.patient.name || "Patient",
      patientId: form.patientMode === "existing" ? form.patientId || undefined : undefined,
      phone: form.patient.phone || "",
      address: form.patient.address || "",
      area: form.patient.area || "",
      careType: form.careType,
      shift: form.shift,
      startDate: form.startDate,
      endDate: form.endDate || undefined,
      shiftStartTime: form.shiftStartTime || undefined,
      shiftEndTime: form.shiftEndTime || undefined,
      status: form.status,
      assignedStaffId: form.assignedStaffId,
      amount: form.amount ? Number(form.amount) : 0,
      createdAt: editing?.createdAt || new Date().toISOString(),
      lat: Number.isFinite(latNum) ? latNum : undefined,
      lng: Number.isFinite(lngNum) ? lngNum : undefined,
      geofenceRadiusM: form.geofenceRadiusM ? Number(form.geofenceRadiusM) : 500,
      priority: form.priority,
    };
  }, [form, editing]);

  const previewConflicts = useMemo(() => {
    if (!form.assignedStaffId) return [] as ScheduleConflict[];
    return findAssignmentConflicts({
      staffId: form.assignedStaffId,
      booking: draftBooking,
      bookings: items,
      leaves: [],
      availability: [],
    });
  }, [form.assignedStaffId, draftBooking, items]);

  const effectiveRate = form.amount ? Number(form.amount) : suggestedRate(form.shift);
  const durationDays =
    form.startDate && form.endDate && form.endDate >= form.startDate
      ? Math.round(
          (parseISO(form.endDate).getTime() - parseISO(form.startDate).getTime()) /
            86400000,
        ) + 1
      : null;
  const formAutoStatus = isManualStatus(form.status)
    ? form.status
    : autoBookingStatus({
        status: "pending",
        assignedStaffId: form.assignedStaffId || undefined,
        startDate: form.startDate,
        endDate: form.endDate || undefined,
      });

  const mapLat = form.lat ? Number(form.lat) : NaN;
  const mapLng = form.lng ? Number(form.lng) : NaN;
  const hasMapCoords = Number.isFinite(mapLat) && Number.isFinite(mapLng);

  const readinessChecks: [string, boolean][] = [
    ["Patient name & phone", !!form.patient.name.trim() && !!form.patient.phone.trim()],
    ["Care address", !!form.patient.address.trim()],
    ["Care type & shift", !!form.careType && !!form.shift],
    ["Start date", !!form.startDate],
    ["GPS location", hasMapCoords],
    ["Staff assigned", !!form.assignedStaffId],
  ];
  const readiness = Math.round(
    (readinessChecks.filter(([, ok]) => ok).length / readinessChecks.length) * 100,
  );

  function openCreate() {
    setEditing(null);
    setForm({
      ...emptyForm,
      patientMode: patients.length ? "existing" : "new",
      patientId: "",
      patient: emptyPatientForm(),
    });
    setPatientSearch("");
    setWizardStep(1);
    setConflicts([]);
    setError("");
    setOpen(true);
  }

  function selectPatient(patientId: string) {
    if (!patientId) {
      setForm((f) => ({
        ...f,
        patientId: "",
        patientMode: "new",
        patient: emptyPatientForm(),
      }));
      return;
    }
    const p = patients.find((x) => x.id === patientId);
    if (!p) return;
    setForm((f) => ({
      ...f,
      patientId: p.id,
      patientMode: "existing",
      patient: patientToForm(p),
      notes: f.notes || p.notes || "",
    }));
  }

  function openEdit(b: Booking) {
    setEditing(b);
    const linked = b.patientId ? patients.find((p) => p.id === b.patientId) : undefined;
    // Care site address/GPS live on the booking — prefer them over stale CRM rows.
    const basePatient = linked
      ? patientToForm(linked)
      : {
          name: b.patientName,
          phone: b.phone,
          age: b.patientAge?.toString() || "",
          gender: b.gender || "Male",
          address: "",
          area: "Bhilwara",
          notes: b.notes || "",
        };
    setForm({
      patientId: b.patientId || linked?.id || "",
      patientMode: b.patientId || linked ? "existing" : "new",
      patient: {
        ...basePatient,
        name: b.patientName || basePatient.name,
        phone: b.phone || basePatient.phone,
        age: b.patientAge?.toString() || basePatient.age,
        gender: b.gender || basePatient.gender,
        address: b.address || basePatient.address,
        area: b.area || basePatient.area || "Bhilwara",
        notes: b.notes || basePatient.notes,
      },
      guardianName: b.guardianName || "",
      careType: b.careType,
      shift: b.shift,
      startDate: b.startDate,
      endDate: b.endDate || "",
      shiftStartTime:
        b.shiftStartTime || SHIFT_OPTIONS.find((o) => o.value === b.shift)?.start || "08:00",
      shiftEndTime:
        b.shiftEndTime || SHIFT_OPTIONS.find((o) => o.value === b.shift)?.end || "20:00",
      amount: String(b.amount),
      priority: b.priority || "normal",
      notes: b.notes || "",
      assignedStaffId: b.assignedStaffId || "",
      status: b.status,
      lat: typeof b.lat === "number" ? String(b.lat) : "",
      lng: typeof b.lng === "number" ? String(b.lng) : "",
      geofenceRadiusM: String(b.geofenceRadiusM || 500),
      sitePin: b.sitePin || "",
      locationId:
        locations.find(
          (l) =>
            typeof b.lat === "number" &&
            typeof b.lng === "number" &&
            Math.abs(l.lat - b.lat) < 0.0002 &&
            Math.abs(l.lng - b.lng) < 0.0002,
        )?.id || "",
    });
    setPatientSearch(linked?.name || b.patientName || "");
    setWizardStep(1);
    setConflicts([]);
    setError("");
    setOpen(true);
  }

  /** Second nurse for the same patient = a linked duty booking on the opposite shift. */
  function openAddNurse(b: Booking) {
    openEdit(b);
    const taken = new Set(
      (teamByPatient.get(patientKey(b)) || []).map((x) => x.shift),
    );
    const next =
      SHIFT_OPTIONS.find((o) => o.value !== b.shift && !taken.has(o.value) && o.value !== "Visit") ||
      SHIFT_OPTIONS.find((o) => o.value === b.shift)!;
    const today = todayISO();
    setEditing(null);
    setForm((f) => ({
      ...f,
      assignedStaffId: "",
      status: "pending",
      shift: next.value,
      shiftStartTime: next.start,
      shiftEndTime: next.end,
      startDate: b.startDate > today ? b.startDate : today,
      sitePin: "",
    }));
    setWizardStep(2);
    toast.success(
      "Add nurse",
      `${b.patientName} · ${next.label} shift — pick a nurse on the next step.`,
    );
  }

  function setCareGps(lat: number, lng: number) {
    setForm((f) => ({
      ...f,
      lat: lat.toFixed(6),
      lng: lng.toFixed(6),
      locationId: "",
    }));
    toast.success("Care GPS updated", `${lat.toFixed(5)}, ${lng.toFixed(5)}`);
  }

  function applyLocation(locationId: string) {
    const loc = locations.find((l) => l.id === locationId);
    if (!loc) {
      setForm((f) => ({ ...f, locationId: "" }));
      return;
    }
    setForm((f) => ({
      ...f,
      locationId: loc.id,
      patient: {
        ...f.patient,
        address: loc.address || f.patient.address,
        area: loc.city || f.patient.area || "Bhilwara",
      },
      lat: String(loc.lat),
      lng: String(loc.lng),
      geofenceRadiusM: String(loc.geofenceRadiusM || 500),
    }));
    toast.success("Care location applied", loc.locationName);
  }

  function detectGps() {
    if (!navigator.geolocation) {
      toast.error("GPS not available", "Browser geolocation unsupported");
      return;
    }
    setGpsBusy(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsBusy(false);
        setCareGps(pos.coords.latitude, pos.coords.longitude);
      },
      (err) => {
        setGpsBusy(false);
        toast.error("GPS failed", err.message || "Allow location permission");
      },
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 },
    );
  }

  function validateStep(step: WizardStep): string | null {
    if (step === 1) {
      if (form.patientMode === "existing" && !form.patientId) {
        return "Search and select a CRM patient, or switch to New patient.";
      }
      if (!form.patient.name.trim() || !form.patient.phone.trim()) {
        return "Patient name and phone are required.";
      }
      if (!form.patient.address.trim()) {
        return "Care address is required (same field as Patients CRM).";
      }
      return null;
    }
    if (step === 2) {
      if (!form.careType || !form.shift || !form.startDate) {
        return "Care type, shift, and start date are required.";
      }
      if (form.endDate && form.endDate < form.startDate) {
        return "End date cannot be before start date (or leave it empty).";
      }
      return null;
    }
    if (!form.lat || !form.lng) {
      return "Select a care location or set GPS latitude / longitude for attendance.";
    }
    if (form.sitePin && (form.sitePin.length < 4 || form.sitePin.length > 6)) {
      return "Site PIN must be 4–6 digits (or leave empty). Geofence meters is a separate field.";
    }
    return null;
  }

  function goNext() {
    const err = validateStep(wizardStep);
    if (err) {
      setError(err);
      toast.error("Complete this step", err);
      return;
    }
    setError("");
    if (wizardStep === 2) {
      autoMatchLocation();
      if (!editing && !form.assignedStaffId && recommendedStaffId) {
        pickStaff(recommendedStaffId);
        toast.success(
          "Staff auto-selected",
          `${staffList.find((s) => s.id === recommendedStaffId)?.name || "Recommended staff"} — change or choose Assign later.`,
        );
      }
    }
    // Defer step change so the Next click cannot land on "Update booking"
    // after the button swaps under the cursor.
    window.setTimeout(() => {
      setWizardStep((s) => (s < 3 ? ((s + 1) as WizardStep) : s));
    }, 0);
  }

  function goBack() {
    setError("");
    setWizardStep((s) => (s > 1 ? ((s - 1) as WizardStep) : s));
  }

  /** Block Enter / implicit submit — wizard save only via Update button click. */
  function onSubmit(e: FormEvent) {
    e.preventDefault();
  }

  async function saveBooking(force = false) {
    if (saving) return;
    setSaving(true);
    setError("");
    setConflicts([]);
    const stepErr = validateStep(1) || validateStep(2) || validateStep(3);
    if (stepErr) {
      setSaving(false);
      setError(stepErr);
      if (stepErr.includes("patient") || stepErr.includes("address") || stepErr.includes("CRM")) {
        setWizardStep(1);
      } else if (
        stepErr.includes("Care type") ||
        stepErr.includes("shift") ||
        stepErr.includes("End date")
      ) {
        setWizardStep(2);
      } else {
        setWizardStep(3);
      }
      toast.error("Check the form", stepErr);
      return;
    }
    const latNum = form.lat.trim() ? Number(form.lat) : NaN;
    const lngNum = form.lng.trim() ? Number(form.lng) : NaN;
    // Always send locationId (null clears allotment) so PATCH sees the key.
    const locationId = form.locationId || null;
    const payload = {
      id: editing?.id,
      patientId: form.patientMode === "existing" ? form.patientId || undefined : undefined,
      patientName: form.patient.name,
      guardianName: form.guardianName,
      phone: form.patient.phone,
      patientAge: form.patient.age ? Number(form.patient.age) : undefined,
      gender: form.patient.gender as Booking["gender"],
      careType: form.careType,
      shift: form.shift,
      startDate: form.startDate,
      endDate: form.endDate || (editing ? null : undefined),
      shiftStartTime: form.shiftStartTime || undefined,
      shiftEndTime: form.shiftEndTime || undefined,
      address: form.patient.address.trim(),
      area: form.patient.area.trim(),
      amount: form.amount ? Number(form.amount) : undefined,
      priority: form.priority,
      notes: form.notes || form.patient.notes,
      assignedStaffId: form.assignedStaffId || undefined,
      clearStaff: editing ? !form.assignedStaffId : undefined,
      status: form.status,
      lat: Number.isFinite(latNum) ? latNum : undefined,
      lng: Number.isFinite(lngNum) ? lngNum : undefined,
      geofenceRadiusM: form.geofenceRadiusM ? Number(form.geofenceRadiusM) : 500,
      sitePin: form.sitePin.trim() || "",
      locationId,
      force: force || undefined,
    };

    const res = await fetch("/api/bookings", {
      method: editing ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    setSaving(false);
    if (!res.ok) {
      const apiConflicts = Array.isArray(data.conflicts)
        ? (data.conflicts as ScheduleConflict[])
        : [];
      setConflicts(apiConflicts);
      setError(data.error || "Save failed");
      if (apiConflicts.length || res.status === 409) {
        setWizardStep(3);
        toast.error("Schedule conflict", data.error || "Staff assignment overlaps another duty");
      } else {
        toast.error("Booking save failed", data.error || "Please check the form");
      }
      return;
    }
    setOpen(false);
    toast.success(
      editing ? "Booking updated" : "Booking created",
      [
        data.booking?.id,
        form.assignedStaffId && form.locationId ? "site allotted to staff" : null,
      ]
        .filter(Boolean)
        .join(" · ") || undefined,
    );
    if (form.assignedStaffId && form.assignedStaffId !== editing?.assignedStaffId) {
      notifyEvent("duty", { dedupeKey: `assign-${data.booking?.id}-${form.assignedStaffId}` });
      reloadAfterSave(undefined, ANNOUNCE_RELOAD_MS);
      return;
    }
    reloadAfterSave();
  }

  async function confirmDeleteBooking() {
    if (!confirmDelete) return;
    setDeleteBusy(true);
    const id = confirmDelete.id;
    const res = await fetch(
      `/api/bookings?id=${encodeURIComponent(id)}`,
      { method: "DELETE" },
    );
    setDeleteBusy(false);
    if (!res.ok) {
      const data = await res.json();
      toast.error("Delete failed", data.error);
      return;
    }
    setItems((prev) => prev.filter((b) => b.id !== id));
    toast.success("Booking deleted", id);
    setConfirmDelete(null);
  }

  async function quickStatus(id: string, status: BookingStatus) {
    setBusyId(id);
    const res = await fetch("/api/bookings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status }),
    });
    setBusyId(null);
    const data = await res.json();
    if (!res.ok) {
      toast.error("Status update failed", data.error);
      return;
    }
    setItems((prev) =>
      prev.map((b) => (b.id === id ? (data.booking ?? { ...b, status }) : b)),
    );
    toast.success("Status updated", `${id} → ${status}`);
  }

  const availableStaff = useMemo(
    () => staffList.filter((s) => s.status !== "leave"),
    [staffList],
  );

  const rankedStaff = useMemo(() => {
    const draft = { ...draftBooking };
    return availableStaff
      .map((s) => {
        const conflicts = findAssignmentConflicts({
          staffId: s.id,
          booking: { ...draft, assignedStaffId: s.id },
          bookings: items,
          leaves: [],
          availability: [],
        }).length;
        const pastShifts = Array.from(
          new Set(
            items
              .filter((b) => b.assignedStaffId === s.id && b.status !== "cancelled")
              .map((b) => b.shift),
          ),
        );
        const staffShift =
          s.dutyShift || (pastShifts.length === 1 ? pastShifts[0] : "");
        const exactShift = !!staffShift && staffShift === form.shift;
        const shiftFit =
          !staffShift ||
          exactShift ||
          staffShift === "24hr" ||
          form.shift === "24hr";
        const areaFit = matchesText(s.area, form.patient.area);
        const score =
          (conflicts ? -100 : 0) +
          (s.status === "available" ? 20 : 0) +
          (exactShift ? 30 : shiftFit ? 15 : -30) +
          (areaFit ? 10 : 0) +
          (s.rating || 0) * 2;
        return { staff: s, conflicts, shiftFit, exactShift, staffShift, areaFit, score };
      })
      .sort((a, c) => c.score - a.score);
  }, [availableStaff, draftBooking, items, form.shift, form.patient.area]);

  const recommendedStaffId =
    rankedStaff[0] && rankedStaff[0].conflicts === 0 ? rankedStaff[0].staff.id : "";

  const staffMatches = useMemo(() => {
    const q = staffSearch.trim().toLowerCase();
    return rankedStaff
      .filter(
        ({ staff: s, staffShift }) =>
          !q ||
          s.name.toLowerCase().includes(q) ||
          s.role.toLowerCase().includes(q) ||
          (s.area || "").toLowerCase().includes(q) ||
          (staffShift || "any shift").toLowerCase().includes(q),
      )
      .sort((a, c) => {
        const aSel = a.staff.id === form.assignedStaffId ? 1 : 0;
        const cSel = c.staff.id === form.assignedStaffId ? 1 : 0;
        if (aSel !== cSel) return cSel - aSel;
        if (!!a.conflicts !== !!c.conflicts) return a.conflicts ? 1 : -1;
        if (a.exactShift !== c.exactShift) return a.exactShift ? -1 : 1;
        if (a.shiftFit !== c.shiftFit) return a.shiftFit ? -1 : 1;
        return c.score - a.score;
      });
  }, [rankedStaff, staffSearch, form.assignedStaffId]);

  function autoMatchLocation() {
    if (form.lat && form.lng) return;
    const loc = locations.find(
      (l) =>
        matchesText(l.address, form.patient.address) ||
        matchesText(l.locationName, form.patient.name),
    );
    if (loc) applyLocation(loc.id);
  }

  function pickStaff(staffId: string) {
    setForm((f) => ({
      ...f,
      assignedStaffId: staffId,
      status: isManualStatus(f.status) ? f.status : staffId ? "assigned" : "pending",
    }));
  }

  function findBestStaff(b: Booking): Staff | undefined {
    const ranked = [...availableStaff].sort((a, c) => {
      const aAvail = a.status === "available" ? 0 : 1;
      const cAvail = c.status === "available" ? 0 : 1;
      return aAvail - cAvail;
    });
    return ranked.find(
      (s) =>
        findAssignmentConflicts({
          staffId: s.id,
          booking: b,
          bookings: items,
          leaves: [],
          availability: [],
        }).length === 0,
    );
  }

  async function quickAssignStaff(b: Booking, staffId: string) {
    setBusyId(b.id);
    const nextStatus: BookingStatus = staffId
      ? b.status === "pending"
        ? "assigned"
        : b.status
      : b.status === "assigned"
        ? "pending"
        : b.status;
    const res = await fetch("/api/bookings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: b.id,
        assignedStaffId: staffId || undefined,
        clearStaff: !staffId,
        status: nextStatus,
      }),
    });
    setBusyId(null);
    const data = await res.json();
    if (!res.ok) {
      toast.error("Assignment failed", data.error || "Schedule conflict");
      return;
    }
    setItems((prev) =>
      prev.map((x) =>
        x.id === b.id
          ? (data.booking ?? {
              ...x,
              assignedStaffId: staffId || undefined,
              status: nextStatus,
            })
          : x,
      ),
    );
    const staffName = staffList.find((s) => s.id === staffId)?.name;
    if (staffId) {
      notifyEvent("duty", { dedupeKey: `assign-${b.id}-${staffId}` });
      toast.success("Staff assigned", `${b.id} → ${staffName || staffId}`);
    } else {
      toast.success("Staff unassigned", b.id);
    }
  }

  async function autoAssignBooking(b: Booking) {
    const match = findBestStaff(b);
    if (!match) {
      toast.error("No conflict-free staff", "All active staff have overlapping duties.");
      return;
    }
    await quickAssignStaff(b, match.id);
  }

  const assignedStaffName =
    staffList.find((s) => s.id === form.assignedStaffId)?.name || "Unassigned";
  const shownConflicts = conflicts.length ? conflicts : previewConflicts;

  return (
    <div className="dash-stack">
      <PageHeader
        eyebrow="Operations desk"
        title="Bookings"
        subtitle="Auto-synced duty pipeline with 1-click staff assignment and live status updates."
        action={
          <div className="hidden items-center gap-2 sm:flex">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => void syncBookings(false)}
              disabled={syncing}
              title="Auto-syncs every 30s"
            >
              <RefreshCw className={cn("h-3.5 w-3.5", syncing && "animate-spin")} />
              <span className="hidden sm:inline">Live</span>
            </Button>
            <button type="button" onClick={openCreate} className="btn btn-primary shrink-0 whitespace-nowrap">
              <CalendarPlus className="h-4 w-4 shrink-0" /> New booking
            </button>
          </div>
        }
      />

      <div className="flex gap-1.5 overflow-x-auto pb-0.5 sm:grid sm:grid-cols-5 sm:overflow-visible sm:pb-0">
        {(
          [
            ["all", "All", counts.all],
            ["pending", "Pending", counts.pending],
            ["assigned", "Assigned", counts.assigned],
            ["active", "Active", counts.active],
            ["completed", "Completed", counts.completed],
          ] as const
        ).map(([key, label, value]) => (
          <button
            key={key}
            type="button"
            onClick={() => {
              setFilter(key);
              resetPage();
            }}
            className={cn(
              "flex shrink-0 items-center justify-between gap-2.5 rounded-[var(--radius-lg)] border px-3 py-2 text-left transition sm:shrink",
              filter === key
                ? "border-primary bg-primary text-[var(--sidebar-fg)] shadow-[var(--shadow-sm)]"
                : "border-[var(--line)] bg-surface hover:bg-paper-2",
            )}
          >
            <span
              className={cn(
                "text-[11px] font-semibold uppercase tracking-[0.12em]",
                filter === key ? "text-[var(--sidebar-fg)]/80" : "text-muted",
              )}
            >
              {label}
            </span>
            <span className="font-display text-lg leading-none">{value}</span>
          </button>
        ))}
      </div>

      <ListToolbar
        query={query}
        onQueryChange={(v) => {
          setQuery(v);
          resetPage();
        }}
        placeholder="Search patient, booking ID, phone, area, care type..."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {counts.urgent > 0 ? (
              <button
                type="button"
                onClick={() => {
                  setFilter(filter === "urgent" ? "all" : "urgent");
                  resetPage();
                }}
                className={cn(
                  "btn btn-sm",
                  filter === "urgent" ? "btn-primary" : "btn-outline",
                )}
              >
                Urgent ({counts.urgent})
              </button>
            ) : null}
            <ViewToggle
              value={view}
              onChange={setView}
              options={[
                { id: "list", label: "List view", icon: List },
                { id: "roster", label: "Calendar roster view", icon: CalendarDays },
              ]}
            />
          </div>
        }
      />

      {view === "list" ? (
        <div className="space-y-2">
          {filtered.length === 0 ? (
            <EmptyState
              title="No bookings found"
              description="Try another filter, or create a new booking to start a care duty."
              actionLabel="New booking"
              onAction={openCreate}
            />
          ) : (
            rows.map((b) => {
              const nurse = staffList.find((s) => s.id === b.assignedStaffId);
              const isBusy = busyId === b.id;
              const teammates = (teamByPatient.get(patientKey(b)) || []).filter(
                (x) => x.id !== b.id,
              );
              const isClosed = b.status === "completed" || b.status === "cancelled";
              return (
                <article
                  key={b.id}
                  className={cn(
                    "soft-panel overflow-hidden rounded-[var(--radius-xl)] border-l-4 transition hover:border-primary/40 hover:shadow-[var(--shadow-md)]",
                    b.priority === "urgent"
                      ? "border-l-danger"
                      : b.status === "active"
                        ? "border-l-success"
                        : b.status === "pending"
                          ? "border-l-warning"
                          : b.status === "assigned"
                            ? "border-l-primary"
                            : "border-l-[var(--line)]",
                  )}
                >
                  <div className="flex items-center gap-3 px-3 py-3 sm:px-4">
                    <span className="hidden h-10 w-10 shrink-0 place-items-center rounded-full bg-[var(--primary-soft)] text-sm font-semibold text-primary sm:grid">
                      {initials(b.patientName)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex min-w-0 flex-wrap items-center gap-2">
                          <Link
                            href={`/dashboard/admin/bookings/${b.id}`}
                            className="font-name text-base font-semibold text-heading hover:text-primary"
                          >
                            {b.patientName}
                          </Link>
                          <StatusBadge status={b.status} />
                          {b.priority === "urgent" ? (
                            <Badge tone="danger">Urgent</Badge>
                          ) : null}
                          <span className="rounded bg-paper-2 px-1.5 py-0.5 text-[11px] font-medium text-muted">
                            {b.id}
                          </span>
                          <span className="text-xs font-medium text-heading">
                            {b.careType}
                          </span>
                          <span className="text-xs text-muted">
                            {formatPhone(b.phone)}
                          </span>
                        </div>
                        <div className="flex w-full items-center gap-1.5 sm:w-auto">
                          <span className="mr-auto rounded-[var(--radius-md)] bg-paper-2 px-2.5 py-1 text-sm font-semibold text-heading sm:mr-2">
                            {formatCurrency(b.amount)}
                            <span className="text-[11px] font-normal text-muted">/day</span>
                          </span>
                          <Link
                            href={`/dashboard/admin/bookings/${b.id}`}
                            className="btn btn-outline btn-sm"
                          >
                            View
                          </Link>
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => openEdit(b)}
                            aria-label={`Edit ${b.id}`}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-danger"
                            onClick={() => setConfirmDelete(b)}
                            aria-label={`Delete ${b.id}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>

                      <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
                        <span className="inline-flex items-center gap-1.5 font-medium text-heading">
                          <Clock className="h-3.5 w-3.5 shrink-0 text-primary" />
                          {SHIFT_OPTIONS.find((o) => o.value === b.shift)?.label || b.shift}
                          {b.shiftStartTime && b.shiftEndTime
                            ? ` · ${b.shiftStartTime}–${b.shiftEndTime}`
                            : ""}
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <CalendarDays className="h-3.5 w-3.5 shrink-0 text-primary" />
                          {formatDate(b.startDate)}
                          {b.endDate ? ` → ${formatDate(b.endDate)}` : " → Ongoing"}
                        </span>
                        <span className="inline-flex min-w-0 items-center gap-1.5">
                          <MapPin className="h-3.5 w-3.5 shrink-0 text-primary" />
                          <span className="truncate">
                            {b.address}
                            {b.area ? ` · ${b.area}` : ""}
                          </span>
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)] bg-paper-2/40 px-3 py-2 sm:px-4">
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <span className="text-[10px] font-semibold uppercase tracking-wide text-muted">
                        Duty team
                      </span>
                      <span
                        className={cn(
                          "inline-flex items-center gap-2 rounded-full border bg-surface py-1 pl-1 pr-1.5",
                          nurse ? "border-primary/40" : "border-dashed border-warning/60",
                        )}
                      >
                        <span
                          className={cn(
                            "grid h-6 w-6 place-items-center rounded-full text-[10px] font-semibold",
                            nurse
                              ? "bg-primary text-[var(--sidebar-fg)]"
                              : "bg-[var(--warning-soft)] text-warning",
                          )}
                        >
                          {nurse ? initials(nurse.name) : "?"}
                        </span>
                        <select
                          aria-label={`Assign staff for ${b.patientName}`}
                          value={b.assignedStaffId || ""}
                          disabled={isBusy || isClosed}
                          onChange={(e) => void quickAssignStaff(b, e.target.value)}
                          className={cn(
                            "max-w-[9.5rem] bg-transparent text-xs font-semibold outline-none",
                            nurse ? "text-heading" : "text-warning",
                          )}
                        >
                          <option value="">Unassigned</option>
                          {availableStaff.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name}
                            </option>
                          ))}
                        </select>
                        <span
                          className={cn(
                            "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide",
                            b.shift === "Morning"
                              ? "bg-[var(--warning-soft)] text-warning"
                              : b.shift === "Night"
                                ? "bg-[var(--primary-soft)] text-primary"
                                : b.shift === "Visit"
                                  ? "bg-[var(--success-soft)] text-success"
                                  : "bg-paper-2 text-heading",
                          )}
                        >
                          {b.shift === "Morning" ? (
                            <Sun className="h-3 w-3" />
                          ) : b.shift === "Night" ? (
                            <Moon className="h-3 w-3" />
                          ) : (
                            <Clock className="h-3 w-3" />
                          )}
                          {SHIFT_OPTIONS.find((o) => o.value === b.shift)?.label || b.shift}
                        </span>
                      </span>
                      {teammates.map((t) => {
                        const tn = staffList.find((s) => s.id === t.assignedStaffId);
                        return (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => openEdit(t)}
                            title={`${t.id} · ${t.shift} · open this duty`}
                            className="inline-flex items-center gap-2 rounded-full border border-[var(--line)] bg-surface py-1 pl-1 pr-1.5 text-xs transition hover:border-primary/50"
                          >
                            <span className="grid h-6 w-6 place-items-center rounded-full bg-[var(--primary-soft)] text-[10px] font-semibold text-primary">
                              {tn ? initials(tn.name) : "?"}
                            </span>
                            <span className="font-semibold text-heading">
                              {tn?.name || "Unassigned"}
                            </span>
                            <span
                              className={cn(
                                "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide",
                                t.shift === "Morning"
                                  ? "bg-[var(--warning-soft)] text-warning"
                                  : t.shift === "Night"
                                    ? "bg-[var(--primary-soft)] text-primary"
                                    : t.shift === "Visit"
                                      ? "bg-[var(--success-soft)] text-success"
                                      : "bg-paper-2 text-heading",
                              )}
                            >
                              {t.shift === "Morning" ? (
                                <Sun className="h-3 w-3" />
                              ) : t.shift === "Night" ? (
                                <Moon className="h-3 w-3" />
                              ) : (
                                <Clock className="h-3 w-3" />
                              )}
                              {SHIFT_OPTIONS.find((o) => o.value === t.shift)?.label || t.shift}
                            </span>
                          </button>
                        );
                      })}
                      {!isClosed ? (
                        <button
                          type="button"
                          onClick={() => openAddNurse(b)}
                          className="inline-flex items-center gap-1 rounded-full border border-dashed border-primary/50 px-3 py-1 text-xs font-semibold text-primary transition hover:bg-[var(--primary-soft)]"
                        >
                          + Add nurse
                        </button>
                      ) : null}
                    </div>

                    <div className="flex items-center gap-1.5">
                      {!b.assignedStaffId && !isClosed ? (
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={isBusy}
                          onClick={() => void autoAssignBooking(b)}
                          title="Automatically assign first conflict-free staff"
                        >
                          <Sparkles className="h-3.5 w-3.5 text-primary" />
                          Auto-assign
                        </Button>
                      ) : null}
                      <select
                        aria-label={`Status for ${b.patientName}`}
                        value={isManualStatus(b.status) ? b.status : "auto"}
                        disabled={isBusy}
                        onChange={(e) =>
                          void quickStatus(
                            b.id,
                            e.target.value === "auto"
                              ? "pending"
                              : (e.target.value as BookingStatus),
                          )
                        }
                        className="h-8 rounded-[var(--radius-md)] border border-[var(--line)] bg-surface px-2 text-xs font-medium text-heading"
                      >
                        <option value="auto">Auto status</option>
                        <option value="completed">Completed</option>
                        <option value="cancelled">Cancelled</option>
                      </select>
                    </div>
                  </div>
                </article>
              );
            })
          )}
          {filtered.length > 0 ? (
            <Pagination
              page={page}
              pageCount={pageCount}
              pageSize={pageSize}
              total={items.length}
              filteredCount={filtered.length}
              onPageChange={setPage}
              onPageSizeChange={setPageSize}
              noun="bookings"
            />
          ) : null}
        </div>
      ) : (
        <div className="soft-panel space-y-1.5 rounded-[var(--radius-2xl)] p-2 md:p-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-label text-primary">Week roster</p>
              <p className="mt-1 text-sm text-muted">
                {format(rosterDays[0], "d MMM")} –{" "}
                {format(rosterDays[6], "d MMM yyyy")}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => setRosterAnchor((d) => addDays(d, -7))}
              >
                <ChevronLeft className="h-3.5 w-3.5" /> Prev
              </Button>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => setRosterAnchor(parseISO(todayISO() + "T12:00:00"))}
              >
                Today
              </Button>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => setRosterAnchor((d) => addDays(d, 7))}
              >
                Next <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>

          {filtered.length === 0 ? (
            <EmptyState
              title="No bookings in this filter"
              description="Adjust search or status chips, or create a booking."
              actionLabel="New booking"
              onAction={openCreate}
            />
          ) : (
            <div className="grid gap-2 md:grid-cols-7">
              {rosterDays.map((day) => {
                const iso = format(day, "yyyy-MM-dd");
                const dayRows = filtered.filter((b) =>
                  bookingTouchesDay(b, iso, asOf),
                );
                const isToday = isSameDay(day, new Date());
                return (
                  <div
                    key={iso}
                    className={cn(
                      "min-h-[7rem] rounded-[var(--radius-xl)] border p-2.5",
                      isToday
                        ? "border-primary bg-[var(--primary-soft)]"
                        : "border-[var(--line)] bg-surface",
                    )}
                  >
                    <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">
                      {format(day, "EEE")}
                    </p>
                    <p className="font-display text-lg text-heading">
                      {format(day, "d")}
                    </p>
                    <div className="mt-2 space-y-1.5">
                      {dayRows.length === 0 ? (
                        <p className="text-[11px] text-muted">No duties</p>
                      ) : (
                        dayRows.slice(0, 6).map((b) => {
                          const nurse = staffList.find(
                            (s) => s.id === b.assignedStaffId,
                          );
                          return (
                            <button
                              key={b.id}
                              type="button"
                              onClick={() => openEdit(b)}
                              className="w-full rounded-[var(--radius-md)] border border-[var(--line)] bg-surface px-2 py-1.5 text-left transition hover:border-primary"
                            >
                              <p className="truncate text-xs font-semibold text-heading">
                                {b.patientName}
                              </p>
                              <p className="truncate text-[10px] text-muted">
                                {b.shift} · {nurse?.name || "Unassigned"}
                              </p>
                              <div className="mt-1">
                                <StatusBadge status={b.status} />
                              </div>
                            </button>
                          );
                        })
                      )}
                      {dayRows.length > 6 ? (
                        <p className="text-[10px] text-muted">
                          +{dayRows.length - 6} more
                        </p>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {open ? (
        <div className="fixed inset-0 z-50 grid place-items-end bg-[color-mix(in_srgb,var(--heading)_45%,transparent)] p-0 backdrop-blur-[2px] sm:place-items-center sm:p-4">
          <div className="flex h-[100dvh] w-full max-w-3xl flex-col overflow-hidden bg-surface shadow-[var(--shadow-lg)] sm:h-auto sm:max-h-[92vh] sm:rounded-[var(--radius-2xl)] lg:max-w-5xl">
            <div className="flex items-center justify-between border-b border-[var(--line)] bg-surface/95 px-3 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))] backdrop-blur md:px-3">
              <div className="min-w-0">
                <h2 className="truncate font-display text-xl text-heading sm:text-2xl">
                  {editing ? `Edit ${editing.id}` : "Create booking"}
                </h2>
                <p className="text-sm text-muted">
                  Step {wizardStep} of 3 ·{" "}
                  {wizardStep === 1
                    ? "Patient"
                    : wizardStep === 2
                      ? "Care plan"
                      : "Staff & location"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-full p-2 text-muted hover:bg-paper-2"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="border-b border-[var(--line)] px-3 py-2 sm:py-3">
              <ol className="grid grid-cols-3 gap-2">
                {(
                  [
                    [1, "Patient"],
                    [2, "Care plan"],
                    [3, "Staff & GPS"],
                  ] as const
                ).map(([step, label]) => (
                  <li key={step}>
                    <button
                      type="button"
                      onClick={() => {
                        if (step < wizardStep) setWizardStep(step);
                      }}
                      className="w-full text-left"
                    >
                      <span
                        className={cn(
                          "block h-1 rounded-full transition",
                          wizardStep >= step ? "bg-primary" : "bg-[var(--line)]",
                        )}
                      />
                      <span
                        className={cn(
                          "mt-1.5 block truncate text-xs sm:text-sm",
                          wizardStep === step
                            ? "font-semibold text-primary"
                            : wizardStep > step
                              ? "text-heading"
                              : "text-muted",
                        )}
                      >
                        {wizardStep > step ? `✓ ${label}` : wizardStep === step ? `${step}. ${label}` : label}
                      </span>
                    </button>
                  </li>
                ))}
              </ol>
            </div>

            <form
              onSubmit={onSubmit}
              className="flex min-h-0 flex-1 flex-col"
            >
              <div className="flex min-h-0 flex-1">
              <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain bg-paper-2/40 p-2.5 sm:p-3 md:p-4">
                {wizardStep === 1 ? (
                  <div className="space-y-3">
                  <StepCard
                    icon={UserRound}
                    title="Patient"
                    description="Pick an existing CRM patient or add a new one."
                    action={
                      <Link
                        href="/dashboard/admin/patients"
                        target="_blank"
                        className="shrink-0 text-xs font-semibold text-primary hover:underline"
                      >
                        Patients CRM ↗
                      </Link>
                    }
                  >
                    <Segmented
                      value={form.patientMode}
                      onChange={(mode) =>
                        setForm((f) =>
                          mode === "new"
                            ? {
                                ...f,
                                patientMode: "new",
                                patientId: "",
                                patient: emptyPatientForm(),
                              }
                            : {
                                ...f,
                                patientMode: "existing",
                                patient:
                                  patients.find((p) => p.id === f.patientId) !== undefined
                                    ? patientToForm(
                                        patients.find((p) => p.id === f.patientId)!,
                                      )
                                    : f.patient,
                              },
                        )
                      }
                      options={[
                        { value: "existing", label: "Existing patient" },
                        { value: "new", label: "New patient" },
                      ]}
                    />

                    {form.patientMode === "existing" ? (
                      <div className="mt-3 overflow-hidden rounded-[var(--radius-xl)] border border-[var(--line)]">
                        <div className="relative border-b border-[var(--line)]">
                          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                          <input
                            value={patientSearch}
                            onChange={(e) => setPatientSearch(e.target.value)}
                            placeholder="Search by name, phone, area or patient ID"
                            autoFocus
                            className="h-11 w-full bg-transparent pl-9 pr-3 text-sm text-heading outline-none placeholder:text-muted"
                          />
                        </div>

                        {patients.length === 0 ? (
                          <EmptyState
                            title="No CRM patients yet"
                            description="Switch to New patient, or add patients in the CRM first."
                            actionLabel="New patient"
                            onAction={() =>
                              setForm((f) => ({
                                ...f,
                                patientMode: "new",
                                patientId: "",
                                patient: emptyPatientForm(),
                              }))
                            }
                          />
                        ) : patientMatches.length === 0 ? (
                          <EmptyState
                            title="No patients match"
                            description="Try another search, or create a new patient."
                          />
                        ) : (
                          <ul className="max-h-60 divide-y divide-[var(--line)] overflow-y-auto">
                            {patientMatches.map((p) => {
                              const selected = form.patientId === p.id;
                              return (
                                <li key={p.id}>
                                  <button
                                    type="button"
                                    onClick={() => selectPatient(p.id)}
                                    className={cn(
                                      "flex w-full items-center gap-3 px-3 py-2.5 text-left transition",
                                      selected
                                        ? "bg-[var(--primary-soft)]"
                                        : "hover:bg-paper-2",
                                    )}
                                  >
                                    <span
                                      className={cn(
                                        "grid h-10 w-10 shrink-0 place-items-center rounded-full text-sm font-semibold",
                                        selected
                                          ? "bg-primary text-[var(--sidebar-fg)]"
                                          : "bg-[var(--primary-soft)] text-primary",
                                      )}
                                    >
                                      {p.name.trim().charAt(0).toUpperCase() || "P"}
                                    </span>
                                    <span className="min-w-0 flex-1">
                                      <span className="block truncate font-semibold text-heading">
                                        {p.name}
                                      </span>
                                      <span className="block truncate text-sm text-muted">
                                        {formatPhone(p.phone)}
                                        {p.area ? ` · ${p.area}` : ""}
                                        {p.address ? ` · ${p.address}` : ""}
                                      </span>
                                    </span>
                                    {selected ? (
                                      <span className="rounded-full bg-primary px-2.5 py-0.5 text-xs font-semibold text-[var(--sidebar-fg)]">
                                        Selected
                                      </span>
                                    ) : (
                                      <StatusBadge status={p.status || "active"} />
                                    )}
                                  </button>
                                </li>
                              );
                            })}
                          </ul>
                        )}
                      </div>
                    ) : null}
                  </StepCard>

                  <StepCard
                    icon={Pencil}
                    title="Patient details"
                    description="Same fields as Patients CRM — edits sync on save."
                  >
                    <PatientFormFields
                      value={form.patient}
                      onChange={(patient) =>
                        setForm((f) => ({ ...f, patient }))
                      }
                      showNotes
                    />
                  </StepCard>

                  <StepCard
                    icon={Sparkles}
                    title="Contact & priority"
                    description="Urgent bookings are pinned to the top of the list."
                  >
                    <div className="grid gap-3 sm:grid-cols-2">
                      <FormField label="Guardian / contact name">
                        <Input
                          value={form.guardianName}
                          placeholder="e.g. Son / daughter name"
                          onChange={(e) =>
                            setForm({ ...form, guardianName: e.target.value })
                          }
                        />
                      </FormField>
                      <div>
                        <p className="mb-1.5 text-sm font-medium text-heading">Priority</p>
                        <Segmented
                          value={form.priority}
                          onChange={(priority) => setForm({ ...form, priority })}
                          options={[
                            { value: "normal", label: "Normal" },
                            { value: "urgent", label: "Urgent" },
                          ]}
                        />
                      </div>
                    </div>
                  </StepCard>
                  </div>
                ) : null}

                {wizardStep === 2 ? (
                  <div className="space-y-3">
                  <StepCard
                    icon={Sparkles}
                    title="Care type"
                    description="What kind of care does the patient need?"
                  >
                    <div className="flex flex-wrap gap-2">
                      {careTypes.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setForm({ ...form, careType: c })}
                          className={cn(
                            "rounded-full border px-3.5 py-1.5 text-sm font-medium transition",
                            form.careType === c
                              ? "border-primary bg-primary text-[var(--sidebar-fg)]"
                              : "border-[var(--line)] bg-surface text-heading hover:border-primary/50",
                          )}
                        >
                          {c}
                        </button>
                      ))}
                    </div>
                  </StepCard>

                  <StepCard
                    icon={Clock}
                    title="Shift & timing"
                    description="Pick a shift, then set any start and end time."
                    action={
                      shiftHours(form.shiftStartTime, form.shiftEndTime) !== null ? (
                        <span className="shrink-0 rounded-full bg-[var(--primary-soft)] px-2.5 py-1 text-xs font-semibold text-primary">
                          {shiftHours(form.shiftStartTime, form.shiftEndTime)} hr / day
                        </span>
                      ) : null
                    }
                  >
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="sm:col-span-2">
                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                          {SHIFT_OPTIONS.map((o) => {
                            const active = form.shift === o.value;
                            return (
                              <button
                                key={o.value}
                                type="button"
                                onClick={() =>
                                  setForm({
                                    ...form,
                                    shift: o.value,
                                    shiftStartTime: o.start,
                                    shiftEndTime: o.end,
                                  })
                                }
                                className={cn(
                                  "rounded-[var(--radius-lg)] border-2 px-3 py-2.5 text-left transition",
                                  active
                                    ? "border-primary bg-[var(--primary-soft)] text-primary"
                                    : "border-[var(--line)] bg-surface hover:border-primary/40",
                                )}
                              >
                                <span className="block text-sm font-semibold">
                                  {o.label}
                                </span>
                                <span className="block text-[11px] text-muted">
                                  {o.start} – {o.end}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                      <FormField label="Shift start">
                        <Input
                          type="time"
                          value={form.shiftStartTime}
                          onChange={(e) =>
                            setForm({ ...form, shiftStartTime: e.target.value })
                          }
                        />
                      </FormField>
                      <FormField label="Shift end">
                        <Input
                          type="time"
                          value={form.shiftEndTime}
                          onChange={(e) =>
                            setForm({ ...form, shiftEndTime: e.target.value })
                          }
                        />
                      </FormField>
                    </div>
                  </StepCard>

                  <StepCard
                    icon={CalendarDays}
                    title="Schedule"
                    description="End date is optional — leave empty for ongoing care."
                  >
                    <div className="grid gap-3 sm:grid-cols-2">
                      <FormField label="Start date *">
                        <Input
                          type="date"
                          value={form.startDate}
                          onChange={(e) =>
                            setForm({ ...form, startDate: e.target.value })
                          }
                        />
                      </FormField>
                      <FormField label="End date (optional)">
                        <div className="flex gap-2">
                          <Input
                            type="date"
                            min={form.startDate}
                            value={form.endDate}
                            onChange={(e) =>
                              setForm({ ...form, endDate: e.target.value })
                            }
                          />
                          {form.endDate ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() => setForm({ ...form, endDate: "" })}
                              aria-label="Clear end date"
                            >
                              <X className="h-3.5 w-3.5" />
                            </Button>
                          ) : null}
                        </div>
                      </FormField>
                      <div className="sm:col-span-2 flex flex-wrap items-center gap-2">
                        <span className="text-xs text-muted">Quick duration:</span>
                        {(
                          [
                            [0, "Ongoing"],
                            [7, "1 week"],
                            [15, "15 days"],
                            [30, "1 month"],
                            [90, "3 months"],
                          ] as const
                        ).map(([days, label]) => {
                          const target =
                            days && form.startDate
                              ? format(
                                  addDays(parseISO(form.startDate + "T12:00:00"), days - 1),
                                  "yyyy-MM-dd",
                                )
                              : "";
                          const active = form.endDate === target;
                          return (
                            <button
                              key={label}
                              type="button"
                              onClick={() => setForm({ ...form, endDate: target })}
                              className={cn(
                                "rounded-full border px-3 py-1 text-xs font-medium transition",
                                active
                                  ? "border-primary bg-[var(--primary-soft)] text-primary"
                                  : "border-[var(--line)] text-heading hover:border-primary/50",
                              )}
                            >
                              {label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </StepCard>

                  <StepCard
                    icon={Pencil}
                    title="Rate & notes"
                    description="Leave the rate empty to use the default for this shift."
                  >
                    <div className="grid gap-3 sm:grid-cols-2">
                      <FormField label="Daily rate (₹)">
                        <Input
                          type="number"
                          value={form.amount}
                          placeholder={`Auto · ₹${suggestedRate(form.shift)}`}
                          onChange={(e) =>
                            setForm({ ...form, amount: e.target.value })
                          }
                        />
                      </FormField>
                      <div className="flex items-end">
                        <p className="w-full rounded-[var(--radius-lg)] bg-paper-2 px-3 py-2.5 text-sm text-muted">
                          {durationDays ? (
                            <>
                              Estimated total ({durationDays} days):{" "}
                              <span className="font-semibold text-heading">
                                {formatCurrency(effectiveRate * durationDays)}
                              </span>
                            </>
                          ) : (
                            <>
                              Ongoing ·{" "}
                              <span className="font-semibold text-heading">
                                {formatCurrency(effectiveRate * 30)}
                              </span>{" "}
                              / month est.
                            </>
                          )}
                        </p>
                      </div>
                      <FormField label="Booking notes" className="sm:col-span-2">
                        <Textarea
                          value={form.notes}
                          placeholder="Medical needs, diet, special instructions…"
                          onChange={(e) =>
                            setForm({ ...form, notes: e.target.value })
                          }
                        />
                      </FormField>
                    </div>
                  </StepCard>
                  </div>
                ) : null}

                {wizardStep === 3 ? (
                  <div className="space-y-3">
                  <StepCard
                    icon={UserRound}
                    title="Assign staff"
                    description="Green badge = this booking's shift. Morning / Night shown on every staff."
                    action={
                      form.assignedStaffId ? (
                        <span className="shrink-0 rounded-full bg-[var(--primary-soft)] px-2.5 py-1 text-xs font-semibold text-primary">
                          {assignedStaffName}
                        </span>
                      ) : null
                    }
                  >
                    {(() => {
                      const key = patientKey({
                        patientName: form.patient.name,
                        phone: form.patient.phone,
                      });
                      const otherDuties = key
                        ? (teamByPatient.get(key) || []).filter(
                            (x) => x.id !== editing?.id,
                          )
                        : [];
                      const slots = [
                        {
                          id: editing?.id || "CURRENT",
                          shift: form.shift,
                          start: form.shiftStartTime,
                          end: form.shiftEndTime,
                          staffName: form.assignedStaffId
                            ? assignedStaffName
                            : "Unassigned",
                          isCurrent: true,
                        },
                        ...otherDuties.map((d) => ({
                          id: d.id,
                          shift: d.shift,
                          start: d.shiftStartTime || "",
                          end: d.shiftEndTime || "",
                          staffName:
                            staffList.find((s) => s.id === d.assignedStaffId)?.name ||
                            "Unassigned",
                          isCurrent: false,
                        })),
                      ];
                      return (
                        <div className="mb-3 rounded-[var(--radius-lg)] border border-[var(--line)] bg-paper-2/60 p-2.5">
                          <div className="mb-2 flex items-center justify-between text-xs">
                            <span className="font-semibold text-heading">
                              {form.patient.name || "Patient"} · Shift schedule
                            </span>
                            <span className="text-muted">
                              {slots.length} {slots.length === 1 ? "shift" : "shifts"}
                            </span>
                          </div>
                          <div className="grid gap-2 sm:grid-cols-2">
                            {slots.map((slot) => (
                              <div
                                key={slot.id}
                                className={cn(
                                  "flex items-center justify-between gap-2 rounded-[var(--radius-md)] border px-2.5 py-2",
                                  slot.isCurrent
                                    ? "border-primary bg-[var(--primary-soft)]"
                                    : "border-[var(--line)] bg-surface",
                                )}
                              >
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5">
                                    <span
                                      className={cn(
                                        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide",
                                        slot.shift === "Morning"
                                          ? "bg-[var(--warning-soft)] text-warning"
                                          : slot.shift === "Night"
                                            ? "bg-[var(--primary-soft)] text-primary"
                                            : slot.shift === "Visit"
                                              ? "bg-[var(--success-soft)] text-success"
                                              : "bg-paper-2 text-heading",
                                      )}
                                    >
                                      {slot.shift === "Morning" ? (
                                        <Sun className="h-3 w-3" />
                                      ) : slot.shift === "Night" ? (
                                        <Moon className="h-3 w-3" />
                                      ) : (
                                        <Clock className="h-3 w-3" />
                                      )}
                                      {SHIFT_OPTIONS.find((o) => o.value === slot.shift)?.label || slot.shift}
                                    </span>
                                    {slot.isCurrent ? (
                                      <span className="text-[10px] font-semibold text-primary">
                                        Editing
                                      </span>
                                    ) : null}
                                  </div>
                                  <p className="mt-1 truncate text-sm font-semibold text-heading">
                                    {slot.staffName}
                                  </p>
                                  {slot.start && slot.end ? (
                                    <p className="text-[11px] text-muted">
                                      {slot.start}–{slot.end}
                                    </p>
                                  ) : null}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })()}
                    <div className="overflow-hidden rounded-[var(--radius-xl)] border border-[var(--line)]">
                      <div className="relative border-b border-[var(--line)]">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                        <input
                          value={staffSearch}
                          onChange={(e) => setStaffSearch(e.target.value)}
                          placeholder="Search by name, role, area or shift — Morning / Night"
                          className="h-11 w-full bg-transparent pl-9 pr-3 text-sm text-heading outline-none placeholder:text-muted"
                        />
                      </div>
                      <ul className="divide-y divide-[var(--line)]">
                        {staffMatches.length === 0 ? (
                          <li className="px-3 py-4 text-center text-sm text-muted">
                            No staff match this search.
                          </li>
                        ) : (
                          staffMatches.map(({ staff: s, conflicts: busy, shiftFit, exactShift, staffShift, areaFit }, i) => {
                            const selected = form.assignedStaffId === s.id;
                            const recommended = s.id === recommendedStaffId;
                            const firstBusy =
                              !!busy && !selected && (i === 0 || !staffMatches[i - 1].conflicts || staffMatches[i - 1].staff.id === form.assignedStaffId);
                            return (
                              <li key={s.id}>
                                {firstBusy ? (
                                  <p className="bg-paper-2 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted">
                                    Busy · overlapping duty
                                  </p>
                                ) : null}
                                <button
                                  type="button"
                                  onClick={() => pickStaff(selected ? "" : s.id)}
                                  className={cn(
                                    "flex w-full items-center gap-3 px-3 py-3 text-left transition",
                                    selected
                                      ? "bg-[var(--primary-soft)] ring-2 ring-inset ring-primary"
                                      : busy
                                        ? "opacity-60 hover:opacity-100 hover:bg-paper-2"
                                        : "hover:bg-paper-2",
                                  )}
                                >
                                  <span
                                    className={cn(
                                      "grid h-11 w-11 shrink-0 place-items-center rounded-full text-sm font-semibold",
                                      selected
                                        ? "bg-primary text-[var(--sidebar-fg)]"
                                        : "bg-[var(--primary-soft)] text-primary",
                                    )}
                                  >
                                    {selected ? (
                                      "✓"
                                    ) : (
                                      s.name
                                        .split(/\s+/)
                                        .map((w) => w.charAt(0))
                                        .join("")
                                        .slice(0, 2)
                                        .toUpperCase()
                                    )}
                                  </span>
                                  <span className="min-w-0 flex-1">
                                    <span className="flex items-center gap-1.5">
                                      <span className="truncate font-semibold text-heading">
                                        {s.name}
                                      </span>
                                      {recommended ? (
                                        <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-[var(--primary-soft)] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-primary">
                                          <Sparkles className="h-3 w-3" /> Recommended
                                        </span>
                                      ) : null}
                                    </span>
                                    <span className="block truncate text-sm text-muted">
                                      {s.role}
                                      {s.area ? ` · ${s.area}` : ""}
                                      {s.rating ? ` · ★ ${s.rating}` : ""}
                                    </span>
                                    <span
                                      className={cn(
                                        "mt-0.5 block truncate text-[11px] font-semibold",
                                        exactShift
                                          ? "text-success"
                                          : shiftFit
                                            ? "text-muted"
                                            : "text-danger",
                                      )}
                                    >
                                      {exactShift
                                        ? `✓ ${form.shift} shift match`
                                        : !staffShift
                                          ? `Any shift · can do ${form.shift}`
                                          : shiftFit
                                            ? `${form.shift} booking`
                                            : `✕ ${staffShift} only · not for ${form.shift}`}
                                      {areaFit ? " · Nearby area" : ""}
                                    </span>
                                  </span>
                                  <span className="flex shrink-0 flex-col items-end gap-1">
                                    <span
                                      className={cn(
                                        "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide",
                                        exactShift
                                          ? "bg-primary text-[var(--sidebar-fg)]"
                                          : !staffShift
                                            ? "border border-dashed border-[var(--line)] bg-surface text-muted"
                                            : staffShift === "Morning"
                                              ? "bg-[var(--warning-soft)] text-warning"
                                              : staffShift === "Night"
                                                ? "bg-[var(--primary-soft)] text-primary"
                                                : staffShift === "Visit"
                                                  ? "bg-[var(--success-soft)] text-success"
                                                  : "bg-paper-2 text-heading",
                                      )}
                                    >
                                      {staffShift === "Morning" ? (
                                        <Sun className="h-3.5 w-3.5" />
                                      ) : staffShift === "Night" ? (
                                        <Moon className="h-3.5 w-3.5" />
                                      ) : (
                                        <Clock className="h-3.5 w-3.5" />
                                      )}
                                      {staffShift
                                        ? `${SHIFT_OPTIONS.find((o) => o.value === staffShift)?.label || staffShift}`
                                        : "Any shift"}
                                    </span>
                                    <span
                                      className={cn(
                                        "rounded-full px-2.5 py-0.5 text-xs font-semibold",
                                        selected
                                          ? "bg-primary text-[var(--sidebar-fg)]"
                                          : busy
                                            ? "bg-[var(--danger-soft)] text-danger"
                                            : s.status === "available"
                                              ? "bg-[var(--success-soft)] text-success"
                                              : "bg-[var(--warning-soft)] text-warning",
                                      )}
                                    >
                                      {selected
                                        ? "Selected"
                                        : busy
                                          ? "Busy"
                                          : s.status === "available"
                                            ? "Available"
                                            : "On duty"}
                                    </span>
                                  </span>
                                </button>
                              </li>
                            );
                          })
                        )}
                      </ul>
                    </div>
                    <button
                      type="button"
                      onClick={() => pickStaff("")}
                      className={cn(
                        "mt-2 flex w-full items-center justify-between rounded-[var(--radius-lg)] px-1 py-2 text-sm transition",
                        !form.assignedStaffId ? "text-primary" : "text-heading hover:text-primary",
                      )}
                    >
                      <span className="inline-flex items-center gap-2 font-medium">
                        <Clock className="h-4 w-4" /> Assign later
                      </span>
                      <span className="text-muted">Booking stays pending</span>
                    </button>
                  </StepCard>

                    <div className="grid gap-3">
                      <StepCard
                        icon={Sparkles}
                        title="Booking status"
                        description="Automatic from staff and dates. Override only to complete or cancel."
                      >
                      <FormField label="Status">
                        <Select
                          value={isManualStatus(form.status) ? form.status : "auto"}
                          onChange={(e) =>
                            setForm({
                              ...form,
                              status:
                                e.target.value === "auto"
                                  ? "pending"
                                  : (e.target.value as BookingStatus),
                            })
                          }
                        >
                          <option value="auto">
                            Auto ·{" "}
                            {autoBookingStatus({
                              status: "pending",
                              assignedStaffId: form.assignedStaffId || undefined,
                              startDate: form.startDate,
                              endDate: form.endDate || undefined,
                            })}
                          </option>
                          <option value="completed">Completed</option>
                          <option value="cancelled">Cancelled</option>
                        </Select>
                        <span className="mt-1 block text-[11px] text-muted">
                          Auto: no staff = pending, staff = assigned, start date = active, end date passed = completed.
                        </span>
                      </FormField>
                      </StepCard>

                      <div className="rounded-[var(--radius-xl)] border border-[var(--line)] bg-surface p-3 shadow-[var(--shadow-sm)] sm:p-4">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex min-w-0 items-start gap-2.5">
                            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[var(--radius-lg)] bg-[var(--primary-soft)] text-primary">
                              <MapPin className="h-4 w-4" />
                            </span>
                            <div className="min-w-0">
                              <h3 className="text-[15px] font-semibold text-heading">
                                Care location & GPS
                              </h3>
                              <p className="mt-0.5 text-xs text-muted">
                                Staff must be inside the geofence to mark attendance.
                              </p>
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            <span
                              className={cn(
                                "rounded-full px-2.5 py-1 text-xs font-semibold",
                                hasMapCoords
                                  ? "bg-[var(--success-soft)] text-success"
                                  : "bg-[var(--warning-soft)] text-warning",
                              )}
                            >
                              {hasMapCoords ? "GPS set" : "GPS needed"}
                            </span>
                            <Link
                              href="/dashboard/admin/locations"
                              className="text-xs font-semibold text-primary hover:underline"
                              target="_blank"
                            >
                              Locations ↗
                            </Link>
                          </div>
                        </div>

                        <div className="mt-3 grid gap-2 sm:grid-cols-2">
                          <FormField label="Care address *" className="sm:col-span-2">
                            <Input
                              required
                              value={form.patient.address}
                              onChange={(e) =>
                                setForm((f) => ({
                                  ...f,
                                  patient: { ...f.patient, address: e.target.value },
                                  locationId: "",
                                }))
                              }
                              placeholder="House / street / landmark"
                              autoComplete="street-address"
                            />
                          </FormField>
                          <FormField label="Area">
                            <Input
                              value={form.patient.area}
                              onChange={(e) =>
                                setForm((f) => ({
                                  ...f,
                                  patient: { ...f.patient, area: e.target.value },
                                  locationId: "",
                                }))
                              }
                              placeholder="e.g. Subhash Nagar"
                            />
                          </FormField>
                          <FormField label="Saved care location">
                            <Select
                              value={form.locationId}
                              onChange={(e) => applyLocation(e.target.value)}
                            >
                              <option value="">Manual / custom GPS</option>
                              {locations.map((l) => (
                                <option key={l.id} value={l.id}>
                                  {l.locationName} · {l.address}
                                </option>
                              ))}
                            </Select>
                          </FormField>
                        </div>
                        {locations.length === 0 ? (
                          <p className="mt-2 text-xs text-warning">
                            No saved locations yet. Add one in Locations, tap the
                            map, or detect GPS below.
                          </p>
                        ) : null}

                        <div className="mt-3 grid gap-2 sm:grid-cols-2">
                          <FormField label="Latitude *">
                            <Input
                              inputMode="decimal"
                              placeholder="e.g. 25.347600"
                              value={form.lat}
                              onChange={(e) =>
                                setForm({
                                  ...form,
                                  lat: e.target.value,
                                  locationId: "",
                                })
                              }
                              required
                            />
                          </FormField>
                          <FormField label="Longitude *">
                            <Input
                              inputMode="decimal"
                              placeholder="e.g. 74.640800"
                              value={form.lng}
                              onChange={(e) =>
                                setForm({
                                  ...form,
                                  lng: e.target.value,
                                  locationId: "",
                                })
                              }
                              required
                            />
                          </FormField>
                          <FormField label="Geofence radius (meters)">
                            <Input
                              type="number"
                              min={50}
                              max={2000}
                              placeholder="500"
                              value={form.geofenceRadiusM}
                              onChange={(e) =>
                                setForm({
                                  ...form,
                                  geofenceRadiusM: e.target.value,
                                })
                              }
                            />
                            <span className="mt-1 block text-[11px] text-muted">
                              Staff must be within this distance to mark present.
                            </span>
                          </FormField>
                          <FormField label="Site PIN (optional, 4–6 digits)">
                            <Input
                              inputMode="numeric"
                              pattern="[0-9]*"
                              maxLength={6}
                              placeholder="e.g. 4821"
                              value={form.sitePin}
                              onChange={(e) =>
                                setForm({
                                  ...form,
                                  sitePin: e.target.value
                                    .replace(/\D/g, "")
                                    .slice(0, 6),
                                })
                              }
                            />
                          </FormField>
                        </div>

                        <div className="mt-3 flex flex-wrap gap-2">
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            loading={gpsBusy}
                            disabled={gpsBusy}
                            onClick={detectGps}
                          >
                            <Crosshair className="h-3.5 w-3.5" /> Detect my GPS
                          </Button>
                          {form.lat && form.lng ? (
                            <a
                              href={`https://www.google.com/maps?q=${encodeURIComponent(`${form.lat},${form.lng}`)}`}
                              target="_blank"
                              rel="noreferrer"
                              className="btn btn-outline btn-sm"
                            >
                              <Navigation className="h-3.5 w-3.5" /> Open in Maps
                            </a>
                          ) : null}
                        </div>

                        <div className="mt-1.5">
                          {hasMapCoords ? (
                            <>
                              <BookingMap
                                lat={mapLat}
                                lng={mapLng}
                                radiusM={
                                  form.geofenceRadiusM
                                    ? Number(form.geofenceRadiusM)
                                    : 500
                                }
                                onLocationChange={setCareGps}
                              />
                              <p className="mt-1.5 text-[11px] text-muted">
                                Tap the map to move the care pin — then Update
                                booking.
                              </p>
                            </>
                          ) : (
                            <div className="grid h-44 place-items-center rounded-[var(--radius-xl)] border border-dashed border-[var(--line)] bg-paper-2 px-4 text-center text-sm text-muted sm:h-56">
                              Set latitude &amp; longitude, pick a saved location,
                              or detect GPS to preview the care site.
                            </div>
                          )}
                        </div>

                        {form.assignedStaffId && form.locationId ? (
                          <p className="mt-3 text-xs font-medium text-success">
                            On save, this saved location is allotted to the staff
                            for attendance geofence.
                          </p>
                        ) : form.assignedStaffId && form.lat && form.lng ? (
                          <p className="mt-3 text-xs text-muted">
                            Custom GPS will save on the booking. Choose a saved
                            care location above to create a staff allotment.
                          </p>
                        ) : null}
                      </div>
                    </div>

                    {shownConflicts.length > 0 ? (
                      <Alert
                        tone={conflicts.length ? "danger" : "warning"}
                        title={
                          conflicts.length
                            ? "Could not save — schedule conflict"
                            : "Staff schedule conflict"
                        }
                        className="mt-1.5"
                      >
                        <p className="mb-2">
                          {conflicts.length
                            ? `${assignedStaffName} already has an overlapping duty. End that booking, pick another nurse, or save anyway.`
                            : "This assignment may overlap an existing duty. Review before saving."}
                        </p>
                        <ul className="space-y-1.5">
                          {shownConflicts.map((c, i) => (
                            <li
                              key={`${c.type}-${c.bookingId || c.leaveId || i}`}
                              className="rounded-[var(--radius-md)] border border-warning/20 bg-surface/70 px-3 py-2 text-sm text-heading"
                            >
                              <span className="mr-2 inline-flex rounded-full bg-[var(--warning-soft)] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-warning">
                                {c.type}
                              </span>
                              {c.message}
                            </li>
                          ))}
                        </ul>
                        {conflicts.length ? (
                          <div className="mt-2">
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              disabled={saving}
                              loading={saving}
                              onClick={() => void saveBooking(true)}
                            >
                              Save anyway
                            </Button>
                          </div>
                        ) : null}
                      </Alert>
                    ) : null}
                  </div>
                ) : null}

                {error && !shownConflicts.length ? (
                  <Alert tone="danger">{error}</Alert>
                ) : null}
              </div>

              <aside className="hidden w-72 shrink-0 overflow-y-auto border-l border-[var(--line)] bg-surface p-4 lg:block">
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
                  Booking summary
                </p>
                <div className="mt-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted">Ready to save</span>
                    <span className="font-semibold text-heading">{readiness}%</span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-[var(--line)]">
                    <div
                      className="h-full rounded-full bg-primary transition-all"
                      style={{ width: `${readiness}%` }}
                    />
                  </div>
                </div>

                <dl className="mt-4 space-y-3 text-sm">
                  {(
                    [
                      [
                        "Patient",
                        form.patient.name || "Not selected",
                        form.patient.phone ? formatPhone(form.patient.phone) : "",
                      ],
                      ["Care", form.careType, form.priority === "urgent" ? "Urgent" : ""],
                      [
                        "Shift",
                        SHIFT_OPTIONS.find((o) => o.value === form.shift)?.label || form.shift,
                        `${form.shiftStartTime}–${form.shiftEndTime}${
                          shiftHours(form.shiftStartTime, form.shiftEndTime) !== null
                            ? ` · ${shiftHours(form.shiftStartTime, form.shiftEndTime)} hr`
                            : ""
                        }`,
                      ],
                      [
                        "Dates",
                        formatDate(form.startDate),
                        form.endDate
                          ? `→ ${formatDate(form.endDate)}${durationDays ? ` · ${durationDays} days` : ""}`
                          : "→ Ongoing",
                      ],
                      [
                        "Rate",
                        `${formatCurrency(effectiveRate)}/day`,
                        form.amount ? "" : "Auto by shift",
                      ],
                      ["Staff", assignedStaffName, ""],
                      [
                        "Location",
                        form.patient.address || "Address pending",
                        hasMapCoords ? "GPS set" : "GPS pending",
                      ],
                    ] as const
                  ).map(([label, value, sub]) => (
                    <div key={label}>
                      <dt className="text-[11px] font-medium uppercase tracking-wide text-muted">
                        {label}
                      </dt>
                      <dd className="mt-0.5 truncate font-medium text-heading">{value}</dd>
                      {sub ? <dd className="truncate text-xs text-muted">{sub}</dd> : null}
                    </div>
                  ))}
                </dl>

                <div className="mt-4 flex items-center justify-between rounded-[var(--radius-lg)] bg-paper-2 px-3 py-2">
                  <span className="text-xs text-muted">Status</span>
                  <StatusBadge status={formAutoStatus} />
                </div>
                {durationDays ? (
                  <div className="mt-2 flex items-center justify-between rounded-[var(--radius-lg)] bg-[var(--primary-soft)] px-3 py-2">
                    <span className="text-xs text-primary">Estimated total</span>
                    <span className="font-semibold text-primary">
                      {formatCurrency(effectiveRate * durationDays)}
                    </span>
                  </div>
                ) : null}

                <ul className="mt-4 space-y-1.5 text-xs">
                  {readinessChecks.map(([label, ok]) => (
                    <li
                      key={label}
                      className={cn("flex items-center gap-2", ok ? "text-success" : "text-muted")}
                    >
                      <span
                        className={cn(
                          "grid h-4 w-4 place-items-center rounded-full text-[10px]",
                          ok ? "bg-[var(--success-soft)]" : "border border-[var(--line)]",
                        )}
                      >
                        {ok ? "✓" : ""}
                      </span>
                      {label}
                    </li>
                  ))}
                </ul>
              </aside>
              </div>

              <div className="sticky bottom-0 z-10 border-t border-[var(--line)] bg-surface/95 px-3 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2 backdrop-blur">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between lg:justify-end">
                  <div className="flex items-center justify-between gap-2 text-xs sm:hidden">
                    <span className="truncate font-semibold text-heading">
                      {form.patient.name || "Patient not selected"}
                      <span className="font-normal text-muted">
                        {" · "}
                        {SHIFT_OPTIONS.find((o) => o.value === form.shift)?.label || form.shift}
                        {" · "}
                        {assignedStaffName}
                      </span>
                    </span>
                    <span className="shrink-0 font-semibold text-primary">{readiness}%</span>
                  </div>
                  <div className="hidden min-w-0 rounded-[var(--radius-xl)] border border-[var(--line)] bg-paper-2/70 px-3 py-2.5 text-sm sm:block lg:hidden">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
                      Summary
                    </p>
                    <p className="mt-1 truncate font-semibold text-heading">
                      {form.patient.name || "Patient not selected"}
                      {form.patient.phone
                        ? ` · ${formatPhone(form.patient.phone)}`
                        : ""}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-muted">
                      {form.careType} · {form.shift} · {formatDate(form.startDate)}
                      {form.endDate ? ` → ${formatDate(form.endDate)}` : " → Ongoing"}
                      {form.amount
                        ? ` · ${formatCurrency(Number(form.amount))}/day`
                        : ""}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-muted">
                      {assignedStaffName}
                      {hasMapCoords
                        ? ` · GPS ${mapLat.toFixed(4)}, ${mapLng.toFixed(4)}`
                        : " · GPS pending"}
                    </p>
                  </div>
                  <div className="flex gap-2 [&>*]:flex-1 sm:flex-wrap sm:[&>*]:flex-none">
                    <div className="hidden sm:block">
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={() => setOpen(false)}
                      >
                        Cancel
                      </Button>
                    </div>
                    {wizardStep > 1 ? (
                      <Button type="button" variant="secondary" className="h-11 sm:h-auto" onClick={goBack}>
                        Back
                      </Button>
                    ) : null}
                    {wizardStep < 3 ? (
                      <Button
                        type="button"
                        className="h-11 sm:h-auto"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          goNext();
                        }}
                      >
                        Next
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        className="h-11 sm:h-auto"
                        disabled={saving}
                        loading={saving}
                        onClick={() => void saveBooking()}
                      >
                        {editing ? "Update booking" : "Create booking"}
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {!open ? (
        <>
          <div className="h-16 sm:hidden" aria-hidden />
          <button
            type="button"
            onClick={openCreate}
            aria-label="New booking"
            className="fixed bottom-[max(1.25rem,env(safe-area-inset-bottom))] right-4 z-40 inline-flex h-14 items-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-[var(--sidebar-fg)] shadow-[var(--shadow-lg)] transition active:scale-95 sm:hidden"
          >
            <CalendarPlus className="h-5 w-5" /> New
          </button>
        </>
      ) : null}

      <ConfirmDialog
        open={!!confirmDelete}
        title="Delete booking?"
        description={
          confirmDelete
            ? `Delete ${confirmDelete.id} for ${confirmDelete.patientName}? This cannot be undone.`
            : undefined
        }
        confirmLabel="Delete booking"
        tone="danger"
        busy={deleteBusy}
        onConfirm={() => void confirmDeleteBooking()}
        onCancel={() => setConfirmDelete(null)}
      />
    </div>
  );
}
