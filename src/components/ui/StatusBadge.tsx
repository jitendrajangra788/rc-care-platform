import { cn } from "@/lib/utils";
import { Badge, type BadgeTone } from "./Badge";

const statusTone: Record<string, BadgeTone> = {
  active: "success",
  available: "success",
  "on-duty": "success",
  completed: "success",
  paid: "success",
  pending: "warning",
  pause: "warning",
  paused: "warning",
  leave: "warning",
  on_leave: "warning",
  unavailable: "danger",
  new: "primary",
  assigned: "secondary",
  contacted: "secondary",
  qualified: "primary",
  cancelled: "danger",
  rejected: "danger",
  overdue: "danger",
  open: "danger",
  unpaid: "danger",
  partial: "warning",
  inactive: "neutral",
  converted: "success",
  urgent: "danger",
  unassigned: "warning",
  in_progress: "secondary",
  acknowledged: "secondary",
  resolved: "success",
  closed: "neutral",
  approved: "success",
  earned: "secondary",
  deducted: "neutral",
  draft: "neutral",
  under_review: "secondary",
  shortlisted: "primary",
  interview_scheduled: "primary",
  selected: "success",
  joined: "success",
  assessment_scheduled: "primary",
  quotation_sent: "secondary",
  confirmed: "success",
};

export function StatusBadge({
  status,
  className,
  label,
}: {
  status: string;
  className?: string;
  label?: string;
}) {
  const key = String(status || "").trim().toLowerCase().replace(/\s+/g, "_");
  const tone = statusTone[key] || "neutral";
  const text = label || String(status || "").replace(/[-_]/g, " ");
  return (
    <Badge tone={tone} className={cn("capitalize", className)}>
      <span aria-hidden className="h-1.5 w-1.5 shrink-0 rounded-full bg-current opacity-80" />
      {text}
    </Badge>
  );
}
