import { Wallet, CircleDollarSign, Banknote, Gift } from "lucide-react";
import { getSession, requireRole } from "@/lib/auth";
import { readDb } from "@/lib/db";
import { buildNurseDesk } from "@/lib/nurse-desk";
import { nurseView } from "@/lib/scope";
import { formatINR } from "@/lib/utils";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { NurseMobileDock } from "@/components/dashboard/NurseMobileDock";
import { NurseSalaryLists } from "@/components/dashboard/NurseSalaryLists";
import { StatCard } from "@/components/ui/StatCard";

export default async function NurseSalaryPage() {
  await requireRole("nurse");
  const user = await getSession();
  if (!user) return null;
  const db = nurseView(await readDb(), user);
  const desk = buildNurseDesk(db, user);
  const staff = desk.staff;
  const payouts = (db.salaryPayouts || []).filter((p) => p.staffId === staff?.id);
  const monthly = (db.monthlySalaries || [])
    .filter((s) => s.staffId === staff?.id)
    .sort((a, b) => b.year - a.year || b.month - a.month);
  const referrals = (db.staffReferrals || [])
    .filter((r) => r.referrerStaffId === staff?.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const earned = payouts.filter((p) => p.status === "earned").reduce((s, p) => s + p.amount, 0);
  const paidShift = payouts.filter((p) => p.status === "paid").reduce((s, p) => s + p.amount, 0);
  const referralPaid = referrals
    .filter((r) => r.status === "paid")
    .reduce((s, r) => s + r.amount, 0);
  const referralPending = referrals.filter((r) => r.status === "pending").length;

  return (
    <div className="dash-stack pb-20 md:pb-0">
      <PageHeader
        eyebrow="Nurse ops · Payroll"
        title="My salary"
        subtitle="Shift earnings, referral payments, unpaid balance, and monthly slips."
      />

      <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
        <StatCard
          label="Per shift rate"
          value={formatINR(staff?.salaryPerShift || 0)}
          tone="primary"
          icon={<Wallet className="h-4 w-4" />}
        />
        <StatCard
          label="Earned (unpaid)"
          value={formatINR(earned)}
          tone="warning"
          icon={<CircleDollarSign className="h-4 w-4" />}
          hint={`This month ${formatINR(desk.monthEarned)}`}
        />
        <StatCard
          label="Paid shifts"
          value={formatINR(paidShift)}
          tone="success"
          icon={<Banknote className="h-4 w-4" />}
          hint={`Month paid ${formatINR(desk.monthPaid)}`}
        />
        <StatCard
          label="Referral received"
          value={formatINR(referralPaid)}
          tone="success"
          icon={<Gift className="h-4 w-4" />}
          hint={referralPending ? `${referralPending} pending` : `${referrals.length} total`}
        />
      </div>

      <NurseSalaryLists monthly={monthly} payouts={payouts} referrals={referrals} />
      <NurseMobileDock />
    </div>
  );
}
