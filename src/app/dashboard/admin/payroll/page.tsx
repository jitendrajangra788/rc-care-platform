import { requirePayrollAdmin } from "@/lib/auth";
import { readDb } from "@/lib/db";
import { parsePayrollTab } from "@/lib/payroll";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { PayrollPanel } from "@/components/dashboard/PayrollPanel";
import { PayrollWorkspace } from "@/components/dashboard/payroll/PayrollWorkspace";
import { SectionNav, staffNav } from "@/components/dashboard/DeskUi";

export default async function AdminPayrollPage({
  searchParams,
}: {
  searchParams?: Promise<{ tab?: string; month?: string; year?: string; staff?: string }>;
}) {
  await requirePayrollAdmin();
  const params = (await searchParams) || {};
  const db = await readDb();
  const now = new Date();
  const month = Number(params.month);
  const year = Number(params.year);

  return (
    <div className="dash-stack">
      <PageHeader
        eyebrow="Finance & Payroll"
        title="Payroll"
        subtitle="Monthly salary, advances, deductions, payments and slips — built from attendance."
      />
      <SectionNav label="Staff & HR" items={staffNav} />
      <PayrollWorkspace
        salaries={db.monthlySalaries || []}
        advances={db.advances || []}
        referrals={db.staffReferrals || []}
        staff={db.staff.map((s) => ({
          id: s.id,
          name: s.name,
          role: s.role,
          phone: s.phone,
          status: s.status,
          salaryMonthly: s.salaryMonthly,
          salaryPerShift: s.salaryPerShift,
        }))}
        initialTab={parsePayrollTab(params.tab)}
        initialMonth={month >= 1 && month <= 12 ? month : now.getMonth() + 1}
        initialYear={year >= 2000 && year <= 2100 ? year : now.getFullYear()}
        initialStaff={params.staff}
        dutyPayouts={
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
        }
      />
    </div>
  );
}
