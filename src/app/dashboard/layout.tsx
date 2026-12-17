import Link from "next/link";
import { AlertTriangle, Clock } from "lucide-react";
import { requireContext } from "@/lib/auth";
import { can, ROLE_LABELS } from "@/lib/domain";
import { daysBetween, formatDate, todayIn } from "@/lib/format";
import { MobileNav, Sidebar, type NavKey } from "@/components/shell/nav";
import { UserMenu } from "@/components/shell/user-menu";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requireContext();
  const allowed: NavKey[] = ["dashboard", "customers", "debts", "payments", "notifications", "settings"];
  if (can(ctx.role, "reports.view")) allowed.push("reports");
  if (can(ctx.role, "team.manage") || ctx.role === "admin") allowed.push("team");
  if (can(ctx.role, "billing.manage")) allowed.push("subscription");

  const { status, current_period_end: periodEnd } = ctx.subscription;
  const tz = ctx.company.timezone;
  const daysLeft = daysBetween(todayIn(tz), todayIn(tz, new Date(periodEnd)));

  return (
    <div className="min-h-dvh">
      <Sidebar allowed={allowed} companyName={ctx.company.name} />
      <div className="lg:pl-60">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b border-border bg-surface/90 px-4 backdrop-blur sm:px-6">
          <div className="flex min-w-0 items-center gap-2">
            <MobileNav allowed={allowed} companyName={ctx.company.name} />
            <p className="truncate text-sm font-medium text-muted-foreground lg:hidden">{ctx.company.name}</p>
          </div>
          <UserMenu name={ctx.fullName} email={ctx.email} roleLabel={ROLE_LABELS[ctx.role]} />
        </header>

        {!ctx.writable && (
          <div className="flex items-center gap-2 border-b border-danger/20 bg-danger-soft px-4 py-2.5 text-sm text-danger sm:px-6" role="alert">
            <AlertTriangle className="size-4 shrink-0" />
            <span>
              Obuna muddati tugagan ({formatDate(periodEnd, ctx.company.timezone)}). Maʼlumotlaringiz saqlangan, lekin faqat koʻrish rejimida.{" "}
              {can(ctx.role, "billing.manage") && (
                <Link href="/dashboard/subscription" className="font-medium underline">
                  Obunani yangilash
                </Link>
              )}
            </span>
          </div>
        )}
        {ctx.writable && status === "trialing" && daysLeft <= 5 && (
          <div className="flex items-center gap-2 border-b border-warning/20 bg-warning-soft px-4 py-2.5 text-sm text-warning sm:px-6">
            <Clock className="size-4 shrink-0" />
            <span>
              Sinov muddati {daysLeft} kundan soʻng tugaydi.{" "}
              {can(ctx.role, "billing.manage") && (
                <Link href="/dashboard/subscription" className="font-medium underline">
                  Tarifni tanlash
                </Link>
              )}
            </span>
          </div>
        )}

        <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:py-8">{children}</main>
      </div>
    </div>
  );
}
