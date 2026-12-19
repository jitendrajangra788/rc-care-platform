import { readDb } from "@/lib/db";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { PayrollPanel } from "@/components/dashboard/PayrollPanel";
import { MonthlySalaryPanel } from "@/components/dashboard/MonthlySalaryPanel";
import { DeskKpi, SectionNav, staffNav } from "@/components/dashboard/DeskUi";

export default async function AdminPayrollPage() {
  const db = await readDb();
  const now = new Date();

  return (
    <div className="dash-stack">
      <PageHeader
        eyebrow="Staff & HR"
        title="Payroll"
        subtitle="Open a payout or staff profile for duty earnings, monthly salary, and slips."
      />
      <SectionNav label="Staff & HR" items={staffNav} />
      <div className="grid grid-cols-2 gap-2 xl:grid-cols-3">
        <DeskKpi label="Duty payouts" value={String((db.salaryPayouts || []).length)} hint="Open a row for the record" />
        <DeskKpi label="Monthly slips" value={String((db.monthlySalaries || []).length)} hint="Processed salary months" />
        <DeskKpi label="Staff" value={String(db.staff.length)} hint="Rates on the roster" />
      </div>
      <MonthlySalaryPanel
        salaries={db.monthlySalaries || []}
        staff={db.staff.map((s) => ({
          id: s.id,
          name: s.name,
          role: s.role,
          salaryMonthly: s.salaryMonthly,
        }))}
        initialMonth={now.getMonth() + 1}
        initialYear={now.getFullYear()}
      />
      <PayrollPanel
        payouts={db.salaryPayouts || []}
        staff={db.staff.map((s) => ({
          id: s.id,
          name: s.name,
          role: s.role,
          salaryMonthly: s.salaryMonthly,
          salaryPerShift: s.salaryPerShift,
          shiftsCompleted: s.shiftsCompleted,
        }))}
      />
    </div>
  );
}
