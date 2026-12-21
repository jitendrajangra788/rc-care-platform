"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useScrollLock } from "@/lib/scroll-lock";
import {
  CheckCircle2,
  Loader2,
  MapPin,
  MapPinned,
  Navigation,
  RefreshCw,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import type { Booking } from "@/lib/types";

function distanceMeters(lat1: number, lng1: number, lat2: number, lng2: number) {
  const R = 6371000;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

function playChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [587.33, 880, 1046.5];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.001, ctx.currentTime + i * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + i * 0.14 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.14 + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + i * 0.14);
      osc.stop(ctx.currentTime + i * 0.14 + 0.3);
    });
  } catch {
    // Ignore autoplay restrictions
  }
}

function speakReminder(staffName: string, patientName: string) {
  try {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const text = `Namaste ${staffName}, aapki duty ${patientName} ke paas assign ho gayi hai. Kripya apni attendance lagayein.`;
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = "hi-IN";
    utter.rate = 0.98;
    utter.pitch = 1;
    window.speechSynthesis.speak(utter);
  } catch {
    // Ignore speech synthesis errors
  }
}

export function NurseAttendancePrompt({
  staffName,
  duty,
  today,
  pendingAttendance,
}: {
  staffName: string;
  duty: Booking | null;
  today: string;
  pendingAttendance: boolean;
}) {
  const storageKey = duty ? `rc_att_prompt_${duty.id}_${today}` : "";
  const [open, setOpen] = useState(false);
  const [muted, setMuted] = useState(false);
  const [gps, setGps] = useState<{ lat: number; lng: number; accuracy: number } | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState("");
  const watchRef = useRef<number | null>(null);
  const spokenRef = useRef(false);
  useScrollLock(open);

  const triggerAlert = useCallback(() => {
    if (!duty || muted) return;
    playChime();
    speakReminder(staffName, duty.patientName);
  }, [duty, muted, staffName]);

  const startGps = useCallback(() => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGpsError("Is browser me GPS support nahi hai.");
      return;
    }
    setGpsError("");
    setGpsLoading(true);
    if (watchRef.current !== null) {
      navigator.geolocation.clearWatch(watchRef.current);
      watchRef.current = null;
    }
    watchRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        setGps({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: Math.round(pos.coords.accuracy),
        });
        setGpsLoading(false);
        setGpsError("");
      },
      (err) => {
        setGpsLoading(false);
        if (err.code === 1) {
          setGpsError("Location permission band hai — Allow karke Retry dabayein.");
        } else if (err.code === 2) {
          setGpsError("Phone GPS band hai — Location ON karke Retry dabayein.");
        } else {
          setGpsError("GPS signal weak hai — khuli jagah me Retry dabayein.");
        }
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 },
    );
  }, []);

  useEffect(() => {
    if (!duty || !pendingAttendance) return;
    const dismissed =
      typeof window !== "undefined" && window.sessionStorage.getItem(storageKey) === "1";
    if (dismissed) return;
    const t = window.setTimeout(() => setOpen(true), 0);
    return () => window.clearTimeout(t);
  }, [duty, pendingAttendance, storageKey]);

  useEffect(() => {
    if (!open || !duty) return;
    const gpsTimer = window.setTimeout(startGps, 0);
    let alertTimer = 0;
    if (!spokenRef.current) {
      spokenRef.current = true;
      alertTimer = window.setTimeout(() => triggerAlert(), 350);
    }
    return () => {
      window.clearTimeout(gpsTimer);
      window.clearTimeout(alertTimer);
    };
  }, [open, duty, startGps, triggerAlert]);

  useEffect(() => {
    return () => {
      if (watchRef.current !== null && typeof navigator !== "undefined" && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchRef.current);
      }
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  if (!duty || !pendingAttendance) return null;

  const radius = duty.geofenceRadiusM || 500;
  const dist =
    gps && typeof duty.lat === "number" && typeof duty.lng === "number"
      ? distanceMeters(gps.lat, gps.lng, duty.lat, duty.lng)
      : null;
  const insideZone = dist !== null ? dist <= radius : null;

  function dismiss() {
    if (typeof window !== "undefined") {
      window.sessionStorage.setItem(storageKey, "1");
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    }
    setOpen(false);
  }

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[75] flex items-end justify-center bg-[color-mix(in_srgb,var(--heading)_55%,transparent)] p-0 backdrop-blur-[3px] sm:items-center sm:p-4"
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="nurse-att-prompt-title"
        className="flex max-h-[min(92dvh,640px)] w-full max-w-md flex-col overflow-hidden rounded-t-3xl border border-[var(--line)] bg-surface shadow-[var(--shadow-lg)] sm:rounded-3xl"
      >
        {/* Top gradient header */}
        <div className="relative shrink-0 bg-[linear-gradient(120deg,#087F8C_0%,#0d5f59_60%,#10263b_100%)] px-4 pb-3.5 pt-3.5 text-white">
          <div className="flex items-start justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-semibold backdrop-blur-sm">
              <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-300" />
              Duty Assigned · Attendance Lagayein
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  if (muted) {
                    setMuted(false);
                    playChime();
                    speakReminder(staffName, duty.patientName);
                  } else {
                    setMuted(true);
                    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
                  }
                }}
                className="rounded-full bg-white/15 p-1.5 text-white transition hover:bg-white/25"
                aria-label={muted ? "Unmute voice alert" : "Mute voice alert"}
                title={muted ? "Unmute voice" : "Mute voice"}
              >
                {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={dismiss}
                className="rounded-full bg-white/15 p-1.5 text-white transition hover:bg-white/25"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <h2 id="nurse-att-prompt-title" className="mt-2.5 text-lg font-bold tracking-tight">
            Namaste {staffName}, apni attendance lagayein
          </h2>
          <p className="mt-0.5 text-xs text-white/80">
            Aapko aaj ki duty assign ho gayi hai. GPS verify karke check-in karein.
          </p>
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto overscroll-contain p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {/* Duty summary card */}
          <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface-muted)] p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-bold text-heading">{duty.patientName}</p>
              <span className="rounded-full bg-[var(--primary-soft)] px-2.5 py-0.5 text-[11px] font-semibold capitalize text-primary">
                {duty.shift} shift
              </span>
            </div>
            <p className="mt-1 flex items-center gap-1.5 text-xs text-muted">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-primary" />
              <span className="truncate">{duty.address || duty.careType}</span>
            </p>
          </div>

          {/* Live GPS card */}
          <div className="rounded-2xl border border-[var(--line)] bg-surface p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-heading">
                <Navigation className="h-3.5 w-3.5 text-primary" />
                Live GPS Status
              </span>
              <button
                type="button"
                onClick={startGps}
                className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
              >
                <RefreshCw className={`h-3 w-3 ${gpsLoading ? "animate-spin" : ""}`} />
                Refresh GPS
              </button>
            </div>

            {gpsLoading && !gps ? (
              <p className="mt-2 flex items-center gap-2 text-xs text-muted">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
                GPS location lock ho rahi hai…
              </p>
            ) : gpsError ? (
              <p className="mt-2 rounded-lg bg-[var(--danger-soft)] px-2.5 py-1.5 text-xs font-medium text-danger">
                {gpsError}
              </p>
            ) : gps ? (
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-success">
                  <CheckCircle2 className="h-4 w-4" />
                  GPS Ready (±{gps.accuracy}m)
                </span>
                {dist !== null ? (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                      insideZone
                        ? "bg-[var(--success-soft)] text-success"
                        : "bg-[var(--warning-soft)] text-warning"
                    }`}
                  >
                    {insideZone
                      ? `${dist}m · Inside ${radius}m zone`
                      : `${dist}m away (limit ${radius}m)`}
                  </span>
                ) : null}
              </div>
            ) : null}
          </div>

          {/* Actions */}
          <div className="flex flex-col gap-2 sm:flex-row">
            <button
              type="button"
              onClick={() => {
                dismiss();
                window.dispatchEvent(new CustomEvent("rc:open-mark-present"));
              }}
              className="btn btn-primary h-11 flex-1 justify-center text-sm font-semibold"
            >
              <MapPinned className="h-4 w-4" />
              Mark Attendance Now
            </button>
            <button
              type="button"
              onClick={() => triggerAlert()}
              className="btn btn-outline h-11 justify-center sm:w-auto"
              title="Replay voice reminder"
            >
              <Volume2 className="h-4 w-4" />
              Voice
            </button>
          </div>
          <button
            type="button"
            onClick={dismiss}
            className="w-full py-1 text-center text-xs font-medium text-muted hover:text-heading"
          >
            Baad me yaad dilayein (Remind later)
          </button>
        </div>
      </div>
    </div>
  );
}
