"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { CheckSquare, ClipboardList, Plus, Square } from "lucide-react";
import type { CarePlan, Patient } from "@/lib/types";
import { toast } from "@/components/ui/toast";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Drawer } from "@/components/ui/Drawer";
import { EmptyState } from "@/components/ui/EmptyState";
import { FormField, Input, Select, Textarea } from "@/components/ui/Input";
import { ListTile, ListTileHeader, ListTileMeta } from "@/components/ui/ListTile";
import { Panel } from "@/components/dashboard/DashboardShell";
import { reloadAfterSave } from "@/lib/client-refresh";

const PLAN_TEMPLATES: { label: string; title: string; goals: string; tasks: string[] }[] = [
  {
    label: "Elderly care",
    title: "Elderly daily care",
    goals: "Keep patient safe, clean, fed and comfortable; prevent falls.",
    tasks: ["Morning hygiene & bath", "Breakfast, lunch, dinner support", "Medicines on time", "Walk / mobility support", "BP check daily"],
  },
  {
    label: "Bedridden",
    title: "Bedridden patient care",
    goals: "Prevent bed sores, maintain hygiene and nutrition.",
    tasks: ["Change position every 2 hours", "Sponge bath", "Diaper / catheter care", "Feeding support", "Check skin for sores"],
  },
  {
    label: "Diabetes",
    title: "Diabetes monitoring",
    goals: "Keep blood sugar in range; avoid hypo/hyper episodes.",
    tasks: ["Fasting sugar check", "Insulin / tablets as prescribed", "Post-meal sugar check", "Diabetic diet", "Foot care check"],
  },
  {
    label: "BP / Heart",
    title: "BP & heart monitoring",
    goals: "Maintain BP under control; report chest pain or breathlessness.",
    tasks: ["BP check morning & evening", "BP medicines on time", "Low-salt diet", "Light walk", "Record pulse"],
  },
  {
    label: "Post-surgery",
    title: "Post-surgery recovery",
    goals: "Safe wound healing, pain control and gradual mobility.",
    tasks: ["Wound dressing check", "Pain medicines on time", "Temperature check", "Assisted walking", "Report swelling / fever"],
  },
];

const QUICK_TASKS = [
  "Morning hygiene & bath",
  "Medicines on time",
  "BP & Sugar check",
  "Meal & hydration support",
  "Mobility / assisted walk",
  "Position change every 2 hrs",
  "Wound dressing check",
];

