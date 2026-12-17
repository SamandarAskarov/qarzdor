import { Badge } from "@/components/ui/misc";
import { DEBT_STATUS_LABELS, type DebtStatus } from "@/lib/domain";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";

const TONE: Record<DebtStatus, "danger" | "warning" | "success" | "neutral" | "info"> = {
  overdue: "danger",
  partially_paid: "warning",
  unpaid: "info",
  paid: "success",
  cancelled: "neutral",
};

export function DebtStatusBadge({ status }: { status: DebtStatus }) {
  return (
    <Badge tone={TONE[status]}>
      <span className="size-1.5 rounded-full bg-current" aria-hidden />
      {DEBT_STATUS_LABELS[status]}
    </Badge>
  );
}

export function Money({ value, className, tone }: { value: number; className?: string; tone?: "danger" | "success" | "muted" }) {
  return (
    <span
      className={cn(
        "tabular whitespace-nowrap",
        tone === "danger" && "text-danger",
        tone === "success" && "text-emerald-700",
        tone === "muted" && "text-muted-foreground",
        className,
      )}
    >
      {formatMoney(value)}
    </span>
  );
}

export function PaidProgress({ paid, total }: { paid: number; total: number }) {
  const pct = total > 0 ? Math.min(100, Math.round((paid / total) * 100)) : 0;
  return (
    <div className="flex items-center gap-2" aria-label={`${pct}% toʻlangan`}>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
        <div className="h-full rounded-full bg-accent" style={{ width: `${pct}%` }} />
      </div>
      <span className="tabular w-9 text-right text-xs text-muted-foreground">{pct}%</span>
    </div>
  );
}

export function StatCard({
  label,
  value,
  hint,
  tone,
  icon,
}: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  tone?: "danger" | "success";
  icon?: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-border bg-surface p-5 shadow-card">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">{label}</p>
        {icon && (
          <span
            className={cn(
              "rounded-md p-1.5 [&_svg]:size-4",
              tone === "danger" ? "bg-danger-soft text-danger" : tone === "success" ? "bg-accent-soft text-emerald-700" : "bg-navy-50 text-navy-700",
            )}
          >
            {icon}
          </span>
        )}
      </div>
      <p
        className={cn(
          "tabular mt-2 text-2xl font-semibold tracking-tight",
          tone === "danger" ? "text-danger" : "text-foreground",
        )}
      >
        {value}
      </p>
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}
