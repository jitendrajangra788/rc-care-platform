import type { MonthlySalary, SalaryAdvance, SalaryPaymentMethod } from "@/lib/types";

export const PAYROLL_TABS = [
  { id: "overview", label: "Overview" },
  { id: "records", label: "Staff salary records" },
  { id: "monthly", label: "Monthly payroll" },
  { id: "advances", label: "Salary advances" },
  { id: "deductions", label: "Deductions" },
  { id: "bonus", label: "Bonus & incentives" },
  { id: "referrals", label: "Referrals" },
  { id: "payments", label: "Payment history" },
  { id: "slips", label: "Salary slips" },
  { id: "reports", label: "Payroll reports" },
] as const;

export type PayrollTab = (typeof PAYROLL_TABS)[number]["id"];

export function parsePayrollTab(value?: string): PayrollTab {
  return PAYROLL_TABS.some((t) => t.id === value) ? (value as PayrollTab) : "overview";
}

export const SALARY_PAYMENT_METHODS: { id: SalaryPaymentMethod; label: string }[] = [
  { id: "bank", label: "Bank transfer" },
  { id: "upi", label: "UPI" },
  { id: "cash", label: "Cash" },
  { id: "cheque", label: "Cheque" },
  { id: "other", label: "Other" },
];

export const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export function monthLabel(month: number, year: number) {
  return `${MONTH_NAMES[month - 1] || month} ${year}`;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Deductions entered by admin on top of attendance-based deductions. */
export function otherDeductions(row: MonthlySalary) {
  return row.otherDeductions ?? 0;
}

export function attendanceDeductions(row: MonthlySalary) {
  return round2(Math.max(0, row.deductions - otherDeductions(row)));
}

export function computeNet(
  row: Pick<MonthlySalary, "basicSalary" | "deductions" | "bonus" | "extraDutyPay" | "advanceAdjustment">,
) {
  return Math.max(
    0,
    round2(
      row.basicSalary -
        row.deductions +
        (row.bonus || 0) +
        (row.extraDutyPay || 0) -
        (row.advanceAdjustment || 0),
    ),
  );
}

/** Amount already paid. Legacy rows marked paid without entries count as fully paid. */
export function paidAmount(row: MonthlySalary) {
  if (row.payments?.length) return round2(row.payments.reduce((s, p) => s + p.amount, 0));
  return row.status === "paid" ? row.netSalary : 0;
}

export function balanceDue(row: MonthlySalary) {
  return Math.max(0, round2(row.netSalary - paidAmount(row)));
}

/** Paid or partly paid rows are locked: no recalculation or adjustment. */
export function isSalaryLocked(row: MonthlySalary) {
  return row.status === "paid" || (row.payments?.length ?? 0) > 0;
}

export function salaryPayState(row: MonthlySalary): "paid" | "partial" | "pending" {
  if (row.status === "paid") return "paid";
  return paidAmount(row) > 0 ? "partial" : "pending";
}

/** Advances already linked to another unpaid/paid salary row. */
export function advanceLinkedElsewhere(
  rows: MonthlySalary[],
  advanceId: string,
  exceptRowId: string,
) {
  return rows.find((r) => r.id !== exceptRowId && (r.advanceIds || []).includes(advanceId));
}

export function openAdvancesForStaff(advances: SalaryAdvance[], staffId: string) {
  return advances.filter((a) => a.staffId === staffId && a.status === "open");
}

export function allSalaryPayments(rows: MonthlySalary[]) {
  return rows
    .flatMap((row) => (row.payments || []).map((p) => ({ ...p, salaryId: row.id, staffId: row.staffId, month: row.month, year: row.year })))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
