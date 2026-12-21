import assert from "node:assert/strict";
import {
  formatClock,
  formatMarkTime,
  isRedactedPatientName,
  joinMeta,
  nextDutyLabel,
  patientDisplay,
  patientMetaLine,
  plural,
  primaryAction,
  rowNeedsAction,
} from "../src/lib/nurse-worklist";

// Meta line joining
assert.equal(joinMeta([68, "Male", "Dungrana"]), "68 · Male · Dungrana");
assert.equal(joinMeta(["", undefined, "Bhilwara"]), "Bhilwara");
assert.equal(joinMeta([undefined, null, "", "—"]), null);
assert.equal(patientMetaLine({ age: 72, gender: "Female", area: "Civil Lines" }), "72y · Female · Civil Lines");
assert.equal(patientMetaLine({}), null);
assert.equal(patientMetaLine({}, "Dungrana"), "Dungrana");

// Plurals
assert.equal(plural(1, "patient"), "1 patient");
assert.equal(plural(0, "patient"), "0 patients");
assert.equal(plural(2, "patient"), "2 patients");
assert.equal(plural(1, "task open", "tasks open"), "1 task open");
assert.equal(plural(3, "task open", "tasks open"), "3 tasks open");

// Contextual primary action
assert.equal(primaryAction({ isTodayDuty: true, attendanceComplete: false }, "pat-1").label, "Mark attendance");
assert.equal(primaryAction({ isTodayDuty: true, attendanceComplete: true }, "pat-1").label, "View chart");
assert.equal(primaryAction({ isTodayDuty: false, attendanceComplete: false }, "pat-1").label, "View chart");
assert.equal(primaryAction({ isTodayDuty: false, attendanceComplete: false }, "pat-1").href, "/dashboard/nurse/patients/pat-1");

assert.equal(rowNeedsAction({ pendingTaskCount: 0, urgent: false }), false);
assert.equal(rowNeedsAction({ pendingTaskCount: 2, urgent: false }), true);
assert.equal(rowNeedsAction({ pendingTaskCount: 0, urgent: true }), true);

// Redacted names never surface as a person's name
assert.equal(isRedactedPatientName("Duty BK-1001"), true);
assert.equal(isRedactedPatientName("Ramesh Sharma"), false);
assert.deepEqual(patientDisplay({ name: "Ramesh Sharma" }), { name: "Ramesh Sharma", initials: "RS", redacted: false });
assert.deepEqual(patientDisplay({ name: "Duty BK-1001" }, { careType: "Elderly Care" }), {
  name: "Elderly Care patient",
  initials: "",
  redacted: true,
});

// Times
assert.equal(formatClock("08:05"), "8:05 AM");
assert.equal(formatClock("19:00"), "7:00 PM");
assert.equal(formatClock("00:30"), "12:30 AM");
assert.equal(formatMarkTime("2026-12-21T02:35:00.000Z"), "8:05 AM");
assert.equal(formatMarkTime(undefined), null);

assert.equal(nextDutyLabel({ startDate: "2026-11-03", shift: "12hr" }, "2026-12-21"), "Today, 8:00 AM");
assert.equal(nextDutyLabel({ startDate: "2026-12-22", shift: "Night" }, "2026-12-21"), "Tomorrow, 7:00 PM");
assert.equal(
  nextDutyLabel({ startDate: "2026-12-24", shift: "12hr", shiftStartTime: "09:30" }, "2026-12-21"),
  "24 Dec, 9:30 AM",
);

console.log("nurse-worklist-ok");
