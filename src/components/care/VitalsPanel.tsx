"use client";
import { reloadAfterSave } from "@/lib/client-refresh";

import { FormEvent, useMemo, useState } from "react";
import Link from "next/link";
import { HeartPulse, Plus, Sparkles, Users } from "lucide-react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { Patient, VitalRecord } from "@/lib/types";
import { colors } from "@/lib/design-tokens";
import { formatDate, formatDateTime } from "@/lib/format";
import { toast } from "@/components/ui/toast";
import { Button } from "@/components/ui/Button";
import { Drawer } from "@/components/ui/Drawer";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState } from "@/components/ui/ErrorState";
import { FormField, Input, Select } from "@/components/ui/Input";
import { ListTile, ListTileHeader, ListTileMeta } from "@/components/ui/ListTile";
import { Panel } from "@/components/dashboard/DashboardShell";

function parseVitalNum(value?: string) {
  if (!value) return null;
  const match = String(value).match(/[\d.]+/);
  if (!match) return null;
  const n = Number(match[0]);
  return Number.isFinite(n) ? n : null;
}

function parseBpSystolic(bp?: string) {
  if (!bp) return null;
  const left = String(bp).split("/")[0];
  return parseVitalNum(left);
}

type VitalKey = "bp" | "sugar" | "pulse" | "temp" | "spo2";

function vitalFlag(key: VitalKey, value: string): { tone: "ok" | "warn" | "bad"; label: string } | null {
  if (!value.trim()) return null;
  if (key === "bp") {
    const [s, d] = value.split("/").map((x) => parseVitalNum(x));
    if (s == null) return null;
    if (s >= 180 || (d ?? 0) >= 120) return { tone: "bad", label: "Very high" };
    if (s >= 140 || (d ?? 0) >= 90) return { tone: "warn", label: "High" };
    if (s < 90) return { tone: "warn", label: "Low" };
    return { tone: "ok", label: "Normal" };
  }
  const n = parseVitalNum(value);
  if (n == null) return null;
  if (key === "sugar") {
    if (n >= 300 || n < 54) return { tone: "bad", label: n < 54 ? "Very low" : "Very high" };
    if (n > 180) return { tone: "warn", label: "High" };
    if (n < 70) return { tone: "warn", label: "Low" };
    return { tone: "ok", label: "Normal" };
  }
  if (key === "pulse") {
    if (n > 130 || n < 45) return { tone: "bad", label: n < 45 ? "Very low" : "Very high" };
    if (n > 100) return { tone: "warn", label: "High" };
    if (n < 60) return { tone: "warn", label: "Low" };
    return { tone: "ok", label: "Normal" };
  }
  if (key === "temp") {
    const c = n > 45 ? ((n - 32) * 5) / 9 : n;
    if (c >= 39.5) return { tone: "bad", label: "High fever" };
    if (c >= 38) return { tone: "warn", label: "Fever" };
    if (c < 35) return { tone: "warn", label: "Low" };
    return { tone: "ok", label: "Normal" };
  }
  if (n < 90) return { tone: "bad", label: "Critical" };
  if (n < 95) return { tone: "warn", label: "Low" };
  return { tone: "ok", label: "Normal" };
}

const FLAG_TONE = {
  ok: "bg-[var(--success-soft)] text-success",
  warn: "bg-[var(--warning-soft)] text-warning",
  bad: "bg-[var(--danger-soft)] text-danger",
} as const;

const VITAL_FIELDS: { key: VitalKey; label: string; placeholder: string; unit: string }[] = [
  { key: "bp", label: "BP", placeholder: "120/80", unit: "mmHg" },
  { key: "sugar", label: "Sugar", placeholder: "110", unit: "mg/dL" },
  { key: "pulse", label: "Pulse", placeholder: "78", unit: "bpm" },
  { key: "temp", label: "Temp", placeholder: "98.6", unit: "°F/°C" },
  { key: "spo2", label: "SpO2", placeholder: "98", unit: "%" },
];

function formatBpInput(raw: string, prev: string) {
  const clean = raw.replace(/[^\d/]/g, "");
  if (clean.includes("/")) {
    const [a, b = ""] = clean.split("/");
    return `${a.slice(0, 3)}/${b.slice(0, 3)}`;
  }
  const digits = clean.slice(0, 6);
  if (digits.length > 3) return `${digits.slice(0, 3)}/${digits.slice(3)}`;
  if (digits.length === 3 && clean.length > prev.length) return `${digits}/`;
  return digits;
}

