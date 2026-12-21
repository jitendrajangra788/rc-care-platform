import assert from "node:assert/strict";
import {
  formatShortDay,
  formatTimeLabel,
  locationLabel,
  medicineGivenTitle,
  medicineToday,
  photoAlt,
  photoCaption,
  routeLabel,
  shiftFromTime,
  vitalStatus,
} from "../src/lib/family-live";
import type { MedSchedule, MedicationLog } from "../src/lib/types";

// "now" = 21 Dec 2026, 2:00 PM IST (08:30 UTC)
const now = new Date("2026-12-21T08:30:00Z");

// today
assert.equal(formatTimeLabel("2026-12-21T18:20:00Z", now), "Today, 11:50 PM");
// yesterday
assert.equal(formatTimeLabel("2026-12-20T03:40:00Z", now), "Yesterday, 9:10 AM");
// older date
assert.equal(formatTimeLabel("2026-11-03T18:20:00Z", now), "3 Nov, 11:50 PM");
// midnight IST (18:30 UTC previous day) is today, 12:00 AM
assert.equal(formatTimeLabel("2026-12-20T18:30:00Z", now), "Today, 12:00 AM");
// noon IST
assert.equal(formatTimeLabel("2026-12-21T06:30:00Z", now), "Today, 12:00 PM");
// invalid
assert.equal(formatTimeLabel("nope", now), "");

assert.equal(formatShortDay("2026-12-19"), "19 Dec");

assert.equal(locationLabel({ gpsQuality: "good", withinGeofence: true }), "Location verified");
assert.equal(locationLabel({ gpsQuality: "weak", withinGeofence: true }), "Location weak");
assert.equal(locationLabel({ gpsQuality: "good", withinGeofence: false }), "Location not verified");

const att = {
  type: "morning" as const,
  dutyDate: "2026-12-19",
  createdAt: "2026-12-19T02:35:00Z",
  gpsQuality: "good" as const,
  withinGeofence: true,
};
assert.equal(photoCaption(att), "Morning · 19 Dec · Location verified");
assert.equal(photoAlt(att), "Morning check-in photo, 19 Dec");
assert.equal(photoCaption({ ...att, type: "evening" }), "Night · 19 Dec · Location verified");

assert.equal(routeLabel("Subcutaneous"), "injection");
assert.equal(routeLabel("Oral"), "by mouth");
assert.equal(routeLabel("weird"), null);
assert.equal(medicineGivenTitle({ medicineName: "Insulin", dose: "10 units" }), "Insulin 10 units given");

const schedule: MedSchedule = {
  id: "s1",
  bookingId: "b1",
  patientName: "P",
  medicineName: "Insulin",
  type: "injection" as MedSchedule["type"],
  dose: "10 units",
  times: ["20:00", "08:00", "13:00"],
  active: true,
  createdAt: "2026-12-01T00:00:00Z",
};
const log: MedicationLog = {
  id: "m1",
  bookingId: "b1",
  staffId: "st1",
  nurseId: "n1",
  patientName: "P",
  medicineName: "insulin",
  type: "injection" as MedicationLog["type"],
  dose: "10 units",
  timeGiven: "2026-12-21T02:45:00Z", // 8:15 AM IST
  createdAt: "2026-12-21T02:45:00Z",
};
const [row] = medicineToday([schedule], [log], now);
assert.deepEqual(
  row.doses.map((d) => [d.timeLabel, d.status]),
  [
    ["8:00 AM", "given"],
    ["1:00 PM", "missing"],
    ["8:00 PM", "due"],
  ],
);

// shifts (IST)
assert.equal(shiftFromTime("2026-12-21T02:30:00Z"), "Morning"); // 8:00 AM
assert.equal(shiftFromTime("2026-12-21T11:30:00Z"), "Evening"); // 5:00 PM
assert.equal(shiftFromTime("2026-12-21T18:20:00Z"), "Night"); // 11:50 PM

// vitals
assert.equal(vitalStatus("bp", "128/82"), "normal");
assert.equal(vitalStatus("bp", "160/100"), "check");
assert.equal(vitalStatus("sugar", "112"), "normal");
assert.equal(vitalStatus("pulse", "76"), "normal");
assert.equal(vitalStatus("pulse", "120"), "check");
assert.equal(vitalStatus("temp", "98.4"), "normal");
assert.equal(vitalStatus("temp", "37"), "normal");
assert.equal(vitalStatus("temp", "101"), "check");
assert.equal(vitalStatus("bp", ""), null);

console.log("family-live-ok");
