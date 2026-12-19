"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Bell } from "lucide-react";
import type { ActivityEvent, AppNotification } from "@/lib/types";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  playNotificationSound,
  readLocalSoundPref,
  unlockNotificationSound,
} from "@/lib/notification-sound";

type BellItem = {
  id: string;
  title: string;
  detail?: string;
  href?: string;
  createdAt: string;
  unread: boolean;
  source: "notification" | "activity";
};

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

export function ActivityBell() {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<BellItem[]>([]);
  const [unread, setUnread] = useState(0);
  const loading = useRef(false);
  const openRef = useRef(false);
  const primed = useRef(false);
  const lastUnread = useRef(0);
  const soundOn = useRef(true);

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
      const localPref = readLocalSoundPref();
      soundOn.current = localPref ?? notes.notificationSound !== false;

      const notifications: AppNotification[] = notes.notifications || [];
      const activities: Array<ActivityEvent & { unread?: boolean }> = acts.activities || [];
      const uniqueActivities = activities.filter(
        (a) => !notifications.some((n) => sameAlert(n, a)),
      );
      const noteUnread = Number(notes.unread || notifications.filter((n) => !n.readAt).length || 0);
      const actUnread = uniqueActivities.filter((a) => a.unread).length;
      const nextUnread = noteUnread + actUnread;

      if (primed.current && nextUnread > lastUnread.current && soundOn.current) {
        playNotificationSound();
      }
      primed.current = true;
      lastUnread.current = nextUnread;
      setUnread(nextUnread);

      if (full || openRef.current) {
        const merged: BellItem[] = [
          ...notifications.map((n) => ({
            id: `n-${n.id}`,
            title: n.title,
            detail: n.body,
            href: n.href,
            createdAt: n.createdAt,
            unread: !n.readAt,
            source: "notification" as const,
          })),
          ...uniqueActivities.map((a) => ({
            id: `a-${a.id}`,
            title: a.title,
            detail: a.detail,
            href: a.href,
            createdAt: a.createdAt,
            unread: Boolean(a.unread),
            source: "activity" as const,
          })),
        ].sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
        setItems(merged);
      }
    } finally {
      loading.current = false;
    }
  }, []);

  useEffect(() => {
    const unlock = () => unlockNotificationSound();
    window.addEventListener("pointerdown", unlock, { once: true });
    window.addEventListener("keydown", unlock, { once: true });
    const onPref = () => {
      const localPref = readLocalSoundPref();
      if (localPref !== null) soundOn.current = localPref;
    };
    window.addEventListener("rc-notification-sound", onPref);

    const boot = window.setTimeout(() => void load(false), 800);
    const t = window.setInterval(() => {
      if (document.visibilityState === "visible") void load(false);
    }, 15000);
    const onVis = () => {
      if (document.visibilityState === "visible") void load(false);
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.clearTimeout(boot);
      window.clearInterval(t);
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
      window.removeEventListener("rc-notification-sound", onPref);
    };
  }, [load]);

  async function markAllRead() {
    setUnread(0);
    lastUnread.current = 0;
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

  return (
    <div className="relative">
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
        aria-label="Notifications"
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
            onClick={() => {
              openRef.current = false;
              setOpen(false);
            }}
          />
          <div className="fixed inset-x-3 top-[4.5rem] z-50 max-h-[min(70vh,28rem)] overflow-hidden rounded-[var(--radius-xl)] border border-[var(--line)] bg-surface shadow-[var(--shadow-lg)] sm:absolute sm:inset-x-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-[min(92vw,360px)]">
            <div className="flex items-center justify-between border-b border-[var(--line)] px-4 py-3">
              <p className="text-sm font-semibold text-heading">Notifications</p>
              <button
                type="button"
                onClick={() => void markAllRead()}
                className="text-xs font-semibold text-primary"
              >
                Mark read
              </button>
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
                    onClick={() => {
                      openRef.current = false;
                      setOpen(false);
                    }}
                    className={cn(
                      "block border-b border-[var(--line)] px-4 py-3 transition hover:bg-paper-2",
                      item.unread && "bg-primary/[0.04]",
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
