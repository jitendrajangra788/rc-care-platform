"use client";
import { ANNOUNCE_RELOAD_MS, reloadAfterSave } from "@/lib/client-refresh";
import { notifyEvent } from "@/lib/notification-sound";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Camera,
  CheckCircle2,
  CloudOff,
  KeyRound,
  MapPin,
  Moon,
  Navigation,
  RefreshCw,
  ShieldAlert,
  Sun,
  Wallet,
  Clock3,
  CircleDot,
} from "lucide-react";
import type { Attendance, AttendanceSlot, Booking } from "@/lib/types";
import { dutyProgress, isSingleShift, normalizeSlot, todayDutyDate } from "@/lib/duty";
import {
  DEFAULT_GEOFENCE_M,
  UNUSABLE_GPS_M,
  WEAK_GPS_M,
  distanceMeters,
  effectiveGeofenceM,
  gpsQuality,
  isUsableGps,
} from "@/lib/geo";
import { cn, formatINR } from "@/lib/utils";
import { formatDateTime } from "@/lib/format";
import { usePagedList } from "@/hooks/usePagedList";
import {
  PhotoCapture,
  type PhotoCaptureHandle,
} from "@/components/dashboard/PhotoCapture";
import { Badge } from "@/components/ui/Badge";
import { Drawer } from "@/components/ui/Drawer";
import { Pagination } from "@/components/ui/Pagination";
import { toast } from "@/components/ui/toast";

type Duty = Booking & { patientName: string; staffPayPerShift?: number };

const QUEUE_KEY = "rc-attendance-offline-queue";

type QueuedPresent = {
  bookingId: string;
  lat: number;
  lng: number;
  accuracy?: number;
  photoDataUrl: string;
  type: AttendanceSlot;
  demoForceOnSite?: boolean;
  pinCareSite?: boolean;
  sitePin?: string;
  queuedAt: string;
};

type HistoryFilter = "all" | "morning" | "night" | "visit" | "week" | "month";
type MarkKind = "morning" | "night" | "visit";

function markKind(
  type: Attendance["type"],
  shift?: Booking["shift"],
): MarkKind {
  if (shift === "Night") return "night";
  if (shift === "Visit") return "visit";
  if (shift === "Morning") return "morning";
  const slot = normalizeSlot(type);
  if (slot === "night" || slot === "evening") return "night";
  if (slot === "visit") return "visit";
  return "morning";
}

function formatDistance(meters: number) {
  if (meters >= 1000) return `${(meters / 1000).toFixed(1)} km`;
  return `${meters} m`;
}

function formatAccuracy(accuracy?: number) {
  if (accuracy == null) return "—";
  if (accuracy > UNUSABLE_GPS_M) return `Network ±${Math.round(accuracy)} m`;
  return `±${Math.round(accuracy)} m`;
}

function readQueue(): QueuedPresent[] {
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as QueuedPresent[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeQueue(items: QueuedPresent[]) {
  localStorage.setItem(QUEUE_KEY, JSON.stringify(items));
}

function qualityPct(accuracy?: number) {
  if (accuracy == null || Number.isNaN(accuracy)) return 20;
  if (accuracy <= 25) return 100;
  if (accuracy <= 50) return 80;
  if (accuracy <= WEAK_GPS_M) return 55;
  return 25;
}

export function MarkPresentTrigger({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new CustomEvent("rc:open-mark-present"))}
      className={className}
    >
      {children}
    </button>
  );
}

