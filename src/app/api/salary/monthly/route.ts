import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { pushActivity } from "@/lib/activity";
import { pushAudit } from "@/lib/audit";
import { readDb, writeDb, withDbWrite } from "@/lib/db";
import { notifyUser, userIdForStaff } from "@/lib/notify";
import { can } from "@/lib/permissions";
import {
  SALARY_PAYMENT_METHODS,
  advanceLinkedElsewhere,
  attendanceDeductions,
  balanceDue,
  computeNet,
  isSalaryLocked,
  monthLabel,
  otherDeductions,
} from "@/lib/payroll";
import { buildMonthlySalary } from "@/lib/salary-month";
import type { DbShape, MonthlySalary, SalaryPaymentEntry, SalaryPaymentMethod } from "@/lib/types";

const money = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : NaN;
};

function validMonthYear(month: number, year: number) {
  return Number.isInteger(month) && month >= 1 && month <= 12 && Number.isInteger(year) && year >= 2000 && year <= 2100;
}

export async function GET(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const month = Number(searchParams.get("month") || new Date().getMonth() + 1);
  const year = Number(searchParams.get("year") || new Date().getFullYear());

  const db = await readDb();
  let rows = (db.monthlySalaries || []).filter((s) => s.month === month && s.year === year);

  let staffRows = db.staff;
  if (session.role === "nurse") {
    const staff = db.staff.find((s) => s.userId === session.id || s.name === session.name);
    rows = rows.filter((r) => r.staffId === staff?.id);
    staffRows = staff ? [staff] : [];
  } else if (!can(session, "payroll.write")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  return NextResponse.json({
    month,
    year,
    salaries: rows,
    staff: staffRows.map((s) => ({
      id: s.id,
      name: s.name,
      role: s.role,
      salaryMonthly: s.salaryMonthly || 0,
    })),
  });
}

export async function POST(req: Request) {
  return withDbWrite(async () => {
  const session = await getSession();
  if (!session || !can(session, "payroll.write")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await req.json()) as {
    month?: number;
    year?: number;
    staffId?: string;
    deductions?: number;
    bonus?: number;
  };
  const month = Number(body.month || new Date().getMonth() + 1);
  const year = Number(body.year || new Date().getFullYear());
  if (!validMonthYear(month, year)) {
    return NextResponse.json({ error: "Invalid month or year" }, { status: 400 });
  }

  const db = await readDb();
  if (!db.monthlySalaries) db.monthlySalaries = [];

  const targets = body.staffId
    ? db.staff.filter((s) => s.id === body.staffId)
    : db.staff.filter((s) => s.status !== "leave");

  const created: MonthlySalary[] = [];
  let skipped = 0;
  for (const staff of targets) {
    const existingIdx = db.monthlySalaries.findIndex(
      (s) => s.staffId === staff.id && s.month === month && s.year === year,
    );
    const existing = existingIdx >= 0 ? db.monthlySalaries[existingIdx] : undefined;
    // Paid or partly paid months are never recalculated.
    if (existing && isSalaryLocked(existing)) {
      skipped += 1;
      continue;
    }
    const built = buildMonthlySalary(staff, db.attendance, year, month, {
      deductions: body.deductions,
      bonus: body.bonus,
    });
    const other = existing ? otherDeductions(existing) : 0;
    const row: MonthlySalary = {
      ...built,
      id: existing?.id || `sal-${staff.id}-${year}-${month}`,
      createdAt: existing?.createdAt || new Date().toISOString(),
      status: "pending",
      // Keep admin adjustments made before reprocessing.
      bonus: body.bonus !== undefined ? built.bonus : existing?.bonus ?? built.bonus,
      deductions:
        body.deductions !== undefined ? built.deductions : Math.round((built.deductions + other) * 100) / 100,
      otherDeductions: body.deductions !== undefined ? undefined : existing?.otherDeductions,
      extraDutyPay: existing?.extraDutyPay,
      advanceAdjustment: existing?.advanceAdjustment,
      advanceIds: existing?.advanceIds,
      deductionNote: existing?.deductionNote,
      bonusNote: existing?.bonusNote,
      updatedAt: existing ? new Date().toISOString() : undefined,
    };
    row.netSalary = computeNet(row);
    if (existing) db.monthlySalaries[existingIdx] = row;
    else db.monthlySalaries.unshift(row);
    created.push(row);
  }

  pushActivity(db, {
    kind: "billing",
    title: `Monthly salary processed · ${month}/${year}`,
    detail: `${created.length} staff records${skipped ? ` · ${skipped} locked (paid)` : ""}`,
    href: "/dashboard/admin/payroll?tab=monthly",
    actorId: session.id,
    actorName: session.name,
  });
  pushAudit(db, {
    action: "salary.process",
    entity: `${year}-${month}`,
    detail: `${created.length} processed · ${skipped} locked`,
    actorId: session.id,
    actorName: session.name,
  });
  await writeDb(db);
  return NextResponse.json({ salaries: created, skipped, month, year });
  });
}

type PatchBody = {
  id?: string;
  action?: "adjust" | "pay";
  status?: "pending" | "paid";
  deductions?: number;
  bonus?: number;
  extraDutyPay?: number;
  otherDeductions?: number;
  advanceIds?: string[];
  deductionNote?: string;
  bonusNote?: string;
  amount?: number;
  method?: SalaryPaymentMethod;
  reference?: string;
  paidOn?: string;
  note?: string;
};

export async function PATCH(req: Request) {
  return withDbWrite(async () => {
  const session = await getSession();
  if (!session || !can(session, "payroll.write")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await req.json()) as PatchBody;
  if (!body.id) return NextResponse.json({ error: "id required" }, { status: 400 });

  const db = await readDb();
  const idx = (db.monthlySalaries || []).findIndex((s) => s.id === body.id);
  if (idx < 0) return NextResponse.json({ error: "Salary record not found" }, { status: 404 });
  const cur = db.monthlySalaries[idx];

  // Legacy "Mark paid" → one payment for the full balance.
  const action =
    body.action || (body.status === "paid" ? "pay" : "adjust");
  if (body.status === "pending" && cur.status === "paid") {
    return NextResponse.json({ error: "Paid salary records cannot be reopened." }, { status: 409 });
  }

  if (action === "pay") {
    return recordPayment(db, idx, body, session);
  }

  if (isSalaryLocked(cur)) {
    return NextResponse.json(
      { error: "This salary has payments recorded and can no longer be changed." },
      { status: 409 },
    );
  }

  const next: MonthlySalary = { ...cur, updatedAt: new Date().toISOString() };

  if (body.bonus !== undefined) {
    const v = money(body.bonus);
    if (!(v >= 0)) return NextResponse.json({ error: "Bonus must be 0 or more" }, { status: 400 });
    next.bonus = v;
  }
  if (body.extraDutyPay !== undefined) {
    const v = money(body.extraDutyPay);
    if (!(v >= 0)) return NextResponse.json({ error: "Extra duty pay must be 0 or more" }, { status: 400 });
    next.extraDutyPay = v || undefined;
  }
  if (body.otherDeductions !== undefined) {
    const v = money(body.otherDeductions);
    if (!(v >= 0)) return NextResponse.json({ error: "Deductions must be 0 or more" }, { status: 400 });
    next.deductions = Math.round((attendanceDeductions(cur) + v) * 100) / 100;
    next.otherDeductions = v || undefined;
  } else if (body.deductions !== undefined) {
    const v = money(body.deductions);
    if (!(v >= 0)) return NextResponse.json({ error: "Deductions must be 0 or more" }, { status: 400 });
    next.deductions = v;
    next.otherDeductions = undefined;
  }
  if (body.advanceIds !== undefined) {
    const ids = Array.from(new Set((body.advanceIds || []).map(String)));
    let total = 0;
    for (const advId of ids) {
      const adv = (db.advances || []).find((a) => a.id === advId);
      if (!adv || adv.staffId !== cur.staffId) {
        return NextResponse.json({ error: `Advance ${advId} does not belong to this staff` }, { status: 400 });
      }
      if (adv.status !== "open") {
        return NextResponse.json({ error: `Advance ${advId} is already ${adv.status}` }, { status: 409 });
      }
      const linked = advanceLinkedElsewhere(db.monthlySalaries, advId, cur.id);
      if (linked) {
        return NextResponse.json(
          { error: `Advance ${advId} is already adjusted in ${monthLabel(linked.month, linked.year)}` },
          { status: 409 },
        );
      }
      total += adv.amount;
    }
    next.advanceIds = ids.length ? ids : undefined;
    next.advanceAdjustment = total ? Math.round(total * 100) / 100 : undefined;
  }
  if (body.deductionNote !== undefined) next.deductionNote = String(body.deductionNote).trim().slice(0, 300) || undefined;
  if (body.bonusNote !== undefined) next.bonusNote = String(body.bonusNote).trim().slice(0, 300) || undefined;

  next.netSalary = computeNet(next);
  db.monthlySalaries[idx] = next;

  const staffName = db.staff.find((s) => s.id === cur.staffId)?.name || cur.staffId;
  pushAudit(db, {
    action: "salary.adjust",
    entity: cur.id,
    detail: `${staffName} · ${monthLabel(cur.month, cur.year)} · net ₹${cur.netSalary} → ₹${next.netSalary} · bonus ₹${next.bonus} · extra ₹${next.extraDutyPay || 0} · deductions ₹${next.deductions} · advance ₹${next.advanceAdjustment || 0}`,
    actorId: session.id,
    actorName: session.name,
  });
  await writeDb(db);
  return NextResponse.json({ salary: next });
  });
}

async function recordPayment(
  db: DbShape,
  idx: number,
  body: PatchBody,
  session: { id: string; name: string },
) {
  const cur = db.monthlySalaries[idx];
  const due = balanceDue(cur);
  if (cur.status === "paid" || due <= 0) {
    return NextResponse.json({ error: "This salary is already fully paid." }, { status: 409 });
  }
  const amount = body.amount !== undefined ? money(body.amount) : due;
  if (!(amount > 0)) return NextResponse.json({ error: "Amount must be more than 0" }, { status: 400 });
  if (amount > due + 0.009) {
    return NextResponse.json(
      { error: `Amount is more than the balance due (₹${due}).` },
      { status: 400 },
    );
  }
  const method: SalaryPaymentMethod = SALARY_PAYMENT_METHODS.some((m) => m.id === body.method)
    ? (body.method as SalaryPaymentMethod)
    : body.action
      ? "cash"
      : "other";
  const reference = body.reference ? String(body.reference).trim().slice(0, 80) : undefined;
  if (body.action === "pay" && method !== "cash" && !reference) {
    return NextResponse.json(
      { error: "Transaction reference is required for bank, UPI and cheque payments." },
      { status: 400 },
    );
  }
  if (reference) {
    const dupe = db.monthlySalaries.some((row) =>
      (row.payments || []).some((p) => p.reference && p.reference.toLowerCase() === reference.toLowerCase()),
    );
    if (dupe) {
      return NextResponse.json(
        { error: "This transaction reference is already recorded on a salary payment." },
        { status: 409 },
      );
    }
  }
  const now = Date.now();
  const recentSame = (cur.payments || []).some(
    (p) => p.amount === amount && p.method === method && now - Date.parse(p.createdAt) < 60_000,
  );
  if (recentSame) {
    return NextResponse.json(
      { error: "The same payment was just recorded. Refresh before trying again." },
      { status: 409 },
    );
  }
  const paidOn =
    body.paidOn && /^\d{4}-\d{2}-\d{2}$/.test(body.paidOn)
      ? body.paidOn
      : new Date().toISOString().slice(0, 10);

  const entry: SalaryPaymentEntry = {
    id: `spay-${now}-${Math.random().toString(36).slice(2, 6)}`,
    amount,
    method,
    reference,
    paidOn,
    note: body.note ? String(body.note).trim().slice(0, 200) : undefined,
    recordedBy: session.id,
    recordedByName: session.name,
    createdAt: new Date(now).toISOString(),
  };
  const payments = [...(cur.payments || []), entry];
  const paidTotal = Math.round(payments.reduce((s, p) => s + p.amount, 0) * 100) / 100;
  const fullyPaid = paidTotal >= cur.netSalary - 0.009;
  const next: MonthlySalary = {
    ...cur,
    payments,
    status: fullyPaid ? "paid" : "pending",
    paidAt: fullyPaid ? new Date(now).toISOString() : cur.paidAt,
    updatedAt: new Date(now).toISOString(),
  };
  db.monthlySalaries[idx] = next;

  if (fullyPaid && next.advanceIds?.length) {
    db.advances = (db.advances || []).map((a) =>
      next.advanceIds!.includes(a.id) && a.status === "open" ? { ...a, status: "deducted" as const } : a,
    );
  }

  const staffName = db.staff.find((s) => s.id === cur.staffId)?.name || cur.staffId;
  const period = monthLabel(cur.month, cur.year);
  pushAudit(db, {
    action: fullyPaid ? "salary.paid" : "salary.part_paid",
    entity: cur.id,
    detail: `${staffName} · ${period} · ₹${amount} via ${method}${reference ? ` · ref ${reference}` : ""} · balance ₹${Math.max(0, Math.round((cur.netSalary - paidTotal) * 100) / 100)}`,
    actorId: session.id,
    actorName: session.name,
  });
  pushActivity(db, {
    kind: "billing",
    title: `Salary ${fullyPaid ? "paid" : "part payment"} · ${staffName}`,
    detail: `${period} · ₹${amount}`,
    href: "/dashboard/admin/payroll?tab=payments",
    actorId: session.id,
    actorName: session.name,
  });
  const userId = userIdForStaff(db, cur.staffId);
  if (userId) {
    notifyUser(
      db,
      userId,
      fullyPaid ? "Salary paid" : "Salary payment recorded",
      `${period} · ₹${amount}`,
      "/dashboard/nurse/salary",
      "payroll",
    );
  }
  await writeDb(db);
  return NextResponse.json({ salary: next, payment: entry });
}
