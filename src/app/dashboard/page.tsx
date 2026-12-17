import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, CalendarClock, HandCoins, Plus, ReceiptText, Users, Wallet } from "lucide-react";
import { requireContext } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { can } from "@/lib/domain";
import { addDays, formatDate, formatDateTime, formatMoney, formatMonthShort, todayIn } from "@/lib/format";
import { describeActivity } from "@/lib/activity";
import { customerOptions, openDebtOptions } from "@/lib/queries";
import { num, type ActivityLog, type CustomerBalance, type DashboardMetrics, type DebtBalance, type PaymentWithRefs } from "@/lib/types";
import { firstParam } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, PageHeader } from "@/components/ui/misc";
import { Money, StatCard } from "@/components/app/status";
import { MonthlyChart } from "@/components/app/charts";
import { CustomerDialog } from "@/components/app/customer-dialog";
import { NewDebtDialog } from "@/components/app/debt-dialog";
import { PaymentDialog } from "@/components/app/payment-dialog";

export const metadata: Metadata = { title: "Bosh sahifa" };

export default async function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  const ctx = await requireContext();
  const sp = await searchParams;
  const months = firstParam(sp.months) === "12" ? 12 : 6;
  const tz = ctx.company.timezone;
  const today = todayIn(tz);
  const supabase = await createClient();

  const [metricsRes, seriesRes, paymentsRes, topRes, overdueRes, upcomingRes, activityRes, customers, openDebts] =
    await Promise.all([
      supabase.rpc("dashboard_metrics"),
      supabase.rpc("monthly_series", { p_months: months }),
      supabase
        .from("payments")
        .select("id, amount, payment_method, paid_at, debt_id, customer_id, customers(full_name), debts(title)")
        .is("voided_at", null)
        .order("paid_at", { ascending: false })
        .limit(6),
      supabase
        .from("customer_balances")
        .select("id, full_name, phone, remaining_amount, overdue_amount, active_debts")
        .gt("remaining_amount", 0)
        .order("remaining_amount", { ascending: false })
        .limit(5),
      supabase
        .from("debt_balances")
        .select("id, title, customer_id, customer_name, remaining_amount, due_date, days_overdue, status")
        .eq("status", "overdue")
        .order("days_overdue", { ascending: false })
        .limit(5),
      supabase
        .from("debt_balances")
        .select("id, title, customer_id, customer_name, remaining_amount, due_date, status")
        .in("status", ["unpaid", "partially_paid"])
        .gte("due_date", today)
        .lte("due_date", addDays(today, 7))
        .order("due_date")
        .limit(5),
      supabase.from("activity_logs").select("id, action, metadata, created_at").order("created_at", { ascending: false }).limit(8),
      customerOptions(),
      openDebtOptions(),
    ]);

  const m = (metricsRes.data ?? {}) as Partial<DashboardMetrics>;
  const series = ((seriesRes.data ?? []) as { month: string; debts_total: number; payments_total: number }[]).map((r) => ({
    label: formatMonthShort(r.month),
    debts: num(r.debts_total),
    payments: num(r.payments_total),
  }));
  const payments = (paymentsRes.data ?? []) as unknown as PaymentWithRefs[];
  const top = (topRes.data ?? []) as CustomerBalance[];
  const overdue = (overdueRes.data ?? []) as DebtBalance[];
  const upcoming = (upcomingRes.data ?? []) as DebtBalance[];
  const activity = (activityRes.data ?? []) as ActivityLog[];
  const isEmpty = customers.length === 0;
  const canWrite = ctx.writable;

  return (
    <>
      <PageHeader
        title={`Xush kelibsiz, ${ctx.fullName.split(" ")[0]}`}
        description={`${ctx.company.name} · ${formatDate(today)}`}
        actions={
          canWrite && (
            <>
              {can(ctx.role, "payments.create") && (
                <PaymentDialog debts={openDebts}>
                  <Button variant="accent">
                    <HandCoins /> Toʻlov qabul qilish
                  </Button>
                </PaymentDialog>
              )}
              {can(ctx.role, "debts.create") && (
                <NewDebtDialog customers={customers} today={today}>
                  <Button variant="outline">
                    <Plus /> Qarz qoʻshish
                  </Button>
                </NewDebtDialog>
              )}
            </>
          )
        }
      />

      {firstParam(sp.denied) && (
        <div className="mb-4 rounded-md border border-warning/30 bg-warning-soft px-4 py-2.5 text-sm text-warning" role="alert">
          Bu boʻlimga kirish uchun ruxsatingiz yoʻq.
        </div>
      )}

      {isEmpty && (
        <Card className="mb-6 border-accent/30">
          <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-semibold">Boshlash uchun 3 qadam</p>
              <ol className="mt-2 space-y-1 text-sm text-muted-foreground">
                <li>1. Mijozni qoʻshing (yoki Excel faylidan import qiling).</li>
                <li>2. Qarz va toʻlovlarni kiriting.</li>
                <li>3. Qarzdorlik avtomatik nazorat qilinadi.</li>
              </ol>
            </div>
            {canWrite && (
              <div className="flex flex-wrap gap-2">
                <CustomerDialog>
                  <Button>
                    <Plus /> Birinchi mijozni qoʻshish
                  </Button>
                </CustomerDialog>
                {can(ctx.role, "data.import") && (
                  <Button asChild variant="outline">
                    <Link href="/dashboard/customers/import">Excel’dan import</Link>
                  </Button>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <div className="sm:col-span-2 xl:col-span-1">
          <StatCard label="Jami qarzdorlik" value={formatMoney(num(m.total_outstanding))} icon={<Wallet />} />
        </div>
        <StatCard
          label="Muddati oʻtgan qarzlar"
          value={formatMoney(num(m.overdue))}
          hint={`${num(m.overdue_count)} ta qarz`}
          tone={num(m.overdue) > 0 ? "danger" : undefined}
          icon={<AlertTriangle />}
        />
        <StatCard label="Qarzdor mijozlar" value={num(m.customers_with_debt)} hint="faol qarzi bor" icon={<Users />} />
        <StatCard label="Bugun tushgan" value={formatMoney(num(m.paid_today))} tone="success" icon={<HandCoins />} />
        <StatCard label="Shu oyda tushgan" value={formatMoney(num(m.paid_this_month))} tone="success" icon={<ReceiptText />} />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle>Oylik qarzlar va toʻlovlar</CardTitle>
            <div className="flex rounded-md border border-border p-0.5 text-xs">
              {[6, 12].map((n) => (
                <Link
                  key={n}
                  href={`/dashboard?months=${n}`}
                  className={`rounded px-2.5 py-1 ${months === n ? "bg-navy-900 text-white" : "text-muted-foreground hover:text-foreground"}`}
                >
                  {n} oy
                </Link>
              ))}
            </div>
          </CardHeader>
          <CardContent>
            {series.every((s) => s.debts === 0 && s.payments === 0) ? (
              <EmptyState title="Hali maʼlumot yoʻq" description="Qarz va toʻlovlar kiritilgach, diagramma shu yerda koʻrinadi." />
            ) : (
              <MonthlyChart data={series} />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Eng koʻp qarzdorlar</CardTitle>
            <Link href="/dashboard/customers?sort=debt" className="text-sm text-accent hover:underline">
              Barchasi
            </Link>
          </CardHeader>
          <CardContent className="pt-3">
            {top.length === 0 ? (
              <EmptyState title="Qarzdor mijozlar yoʻq" />
            ) : (
              <ul className="divide-y divide-border">
                {top.map((c) => (
                  <li key={c.id} className="flex items-center justify-between gap-3 py-2.5">
                    <Link href={`/dashboard/customers/${c.id}`} className="min-w-0 hover:underline">
                      <p className="truncate text-sm font-medium">{c.full_name}</p>
                      <p className="text-xs text-muted-foreground">{c.active_debts} ta faol qarz</p>
                    </Link>
                    <div className="text-right">
                      <Money value={num(c.remaining_amount)} className="text-sm font-semibold" />
                      {num(c.overdue_amount) > 0 && (
                        <p className="text-xs text-danger">muddati oʻtgan: {formatMoney(num(c.overdue_amount))}</p>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <DebtListCard
          title="Muddati oʻtgan qarzlar"
          icon={<AlertTriangle className="size-4 text-danger" />}
          href="/dashboard/debts?status=overdue"
          rows={overdue}
          empty="Muddati oʻtgan qarz yoʻq. Ajoyib!"
          right={(d) => <span className="text-xs text-danger">{d.days_overdue} kun kechikdi</span>}
        />
        <DebtListCard
          title="Yaqin 7 kundagi muddatlar"
          icon={<CalendarClock className="size-4 text-warning" />}
          href="/dashboard/debts?status=open&sort=due_date"
          rows={upcoming}
          empty="Yaqin kunlarda toʻlov muddati yoʻq."
          right={(d) => <span className="text-xs text-muted-foreground">{formatDate(d.due_date)}</span>}
        />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Soʻnggi toʻlovlar</CardTitle>
            <Link href="/dashboard/payments" className="text-sm text-accent hover:underline">
              Barchasi
            </Link>
          </CardHeader>
          <CardContent className="pt-3">
            {payments.length === 0 ? (
              <EmptyState title="Hali toʻlov yoʻq" />
            ) : (
              <ul className="divide-y divide-border">
                {payments.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <Link href={`/dashboard/customers/${p.customer_id}`} className="block truncate text-sm font-medium hover:underline">
                        {p.customers?.full_name}
                      </Link>
                      <p className="truncate text-xs text-muted-foreground">
                        {p.debts?.title} · {formatDateTime(p.paid_at, tz)}
                      </p>
                    </div>
                    <Money value={num(p.amount)} tone="success" className="text-sm font-semibold" />
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Soʻnggi harakatlar</CardTitle>
          </CardHeader>
          <CardContent className="pt-3">
            {activity.length === 0 ? (
              <EmptyState title="Harakatlar yoʻq" />
            ) : (
              <ul className="space-y-3">
                {activity.map((a) => (
                  <li key={a.id} className="flex gap-3 text-sm">
                    <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-navy-600" aria-hidden />
                    <div className="min-w-0">
                      <p className="truncate">{describeActivity(a)}</p>
                      <p className="text-xs text-muted-foreground">{formatDateTime(a.created_at, tz)}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}

function DebtListCard({
  title,
  icon,
  href,
  rows,
  empty,
  right,
}: {
  title: string;
  icon: React.ReactNode;
  href: string;
  rows: DebtBalance[];
  empty: string;
  right: (d: DebtBalance) => React.ReactNode;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          {icon}
          {title}
        </CardTitle>
        <Link href={href} className="text-sm text-accent hover:underline">
          Barchasi
        </Link>
      </CardHeader>
      <CardContent className="pt-3">
        {rows.length === 0 ? (
          <EmptyState title={empty} />
        ) : (
          <ul className="divide-y divide-border">
            {rows.map((d) => (
              <li key={d.id} className="flex items-center justify-between gap-3 py-2.5">
                <Link href={`/dashboard/debts/${d.id}`} className="min-w-0 hover:underline">
                  <p className="truncate text-sm font-medium">{d.customer_name}</p>
                  <p className="truncate text-xs text-muted-foreground">{d.title}</p>
                </Link>
                <div className="flex shrink-0 flex-col items-end gap-0.5">
                  <Money value={num(d.remaining_amount)} className="text-sm font-semibold" />
                  {right(d)}
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
