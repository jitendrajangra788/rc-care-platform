"use client";

import { FormEvent, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Briefcase,
  Check,
  FileUp,
  GraduationCap,
  ShieldCheck,
  UserRound,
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
import {
  CAREER_SKILLS,
  EDUCATIONS,
  JOB_ROLES,
  NURSING_QUALIFICATIONS,
  SHIFT_PREFS,
} from "@/lib/enquiry-options";
import { cn } from "@/lib/utils";

const STEPS = [
  { id: 0, label: "Personal", icon: UserRound },
  { id: 1, label: "Job & Study", icon: GraduationCap },
  { id: 2, label: "Skills", icon: Briefcase },
  { id: 3, label: "Photo & Docs", icon: FileUp },
] as const;

export function CareerApplyForm() {
  const formRef = useRef<HTMLFormElement>(null);
  const [step, setStep] = useState(0);
  const [reference, setReference] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [experience, setExperience] = useState<"Fresher" | "Experienced">("Fresher");
  const [selectedSkills, setSelectedSkills] = useState<string[]>([]);

  const [photoDoc, setPhotoDoc] = useState<CapturedDoc | null>(null);
  const [resumeDoc, setResumeDoc] = useState<CapturedDoc | null>(null);
  const [qualDoc, setQualDoc] = useState<CapturedDoc | null>(null);
  const [expDoc, setExpDoc] = useState<CapturedDoc | null>(null);

  function toggleSkill(skill: string) {
    setSelectedSkills((prev) =>
      prev.includes(skill) ? prev.filter((s) => s !== skill) : [...prev, skill],
    );
  }

  function validateStep(current: number): boolean {
    setError("");
    const form = formRef.current;
    if (!form) return true;
    const panel = form.querySelector<HTMLElement>(`[data-step="${current}"]`);
    if (panel) {
      const inputs = panel.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(
        "input, select, textarea",
      );
      for (const el of inputs) {
        if (el.disabled) continue;
        if (!el.checkValidity()) {
          el.reportValidity();
          return false;
        }
      }
    }
    if (current === 2 && selectedSkills.length === 0) {
      setError("Please select at least one skill to continue.");
      return false;
    }
    return true;
  }

  function goNext() {
    if (!validateStep(step)) return;
    setStep((s) => Math.min(s + 1, STEPS.length - 1));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function goBack() {
    setError("");
    setStep((s) => Math.max(s - 1, 0));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    if (step < STEPS.length - 1) {
      goNext();
      return;
    }
    if (!validateStep(3)) return;
    if (selectedSkills.length === 0) {
      setError("Select at least one skill.");
      setStep(2);
      return;
    }
    if (!resumeDoc) {
      setError("Resume / CV is required. You can upload a file or click a photo using the camera.");
      return;
    }

    const fd = new FormData(e.currentTarget);
    const documents = [photoDoc, resumeDoc, qualDoc, expDoc]
      .filter((d): d is CapturedDoc => d !== null)
      .map(({ label, name, dataUrl }) => ({ label, name, dataUrl }));

    setSaving(true);
    try {
      const res = await fetch("/api/career-applications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: fd.get("fullName"),
          mobile: fd.get("mobile"),
          email: fd.get("email"),
          dateOfBirth: fd.get("dateOfBirth"),
          gender: fd.get("gender"),
          address: fd.get("address"),
          city: fd.get("city"),
          state: fd.get("state"),
          pinCode: fd.get("pinCode"),
          applyingFor: fd.get("applyingFor"),
          preferredLocation: fd.get("preferredLocation"),
          expectedSalary: fd.get("expectedSalary") || "",
          employmentType: fd.get("employmentType"),
          preferredShift: fd.get("preferredShift"),
          highestEducation: fd.get("highestEducation"),
          nursingQualification: fd.get("nursingQualification"),
          institutionName: fd.get("institutionName"),
          passingYear: fd.get("passingYear"),
          experienceLevel: experience,
          yearsOfExperience:
            experience === "Experienced" ? Number(fd.get("yearsOfExperience") || 0) : 0,
          previousEmployer: fd.get("previousEmployer") || "",
          previousRole: fd.get("previousRole") || "",
          skills: selectedSkills,
          otherSkills: fd.get("otherSkills") || "",
          availabilityType: fd.get("availabilityType"),
          availabilityShift: fd.get("availabilityShift"),
          joiningDate: fd.get("joiningDate"),
          documents,
          about: fd.get("about") || "",
          referenceContact: fd.get("referenceContact") || "",
          consent: fd.get("consent") === "on",
          website: fd.get("website") || "",
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Could not submit the application");
        toast.error("Application not submitted", data.error || "Check the form and try again");
        return;
      }
      setReference(String(data.id || ""));
      toast.success("Application received", data.id);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not submit the application";
      setError(message);
      toast.error("Application not submitted", message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <PageHero
        compact
        title="Apply to join Roshan Care"
        subtitle="Simple 4-step application for nurses and caregivers. Upload files or capture photos directly with your camera."
      />
      <Section className="bg-[#F4F7FA] !px-3 !py-5 sm:!px-6 sm:!py-7">
        {reference ? (
          <ReferencePanel title="Job application received" reference={reference}>
            <p>
              Keep this reference number. The hiring desk will review your documents and contact
              you if you are shortlisted.
            </p>
            <p>A staff account is created only after verification and selection.</p>
          </ReferencePanel>
        ) : (
          <div className="mx-auto max-w-3xl">
            {/* Stepper */}
            <nav aria-label="Application steps" className="mb-4 rounded-2xl border border-[var(--line)] bg-white p-3 shadow-xs sm:p-4">
              <ol className="grid grid-cols-4 gap-1.5 sm:gap-3">
                {STEPS.map((s) => {
                  const Icon = s.icon;
                  const done = s.id < step;
                  const active = s.id === step;
                  return (
                    <li key={s.id}>
                      <button
                        type="button"
                        onClick={() => {
                          if (s.id < step) {
                            setError("");
                            setStep(s.id);
                          }
                        }}
                        disabled={s.id > step}
                        className={cn(
                          "flex w-full flex-col items-center gap-1 rounded-xl px-1.5 py-2 text-center transition sm:flex-row sm:justify-center sm:gap-2 sm:px-3",
                          active && "bg-[#E8F5F7] text-[#087F8C]",
                          done && "cursor-pointer text-[#10263B] hover:bg-[#F4F7FA]",
                          !active && !done && "cursor-default text-muted opacity-65",
                        )}
                      >
                        <span
                          className={cn(
                            "grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-bold",
                            active && "bg-[#087F8C] text-white",
                            done && "bg-[#10263B] text-white",
                            !active && !done && "bg-[#EDF2F7] text-muted",
                          )}
                        >
                          {done ? <Check className="h-3.5 w-3.5" /> : <Icon className="h-3.5 w-3.5" />}
                        </span>
                        <span className="text-[11px] font-semibold leading-tight sm:text-xs">
                          {s.label}
                        </span>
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

              {/* STEP 1: Personal & Address */}
              <div data-step="0" className={step === 0 ? "space-y-4" : "hidden"}>
                <div className="border-b border-[var(--line)] pb-3">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#087F8C]">
                    Step 1 of 4
                  </p>
                  <h2 className="mt-0.5 text-lg font-bold text-[#10263B]">Personal & Address</h2>
                  <p className="text-xs text-muted">
                    Enter your basic contact details so our hiring desk can reach you.
                  </p>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <FormField label="Full name *">
                    <Input name="fullName" required autoComplete="name" placeholder="e.g. Sunita Sharma" />
                  </FormField>
                  <FormField label="Mobile number *">
                    <Input
                      name="mobile"
                      required
                      inputMode="tel"
                      autoComplete="tel"
                      placeholder="10-digit mobile"
                    />
                  </FormField>
                  <FormField label="Email *">
                    <Input name="email" type="email" required autoComplete="email" placeholder="name@example.com" />
                  </FormField>
                  <div className="grid grid-cols-2 gap-3">
                    <FormField label="Date of birth *">
                      <Input name="dateOfBirth" type="date" required />
                    </FormField>
                    <FormField label="Gender *">
                      <Select name="gender" required defaultValue="Female">
                        <option>Male</option>
                        <option>Female</option>
                        <option>Other</option>
                      </Select>
                    </FormField>
                  </div>
                </div>

                <div className="grid gap-3 border-t border-[var(--line)] pt-4 sm:grid-cols-3">
                  <FormField label="Full address *" className="sm:col-span-3">
                    <Textarea
                      name="address"
                      required
                      rows={2}
                      className="min-h-16"
                      placeholder="House no., street, locality"
                    />
                  </FormField>
                  <FormField label="City *">
                    <Input name="city" required defaultValue="Bhilwara" />
                  </FormField>
                  <FormField label="State *">
                    <Input name="state" required defaultValue="Rajasthan" />
                  </FormField>
                  <FormField label="PIN code *">
                    <Input name="pinCode" required inputMode="numeric" maxLength={6} placeholder="311001" />
                  </FormField>
                </div>
              </div>

              {/* STEP 2: Job & Qualification */}
              <div data-step="1" className={step === 1 ? "space-y-4" : "hidden"}>
                <div className="border-b border-[var(--line)] pb-3">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#087F8C]">
                    Step 2 of 4
                  </p>
                  <h2 className="mt-0.5 text-lg font-bold text-[#10263B]">Job Role & Education</h2>
                  <p className="text-xs text-muted">
                    Tell us the role you are applying for and your nursing qualification.
                  </p>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <FormField label="Applying for *">
                    <Select name="applyingFor" required defaultValue="Nurse">
                      {JOB_ROLES.map((item) => (
                        <option key={item}>{item}</option>
                      ))}
                    </Select>
                  </FormField>
                  <FormField label="Preferred work location *">
                    <Input name="preferredLocation" required defaultValue="Bhilwara" />
                  </FormField>
                  <FormField label="Employment type *">
                    <Select name="employmentType" required defaultValue="Full Time">
                      <option>Full Time</option>
                      <option>Part Time</option>
                    </Select>
                  </FormField>
                  <FormField label="Preferred shift *">
                    <Select name="preferredShift" required defaultValue="Day">
                      {SHIFT_PREFS.map((item) => (
                        <option key={item}>{item}</option>
                      ))}
                    </Select>
                  </FormField>
                  <FormField label="Expected salary" className="sm:col-span-2">
                    <Input name="expectedSalary" placeholder="Monthly or per shift (optional)" />
                  </FormField>
                </div>

                <div className="grid gap-3 border-t border-[var(--line)] pt-4 sm:grid-cols-2">
                  <FormField label="Highest education *">
                    <Select name="highestEducation" required defaultValue="Graduate">
                      {EDUCATIONS.map((item) => (
                        <option key={item}>{item}</option>
                      ))}
                    </Select>
                  </FormField>
                  <FormField label="Nursing qualification *">
                    <Select name="nursingQualification" required defaultValue="GNM">
                      {NURSING_QUALIFICATIONS.map((item) => (
                        <option key={item}>{item}</option>
                      ))}
                    </Select>
                  </FormField>
                  <FormField label="Institution / College name *">
                    <Input name="institutionName" required placeholder="e.g. Govt. Nursing College" />
                  </FormField>
                  <FormField label="Passing year *">
                    <Input name="passingYear" required inputMode="numeric" maxLength={4} placeholder="2022" />
                  </FormField>
                </div>
              </div>

              {/* STEP 3: Experience, Skills & Availability */}
              <div data-step="2" className={step === 2 ? "space-y-4" : "hidden"}>
                <div className="border-b border-[var(--line)] pb-3">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#087F8C]">
                    Step 3 of 4
                  </p>
                  <h2 className="mt-0.5 text-lg font-bold text-[#10263B]">
                    Experience, Skills & Availability
                  </h2>
                  <p className="text-xs text-muted">
                    Select your care skills and when you can join.
                  </p>
                </div>

                <div>
                  <p className="mb-2 text-xs font-semibold text-[#10263B]">Work experience *</p>
                  <div className="grid grid-cols-2 gap-2.5">
                    {(["Fresher", "Experienced"] as const).map((lvl) => (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => setExperience(lvl)}
                        className={cn(
                          "rounded-xl border px-3 py-2.5 text-left text-sm font-semibold transition",
                          experience === lvl
                            ? "border-[#087F8C] bg-[#E8F5F7] text-[#087F8C]"
                            : "border-[var(--line)] bg-white text-[#10263B] hover:bg-[#F4F7FA]",
                        )}
                      >
                        {lvl}
                      </button>
                    ))}
                  </div>
                </div>

                {experience === "Experienced" ? (
                  <div className="grid gap-3 rounded-xl bg-[#F8FAFC] p-3 sm:grid-cols-3">
                    <FormField label="Years of experience *">
                      <Input
                        name="yearsOfExperience"
                        type="number"
                        min={1}
                        max={60}
                        required
                        defaultValue={1}
                      />
                    </FormField>
                    <FormField label="Previous employer">
                      <Input name="previousEmployer" placeholder="Hospital / agency" />
                    </FormField>
                    <FormField label="Previous job role">
                      <Input name="previousRole" placeholder="Staff Nurse / Caregiver" />
                    </FormField>
                  </div>
                ) : null}

                <div className="border-t border-[var(--line)] pt-4">
                  <p className="mb-2 text-xs font-semibold text-[#10263B]">
                    Select your skills * ({selectedSkills.length} selected)
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {CAREER_SKILLS.map((skill) => {
                      const active = selectedSkills.includes(skill);
                      return (
                        <button
                          key={skill}
                          type="button"
                          onClick={() => toggleSkill(skill)}
                          className={cn(
                            "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition",
                            active
                              ? "border-[#087F8C] bg-[#087F8C] text-white"
                              : "border-[var(--line)] bg-white text-[#10263B] hover:border-[#087F8C]/50",
                          )}
                        >
                          {active ? <Check className="h-3.5 w-3.5" /> : null}
                          {skill}
                        </button>
                      );
                    })}
                  </div>
                  <FormField label="Other skills" className="mt-3">
                    <Input name="otherSkills" placeholder="Any extra skills (optional)" />
                  </FormField>
                </div>

                <div className="grid gap-3 border-t border-[var(--line)] pt-4 sm:grid-cols-3">
                  <FormField label="Availability *">
                    <Select name="availabilityType" required defaultValue="Full Time">
                      <option>Full Time</option>
                      <option>Part Time</option>
                    </Select>
                  </FormField>
                  <FormField label="Preferred shift *">
                    <Select name="availabilityShift" required defaultValue="Day">
                      {SHIFT_PREFS.map((item) => (
                        <option key={item}>{item}</option>
                      ))}
                    </Select>
                  </FormField>
                  <FormField label="Available joining date *">
                    <Input name="joiningDate" type="date" required />
                  </FormField>
                </div>
              </div>

              {/* STEP 4: Photo, Documents & Submit */}
              <div data-step="3" className={step === 3 ? "space-y-4" : "hidden"}>
                <div className="border-b border-[var(--line)] pb-3">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#087F8C]">
                    Step 4 of 4
                  </p>
                  <h2 className="mt-0.5 text-lg font-bold text-[#10263B]">
                    Photo, Documents & Submit
                  </h2>
                  <p className="text-xs text-muted">
                    Upload files from your device or click photos directly using your camera (max 2 MB each).
                  </p>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <DocumentCaptureField
                    label="Passport / Profile Photo"
                    hint="Optional · JPG/PNG or selfie via camera"
                    accept="image/*"
                    facingMode="user"
                    value={photoDoc}
                    onChange={setPhotoDoc}
                  />
                  <DocumentCaptureField
                    label="Resume / CV"
                    hint="Required · PDF, DOC, JPG or camera scan"
                    required
                    accept={fileAccept}
                    facingMode="environment"
                    value={resumeDoc}
                    onChange={setResumeDoc}
                  />
                  <DocumentCaptureField
                    label="Qualification Certificate"
                    hint="Optional · GNM / ANM / B.Sc certificate"
                    accept={fileAccept}
                    facingMode="environment"
                    value={qualDoc}
                    onChange={setQualDoc}
                  />
                  <DocumentCaptureField
                    label="Experience Certificate"
                    hint="Optional · Previous work letter"
                    accept={fileAccept}
                    facingMode="environment"
                    value={expDoc}
                    onChange={setExpDoc}
                  />
                </div>

                <div className="grid gap-3 border-t border-[var(--line)] pt-4 sm:grid-cols-2">
                  <FormField label="About yourself" className="sm:col-span-2">
                    <Textarea
                      name="about"
                      rows={2}
                      className="min-h-16"
                      placeholder="A short note about your care experience (optional)"
                    />
                  </FormField>
                  <FormField label="Reference contact" className="sm:col-span-2">
                    <Input name="referenceContact" placeholder="Name and mobile of a reference (optional)" />
                  </FormField>
                </div>

                <label className="flex items-start gap-2.5 rounded-xl bg-[#F4F7FA] p-3 text-xs text-[#10263B]">
                  <input
                    name="consent"
                    type="checkbox"
                    required
                    className="mt-0.5 h-4 w-4 shrink-0 accent-[#087F8C]"
                  />
                  <span>
                    I confirm these details are correct and agree to the{" "}
                    <Link href="/privacy" className="font-semibold text-[#087F8C] hover:underline">
                      privacy policy
                    </Link>
                    . Documents are visible only to the Roshan Care hiring desk.
                  </span>
                </label>

                <div className="flex items-center gap-2 text-[11px] text-muted">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-[#087F8C]" />
                  <span>Submitting this form does not create a staff login automatically.</span>
                </div>
              </div>

              {error ? (
                <div className="mt-4">
                  <Alert tone="danger" title="Check form">
                    {error}
                  </Alert>
                </div>
              ) : null}

              {/* Navigation Footer */}
              <div className="mt-6 flex items-center justify-between gap-3 border-t border-[var(--line)] pt-4">
                {step > 0 ? (
                  <Button type="button" variant="outline" onClick={goBack}>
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
                    {saving ? "Submitting…" : "Submit Application"}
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
