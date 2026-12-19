import { NextResponse } from "next/server";
import { pushActivity } from "@/lib/activity";
import { requirePermission } from "@/lib/api-guard";
import { pushAudit } from "@/lib/audit";
import { readDb, writeDb, withDbWrite } from "@/lib/db";
import { normalizeRole } from "@/lib/permissions";
import { patientIdsForUser, redactNursePatient, dutiesForStaff, staffForUser } from "@/lib/scope";
import type { Patient } from "@/lib/types";
import { parseBody, patientSchema } from "@/lib/validation";

export async function GET() {
  const auth = await requirePermission("patients.read");
  if ("error" in auth) return auth.error;
  const db = await readDb();
  const allowed = patientIdsForUser(db, auth.user);
  let patients = (db.patients || []).filter((p) => allowed.has(p.id));
  if (normalizeRole(auth.user.role) === "nurse") {
    const duties = dutiesForStaff(db, staffForUser(db, auth.user));
    patients = patients.map((p) => {
      const duty = duties.find((d) => d.patientId === p.id);
      return redactNursePatient(p, duty?.id);
    });
  }
  return NextResponse.json({ patients });
}

export async function POST(req: Request) {
  return withDbWrite(async () => {
  const auth = await requirePermission("patients.write");
  if ("error" in auth) return auth.error;
  const parsed = parseBody(patientSchema, await req.json().catch(() => null));
  if (parsed.error || !parsed.data) {
    return NextResponse.json({ error: parsed.error || "Invalid" }, { status: 400 });
  }
  const db = await readDb();
  const row: Patient = {
    id: `pat-${Date.now()}`,
    name: parsed.data.name.trim(),
    phone: parsed.data.phone.trim(),
    age: parsed.data.age,
    gender: parsed.data.gender,
    address: parsed.data.address?.trim(),
    area: parsed.data.area?.trim(),
    notes: parsed.data.notes?.trim(),
    familyUserIds: [],
    status: parsed.data.status || "active",
    createdAt: new Date().toISOString(),
  };
  db.patients = db.patients || [];
  db.patients.unshift(row);
  pushAudit(db, {
    action: "patient.create",
    entity: "patient",
    detail: `${row.id} · ${row.name}`,
    actorId: auth.user.id,
    actorName: auth.user.name,
  });
  pushActivity(db, {
    kind: "patient",
    title: `Patient added · ${row.name}`,
    href: "/dashboard/admin/patients",
    actorId: auth.user.id,
    actorName: auth.user.name,
  });
  await writeDb(db);
  return NextResponse.json({ patient: row }, { status: 201 });
  });
}

export async function PATCH(req: Request) {
  return withDbWrite(async () => {
  const auth = await requirePermission("patients.write");
  if ("error" in auth) return auth.error;
  const body = await req.json().catch(() => null);
  if (!body?.id) return NextResponse.json({ error: "id required" }, { status: 400 });
  const db = await readDb();
  const idx = (db.patients || []).findIndex((p) => p.id === body.id);
  if (idx < 0) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const cur = db.patients[idx];
  db.patients[idx] = {
    ...cur,
    name: body.name?.trim() || cur.name,
    phone: body.phone?.trim() || cur.phone,
    age: typeof body.age === "number" ? body.age : cur.age,
    gender: body.gender || cur.gender,
    address: body.address !== undefined ? body.address : cur.address,
    area: body.area !== undefined ? body.area : cur.area,
    notes: body.notes !== undefined ? body.notes : cur.notes,
    familyUserIds: cur.familyUserIds,
    status: body.status || cur.status,
    userId: cur.userId,
  };
  pushAudit(db, {
    action: "patient.update",
    entity: "patient",
    detail: body.id,
    actorId: auth.user.id,
    actorName: auth.user.name,
  });
  await writeDb(db);
  return NextResponse.json({ patient: db.patients[idx] });
  });
}

export async function DELETE(req: Request) {
  return withDbWrite(async () => {
  const auth = await requirePermission("patients.write");
  if ("error" in auth) return auth.error;
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });
  const db = await readDb();
  const patient = (db.patients || []).find((p) => p.id === id);
  if (!patient) return NextResponse.json({ error: "Not found" }, { status: 404 });
  db.patients = (db.patients || []).filter((p) => p.id !== id);
  db.bookings = db.bookings.map((b) =>
    b.patientId === id ? { ...b, patientId: undefined } : b,
  );
  pushAudit(db, {
    action: "patient.delete",
    entity: "patient",
    detail: `${patient.id} · ${patient.name}`,
    actorId: auth.user.id,
    actorName: auth.user.name,
  });
  await writeDb(db);
  return NextResponse.json({ ok: true });
  });
}