export function CarePlansPanel({
  carePlans,
  patients,
  canWrite = true,
}: {
  carePlans: CarePlan[];
  patients: Patient[];
  canWrite?: boolean;
}) {
  const [saving, setSaving] = useState(false);
  const [open, setOpen] = useState(false);
  const [doneMap, setDoneMap] = useState<Record<string, boolean>>({});
  const [form, setForm] = useState({
    patientId: patients[0]?.id || "",
    title: "",
    goals: "",
    tasks: "",
  });

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    const res = await fetch("/api/care-plans", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        patientId: form.patientId,
        title: form.title,
        goals: form.goals,
        tasks: form.tasks
          .split("\n")
          .map((t) => t.trim())
          .filter(Boolean),
      }),
    });
    const data = await res.json();
    setSaving(false);
    if (!res.ok) {
      toast.error("Save failed", data.error);
      return;
    }
    toast.success("Care plan saved");
    setForm((prev) => ({ ...prev, title: "", goals: "", tasks: "" }));
    setOpen(false);
    reloadAfterSave();
  }

  return (
    <div className="space-y-2">
      {canWrite ? (
        <Drawer
          open={open}
          onClose={() => setOpen(false)}
          title="New care plan"
          description="Pick a quick template or customize goals & daily tasks."
          wide
        >
          <form onSubmit={onSubmit} className="grid gap-3 md:grid-cols-2">
            <div className="rounded-xl border border-[var(--line)] bg-paper-2/60 p-2.5 md:col-span-2">
              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted">
                Quick care templates (auto-fill)
              </p>
              <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5 [scrollbar-width:none] sm:flex-wrap">
                {PLAN_TEMPLATES.map((t) => (
                  <button
                    key={t.label}
                    type="button"
                    onClick={() =>
                      setForm({ ...form, title: t.title, goals: t.goals, tasks: t.tasks.join("\n") })
                    }
                    className={`shrink-0 rounded-full border px-3 py-1 text-xs font-semibold transition ${
                      form.title === t.title
                        ? "border-primary bg-primary text-white shadow-xs"
                        : "border-[var(--line)] bg-surface text-heading hover:border-primary/40"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>
            <FormField label="Patient *">
              <Select
                required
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
            <FormField label="Plan title *">
              <Input
                required
                placeholder="e.g. Elderly daily care"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
              />
            </FormField>
            <FormField label="Care goals" className="md:col-span-2">
              <Textarea
                rows={2}
                placeholder="What should the care team focus on?"
                value={form.goals}
                onChange={(e) => setForm({ ...form, goals: e.target.value })}
              />
            </FormField>
            <div className="space-y-1.5 md:col-span-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-heading">Daily tasks</span>
                <span className="rounded-full bg-[var(--primary-soft)] px-2 py-0.5 text-[10px] font-bold text-primary">
                  {form.tasks.split("\n").map((t) => t.trim()).filter(Boolean).length} tasks
                </span>
              </div>
              <div className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-0.5 [scrollbar-width:none] sm:flex-wrap">
                {QUICK_TASKS.map((task) => {
                  const lines = form.tasks.split("\n").map((l) => l.trim()).filter(Boolean);
                  const on = lines.includes(task);
                  return (
                    <button
                      key={task}
                      type="button"
                      onClick={() => {
                        const next = on ? lines.filter((l) => l !== task) : [...lines, task];
                        setForm({ ...form, tasks: next.join("\n") });
                      }}
                      className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition ${
                        on
                          ? "border-primary bg-primary text-white"
                          : "border-[var(--line)] bg-surface text-muted hover:border-primary/40 hover:text-heading"
                      }`}
                    >
                      {on ? "✓ " : "+ "}
                      {task}
                    </button>
                  );
                })}
              </div>
              <Textarea
                rows={4}
                placeholder="One task per line…"
                value={form.tasks}
                onChange={(e) => setForm({ ...form, tasks: e.target.value })}
              />
            </div>
            <div className="sticky bottom-0 -mx-4 flex items-center justify-end gap-2 border-t border-[var(--line)] bg-surface/95 px-4 py-3 backdrop-blur-sm sm:static sm:mx-0 sm:border-t sm:bg-transparent sm:px-0 sm:pb-0 sm:pt-3 md:col-span-2">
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
                Create care plan
              </Button>
            </div>
          </form>
        </Drawer>
      ) : null}

      <Panel
        title="Active care plans"
        subtitle={`${carePlans.length} total · tap tasks to check off today`}
        action={
          canWrite ? (
            <Button type="button" size="sm" onClick={() => setOpen(true)}>
              <Plus className="h-3.5 w-3.5" /> New plan
            </Button>
          ) : undefined
        }
      >
        {carePlans.length === 0 ? (
          <EmptyState
            icon={<ClipboardList className="h-5 w-5" />}
            title="No care plans"
            description="Create a plan with goals and daily tasks for the care team."
            actionLabel={canWrite ? "New plan" : undefined}
            onAction={canWrite ? () => setOpen(true) : undefined}
          />
        ) : (
          <div className="space-y-2">
            {carePlans.map((p) => {
              const patient = patients.find((x) => x.id === p.patientId);
              const doneCount = p.tasks.filter((t) => doneMap[`${p.id}:${t}`]).length;
              const pct = p.tasks.length ? Math.round((doneCount / p.tasks.length) * 100) : 0;
              return (
                <ListTile
                  key={p.id}
                  className={`animate-dash-in overflow-hidden !rounded-2xl border-l-4 !p-3 ${
                    p.status === "active" ? "border-l-success" : "border-l-[var(--line-strong)]"
                  }`}
                >
                  <ListTileHeader>
                    <div className="min-w-0">
                      <Link
                        href={`/dashboard/admin/care-plans/${p.id}`}
                        className="font-display text-base font-bold text-heading hover:text-primary"
                      >
                        {p.title}
                      </Link>
                      <ListTileMeta className="mt-0.5 text-xs">
                        {patient?.name || p.patientId}
                      </ListTileMeta>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Badge tone={p.status === "active" ? "success" : "neutral"}>{p.status}</Badge>
                      <Link href={`/dashboard/admin/care-plans/${p.id}`} className="btn btn-outline btn-sm">
                        View
                      </Link>
                    </div>
                  </ListTileHeader>
                  {p.goals ? (
                    <p className="mt-2 rounded-lg bg-paper-2 px-2.5 py-1.5 text-xs text-heading">
                      <span className="font-semibold text-muted">Goal:</span> {p.goals}
                    </p>
                  ) : null}
                  {p.tasks.length ? (
                    <div className="mt-2.5 border-t border-[var(--line)] pt-2">
                      <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold">
                        <span className="text-muted">Daily checklist</span>
                        <span className="text-primary">
                          {doneCount}/{p.tasks.length} done ({pct}%)
                        </span>
                      </div>
                      <div className="mb-2 h-1.5 overflow-hidden rounded-full bg-paper-2">
                        <div
                          className="h-full rounded-full bg-primary transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <ul className="grid gap-1 sm:grid-cols-2">
                        {p.tasks.map((t) => {
                          const key = `${p.id}:${t}`;
                          const checked = Boolean(doneMap[key]);
                          return (
                            <li key={t}>
                              <button
                                type="button"
                                onClick={() => setDoneMap((m) => ({ ...m, [key]: !m[key] }))}
                                className={`flex w-full items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left text-xs transition ${
                                  checked
                                    ? "border-success/30 bg-[var(--success-soft)] text-success line-through"
                                    : "border-[var(--line)] bg-surface text-heading hover:border-primary/40"
                                }`}
                              >
                                {checked ? (
                                  <CheckSquare className="h-3.5 w-3.5 shrink-0 text-success" />
                                ) : (
                                  <Square className="h-3.5 w-3.5 shrink-0 text-muted" />
                                )}
                                <span>{t}</span>
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  ) : null}
                </ListTile>
              );
            })}
          </div>
        )}
      </Panel>
    </div>
  );
}