export function AttendancePanel({
  duties,
  history,
  salaryPerShift = 700,
  allowPhotoOnlyAttendance = false,
  modalOnly = false,
}: {
  duties: Duty[];
  history: Attendance[];
  salaryPerShift?: number;
  allowPhotoOnlyAttendance?: boolean;
  modalOnly?: boolean;
}) {
  const dutyDate = todayDutyDate();
  const [bookingId, setBookingId] = useState(duties[0]?.id || "");
  const [gps, setGps] = useState<{ lat: number; lng: number; accuracy?: number } | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState("");
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null);
  const [sitePin, setSitePin] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [markOpen, setMarkOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3>(1);
  const [overrideReason, setOverrideReason] = useState("");
  const [demoForce, setDemoForce] = useState(false);
  const [queueCount, setQueueCount] = useState(0);
  const [historyFilter, setHistoryFilter] = useState<HistoryFilter>("all");
  const [siteOverride, setSiteOverride] = useState<{
    bookingId: string;
    lat: number;
    lng: number;
  } | null>(null);
  const photoCaptureRef = useRef<PhotoCaptureHandle>(null);
  const gpsWatchRef = useRef(0);

  const selected = duties.find((d) => d.id === bookingId);
  const progress = useMemo(
    () => dutyProgress(history, bookingId, dutyDate, selected?.shift),
    [history, bookingId, dutyDate, selected?.shift],
  );
  const nextSlot: AttendanceSlot | null = progress.nextSlot;
  const shiftPay = selected?.staffPayPerShift ?? salaryPerShift;
  const needsPin = Boolean(selected?.sitePin);

  const siteLat =
    siteOverride?.bookingId === bookingId ? siteOverride.lat : selected?.lat;
  const siteLng =
    siteOverride?.bookingId === bookingId ? siteOverride.lng : selected?.lng;
  const baseRadius = selected?.geofenceRadiusM || DEFAULT_GEOFENCE_M;
  const radius = effectiveGeofenceM(baseRadius, gps?.accuracy);
  const quality = gpsQuality(gps?.accuracy);
  const distance =
    gps && siteLat != null && siteLng != null
      ? Math.round(distanceMeters(gps.lat, gps.lng, siteLat, siteLng))
      : null;
  const usableGps = gps ? isUsableGps(gps.accuracy) : false;
  const within = usableGps && distance != null ? distance <= radius : null;
  const farAway = usableGps && distance != null && distance > radius;
  const cityMismatch = distance != null && distance > 20_000;
  const weakGps = Boolean(gps && usableGps && quality === "weak");

  const step = progress.complete
    ? 4
    : !gps
      ? 1
      : needsPin && sitePin.replace(/\D/g, "").length < 4
        ? 2
        : !photoDataUrl
          ? 3
          : 4;

  const pinOk = !needsPin || sitePin.replace(/\D/g, "").length >= 4;

  const requirementsReason = !gps && !allowPhotoOnlyAttendance
    ? "Refresh GPS to verify your location."
    : !pinOk
      ? "Enter the 4–6 digit care site PIN."
      : !photoDataUrl
        ? `Capture the ${nextSlot === "evening" || nextSlot === "night" ? "night" : nextSlot === "visit" ? "visit" : "morning"} attendance photo.`
        : !allowPhotoOnlyAttendance && gps && !usableGps && !demoForce
          ? "GPS accurate nahi hai. Phone me Location → High accuracy on karke Refresh GPS dabayein."
          : !allowPhotoOnlyAttendance && farAway && !demoForce
            ? cityMismatch
              ? "Aapka GPS aur care site alag shehar me hain. Site par khade hokar High accuracy GPS se dubara try karo."
              : "Aap care site ke fence se bahar ho. Thoda site ke paas aakar Refresh GPS karo."
            : null;

  function reasonForAction(action: "morning" | "evening" | "complete"): string | null {
    if (progress.complete) return "Duty already complete for today.";
    if (action === "morning") {
      if (progress.morningDone) return "Morning attendance already marked.";
      if (nextSlot !== "morning") return "Morning is not the next required slot.";
    }
    if (action === "evening" || action === "complete") {
      if (!progress.morningDone) return "Mark morning present first.";
      if (progress.eveningDone) return "Night attendance already marked.";
      if (nextSlot !== "evening") return "Night check-in is not available yet.";
    }
    return requirementsReason;
  }

  const morningReason = reasonForAction("morning");
  const eveningReason = reasonForAction("evening");
  const completeReason = reasonForAction("complete");
  const canMarkMorning = !morningReason && !saving;
  const canMarkEvening = !eveningReason && !saving;
  const canCompleteDuty = !completeReason && !saving;

  const statusLabel = progress.complete
    ? "Duty Completed"
    : progress.eveningDone
      ? "Night Completed"
      : progress.morningDone
        ? "Morning Completed"
        : gps || photoDataUrl
          ? "In Progress"
          : "Not Started";

  const actionHint = progress.complete
    ? null
    : nextSlot === "morning"
      ? morningReason
      : nextSlot === "evening"
        ? eveningReason
        : requirementsReason;

  const filteredHistory = useMemo(() => {
    const now = new Date();
    const weekAgo = new Date(now);
    weekAgo.setDate(weekAgo.getDate() - 7);
    const monthKey = dutyDate.slice(0, 7);
    return history.filter((a) => {
      const kind = markKind(a.type, duties.find((d) => d.id === a.bookingId)?.shift);
      if (historyFilter === "morning" || historyFilter === "night" || historyFilter === "visit") {
        return kind === historyFilter;
      }
      if (historyFilter === "week") return new Date(a.createdAt) >= weekAgo;
      if (historyFilter === "month") {
        return (a.dutyDate || a.createdAt.slice(0, 10)).startsWith(monthKey);
      }
      return true;
    });
  }, [history, historyFilter, dutyDate, duties]);

  const {
    page: histPage,
    pageCount: histPageCount,
    pageSize: histPageSize,
    rows: histRows,
    setPage: setHistPage,
    setPageSize: setHistPageSize,
    resetPage: resetHistPage,
  } = usePagedList(filteredHistory, 5);

  function refreshGps() {
    setGpsError("");
    setGpsLoading(true);
    if (!navigator.geolocation) {
      setGpsLoading(false);
      setGps(null);
      setGpsError("Is browser me GPS nahi hai.");
      return;
    }

    let settled = false;
    let best: GeolocationPosition | null = null;
    let timer = 0;
    if (gpsWatchRef.current) navigator.geolocation.clearWatch(gpsWatchRef.current);

    const stop = () => {
      if (gpsWatchRef.current) navigator.geolocation.clearWatch(gpsWatchRef.current);
      gpsWatchRef.current = 0;
      if (timer) window.clearTimeout(timer);
    };

    const finish = (pos: GeolocationPosition | null, err?: GeolocationPositionError) => {
      if (settled) return;
      settled = true;
      stop();
      setGpsLoading(false);
      if (!pos || !isUsableGps(pos.coords.accuracy)) {
        setGps(null);
        if (err?.code === 1) {
          setGpsError(
            "Location permission band hai. Browser me location Allow karo, phir Refresh GPS dabayein.",
          );
        } else if (err?.code === 2) {
          setGpsError("Phone ki location band hai. Settings me Location on karke dubara try karo.");
        } else if (pos && pos.coords.accuracy > UNUSABLE_GPS_M) {
          const km = Math.max(1, Math.round(pos.coords.accuracy / 1000));
          setGpsError(
            `Exact GPS nahi mila. Browser ne sirf network location di (±${km} km) — isse site par hone ka proof nahi banta. Phone par Location → High accuracy on karke Refresh GPS karo.`,
          );
        } else if (err?.code === 3) {
          setGpsError("GPS time out. Khuli jagah me khade hokar Refresh GPS dubara dabayein.");
        } else {
          setGpsError("Exact GPS nahi mila. Phone par Location High accuracy on karke dubara try karo.");
        }
        return;
      }
      setGps({
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
        accuracy: pos.coords.accuracy,
      });
    };

    const consider = (pos: GeolocationPosition) => {
      if (!best || pos.coords.accuracy < best.coords.accuracy) best = pos;
      if (pos.coords.accuracy <= 40) finish(pos);
    };

    gpsWatchRef.current = navigator.geolocation.watchPosition(consider, (err) => {
      if (err.code === 1) finish(null, err);
    }, {
      enableHighAccuracy: true,
      maximumAge: 0,
      timeout: 25_000,
    });
    timer = window.setTimeout(() => finish(best), 18_000);
  }

  async function flushQueue() {
    const items = readQueue();
    if (!items.length) {
      setQueueCount(0);
      return;
    }
    const remaining: QueuedPresent[] = [];
    for (const item of items) {
      try {
        const res = await fetch("/api/attendance", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(item),
        });
        if (!res.ok) remaining.push(item);
      } catch {
        remaining.push(item);
      }
    }
    writeQueue(remaining);
    setQueueCount(remaining.length);
    if (remaining.length < items.length) {
      toast.success("Offline present synced", `${items.length - remaining.length} saved`);
      reloadAfterSave();
    }
  }

  useEffect(() => {
    const id = window.setTimeout(() => {
      void refreshGps();
      setQueueCount(readQueue().length);
    }, 0);
    return () => {
      window.clearTimeout(id);
      if (gpsWatchRef.current && navigator.geolocation) {
        navigator.geolocation.clearWatch(gpsWatchRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const id = window.setTimeout(() => setSitePin(""), 0);
    return () => window.clearTimeout(id);
  }, [bookingId]);

  useEffect(() => {
    function onOnline() {
      void flushQueue();
    }
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onOpen = () => {
      setError("");
      setWizardStep(1);
      setOverrideReason("");
      setDemoForce(false);
      setMarkOpen(true);
      refreshGps();
    };
    window.addEventListener("rc:open-mark-present", onOpen);
    return () => window.removeEventListener("rc:open-mark-present", onOpen);
  }, []);

  async function submitSlot(
    slot: AttendanceSlot,
    opts?: { pinCareSite?: boolean; forceDemo?: boolean },
  ) {
    setError("");
    setMessage("");
    if (!bookingId) {
      toast.info("Select a duty first");
      return;
    }
    if (!gps && !allowPhotoOnlyAttendance) {
      toast.info("Turn on GPS first", "Tap Refresh GPS");
      return;
    }
    if (!photoDataUrl) {
      toast.info(
        "Site photo required",
        `${slot === "morning" ? "Morning" : "Night"} photo upload karo`,
      );
      return;
    }
    if (needsPin && sitePin.replace(/\D/g, "").length < 4) {
      toast.info("Site PIN required", "Care site ka 4–6 digit PIN dalo");
      return;
    }
    if (slot === "evening" && !progress.morningDone) {
      toast.error("Morning pehle", "Pehle morning present + photo complete karo");
      return;
    }
    if (progress.complete) {
      toast.info("Duty already complete", "Aaj morning + night dono ho chuke hain");
      return;
    }
    if (!allowPhotoOnlyAttendance && !demoForce && !opts?.forceDemo && (!gps || !isUsableGps(gps.accuracy))) {
      toast.error(
        "GPS accurate nahi",
        "Phone me Location High accuracy on karke Refresh GPS karo. Network location se present nahi lagega.",
      );
      return;
    }
    if (!allowPhotoOnlyAttendance && !demoForce && !opts?.forceDemo && !opts?.pinCareSite && within === false) {
      toast.error(
        "Site ke bahar",
        distance != null
          ? `Aap ${formatDistance(distance)} door ho. Site par khade hokar Refresh GPS karo.`
          : "Care site GPS set nahi hai.",
      );
      return;
    }

    const pinCareSite = opts?.pinCareSite === true;
    const useDemo = !pinCareSite && (opts?.forceDemo === true || demoForce);

    const payload: QueuedPresent = {
      bookingId,
      lat: gps?.lat ?? 0,
      lng: gps?.lng ?? 0,
      accuracy: gps?.accuracy,
      photoDataUrl,
      type: slot,
      demoForceOnSite: useDemo,
      pinCareSite,
      sitePin: needsPin ? sitePin.replace(/\D/g, "") : undefined,
      queuedAt: new Date().toISOString(),
    };

    setSaving(true);
    try {
      const res = await fetch("/api/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      setSaving(false);
      if (!res.ok) {
        setError(data.error || "Could not mark present");
        toast.error(`${slot} present failed`, data.error || "Try again");
        return;
      }
      if (pinCareSite && gps) {
        setSiteOverride({ bookingId, lat: gps.lat, lng: gps.lng });
        setDemoForce(false);
      }
      setPhotoDataUrl(null);
      setSitePin("");

      const punctuality =
        data.punctualityStatus === "late"
          ? "Late"
          : data.punctualityStatus === "half-day"
            ? "Half day"
            : "Present";
      const timingNote = data.message || punctuality;

      if (data.dutyComplete) {
        const pay = data.payout?.amount ?? shiftPay;
        setMessage(
          `Duty COMPLETE · ${punctuality} · morning + night done · ${formatINR(pay)} earned`,
        );
        toast.success("Duty completed successfully", `${timingNote} · ${formatINR(pay)}`);
      } else {
        setMessage(
          `${timingNote} Night pe photo + present lagao tab duty complete hogi.`,
        );
        toast.success(`${slot} · ${punctuality}`, timingNote);
      }
      notifyEvent("attendance", { dedupeKey: `attendance-${bookingId}-${slot}-${todayDutyDate()}` });
      setMarkOpen(false);
      reloadAfterSave(undefined, ANNOUNCE_RELOAD_MS);
    } catch {
      setSaving(false);
      const q = readQueue();
      q.push(payload);
      writeQueue(q);
      setQueueCount(q.length);
      setPhotoDataUrl(null);
      setMessage("Offline — present queue me save ho gaya. Net aate hi sync hoga.");
      toast.info("Saved offline", "Internet aate hi automatically sync");
    }
  }

  if (duties.length === 0) {
    return (
      <div className="soft-panel rounded-[var(--radius-xl)] p-8 text-center md:p-10">
        <ShieldAlert className="mx-auto h-12 w-12 text-primary/60" />
        <h2 className="font-display mt-3 text-2xl text-heading md:text-3xl">No assigned duty</h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-muted md:text-base">
          Present / attendance only shows for bookings assigned to you. Ask care desk to assign a
          duty.
        </p>
      </div>
    );
  }

  const gpsTone =
    !gps
      ? "neutral"
      : !usableGps && !demoForce
        ? "danger"
        : within === false && !demoForce
          ? "danger"
          : weakGps || quality === "ok"
            ? "warning"
            : "success";

  function openMarkPresent() {
    setError("");
    setWizardStep(1);
    setOverrideReason("");
    setDemoForce(false);
    setMarkOpen(true);
    refreshGps();
  }

  if (modalOnly) {
    return (
      <Drawer
        open={markOpen}
        onClose={() => setMarkOpen(false)}
        title="Duty check-in"
        description={[
          selected?.patientName,
          selected?.shift,
          new Date().toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" }),
          selected?.id,
        ]
          .filter(Boolean)
          .join(" · ")}
      >
        <div className="space-y-4">
          <ol className="flex items-start px-1">
            {[
              { num: 1 as const, label: "Location", done: wizardStep > 1 },
              { num: 2 as const, label: "Selfie", done: wizardStep > 2 },
              { num: 3 as const, label: "Confirm", done: false },
            ].map((s, i, arr) => {
              const active = wizardStep === s.num;
              return (
                <li key={s.label} className="flex flex-1 flex-col items-start gap-1 last:flex-none">
                  <div className="flex w-full items-center">
                    <button
                      type="button"
                      disabled={!s.done}
                      onClick={() => s.done && setWizardStep(s.num)}
                      className={cn(
                        "grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-bold transition",
                        s.done
                          ? "cursor-pointer bg-success text-white"
                          : active
                            ? "bg-primary text-white ring-4 ring-[var(--primary-soft)]"
                            : "bg-paper-2 text-muted",
                      )}
                    >
                      {s.done ? <CheckCircle2 className="h-4 w-4" /> : s.num}
                    </button>
                    {i < arr.length - 1 ? (
                      <span
                        className={cn(
                          "mx-1.5 h-0.5 flex-1 rounded-full transition",
                          s.done ? "bg-success" : "bg-[var(--line)]",
                        )}
                      />
                    ) : null}
                  </div>
                  <span
                    className={cn(
                      "text-[10px] font-semibold uppercase tracking-wide",
                      s.done ? "text-success" : active ? "text-primary" : "text-muted",
                    )}
                  >
                    {s.label}
                  </span>
                </li>
              );
            })}
          </ol>

          {wizardStep === 1 ? (
            <div className="space-y-3">
              <section
                className={cn(
                  "overflow-hidden rounded-2xl border",
                  gpsTone === "success" && "border-success/30",
                  gpsTone === "warning" && "border-warning/40",
                  gpsTone === "danger" && "border-danger/30",
                  gpsTone === "neutral" && "border-[var(--line)]",
                )}
              >
                <div
                  className={cn(
                    "flex items-center gap-3 px-3.5 py-3",
                    gpsTone === "success" && "bg-[linear-gradient(120deg,var(--success-soft),transparent)]",
                    gpsTone === "warning" && "bg-[linear-gradient(120deg,var(--warning-soft),transparent)]",
                    gpsTone === "danger" && "bg-[linear-gradient(120deg,var(--danger-soft),transparent)]",
                    gpsTone === "neutral" && "bg-paper-2/70",
                  )}
                >
                  <span
                    className={cn(
                      "relative grid h-11 w-11 shrink-0 place-items-center rounded-2xl text-white shadow-sm",
                      gpsTone === "success" && "bg-success",
                      gpsTone === "warning" && "bg-warning",
                      gpsTone === "danger" && "bg-danger",
                      gpsTone === "neutral" && "bg-primary",
                    )}
                  >
                    {gpsLoading ? (
                      <span className="absolute inset-0 animate-ping rounded-2xl bg-primary/40" />
                    ) : null}
                    <Navigation className={cn("relative h-5 w-5", gpsLoading && "animate-pulse")} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p
                      className={cn(
                        "text-sm font-bold leading-snug",
                        gpsTone === "success" && "text-success",
                        gpsTone === "warning" && "text-[var(--warning)]",
                        gpsTone === "danger" && "text-danger",
                        gpsTone === "neutral" && "text-heading",
                      )}
                    >
                      {!gps
                        ? gpsError || (gpsLoading ? "Checking your location…" : "Waiting for GPS")
                        : !usableGps
                          ? gpsError || "GPS signal is weak — enable high accuracy and refresh"
                          : within
                            ? "Location verified · within allowed range"
                            : `Outside allowed range · ${formatDistance(distance!)} away`}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={refreshGps}
                    disabled={gpsLoading}
                    title="Refresh location"
                    aria-label="Refresh location"
                    className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-[var(--line)] bg-surface text-primary shadow-xs transition hover:bg-[var(--primary-soft)] disabled:opacity-60"
                  >
                    <RefreshCw className={cn("h-4 w-4", gpsLoading && "animate-spin")} />
                  </button>
                </div>
                <div className="grid grid-cols-3 divide-x divide-[var(--line)] border-t border-[var(--line)] bg-surface text-center">
                  <div className="px-2 py-2">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">Distance from patient</p>
                    <p className="text-sm font-bold tabular-nums text-heading">
                      {distance != null ? formatDistance(distance) : "—"}
                    </p>
                  </div>
                  <div className="px-2 py-2">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">GPS signal</p>
                    <p className="text-sm font-bold tabular-nums text-heading">
                      {gps
                        ? `${quality === "good" ? "Strong" : quality === "ok" ? "Fair" : "Weak"} · ${formatAccuracy(gps.accuracy)}`
                        : "—"}
                    </p>
                  </div>
                  <div className="px-2 py-2">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">Allowed range</p>
                    <p className="text-sm font-bold tabular-nums text-heading">{radius} m</p>
                  </div>
                </div>
              </section>

              {!within || !usableGps ? (
                <div className="space-y-1.5 rounded-2xl border border-[var(--line)] bg-paper-2/40 p-3">
                  <p className="text-xs font-semibold text-heading">
                    Why are you checking in outside range?
                  </p>
                  <div className="space-y-1.5">
                    {[
                      "Weak GPS signal (at patient's home)",
                      "Saved site location is wrong",
                      "Remote / off-site duty",
                    ].map((reason) => {
                      const picked = overrideReason === reason;
                      return (
                        <button
                          key={reason}
                          type="button"
                          onClick={() => {
                            const next = picked ? "" : reason;
                            setOverrideReason(next);
                            setDemoForce(Boolean(next));
                          }}
                          className={cn(
                            "flex w-full items-center gap-2.5 rounded-xl border px-3 py-2 text-left text-xs font-medium transition",
                            picked
                              ? "border-primary bg-[var(--primary-soft)] text-primary"
                              : "border-[var(--line)] bg-surface text-heading hover:bg-paper-2",
                          )}
                        >
                          <span
                            className={cn(
                              "grid h-4 w-4 shrink-0 place-items-center rounded-full border",
                              picked ? "border-primary bg-primary text-white" : "border-[var(--line-strong)]",
                            )}
                          >
                            {picked ? <span className="h-1.5 w-1.5 rounded-full bg-white" /> : null}
                          </span>
                          <span>{reason}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setMarkOpen(false)}
                  className="btn btn-outline flex-1 justify-center"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={
                    (!gps && !allowPhotoOnlyAttendance) ||
                    ((!within || !usableGps) && !overrideReason && !allowPhotoOnlyAttendance)
                  }
                  onClick={() => setWizardStep(2)}
                  className="btn btn-primary flex-[2] justify-center disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Continue to selfie →
                </button>
              </div>
            </div>
          ) : null}

          {wizardStep === 2 ? (
            <div className="space-y-3">
              <PhotoCapture
                ref={photoCaptureRef}
                value={photoDataUrl}
                onChange={setPhotoDataUrl}
                title={
                  nextSlot === "evening"
                    ? "Take night check-in photo"
                    : "Take morning check-in photo"
                }
                hint="Tap to open camera or choose from gallery"
                captureMode="environment"
              />
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setWizardStep(1)}
                  className="btn btn-outline flex-1 justify-center"
                >
                  ← Back
                </button>
                <button
                  type="button"
                  disabled={!photoDataUrl}
                  onClick={() => setWizardStep(3)}
                  className="btn btn-primary flex-[2] justify-center disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Next: Confirm →
                </button>
              </div>
            </div>
          ) : null}

          {wizardStep === 3 ? (
            <div className="space-y-3">
              <div className="flex items-center gap-3 rounded-2xl border border-[var(--line)] bg-paper-2/40 p-3">
                {photoDataUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={photoDataUrl}
                    alt="Check-in selfie"
                    className="h-16 w-16 shrink-0 rounded-xl object-cover ring-2 ring-success/40"
                  />
                ) : null}
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-sm font-bold text-heading">
                    {selected?.patientName} · {selected?.shift}
                  </p>
                  <p className="text-xs text-muted">
                    Location:{" "}
                    <span className={cn("font-semibold", gpsTone === "success" || demoForce ? "text-success" : "text-danger")}>
                      {demoForce
                        ? overrideReason || "Remote / off-site check-in"
                        : within
                          ? `Verified (${formatDistance(distance!)})`
                          : distance != null
                            ? `${formatDistance(distance)} away`
                            : "GPS"}
                    </span>
                  </p>
                  <p className="text-xs font-semibold text-success">Photo attached ✓</p>
                </div>
              </div>

              {needsPin ? (
                <div className="rounded-2xl border border-[var(--line)] bg-surface p-3">
                  <label className="text-[11px] font-bold uppercase tracking-wide text-muted">
                    Care site PIN
                  </label>
                  <div className="mt-1.5 flex items-center gap-2">
                    <KeyRound className="h-4 w-4 text-primary" />
                    <input
                      className="field max-w-[12rem] tracking-[0.35em]"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      maxLength={6}
                      placeholder="••••"
                      value={sitePin}
                      onChange={(e) =>
                        setSitePin(e.target.value.replace(/\D/g, "").slice(0, 6))
                      }
                    />
                  </div>
                </div>
              ) : null}

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setWizardStep(2)}
                  className="btn btn-outline flex-1 justify-center"
                >
                  ← Back
                </button>
                <button
                  type="button"
                  onClick={() => nextSlot && submitSlot(nextSlot)}
                  disabled={!nextSlot || Boolean(requirementsReason) || saving}
                  className="btn btn-primary flex-[2] justify-center !py-3 text-base disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {nextSlot === "evening" ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
                  {saving
                    ? "Saving…"
                    : isSingleShift(selected?.shift)
                      ? `Mark ${selected?.shift} Present`
                      : nextSlot === "evening"
                        ? "Mark Night Present"
                        : "Mark Morning Present"}
                </button>
              </div>
              {error ? (
                <p className="rounded-xl bg-[var(--danger-soft)] px-3 py-2 text-xs text-danger">
                  {error}
                </p>
              ) : null}
            </div>
          ) : null}
        </div>
      </Drawer>
    );
  }

  return (
    <div className="space-y-3">
      {/* Current duty highlight */}
      <section className="nurse-hero overflow-hidden p-3 md:p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
              Current duty · {dutyDate}
            </p>
            <h2 className="font-display mt-1 text-2xl tracking-[-0.03em] text-heading md:text-3xl">
              {selected?.patientName || "Select a care site"}
            </h2>
            <p className="mt-1 text-sm text-muted">
              {selected?.careType} · {selected?.shift} · {selected?.id}
            </p>
            {selected?.address ? (
              <p className="mt-1 line-clamp-2 text-sm text-muted">{selected.address}</p>
            ) : null}
          </div>
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:items-end">
            <div className="flex flex-wrap gap-1.5">
              <Badge tone={progress.complete ? "success" : progress.morningDone ? "primary" : "warning"}>
                {statusLabel}
              </Badge>
              <Badge tone={progress.complete ? "success" : "neutral"}>
                {progress.complete ? `Salary · ${formatINR(shiftPay)}` : "Salary after night"}
              </Badge>
            </div>
            <div className="flex w-full flex-wrap gap-2 sm:w-auto">
              <button
                type="button"
                onClick={() => setHistoryOpen(true)}
                className="btn btn-outline h-11 flex-1 justify-center bg-surface/90 px-4 text-sm font-semibold sm:flex-none"
              >
                <Clock3 className="h-4 w-4 text-primary" />
                Attendance history
                <span className="rounded-full bg-paper-2 px-1.5 py-0.5 text-[11px] font-bold text-heading">
                  {history.length}
                </span>
              </button>
              {selected ? (
                progress.complete ? (
                  <span className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-full bg-success px-6 text-sm font-semibold text-white shadow-[0_8px_20px_rgba(22,163,74,0.25)] sm:flex-none">
                    <CheckCircle2 className="h-4 w-4" />
                    Present
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={openMarkPresent}
                    className="btn h-11 flex-1 justify-center border-0 bg-danger px-6 text-sm font-semibold text-white shadow-[0_10px_24px_rgba(220,38,38,0.28)] hover:brightness-95 sm:flex-none"
                  >
                    <span className="relative flex h-2 w-2">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white/80" />
                      <span className="relative inline-flex h-2 w-2 rounded-full bg-white" />
                    </span>
                    Mark Present
                  </button>
                )
              ) : null}
            </div>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-3 gap-2">
          <SlotMetric
            icon={<Sun className="h-4 w-4" />}
            title="Morning"
            status={progress.morningDone ? "Completed" : "Pending"}
            done={progress.morningDone}
            active={!progress.morningDone}
          />
          <SlotMetric
            icon={<Moon className="h-4 w-4" />}
            title="Night"
            status={
              progress.eveningDone
                ? "Completed"
                : progress.morningDone
                  ? "Ready"
                  : "Locked"
            }
            done={progress.eveningDone}
            active={progress.morningDone && !progress.eveningDone}
          />
          <SlotMetric
            icon={<Wallet className="h-4 w-4" />}
            title="Salary"
            status={progress.complete ? formatINR(shiftPay) : "After check-in"}
            done={progress.complete}
            active={false}
          />
        </div>

        <div className="mt-3">
          <div className="mb-1.5 flex justify-between text-xs text-muted">
            <span>Attendance progress</span>
            <span>{statusLabel}</span>
          </div>
          <div className="flex gap-1.5">
            {[1, 2, 3, 4].map((n) => (
              <span
                key={n}
                className={cn(
                  "h-2 flex-1 rounded-full transition",
                  progress.complete || step >= n ? "bg-primary" : "bg-paper-2",
                )}
              />
            ))}
          </div>
          <p className="mt-1.5 text-[11px] text-muted">
            Opens 15 min early · 10 min grace · GPS within {radius} m + selfie
            {needsPin ? " + site PIN" : ""}
          </p>
        </div>
      </section>

      {queueCount > 0 ? (
        <button
          type="button"
          onClick={() => void flushQueue()}
          className="flex w-full items-center gap-3 rounded-[var(--radius-xl)] border border-[var(--danger)]/25 bg-[var(--danger-soft)] px-4 py-3 text-left text-sm text-danger transition hover:brightness-[0.98]"
        >
          <CloudOff className="h-5 w-5 shrink-0" />
          <span>
            <span className="font-semibold">{queueCount} offline present</span> waiting — tap to
            sync
          </span>
        </button>
      ) : null}

      <div className="space-y-3">
        {/* Main workflow */}
        <div className="space-y-3">
          {/* Care site selection */}
          {duties.length > 1 ? (
          <section className="soft-panel rounded-[var(--radius-xl)] p-3">
            <div className="mb-2 flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-heading">Choose duty to check in</h3>
              <span className="text-xs text-muted">{duties.length} assigned</span>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {duties.map((d) => {
                const active = d.id === bookingId;
                const p = dutyProgress(history, d.id, dutyDate, d.shift);
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setBookingId(d.id)}
                    className={cn(
                      "rounded-[var(--radius-lg)] border px-3 py-2.5 text-left transition",
                      active
                        ? "border-primary bg-[var(--primary-soft)] shadow-[var(--shadow-xs)] ring-2 ring-primary/20"
                        : "border-[var(--line)] bg-surface hover:border-primary/25 hover:bg-[var(--secondary)]",
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-heading">{d.patientName}</p>
                        <p className="truncate text-xs text-muted">
                          {d.id} · {d.address}
                        </p>
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {isSingleShift(d.shift) ? (
                            <MiniBadge ok={p.complete} label={d.shift} />
                          ) : (
                            <>
                              <MiniBadge ok={p.morningDone} label="Morning" />
                              <MiniBadge ok={p.eveningDone} label="Night" />
                            </>
                          )}
                          {d.sitePin ? (
                            <span className="rounded-full bg-paper-2 px-2 py-0.5 text-[10px] font-semibold text-muted">
                              PIN
                            </span>
                          ) : null}
                        </div>
                      </div>
                      {active ? (
                        <CheckCircle2 className="h-5 w-5 shrink-0 text-primary" />
                      ) : (
                        <CircleDot className="h-5 w-5 shrink-0 text-muted/40" />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
          ) : null}

          {progress.complete ? (
            <section className="rounded-[var(--radius-xl)] border border-success/25 bg-[var(--success-soft)] px-4 py-6 text-center">
              <CheckCircle2 className="mx-auto h-10 w-10 text-success" />
              <p className="font-display mt-3 text-2xl text-success">Duty completed</p>
              <p className="mt-1 text-sm text-success/80">
                Morning + night done · {formatINR(shiftPay)} earned
              </p>
            </section>
          ) : (
            <>
              <section className="soft-panel rounded-2xl p-3">
                <p className="mb-2 text-xs font-bold text-heading">How check-in works</p>
                <ol className="grid grid-cols-3 gap-2 text-center">
                  {[
                    { icon: <MapPin className="h-4 w-4" />, label: "Location", hint: "Auto GPS" },
                    { icon: <Camera className="h-4 w-4" />, label: "Selfie", hint: "Live photo" },
                    { icon: <CheckCircle2 className="h-4 w-4" />, label: "Confirm", hint: "Present" },
                  ].map((s, i) => (
                    <li key={s.label} className="rounded-xl bg-paper-2/60 px-2 py-2.5">
                      <span className="mx-auto grid h-8 w-8 place-items-center rounded-full bg-[var(--primary-soft)] text-primary">
                        {s.icon}
                      </span>
                      <p className="mt-1 text-xs font-bold text-heading">
                        {i + 1}. {s.label}
                      </p>
                      <p className="text-[10px] text-muted">{s.hint}</p>
                    </li>
                  ))}
                </ol>
              </section>

              <Drawer
                open={markOpen}
                onClose={() => setMarkOpen(false)}
                title="Duty check-in"
                description={[
                  selected?.patientName,
                  selected?.shift,
                  new Date().toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" }),
                  selected?.id,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              >
                <div className="space-y-4">
                  <ol className="flex items-start px-1">
                    {[
                      { num: 1 as const, label: "Location", done: wizardStep > 1 },
                      { num: 2 as const, label: "Selfie", done: wizardStep > 2 },
                      { num: 3 as const, label: "Confirm", done: false },
                    ].map((s, i, arr) => {
                      const active = wizardStep === s.num;
                      return (
                        <li key={s.label} className="flex flex-1 flex-col items-start gap-1 last:flex-none">
                          <div className="flex w-full items-center">
                            <button
                              type="button"
                              disabled={!s.done}
                              onClick={() => s.done && setWizardStep(s.num)}
                              className={cn(
                                "grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-bold transition",
                                s.done
                                  ? "cursor-pointer bg-success text-white"
                                  : active
                                    ? "bg-primary text-white ring-4 ring-[var(--primary-soft)]"
                                    : "bg-paper-2 text-muted",
                              )}
                            >
                              {s.done ? <CheckCircle2 className="h-4 w-4" /> : s.num}
                            </button>
                            {i < arr.length - 1 ? (
                              <span
                                className={cn(
                                  "mx-1.5 h-0.5 flex-1 rounded-full transition",
                                  s.done ? "bg-success" : "bg-[var(--line)]",
                                )}
                              />
                            ) : null}
                          </div>
                          <span
                            className={cn(
                              "text-[10px] font-semibold uppercase tracking-wide",
                              s.done ? "text-success" : active ? "text-primary" : "text-muted",
                            )}
                          >
                            {s.label}
                          </span>
                        </li>
                      );
                    })}
                  </ol>

                  {wizardStep === 1 ? (
                    <div className="space-y-3">
                  {/* GPS */}
                  <section
                    className={cn(
                      "overflow-hidden rounded-2xl border",
                      gpsTone === "success" && "border-success/30",
                      gpsTone === "warning" && "border-warning/40",
                      gpsTone === "danger" && "border-danger/30",
                      gpsTone === "neutral" && "border-[var(--line)]",
                    )}
                  >
                    <div
                      className={cn(
                        "flex items-center gap-3 px-3.5 py-3",
                        gpsTone === "success" && "bg-[linear-gradient(120deg,var(--success-soft),transparent)]",
                        gpsTone === "warning" && "bg-[linear-gradient(120deg,var(--warning-soft),transparent)]",
                        gpsTone === "danger" && "bg-[linear-gradient(120deg,var(--danger-soft),transparent)]",
                        gpsTone === "neutral" && "bg-paper-2/70",
                      )}
                    >
                      <span
                        className={cn(
                          "relative grid h-11 w-11 shrink-0 place-items-center rounded-2xl text-white shadow-sm",
                          gpsTone === "success" && "bg-success",
                          gpsTone === "warning" && "bg-warning",
                          gpsTone === "danger" && "bg-danger",
                          gpsTone === "neutral" && "bg-primary",
                        )}
                      >
                        {gpsLoading ? (
                          <span className="absolute inset-0 animate-ping rounded-2xl bg-primary/40" />
                        ) : null}
                        <Navigation className={cn("relative h-5 w-5", gpsLoading && "animate-pulse")} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p
                          className={cn(
                            "text-sm font-bold leading-snug",
                            gpsTone === "success" && "text-success",
                            gpsTone === "warning" && "text-[var(--warning)]",
                            gpsTone === "danger" && "text-danger",
                            gpsTone === "neutral" && "text-heading",
                          )}
                        >
                          {!gps
                            ? gpsError || (gpsLoading ? "Checking your location…" : "Waiting for GPS")
                            : !usableGps
                              ? gpsError || "GPS signal is weak — enable high accuracy and refresh"
                              : within
                                ? "Location verified · within allowed range"
                                : `Outside allowed range · ${formatDistance(distance!)} away`}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={refreshGps}
                        disabled={gpsLoading}
                        title="Refresh location"
                        aria-label="Refresh location"
                        className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-[var(--line)] bg-surface text-primary shadow-xs transition hover:bg-[var(--primary-soft)] disabled:opacity-60"
                      >
                        <RefreshCw className={cn("h-4 w-4", gpsLoading && "animate-spin")} />
                      </button>
                    </div>

                    <div className="grid grid-cols-3 divide-x divide-[var(--line)] border-t border-[var(--line)] bg-surface text-center">
                      <div className="px-2 py-2">
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">Distance from patient</p>
                        <p className="text-sm font-bold tabular-nums text-heading">
                          {distance != null ? formatDistance(distance) : "—"}
                        </p>
                      </div>
                      <div className="px-2 py-2">
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">GPS signal</p>
                        <p className="text-sm font-bold tabular-nums text-heading">
                          {gps
                            ? `${quality === "good" ? "Strong" : quality === "ok" ? "Fair" : "Weak"} · ${formatAccuracy(gps.accuracy)}`
                            : "—"}
                        </p>
                      </div>
                      <div className="px-2 py-2">
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">Allowed range</p>
                        <p className="text-sm font-bold tabular-nums text-heading">{radius} m</p>
                      </div>
                    </div>

                    {gps ? (
                      <div className="h-1 bg-paper-2">
                        <div
                          className={cn(
                            "h-full transition-all",
                            quality === "good" ? "bg-success" : quality === "ok" ? "bg-primary" : "bg-danger",
                          )}
                          style={{ width: `${qualityPct(gps.accuracy)}%` }}
                        />
                      </div>
                    ) : null}

                    {(cityMismatch && usableGps) || (weakGps && within) || allowPhotoOnlyAttendance ? (
                      <div className="space-y-1.5 border-t border-[var(--line)] bg-surface px-3.5 py-2.5 text-xs">
                        {cityMismatch && usableGps ? (
                          <p className="text-danger">
                            Site ka saved GPS galat ho sakta hai — care desk se location dubara set karvao.
                          </p>
                        ) : null}
                        {weakGps && within ? (
                          <p className="text-[var(--warning)]">
                            GPS thoda weak hai (±{Math.round(gps?.accuracy || 0)}m), lekin aap fence ke andar ho.
                          </p>
                        ) : null}
                        {allowPhotoOnlyAttendance ? (
                          <p className="font-semibold text-success">
                            Photo-only attendance on hai — GPS issue me bhi photo se present laga sakte ho.
                          </p>
                        ) : null}
                      </div>
                    ) : null}

                    <details className="group border-t border-[var(--line)] bg-surface px-3.5 py-2 text-xs">
                      <summary className="cursor-pointer list-none font-semibold text-muted hover:text-heading">
                        Technical details
                      </summary>
                      <div className="mt-1.5 grid gap-1 text-muted sm:grid-cols-2">
                        <p>
                          You:{" "}
                          <span className="font-semibold text-heading">
                            {gps ? `${gps.lat.toFixed(5)}, ${gps.lng.toFixed(5)}` : "—"}
                          </span>
                        </p>
                        <p>
                          Site:{" "}
                          <span className="font-semibold text-heading">
                            {siteLat != null && siteLng != null
                              ? `${siteLat.toFixed(5)}, ${siteLng.toFixed(5)}`
                              : "Not set"}
                          </span>
                        </p>
                      </div>
                    </details>
                  </section>

                    {!within || !usableGps ? (
                      <div className="space-y-1.5 rounded-2xl border border-[var(--line)] bg-paper-2/40 p-3">
                        <p className="text-xs font-semibold text-heading">
                          Why are you checking in outside range?
                        </p>
                        <div className="space-y-1.5">
                          {[
                            "Weak GPS signal (at patient's home)",
                            "Saved site location is wrong",
                            "Remote / off-site duty",
                          ].map((reason) => {
                            const picked = overrideReason === reason;
                            return (
                              <button
                                key={reason}
                                type="button"
                                onClick={() => {
                                  const next = picked ? "" : reason;
                                  setOverrideReason(next);
                                  setDemoForce(Boolean(next));
                                }}
                                className={cn(
                                  "flex w-full items-center gap-2.5 rounded-xl border px-3 py-2 text-left text-xs font-medium transition",
                                  picked
                                    ? "border-primary bg-[var(--primary-soft)] text-primary"
                                    : "border-[var(--line)] bg-surface text-heading hover:bg-paper-2",
                                )}
                              >
                                <span
                                  className={cn(
                                    "grid h-4 w-4 shrink-0 place-items-center rounded-full border",
                                    picked ? "border-primary bg-primary text-white" : "border-[var(--line-strong)]",
                                  )}
                                >
                                  {picked ? <span className="h-1.5 w-1.5 rounded-full bg-white" /> : null}
                                </span>
                                <span>{reason}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ) : null}

                    <div className="flex gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setMarkOpen(false)}
                        className="btn btn-outline flex-1 justify-center"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={
                          (!gps && !allowPhotoOnlyAttendance) ||
                          ((!within || !usableGps) && !overrideReason && !allowPhotoOnlyAttendance)
                        }
                        onClick={() => setWizardStep(2)}
                        className="btn btn-primary flex-[2] justify-center disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        Continue to selfie →
                      </button>
                    </div>
                    </div>
                  ) : null}

                  {wizardStep === 2 ? (
                    <div className="space-y-3">
                      <PhotoCapture
                        ref={photoCaptureRef}
                        value={photoDataUrl}
                        onChange={setPhotoDataUrl}
                        title={
                          nextSlot === "evening"
                            ? "Take night check-in photo"
                            : "Take morning check-in photo"
                        }
                        hint="Tap to open camera or choose from gallery"
                        captureMode="environment"
                      />
                      <div className="flex gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setWizardStep(1)}
                          className="btn btn-outline flex-1 justify-center"
                        >
                          ← Back
                        </button>
                        <button
                          type="button"
                          disabled={!photoDataUrl}
                          onClick={() => setWizardStep(3)}
                          className="btn btn-primary flex-[2] justify-center disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          Next: Confirm →
                        </button>
                      </div>
                    </div>
                  ) : null}

                  {wizardStep === 3 ? (
                    <div className="space-y-3">
                      <div className="flex items-center gap-3 rounded-2xl border border-[var(--line)] bg-paper-2/40 p-3">
                        {photoDataUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={photoDataUrl}
                            alt="Check-in selfie"
                            className="h-16 w-16 shrink-0 rounded-xl object-cover ring-2 ring-success/40"
                          />
                        ) : null}
                        <div className="min-w-0 flex-1 space-y-1">
                          <p className="text-sm font-bold text-heading">
                            {selected?.patientName} · {selected?.shift}
                          </p>
                          <p className="text-xs text-muted">
                            Location:{" "}
                            <span className={cn("font-semibold", gpsTone === "success" || demoForce ? "text-success" : "text-danger")}>
                              {demoForce
                                ? overrideReason || "Remote / off-site check-in"
                                : within
                                  ? `Verified (${formatDistance(distance!)})`
                                  : distance != null
                                    ? `${formatDistance(distance)} away`
                                    : "GPS"}
                            </span>
                          </p>
                          <p className="text-xs font-semibold text-success">Photo attached ✓</p>
                        </div>
                      </div>

                      {needsPin ? (
                        <div className="rounded-2xl border border-[var(--line)] bg-surface p-3">
                          <label className="text-[11px] font-bold uppercase tracking-wide text-muted">
                            Care site PIN
                          </label>
                          <div className="mt-1.5 flex items-center gap-2">
                            <KeyRound className="h-4 w-4 text-primary" />
                            <input
                              className="field max-w-[12rem] tracking-[0.35em]"
                              inputMode="numeric"
                              pattern="[0-9]*"
                              maxLength={6}
                              placeholder="••••"
                              value={sitePin}
                              onChange={(e) =>
                                setSitePin(e.target.value.replace(/\D/g, "").slice(0, 6))
                              }
                            />
                          </div>
                        </div>
                      ) : null}

                      {farAway ? (
                        <button
                          type="button"
                          disabled={!gps || saving || !photoDataUrl || !nextSlot}
                          onClick={() => nextSlot && submitSlot(nextSlot, { pinCareSite: true })}
                          className="btn btn-outline w-full justify-center disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <MapPin className="h-4 w-4" />
                          Pin care site to my GPS &amp; mark present
                        </button>
                      ) : null}

                      <div className="flex gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setWizardStep(2)}
                          className="btn btn-outline flex-1 justify-center"
                        >
                          ← Back
                        </button>
                        <button
                          type="button"
                          onClick={() => nextSlot && submitSlot(nextSlot)}
                          disabled={!nextSlot || Boolean(requirementsReason) || saving}
                          className="btn btn-primary flex-[2] justify-center !py-3 text-base disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {nextSlot === "evening" ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
                          {saving
                            ? "Saving…"
                            : isSingleShift(selected?.shift)
                              ? `Mark ${selected?.shift} Present`
                              : nextSlot === "evening"
                                ? "Mark Night Present"
                                : "Mark Morning Present"}
                        </button>
                      </div>

                      {actionHint ? (
                        <p className="text-center text-xs text-muted">{actionHint}</p>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              </Drawer>
            </>
          )}

          {error ? (
            <p className="rounded-[var(--radius-xl)] bg-[var(--danger-soft)] px-4 py-3 text-sm text-danger">
              {error}
            </p>
          ) : null}
          {message ? (
            <p className="rounded-[var(--radius-xl)] bg-[var(--success-soft)] px-4 py-3 text-sm text-success">
              {message}
            </p>
          ) : null}
        </div>

        {/* History drawer */}
        <Drawer
          open={historyOpen}
          onClose={() => setHistoryOpen(false)}
          title="Attendance history"
          description={`${filteredHistory.length} check-in records · morning, night and visit`}
          wide
        >
          <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
            {(
              [
                ["all", "All"],
                ["morning", "Morning"],
                ["night", "Night"],
                ["visit", "Visit"],
                ["week", "This week"],
                ["month", "This month"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setHistoryFilter(key);
                  resetHistPage();
                }}
                className={cn(
                  "shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold transition",
                  historyFilter === key
                    ? "bg-primary text-[var(--sidebar-fg)]"
                    : "bg-paper-2 text-heading hover:bg-[var(--secondary)]",
                )}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="mt-3 space-y-2">
            {filteredHistory.length === 0 ? (
              <div className="rounded-[var(--radius-lg)] bg-paper-2 px-4 py-8 text-center text-sm text-muted">
                No attendance records for this filter.
              </div>
            ) : (
              <>
              {histRows.map((a) => {
                const kind = markKind(a.type, duties.find((d) => d.id === a.bookingId)?.shift);
                const kindLabel = kind === "night" ? "Night" : kind === "visit" ? "Visit" : "Morning";
                return (
                  <article
                    key={a.id}
                    className="rounded-[var(--radius-lg)] border border-[var(--line)] bg-surface p-2 shadow-[var(--shadow-xs)] transition hover:border-primary/25"
                  >
                    <div className="flex items-center gap-2.5">
                      {a.photoUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={a.photoUrl}
                          alt=""
                          className="h-14 w-14 shrink-0 rounded-lg bg-paper-2 object-cover"
                        />
                      ) : (
                        <div className="grid h-14 w-14 shrink-0 place-items-center rounded-lg bg-paper-2">
                          <Camera className="h-5 w-5 text-muted" />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={cn(
                              "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase",
                              kind === "morning"
                                ? "bg-[var(--primary-soft)] text-primary"
                                : kind === "visit"
                                  ? "bg-[var(--warning-soft)] text-[var(--warning)]"
                                  : "bg-[var(--success-soft)] text-success",
                            )}
                          >
                            {kind === "night" ? (
                              <Moon className="h-3 w-3" />
                            ) : (
                              <Sun className="h-3 w-3" />
                            )}
                            {kindLabel}
                          </span>
                          {a.punctualityStatus ? (
                            <Badge
                              tone={
                                a.punctualityStatus === "present"
                                  ? "success"
                                  : a.punctualityStatus === "late"
                                    ? "warning"
                                    : "danger"
                              }
                            >
                              {a.punctualityStatus}
                              {a.minutesLate ? ` · ${a.minutesLate}m` : ""}
                            </Badge>
                          ) : null}
                          <Badge tone={a.withinGeofence ? "success" : "warning"}>
                            {a.withinGeofence ? "On site" : "Outside"}
                          </Badge>
                          {a.gpsQuality === "weak" ? (
                            <Badge tone="danger">Weak GPS</Badge>
                          ) : null}
                        </div>
                        <p className="mt-1 flex items-center gap-1 truncate text-xs text-muted">
                          <Clock3 className="h-3 w-3 shrink-0" />
                          <span className="truncate">
                            {formatDateTime(a.createdAt)} · {a.bookingId} · {formatDistance(a.distanceMeters)}
                          </span>
                        </p>
                      </div>
                    </div>
                  </article>
                );
              })}
              <Pagination
                page={histPage}
                pageCount={histPageCount}
                pageSize={histPageSize}
                total={history.length}
                filteredCount={filteredHistory.length}
                onPageChange={setHistPage}
                onPageSizeChange={setHistPageSize}
                pageSizeOptions={[5, 10, 20]}
                noun="marks"
                className="!border-t-0 !pt-2"
              />
              </>
            )}
          </div>
        </Drawer>
      </div>
    </div>
  );
}

function SlotMetric({
  icon,
  title,
  status,
  done,
  active,
}: {
  icon: React.ReactNode;
  title: string;
  status: string;
  done: boolean;
  active: boolean;
}) {
  return (
    <div
      className={cn(
        "nurse-hero-chip",
        done && "border-success/30 bg-[var(--success-soft)]",
        active && !done && "border-primary/35 bg-[var(--primary-soft)]",
      )}
    >
      <p className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.1em] text-muted">
        {icon}
        {title}
      </p>
      <p className="mt-0.5 truncate text-sm font-bold text-heading">{status}</p>
    </div>
  );
}

function MiniBadge({ ok, label }: { ok: boolean; label: string }) {
  return (
    <span
      className={cn(
        "rounded-full px-2 py-0.5 text-[10px] font-semibold",
        ok ? "bg-[var(--success-soft)] text-success" : "bg-paper-2 text-muted",
      )}
    >
      {label} {ok ? "✓" : "–"}
    </span>
  );
}

