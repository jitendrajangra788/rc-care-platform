"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Bell, Siren, X } from "lucide-react";
import type { ActivityEvent, AppNotification } from "@/lib/types";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  notificationKindToEvent,
  notifyEvent,
  setOrgSoundDefault,
  unlockNotificationSound,
  type NotifyEvent,
} from "@/lib/notification-sound";
import { toast } from "@/components/ui/toast";
import { reloadAfterSave } from "@/lib/client-refresh";

type BellItem = {
  id: string;
  title: string;
  detail?: string;
  href?: string;
  createdAt: string;
  unread: boolean;
  source: "notification" | "activity";
  event: NotifyEvent;
};

const EVENT_PRIORITY: NotifyEvent[] = [
  "sos",
  "duty",
  "leave_request",
  "leave_decision",
  "attendance",
  "general",
];

function sameAlert(
  note: { title: string; href?: string; createdAt: string },
  activity: { title: string; href?: string; createdAt: string },
) {
  const closeInTime =
    Math.abs(+new Date(note.createdAt) - +new Date(activity.createdAt)) < 5000;
  if (!closeInTime) return false;
  if (note.title === activity.title) return true;
  return Boolean(note.href && activity.href && note.href === activity.href);
}

function activityEvent(kind?: string): NotifyEvent {
  if (kind === "sos") return "sos";
  if (kind === "leave") return "leave_request";
  return "general";
}

