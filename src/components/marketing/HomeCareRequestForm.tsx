"use client";

import { FormEvent, useRef, useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  Check,
  FileUp,
  HeartPulse,
  MapPin,
  ShieldCheck,
  Stethoscope,
  UserRound,
  Users,
  Zap,
} from "lucide-react";
import { PageHero } from "@/components/marketing/PageHero";
import { SiteFooter } from "@/components/marketing/SiteFooter";
import { Honeypot, ReferencePanel, fileAccept } from "@/components/marketing/PublicForm";
import {
  DocumentCaptureField,
  type CapturedDoc,
} from "@/components/marketing/DocumentCaptureField";
import { Section } from "@/components/ui/Section";
import { Button } from "@/components/ui/Button";
import { FormField, Input, Select, Textarea } from "@/components/ui/Input";
import { Alert } from "@/components/ui/Alert";
import { toast } from "@/components/ui/toast";
import { HOME_DUTIES, HOME_SERVICES, SHIFT_PREFS } from "@/lib/enquiry-options";
import { cn } from "@/lib/utils";

const relationships = ["Son", "Daughter", "Spouse", "Parent", "Sibling", "Self", "Other"];

const STEPS = [
  { id: 0, label: "Contact", icon: UserRound },
  { id: 1, label: "Address", icon: MapPin },
  { id: 2, label: "Care", icon: Stethoscope },
  { id: 3, label: "Submit", icon: FileUp },
] as const;

const SERVICE_ICONS: Record<string, typeof HeartPulse> = {
  "Skilled Nursing": Stethoscope,
  "Home Care Nursing": HeartPulse,
  "Elderly Care": Users,
  "Patient Attendant": UserRound,
  "Post-operative Care": Activity,
  "ICU Care at Home": Zap,
  Other: Check,
};

function ChoiceGroup<T extends string>({
  options,
  value,
  onChange,
  cols = "grid-cols-3",
}: {
  options: readonly T[];
  value: T;
  onChange: (v: T) => void;
  cols?: string;
}) {
  return (
    <div className={cn("grid gap-2", cols)}>
      {options.map((opt) => (
        <button
          key={opt}
          type="button"
          onClick={() => onChange(opt)}
          className={cn(
            "rounded-xl border px-2 py-2.5 text-center text-xs font-semibold transition sm:text-sm",
            value === opt
              ? "border-[#087F8C] bg-[#E8F5F7] text-[#087F8C]"
              : "border-[var(--line)] bg-white text-[#10263B] hover:bg-[#F4F7FA]",
          )}
        >
          {opt}
        </button>
      ))}
    </div>
  );
}

function StepHeading({ n, title, text }: { n: number; title: string; text: string }) {
  return (
    <div className="border-b border-[var(--line)] pb-3">
      <p className="text-[11px] font-bold uppercase tracking-wider text-[#087F8C]">Step {n} of 4</p>
      <h2 className="mt-0.5 text-lg font-bold text-[#10263B]">{title}</h2>
      <p className="text-xs text-muted">{text}</p>
    </div>
  );
}