export function VitalsPanel({
  vitals,
  patients,
  canWrite = true,
}: {
  vitals: VitalRecord[];
  patients: Patient[];
  canWrite?: boolean;
}) {
  const [saving, setSaving] = useState(false);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    patientId: patients[0]?.id || "",
    bp: "",
    sugar: "",
    pulse: "",
    temp: "",
    spo2: "",
    notes: "",
  });

  const chartData = useMemo(() => {
    return vitals
      .slice()
      .sort((a, b) => a.recordedAt.localeCompare(b.recordedAt))
      .slice(-12)
      .map((v) => ({
        label: formatDate(v.recordedAt),
        pulse: parseVitalNum(v.pulse),
        sugar: parseVitalNum(v.sugar),
        spo2: parseVitalNum(v.spo2),
        bp: parseBpSystolic(v.bp),
      }))
      .filter((row) => row.pulse != null || row.sugar != null || row.spo2 != null || row.bp != null);
  }, [vitals]);

  const lastForPatient = useMemo(
    () =>
      vitals
        .filter((v) => v.patientId === form.patientId)
        .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt))[0],
    [vitals, form.patientId],
  );

  const alerts = VITAL_FIELDS.map((f) => ({ f, flag: vitalFlag(f.key, form[f.key]) })).filter(
    (x) => x.flag && x.flag.tone !== "ok",
  );

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!VITAL_FIELDS.some((f) => form[f.key].trim())) {
      setError("Enter at least one vital reading.");
      return;
    }
    setSaving(true);
    setError("");
    const flagNote = alerts.map((a) => `${a.f.label} ${a.flag!.label}`).join(", ");
    const res = await fetch("/api/vitals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...form,
        notes: flagNote
          ? [form.notes.trim(), `⚠ ${flagNote}`].filter(Boolean).join(" · ")
          : form.notes,
      }),
    });
    const data = await res.json();
    setSaving(false);
    if (!res.ok) {
      setError(data.error || "Could not save vitals");
      toast.error("Save failed", data.error);
      return;
    }
    toast.success("Vitals recorded");
    setForm((prev) => ({
      ...prev,
      bp: "",
      sugar: "",
      pulse: "",
      temp: "",
      spo2: "",
      notes: "",
    }));
    setOpen(false);
    reloadAfterSave();
  }

  return (
    <div className="space-y-2">
      {error ? (
        <ErrorState
          title="Could not record vitals"
          description={error}
          onRetry={() => setError("")}
          retryLabel="Dismiss"
        />
      ) : null}

      {canWrite ? (
        <Drawer
          open={open}
          onClose={() => setOpen(false)}
          title="Record vitals"
          description="BP auto-adds / after 3 digits · abnormal values flag automatically."
          wide
        >
          {patients.length === 0 ? (
            <EmptyState
              icon={<Users className="h-5 w-5" />}
              title="No patients available"
              description="Add or assign a patient before recording vitals."
            />
          ) : (
            <form onSubmit={onSubmit} className="grid gap-2.5 sm:grid-cols-3">
              <div className="flex flex-wrap items-center justify-between gap-2 sm:col-span-3">
                <FormField label="Patient *" className="min-w-[200px] flex-1">
                  <Select
                    value={form.patientId}
                    onChange={(e) => setForm({ ...form, patientId: e.target.value })}
                  >
                    {patients.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </Select>
                </FormField>
                <button
                  type="button"
                  onClick={() =>
                    setForm({
                      ...form,
                      bp: "120/80",
                      sugar: "110",
                      pulse: "78",
                      temp: "98.6",
                      spo2: "98",
                    })
                  }
                  className="btn btn-outline btn-sm self-end"
                >
                  <Sparkles className="h-3.5 w-3.5" /> Normal preset
                </button>
              </div>
              {lastForPatient ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-paper-2 px-2.5 py-1.5 text-xs sm:col-span-3">
                  <span className="text-muted">
                    Last · {formatDateTime(lastForPatient.recordedAt)} ·{" "}
                    <span className="font-semibold text-heading">
                      {[
                        lastForPatient.bp && `BP ${lastForPatient.bp}`,
                        lastForPatient.sugar && `Sugar ${lastForPatient.sugar}`,
                        lastForPatient.pulse && `Pulse ${lastForPatient.pulse}`,
                        lastForPatient.temp && `Temp ${lastForPatient.temp}`,
                        lastForPatient.spo2 && `SpO2 ${lastForPatient.spo2}`,
                      ]
                        .filter(Boolean)
                        .join(" · ") || "—"}
                    </span>
                  </span>
                  <button
                    type="button"
                    className="font-semibold text-primary hover:underline"
                    onClick={() =>
                      setForm({
                        ...form,
                        bp: lastForPatient.bp || "",
                        sugar: lastForPatient.sugar || "",
                        pulse: lastForPatient.pulse || "",
                        temp: lastForPatient.temp || "",
                        spo2: lastForPatient.spo2 || "",
                      })
                    }
                  >
                    Same as last
                  </button>
                </div>
              ) : null}
              <div className="grid grid-cols-2 gap-2 sm:col-span-3 sm:grid-cols-5">
                {VITAL_FIELDS.map((f) => {
                  const flag = vitalFlag(f.key, form[f.key]);
                  return (
                    <FormField key={f.key} label={`${f.label} (${f.unit})`}>
                      <Input
                        inputMode={f.key === "bp" ? "numeric" : "decimal"}
                        placeholder={f.placeholder}
                        value={form[f.key]}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            [f.key]:
                              f.key === "bp"
                                ? formatBpInput(e.target.value, form.bp)
                                : e.target.value,
                          })
                        }
                      />
                      {flag ? (
                        <span
                          className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold ${FLAG_TONE[flag.tone]}`}
                        >
                          {flag.label}
                        </span>
                      ) : null}
                    </FormField>
                  );
                })}
              </div>
              <FormField label="Notes" className="sm:col-span-3">
                <Input
                  placeholder="Optional observation"
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                />
              </FormField>
              {alerts.length ? (
                <p className="rounded-lg bg-[var(--danger-soft)] px-2.5 py-1.5 text-xs font-semibold text-danger sm:col-span-3">
                  ⚠ Abnormal: {alerts.map((a) => `${a.f.label} ${a.flag!.label}`).join(", ")} — will be
                  flagged in notes automatically.
                </p>
              ) : null}
              <div className="sticky bottom-0 -mx-4 flex items-center justify-end gap-2 border-t border-[var(--line)] bg-surface/95 px-4 py-3 backdrop-blur-sm sm:static sm:mx-0 sm:border-t sm:bg-transparent sm:px-0 sm:pb-0 sm:pt-3 sm:col-span-3">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setOpen(false)}
                  className="h-11 flex-1 sm:h-auto sm:flex-none"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  loading={saving}
                  disabled={saving}
                  className="h-11 flex-[2] sm:h-auto sm:flex-none"
                >
                  Save vitals
                </Button>
              </div>
            </form>
          )}
        </Drawer>
      ) : null}

      {vitals.length > 0 && chartData.length > 0 ? (
        <Panel title="Trend sparkline" subtitle="Recent numeric readings (last 12)">
          <div className="h-52 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid stroke={colors.surfaceMuted} strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: colors.muted }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: colors.muted }}
                  axisLine={false}
                  tickLine={false}
                  width={36}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: 12,
                    border: `1px solid ${colors.surfaceMuted}`,
                    background: colors.surface,
                    color: colors.heading,
                    fontSize: 12,
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 12, color: colors.muted }} />
                <Line
                  type="monotone"
                  dataKey="pulse"
                  name="Pulse"
                  stroke={colors.primary}
                  strokeWidth={2}
                  dot={{ r: 2.5, fill: colors.primary }}
                  connectNulls
                />
                <Line
                  type="monotone"
                  dataKey="sugar"
                  name="Sugar"
                  stroke={colors.accent}
                  strokeWidth={2}
                  dot={{ r: 2.5, fill: colors.accent }}
                  connectNulls
                />
                <Line
                  type="monotone"
                  dataKey="spo2"
                  name="SpO2"
                  stroke={colors.info}
                  strokeWidth={2}
                  dot={{ r: 2.5, fill: colors.info }}
                  connectNulls
                />
                <Line
                  type="monotone"
                  dataKey="bp"
                  name="BP (sys)"
                  stroke={colors.success}
                  strokeWidth={2}
                  strokeDasharray="4 3"
                  dot={{ r: 2, fill: colors.success }}
                  connectNulls
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      ) : null}

      <Panel
        title="Vitals timeline"
        subtitle={`${vitals.length} entries`}
        action={
          canWrite ? (
            <Button type="button" size="sm" onClick={() => setOpen(true)}>
              <Plus className="h-3.5 w-3.5" /> Record vitals
            </Button>
          ) : undefined
        }
      >
        {vitals.length === 0 ? (
          <EmptyState
            icon={<HeartPulse className="h-5 w-5" />}
            title="No vitals yet"
            description="Record the first reading to start the clinical timeline."
          />
        ) : (
          <div className="space-y-1.5">
            {vitals.map((v) => {
              const patient = patients.find((p) => p.id === v.patientId);
              return (
                <ListTile key={v.id} className="animate-dash-in">
                  <ListTileHeader>
                    <Link href={`/dashboard/admin/vitals/${v.id}`} className="font-display text-lg text-heading hover:text-primary">
                      {patient?.name || v.patientId}
                    </Link>
                    <span className="text-xs text-muted">{formatDateTime(v.recordedAt)}</span>
                  </ListTileHeader>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <div className="vital-chip">
                      <span>BP</span>
                      <span>{v.bp || "—"}</span>
                    </div>
                    <div className="vital-chip">
                      <span>Sugar</span>
                      <span>{v.sugar || "—"}</span>
                    </div>
                    <div className="vital-chip">
                      <span>Pulse</span>
                      <span>{v.pulse || "—"}</span>
                    </div>
                    <div className="vital-chip">
                      <span>Temp</span>
                      <span>{v.temp || "—"}</span>
                    </div>
                    <div className="vital-chip">
                      <span>SpO2</span>
                      <span>{v.spo2 || "—"}</span>
                    </div>
                  </div>
                  {v.notes ? <p className="mt-3 text-sm text-heading">{v.notes}</p> : null}
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <ListTileMeta>{v.recordedByName}</ListTileMeta>
                    <Link href={`/dashboard/admin/vitals/${v.id}`} className="text-xs font-semibold text-primary">
                      Open reading
                    </Link>
                  </div>
                </ListTile>
              );
            })}
          </div>
        )}
      </Panel>
    </div>
  );
}