export function ActivityBell({ historyHref }: { historyHref?: string }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<BellItem[]>([]);
  const [unread, setUnread] = useState(0);
  const [sos, setSos] = useState<BellItem | null>(null);
  const [leaveAlert, setLeaveAlert] = useState<BellItem | null>(null);
  const loading = useRef(false);
  const openRef = useRef(false);
  const primed = useRef(false);
  const seen = useRef<Set<string>>(new Set());
  const dismissedSos = useRef<Set<string>>(new Set());
  const dismissedLeave = useRef<Set<string>>(new Set());

  const load = useCallback(async (full = false) => {
    if (loading.current) return;
    loading.current = true;
    try {
      const [noteRes, actRes] = await Promise.all([
        fetch("/api/notifications", { cache: "no-store" }),
        fetch("/api/activity", { cache: "no-store" }),
      ]);
      const notes = noteRes.ok ? await noteRes.json() : { notifications: [], unread: 0 };
      const acts = actRes.ok ? await actRes.json() : { activities: [], unread: 0 };
      setOrgSoundDefault(notes.notificationSound !== false);

      const notifications: AppNotification[] = notes.notifications || [];
      const activities: Array<ActivityEvent & { unread?: boolean }> = acts.activities || [];
      const uniqueActivities = activities.filter(
        (a) => !notifications.some((n) => sameAlert(n, a)),
      );
      const noteUnread = Number(notes.unread || notifications.filter((n) => !n.readAt).length || 0);
      const actUnread = uniqueActivities.filter((a) => a.unread).length;
      setUnread(noteUnread + actUnread);

      const merged: BellItem[] = [
        ...notifications.map((n) => ({
          id: `n-${n.id}`,
          title: n.title,
          detail: n.body,
          href: n.href,
          createdAt: n.createdAt,
          unread: !n.readAt,
          source: "notification" as const,
          event: notificationKindToEvent(n.kind),
        })),
        ...uniqueActivities.map((a) => ({
          id: `a-${a.id}`,
          title: a.title,
          detail: a.detail,
          href: a.href,
          createdAt: a.createdAt,
          unread: Boolean(a.unread),
          source: "activity" as const,
          event: activityEvent(a.kind),
        })),
      ].sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));

      const fresh = merged.filter((item) => item.unread && !seen.current.has(item.id));
      for (const item of merged) seen.current.add(item.id);
      if (primed.current && fresh.length) {
        const top = EVENT_PRIORITY.map((ev) => fresh.find((f) => f.event === ev)).find(Boolean);
        if (top) {
          notifyEvent(top.event, { dedupeKey: top.id });
          toast.info(top.title, top.detail);
        }
        const newLeave = fresh.find(
          (f) =>
            f.title.toLowerCase().includes("leave request") &&
            !dismissedLeave.current.has(f.id),
        );
        if (newLeave) setLeaveAlert(newLeave);
        const el = document.activeElement as HTMLElement | null;
        const typing =
          el &&
          (el.tagName === "INPUT" ||
            el.tagName === "TEXTAREA" ||
            el.tagName === "SELECT" ||
            el.isContentEditable);
        const modalOpen = !!document.querySelector(
          '[role="dialog"], [aria-modal="true"], .fixed.inset-0.z-50',
        );
        if (!typing && !modalOpen) reloadAfterSave();
      }
      primed.current = true;

      const openSos = merged.find(
        (item) => item.event === "sos" && item.unread && !dismissedSos.current.has(item.id),
      );
      setSos(openSos || null);

      if (full || openRef.current) setItems(merged);
    } finally {
      loading.current = false;
    }
  }, []);

  useEffect(() => {
    const unlock = () => {
      if (unlockNotificationSound()) {
        window.removeEventListener("touchstart", unlock);
        window.removeEventListener("click", unlock);
        window.removeEventListener("keydown", unlock);
      }
    };
    window.addEventListener("touchstart", unlock, { passive: true });
    window.addEventListener("click", unlock, { passive: true });
    window.addEventListener("keydown", unlock, { passive: true });

    const boot = window.setTimeout(() => void load(false), 800);
    const t = window.setInterval(() => {
      if (document.visibilityState === "visible") void load(false);
    }, 8000);
    const onVis = () => {
      if (document.visibilityState === "visible") void load(false);
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.clearTimeout(boot);
      window.clearInterval(t);
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("touchstart", unlock);
      window.removeEventListener("click", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, [load]);

  async function markAllRead() {
    setUnread(0);
    await Promise.all([
      fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ markAll: true }),
      }),
      fetch("/api/activity", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ markAllRead: true }),
      }),
    ]);
  }

  function closePanel() {
    openRef.current = false;
    setOpen(false);
  }

  return (
    <div className="relative">
      {sos ? (
        <div
          role="alert"
          className="fixed inset-x-3 top-3 z-[60] mx-auto flex max-w-xl items-center gap-3 rounded-[var(--radius-xl)] border-2 border-[var(--danger)] bg-[var(--danger)] px-4 py-3 text-white shadow-[var(--shadow-lg)] motion-safe:animate-pulse"
        >
          <Siren className="h-6 w-6 shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold uppercase tracking-wide">{sos.title}</p>
            <p className="truncate text-xs opacity-90">{sos.detail || formatDateTime(sos.createdAt)}</p>
          </div>
          {sos.href ? (
            <Link
              href={sos.href}
              prefetch={false}
              className="rounded-full bg-white px-3 py-1.5 text-xs font-bold text-[var(--danger)]"
              onClick={() => {
                dismissedSos.current.add(sos.id);
                setSos(null);
              }}
            >
              Open SOS
            </Link>
          ) : null}
          <button
            type="button"
            aria-label="Dismiss SOS banner"
            className="grid h-8 w-8 place-items-center rounded-full hover:bg-white/15"
            onClick={() => {
              dismissedSos.current.add(sos.id);
              setSos(null);
            }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : null}

      {leaveAlert ? (
        <div
          className="fixed inset-0 z-[80] flex items-end justify-center bg-[color-mix(in_srgb,var(--heading)_50%,transparent)] p-3 backdrop-blur-[2px] sm:items-center"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm overflow-hidden rounded-2xl border border-[var(--line)] bg-surface shadow-[var(--shadow-lg)]">
            <div className="flex items-start justify-between gap-2 bg-[linear-gradient(120deg,#087F8C_0%,#10263b_100%)] px-4 py-3 text-white">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-200">
                  New Leave Request
                </p>
                <h3 className="mt-0.5 text-base font-bold">{leaveAlert.title}</h3>
              </div>
              <button
                type="button"
                aria-label="Close"
                onClick={() => {
                  dismissedLeave.current.add(leaveAlert.id);
                  setLeaveAlert(null);
                }}
                className="rounded-full bg-white/15 p-1 text-white hover:bg-white/25"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 p-4">
              {leaveAlert.detail ? (
                <p className="rounded-xl bg-paper-2 px-3 py-2 text-sm font-semibold text-heading">
                  Dates: {leaveAlert.detail}
                </p>
              ) : null}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    dismissedLeave.current.add(leaveAlert.id);
                    setLeaveAlert(null);
                  }}
                  className="btn btn-outline btn-sm flex-1 justify-center"
                >
                  Later
                </button>
                <Link
                  href={leaveAlert.href || "/dashboard/admin/leave"}
                  onClick={() => {
                    dismissedLeave.current.add(leaveAlert.id);
                    setLeaveAlert(null);
                  }}
                  className="btn btn-primary btn-sm flex-[2] justify-center"
                >
                  Review &amp; Approve
                </Link>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      <button
        type="button"
        onClick={() => {
          unlockNotificationSound();
          const next = !open;
          openRef.current = next;
          setOpen(next);
          if (next) {
            void load(true);
            if (unread > 0) void markAllRead();
          }
        }}
        className="relative grid h-10 w-10 place-items-center rounded-full border border-[var(--line)] bg-surface text-heading transition hover:bg-paper-2"
        aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
      >
        <Bell className="h-4 w-4" />
        {unread > 0 ? (
          <span className="absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-danger px-1 text-[10px] font-bold text-[var(--sidebar-fg)]">
            {unread > 9 ? "9+" : unread}
          </span>
        ) : null}
      </button>

      {open ? (
        <>
          <button
            type="button"
            className="fixed inset-0 z-40"
            aria-label="Close notifications"
            onClick={closePanel}
          />
          <div className="fixed inset-x-3 top-[4.5rem] z-50 max-h-[min(70vh,28rem)] overflow-hidden rounded-[var(--radius-xl)] border border-[var(--line)] bg-surface shadow-[var(--shadow-lg)] sm:absolute sm:inset-x-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-[min(92vw,360px)]">
            <div className="flex items-center justify-between border-b border-[var(--line)] px-4 py-3">
              <p className="text-sm font-semibold text-heading">Notifications</p>
              <div className="flex items-center gap-3">
                {historyHref ? (
                  <Link
                    href={historyHref}
                    prefetch={false}
                    onClick={closePanel}
                    className="text-xs font-semibold text-primary"
                  >
                    History & sound
                  </Link>
                ) : null}
                <button
                  type="button"
                  onClick={() => void markAllRead()}
                  className="text-xs font-semibold text-primary"
                >
                  Mark read
                </button>
              </div>
            </div>
            <div className="max-h-[min(60vh,22rem)] overflow-y-auto overscroll-contain">
              {items.length === 0 ? (
                <p className="px-4 py-10 text-center text-sm text-muted">No notifications yet</p>
              ) : (
                items.slice(0, 16).map((item) => (
                  <Link
                    key={item.id}
                    href={item.href || "#"}
                    prefetch={false}
                    onClick={closePanel}
                    className={cn(
                      "block border-b border-[var(--line)] px-4 py-3 transition hover:bg-paper-2",
                      item.unread && "bg-primary/[0.04]",
                      item.event === "sos" && "border-l-4 border-l-[var(--danger)]",
                    )}
                  >
                    <p className="break-words text-sm font-semibold text-heading">{item.title}</p>
                    {item.detail ? (
                      <p className="mt-0.5 line-clamp-2 break-words text-xs text-muted">
                        {item.detail}
                      </p>
                    ) : null}
                    <p className="mt-1 text-[11px] text-muted">
                      {formatDateTime(item.createdAt)}
                    </p>
                  </Link>
                ))
              )}
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