export function HomeCareRequestForm() {
  const formRef = useRef<HTMLFormElement>(null);
  const [step, setStep] = useState(0);
  const [reference, setReference] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [service, setService] = useState<(typeof HOME_SERVICES)[number]>("Home Care Nursing");
  const [duty, setDuty] = useState<(typeof HOME_DUTIES)[number]>("12 Hours");
  const [shift, setShift] = useState<(typeof SHIFT_PREFS)[number]>("Day");
  const [urgency, setUrgency] = useState<"Normal" | "Urgent">("Normal");

  const [prescription, setPrescription] = useState<CapturedDoc | null>(null);
  const [doctorDoc, setDoctorDoc] = useState<CapturedDoc | null>(null);
  const [reportDoc, setReportDoc] = useState<CapturedDoc | null>(null);

  function validateStep(current: number) {
    setError("");
    const panel = formRef.current?.querySelector<HTMLElement>(`[data-step="${current}"]`);
    if (!panel) return true;
    const fields = panel.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(
      "input, select, textarea",
    );
    for (const el of fields) {
      if (el.disabled || el.type === "hidden") continue;
      if (!el.checkValidity()) {
        el.reportValidity();
        return false;
      }
    }
    return true;
  }

  function goTo(next: number) {
    setError("");
    setStep(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function goNext() {
    if (validateStep(step)) goTo(Math.min(step + 1, STEPS.length - 1));
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (step < STEPS.length - 1) {
      goNext();
      return;
    }
    if (!validateStep(step)) return;
    setError("");
    setSaving(true);
    const fd = new FormData(e.currentTarget);
    const documents = [prescription, doctorDoc, reportDoc]
      .filter((d): d is CapturedDoc => d !== null)
      .map(({ label, name, dataUrl }) => ({ label, name, dataUrl }));
    try {
      const res = await fetch("/api/home-care-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contactName: fd.get("contactName"),
          mobile: fd.get("mobile"),
          email: fd.get("email") || "",
          relationship: fd.get("relationship"),
          patientName: fd.get("patientName"),
          patientAge: Number(fd.get("patientAge")),
          patientGender: fd.get("patientGender"),
          address: fd.get("address"),
          area: fd.get("area"),
          city: fd.get("city"),
          state: fd.get("state"),
          pinCode: fd.get("pinCode"),
          landmark: fd.get("landmark") || "",
          service,
          careDescription: fd.get("careDescription") || "",
          mobilityAssistance: fd.get("mobilityAssistance") === "on",
          specialCare: fd.get("specialCare") || "",
          doctorInstructions: fd.get("doctorInstructions") || "",
          dutyHours: duty,
          preferredStartDate: fd.get("preferredStartDate"),
          preferredShift: shift,
          urgency,
          documents,
          consentContact: fd.get("consentContact") === "on",
          consentPrivacy: fd.get("consentPrivacy") === "on",
          website: fd.get("website") || "",
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Could not submit the request");
        toast.error("Request not submitted", data.error || "Check the form and try again");
        return;
      }
      setReference(String(data.id || ""));
      toast.success("Request received", data.id);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not submit the request";
      setError(message);
      toast.error("Request not submitted", message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <PageHero
        compact
        title="Request nursing care at home"
        subtitle="4 simple steps. Our care desk reviews every request and calls you before a booking is confirmed."
      />
      <Section className="bg-[#F4F7FA] !px-3 !py-5 sm:!px-6 sm:!py-7">
        {reference ? (
          <ReferencePanel title="Home care request received" reference={reference}>
            <p>Our desk will contact you to confirm the need, share a quotation, and schedule care.</p>
            <p>This request is not a confirmed booking yet.</p>
          </ReferencePanel>
        ) : (
          <div className="mx-auto max-w-3xl">
            <nav
              aria-label="Request steps"
              className="mb-4 rounded-2xl border border-[var(--line)] bg-white p-3 shadow-xs sm:p-4"
            >
              <ol className="grid grid-cols-4 gap-1.5 sm:gap-3">
                {STEPS.map((s) => {
                  const Icon = s.icon;
                  const done = s.id < step;
                  const active = s.id === step;
                  return (
                    <li key={s.id}>
                      <button
                        type="button"
                        disabled={s.id > step}
                        onClick={() => s.id < step && goTo(s.id)}
                        className={cn(
                          "flex w-full flex-col items-center gap-1 rounded-xl px-1.5 py-2 text-center transition sm:flex-row sm:justify-center sm:gap-2 sm:px-3",
                          active && "bg-[#E8F5F7] text-[#087F8C]",
                          done && "cursor-pointer text-[#10263B] hover:bg-[#F4F7FA]",
                          !active && !done && "cursor-default text-muted opacity-65",
                        )}
                      >
                        <span
                          className={cn(
                            "grid h-7 w-7 shrink-0 place-items-center rounded-full",
                            active && "bg-[#087F8C] text-white",
                            done && "bg-[#10263B] text-white",
                            !active && !done && "bg-[#EDF2F7] text-muted",
                          )}
                        >
                          {done ? <Check className="h-3.5 w-3.5" /> : <Icon className="h-3.5 w-3.5" />}
                        </span>
                        <span className="text-[11px] font-semibold leading-tight sm:text-xs">{s.label}</span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            </nav>

            <form
              ref={formRef}
              onSubmit={onSubmit}
              className="relative rounded-2xl border border-[var(--line)] bg-white p-4 shadow-sm sm:p-6"
            >
              <Honeypot />

              <div data-step="0" className={step === 0 ? "space-y-4" : "hidden"}>
                <StepHeading n={1} title="Contact & Patient" text="Who should we call, and who needs care?" />
                <div className="grid gap-3 sm:grid-cols-2">
                  <FormField label="Your full name *">
                    <Input name="contactName" required autoComplete="name" placeholder="Your full name" />
                  </FormField>
                  <FormField label="Mobile number *">
                    <Input name="mobile" required inputMode="tel" autoComplete="tel" placeholder="10-digit mobile" />
                  </FormField>
                  <FormField label="Email">
                    <Input name="email" type="email" autoComplete="email" placeholder="Optional" />
                  </FormField>
                  <FormField label="Relationship with patient *">
                    <Select name="relationship" required defaultValue="Son">
                      {relationships.map((item) => (
                        <option key={item}>{item}</option>
                      ))}
                    </Select>
                  </FormField>
                </div>
                <div className="rounded-xl bg-[#F8FAFC] p-3">
                  <p className="mb-2.5 text-xs font-bold uppercase tracking-wide text-[#10263B]">Patient</p>
                  <div className="grid gap-3 sm:grid-cols-[1fr_6rem_8rem]">
                    <FormField label="Patient name *">
                      <Input name="patientName" required placeholder="Patient full name" />
                    </FormField>
                    <div className="grid grid-cols-2 gap-3 sm:contents">
                      <FormField label="Age *">
                        <Input name="patientAge" required type="number" min={0} max={120} placeholder="Age" />
                      </FormField>
                      <FormField label="Gender *">
                        <Select name="patientGender" required defaultValue="Male">
                          <option>Male</option>
                          <option>Female</option>
                          <option>Other</option>
                        </Select>
                      </FormField>
                    </div>
                  </div>
                </div>
              </div>

              <div data-step="1" className={step === 1 ? "space-y-4" : "hidden"}>
                <StepHeading n={2} title="Care Location" text="Where should the nurse or attendant come?" />
                <div className="grid gap-3 sm:grid-cols-2">
                  <FormField label="Full address *" className="sm:col-span-2">
                    <Textarea name="address" required rows={2} className="min-h-16" placeholder="House, street, locality" />
                  </FormField>
                  <FormField label="Area *">
                    <Input name="area" required placeholder="Subhash Nagar" />
                  </FormField>
                  <FormField label="Landmark">
                    <Input name="landmark" placeholder="Near temple, school, main road" />
                  </FormField>
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  <FormField label="City *">
                    <Input name="city" required defaultValue="Bhilwara" />
                  </FormField>
                  <FormField label="State *">
                    <Input name="state" required defaultValue="Rajasthan" />
                  </FormField>
                  <FormField label="PIN code *" className="col-span-2 sm:col-span-1">
                    <Input name="pinCode" required inputMode="numeric" maxLength={6} placeholder="311001" />
                  </FormField>
                </div>
              </div>

              <div data-step="2" className={step === 2 ? "space-y-4" : "hidden"}>
                <StepHeading n={3} title="Service & Schedule" text="Choose the care type and timing." />
                <div>
                  <p className="mb-2 text-xs font-semibold text-[#10263B]">Service needed *</p>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {HOME_SERVICES.map((s) => {
                      const Icon = SERVICE_ICONS[s] || Check;
                      const active = service === s;
                      return (
                        <button
                          key={s}
                          type="button"
                          onClick={() => setService(s)}
                          className={cn(
                            "flex flex-col items-start gap-1.5 rounded-xl border p-2.5 text-left text-xs font-semibold transition",
                            active
                              ? "border-[#087F8C] bg-[#E8F5F7] text-[#087F8C]"
                              : "border-[var(--line)] bg-white text-[#10263B] hover:bg-[#F4F7FA]",
                          )}
                        >
                          <Icon className="h-4 w-4" />
                          {s}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <p className="mb-2 text-xs font-semibold text-[#10263B]">Duty hours *</p>
                  <ChoiceGroup options={HOME_DUTIES} value={duty} onChange={setDuty} cols="grid-cols-3 sm:grid-cols-5" />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <p className="mb-2 text-xs font-semibold text-[#10263B]">Preferred shift *</p>
                    <ChoiceGroup options={SHIFT_PREFS} value={shift} onChange={setShift} />
                  </div>
                  <div>
                    <p className="mb-2 text-xs font-semibold text-[#10263B]">Urgency *</p>
                    <ChoiceGroup options={["Normal", "Urgent"] as const} value={urgency} onChange={setUrgency} cols="grid-cols-2" />
                  </div>
                </div>

                <FormField label="Preferred start date *">
                  <Input name="preferredStartDate" required type="date" />
                </FormField>

                <div className="grid gap-3 border-t border-[var(--line)] pt-4 sm:grid-cols-2">
                  <FormField label="Care required" className="sm:col-span-2">
                    <Textarea
                      name="careDescription"
                      rows={3}
                      className="min-h-20"
                      placeholder="Optional — condition, daily help, and what the family needs"
                    />
                  </FormField>
                  <label className="flex items-center gap-2.5 rounded-xl border border-[var(--line)] p-3 text-sm text-[#10263B] sm:col-span-2">
                    <input name="mobilityAssistance" type="checkbox" className="h-4 w-4 accent-[#087F8C]" />
                    Mobility assistance required (walking, lifting, bed transfer)
                  </label>
                  <FormField label="Special care">
                    <Textarea name="specialCare" rows={2} className="min-h-16" placeholder="Optional — tubes, wound care, dementia" />
                  </FormField>
                  <FormField label="Doctor instructions">
                    <Textarea name="doctorInstructions" rows={2} className="min-h-16" placeholder="Optional" />
                  </FormField>
                </div>
              </div>

              <div data-step="3" className={step === 3 ? "space-y-4" : "hidden"}>
                <StepHeading
                  n={4}
                  title="Documents & Submit"
                  text="Optional: upload or click photos of prescription and reports (max 2 MB each)."
                />
                <div className="grid gap-3 sm:grid-cols-3">
                  <DocumentCaptureField
                    label="Prescription"
                    hint="Optional"
                    accept={fileAccept}
                    value={prescription}
                    onChange={setPrescription}
                  />
                  <DocumentCaptureField
                    label="Doctor Instructions"
                    hint="Optional"
                    accept={fileAccept}
                    value={doctorDoc}
                    onChange={setDoctorDoc}
                  />
                  <DocumentCaptureField
                    label="Medical Report"
                    hint="Optional"
                    accept={fileAccept}
                    value={reportDoc}
                    onChange={setReportDoc}
                  />
                </div>

                <div className="rounded-xl bg-[#F4F7FA] p-3 text-xs text-[#10263B]">
                  <p className="mb-2 font-bold uppercase tracking-wide">Summary</p>
                  <p>
                    {service} · {duty} · {shift} shift ·{" "}
                    <span className={urgency === "Urgent" ? "font-bold text-danger" : ""}>{urgency}</span>
                  </p>
                </div>

                <div className="space-y-2">
                  <label className="flex items-start gap-2.5 text-sm text-[#10263B]">
                    <input name="consentContact" type="checkbox" required className="mt-0.5 h-4 w-4 shrink-0 accent-[#087F8C]" />
                    <span>Roshan Care may contact me about this request.</span>
                  </label>
                  <label className="flex items-start gap-2.5 text-sm text-[#10263B]">
                    <input name="consentPrivacy" type="checkbox" required className="mt-0.5 h-4 w-4 shrink-0 accent-[#087F8C]" />
                    <span>
                      I have read the{" "}
                      <Link href="/privacy" className="font-semibold text-[#087F8C] hover:underline">
                        privacy policy
                      </Link>
                      .
                    </span>
                  </label>
                </div>

                <div className="flex items-center gap-2 text-[11px] text-muted">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-[#087F8C]" />
                  <span>Files stay private to the care desk. This is a request, not a confirmed booking.</span>
                </div>
              </div>

              {error ? (
                <div className="mt-4">
                  <Alert tone="danger" title="Check form">
                    {error}
                  </Alert>
                </div>
              ) : null}

              <div className="mt-6 flex items-center justify-between gap-3 border-t border-[var(--line)] pt-4">
                {step > 0 ? (
                  <Button type="button" variant="outline" onClick={() => goTo(step - 1)}>
                    <ArrowLeft className="h-4 w-4" /> Back
                  </Button>
                ) : (
                  <span className="text-xs text-muted">Step 1 of 4</span>
                )}
                {step < STEPS.length - 1 ? (
                  <Button type="button" onClick={goNext}>
                    Next step <ArrowRight className="h-4 w-4" />
                  </Button>
                ) : (
                  <Button type="submit" loading={saving}>
                    {saving ? "Submitting…" : "Submit Request"}
                  </Button>
                )}
              </div>
            </form>
          </div>
        )}
      </Section>
      <SiteFooter />
    </>
  );
}
