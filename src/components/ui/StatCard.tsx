import { cn } from "@/lib/utils";

/** Tone tints the icon chip only — cards stay white. */
const tones = {
  default: "bg-paper-2 text-muted",
  primary: "bg-[var(--primary-soft)] text-primary",
  success: "bg-[var(--success-soft)] text-success",
  warning: "bg-[var(--warning-soft)] text-warning",
  danger: "bg-[var(--danger-soft)] text-danger",
  info: "bg-[var(--info-soft)] text-[var(--info)]",
} as const;

const toneEdge: Record<keyof typeof tones, string | undefined> = {
  default: undefined,
  primary: "var(--primary)",
  success: "var(--success)",
  warning: "var(--warning)",
  danger: "var(--danger)",
  info: "var(--info)",
};

export function StatCard({
  label,
  value,
  hint,
  tone = "default",
  icon,
  className,
}: {
  label: string;
  value: React.ReactNode;
  hint?: string;
  tone?: keyof typeof tones;
  icon?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "soft-panel rounded-[var(--radius-md)] border border-[var(--line)] bg-surface p-3 shadow-[var(--shadow-xs)]",
        className,
      )}
      style={
        !icon && toneEdge[tone]
          ? { boxShadow: `inset 3px 0 0 ${toneEdge[tone]}, var(--shadow-xs)` }
          : undefined
      }
    >
      <div className="flex items-start justify-between gap-1.5">
        <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">{label}</p>
        {icon ? (
          <span className={cn("grid h-7 w-7 shrink-0 place-items-center rounded-lg", tones[tone])}>
            {icon}
          </span>
        ) : null}
      </div>
      <p className="font-display mt-1 text-xl font-semibold tabular-nums tracking-tight text-heading md:text-2xl">
        {value}
      </p>
      {hint ? <p className="mt-0.5 text-[11px] text-muted">{hint}</p> : null}
    </div>
  );
}
