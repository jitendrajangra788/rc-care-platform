"use client";

import { useMemo, useSyncExternalStore } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { Panel } from "@/components/dashboard/DashboardShell";
import { Button } from "@/components/ui/Button";
import {
  DEFAULT_PREFS,
  EVENT_LABELS,
  audioSupported,
  notifyEvent,
  onPrefsChange,
  readPrefs,
  speechSupported,
  unlockNotificationSound,
  writePrefs,
  type NotifyEvent,
  type NotifyPrefs,
} from "@/lib/notification-sound";

const noopSubscribe = () => () => {};

/** Per-device sound / voice preferences (stored in this browser). */
export function NotificationPrefsPanel({ events }: { events: NotifyEvent[] }) {
  const raw = useSyncExternalStore(
    onPrefsChange,
    () => JSON.stringify(readPrefs()),
    () => JSON.stringify(DEFAULT_PREFS),
  );
  const prefs = useMemo(() => JSON.parse(raw) as NotifyPrefs, [raw]);
  const support = {
    audio: useSyncExternalStore(noopSubscribe, audioSupported, () => true),
    speech: useSyncExternalStore(noopSubscribe, speechSupported, () => true),
  };

  function update(next: NotifyPrefs) {
    writePrefs(next);
  }

  function test(event: NotifyEvent) {
    unlockNotificationSound();
    notifyEvent(event, { force: true, dedupeKey: `test-${event}-${Date.now()}` });
  }

  return (
    <Panel
      title="Sound & voice alerts"
      subtitle="Saved on this device. Voice reads short fixed phrases only — never patient details."
      action={prefs.sound ? <Volume2 className="h-5 w-5 text-primary" /> : <VolumeX className="h-5 w-5 text-muted" />}
    >
      <div className="space-y-3">
        <div className="grid gap-2 sm:grid-cols-2">
          <Toggle
            label="Notification sound"
            hint={support.audio ? "Chime for new alerts" : "Not supported in this browser"}
            checked={prefs.sound}
            onChange={(v) => update({ ...prefs, sound: v })}
          />
          <Toggle
            label="Voice announcement"
            hint={support.speech ? "Spoken confirmation" : "Not supported in this browser"}
            checked={prefs.voice}
            onChange={(v) => update({ ...prefs, voice: v })}
          />
        </div>

        <label className="block text-sm font-medium text-heading">
          Volume · {Math.round(prefs.volume * 100)}%
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={Math.round(prefs.volume * 100)}
            onChange={(e) => update({ ...prefs, volume: Number(e.target.value) / 100 })}
            className="mt-2 w-full accent-[var(--primary)]"
          />
        </label>

        <div className="rounded-[var(--radius-lg)] border border-[var(--line)]">
          <p className="border-b border-[var(--line)] px-3 py-2 text-xs font-semibold uppercase tracking-[0.12em] text-muted">
            Alerts by event
          </p>
          <ul className="divide-y divide-[var(--line)]">
            {events.map((ev) => (
              <li key={ev} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                <label className="flex items-center gap-2 text-sm text-heading">
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-[var(--primary)]"
                    checked={prefs.events[ev]}
                    onChange={(e) =>
                      update({ ...prefs, events: { ...prefs.events, [ev]: e.target.checked } })
                    }
                  />
                  {EVENT_LABELS[ev]}
                </label>
                <Button type="button" size="sm" variant="secondary" onClick={() => test(ev)}>
                  Test
                </Button>
              </li>
            ))}
          </ul>
        </div>
        <p className="text-xs text-muted">
          Browsers allow sound only after you interact with the page once (click or key press).
          Alerts arrive while the dashboard is open; background push to a closed browser is not enabled.
        </p>
      </div>
    </Panel>
  );
}

function Toggle({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3 rounded-[var(--radius-lg)] border border-[var(--line)] px-3 py-2.5">
      <span>
        <span className="block text-sm font-semibold text-heading">{label}</span>
        <span className="block text-xs text-muted">{hint}</span>
      </span>
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="h-5 w-5 accent-[var(--primary)]"
      />
    </label>
  );
}
