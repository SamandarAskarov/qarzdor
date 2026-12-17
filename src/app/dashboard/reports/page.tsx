import type { Metadata } from "next";
import Link from "next/link";
import { DownloadLink } from "@/components/ui/download-link";
import { Download, FileSpreadsheet, Lock } from "lucide-react";
import { requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { AGING_LABELS, PAYMENT_METHOD_LABELS, type AgingBucket } from "@/lib/domain";
import { formatDate, formatMonthShort, todayIn } from "@/lib/format";
import { resolveRange } from "@/lib/date-range";
import { hasFeature } from "@/lib/plans";
import { num, type CustomerBalance, type DashboardMetrics } from "@/lib/types";
import { firstParam } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, PageHeader, Table, TBody, TD, TH, THead, TR } from "@/components/ui/misc";
import { Money, StatCard } from "@/components/app/status";
import { AgingChart, MonthlyChart } from "@/components/app/charts";
import { FilterForm } from "@/components/app/list-controls";
import { RangeFilter } from "@/components/app/range-filter";

export const metadata: Metadata = { title: "Hisobotlar" };

export default async function ReportsPage({ searchParams }: PageProps<"/dashboard/reports">) {
  const ctx = await requirePermission("reports.view");
  const sp = await searchParams;
  const tz = ctx.company.timezone;
  const range = resolveRange(firstParam(sp.range), firstParam(sp.from), firstParam(sp.to), todayIn(tz), "month");
  const advanced = hasFeature(ctx.subscription.plan, ctx.subscription.status, "advancedReports");
  const xlsx = hasFeature(ctx.subscription.plan, ctx.subscription.status, "importExport");
  const supabase = await createClient();

  const [metricsRes, collectionsRes, seriesRes, agingRes, rankingRes] = await Promise.all([
    supabase.rpc("dashboard_metrics"),
    supabase.rpc("collections_summary", { p_from: range.from!, p_to: range.to! }).single(),
    supabase.rpc("monthly_series", { p_months: 12 }),
    advanced ? supabase.rpc("aging_report") : Promise.resolve({ data: null }),
    advanced
      ? supabase
          .from("customer_balances")
          .select("id, full_name, phone, total_debt, total_paid, remaining_amount, overdue_amount, active_debts")
          .gt("remaining_amount", 0)
          .order("remaining_amount", { ascending: false })
          .limit(20)
      : Promise.resolve({ data: null }),
  ]);

  const m = (metricsRes.data ?? {}) as Partial<DashboardMetrics>;
  const c = (collectionsRes.data ?? {}) as Record<string, unknown>;
  const series = ((seriesRes.data ?? []) as { month: string; debts_total: number; payments_total: number }[]).map((r) => ({
    label: formatMonthShort(r.month),
    debts: num(r.debts_total),
    payments: num(r.payments_total),
  }));
  const aging = ((agingRes.data ?? []) as { bucket: AgingBucket; amount: number; debts_count: number }[]).map((a) => ({
    bucket: a.bucket,
    label: AGING_LABELS[a.bucket],
    amount: num(a.amount),
    count: num(a.debts_count),
  }));
  const ranking = (rankingRes.data ?? []) as CustomerBalance[];
  const qs = new URLSearchParams({
    range: range.preset,
    ...(range.preset === "custom" ? { from: range.from!, to: range.to! } : {}),
  }).toString();

  return (
    <>
      <PageHeader
        title="Hisobotlar"
        description={`${formatDate(range.from)} — ${formatDate(range.to)}`}
        actions={
          <>
            <Button asChild variant="outline">
              <DownloadLink href={`/api/export/payments?format=csv&${qs}`}>
                <Download /> Toʻlovlar CSV
              </DownloadLink>
            </Button>
            <Button asChild variant="outline">
              <DownloadLink href="/api/export/debts?format=csv&status=open">
                <Download /> Qarzlar CSV
              </DownloadLink>
            </Button>
            {xlsx && (
              <Button asChild variant="outline">
                <DownloadLink href="/api/export/debts?format=xlsx&status=open">
                  <FileSpreadsheet /> Qarzlar Excel
                </DownloadLink>
              </Button>
            )}
          </>
        }
      />

      <Card className="mb-6">
        <FilterForm action="/dashboard/reports">
          <RangeFilter range={range} presets={["today", "7d", "30d", "month", "custom"]} />
        </FilterForm>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard label="Jami qarzdorlik (hozir)" value={<Money value={num(m.total_outstanding)} />} />
          <StatCard label="Muddati oʻtgan (hozir)" value={<Money value={num(m.overdue)} />} tone={num(m.overdue) > 0 ? "danger" : undefined} />
          <StatCard
            label="Davrda yigʻilgan toʻlovlar"
            value={<Money value={num(c.total)} />}
            hint={`${num(c.payments_count)} ta toʻlov`}
            tone="success"
          />
          <div className="rounded-xl border border-border bg-surface p-5 shadow-card">
            <p className="text-sm text-muted-foreground">Toʻlov usullari</p>
            <ul className="mt-2 space-y-1 text-sm">
              {(["cash", "bank_transfer", "other"] as const).map((k) => (
                <li key={k} className="flex justify-between gap-2">
                  <span className="text-muted-foreground">{PAYMENT_METHOD_LABELS[k]}</span>
                  <Money value={num(c[k])} className="font-medium" />
                </li>
              ))}
            </ul>
          </div>
        </CardContent>
      </Card>

      <Card className="mb-6">
        <CardHeader>
          <CardTitle>Oylik yigʻimlar (12 oy)</CardTitle>
        </CardHeader>
        <CardContent>
          <MonthlyChart data={series} />
        </CardContent>
      </Card>

      {advanced ? (
        <div className="grid gap-6 xl:grid-cols-3">
          <Card>
            <CardHeader>
              <CardTitle>Qarzlar yoshi (aging)</CardTitle>
            </CardHeader>
            <CardContent>
              {aging.every((a) => a.amount === 0) ? (
                <EmptyState title="Muddati oʻtgan qarz yoʻq" />
              ) : (
                <>
                  <AgingChart data={aging} />
                  <Table className="mt-4">
                    <TBody>
                      {aging.map((a) => (
                        <TR key={a.bucket}>
                          <TD className="px-0">{a.label}</TD>
                          <TD className="text-right tabular text-muted-foreground">{a.count} ta</TD>
                        </TR>
                      ))}
                    </TBody>
                  </Table>
                </>
              )}
            </CardContent>
          </Card>
          <Card className="xl:col-span-2">
            <CardHeader>
              <CardTitle>Mijozlar reytingi (qarz boʻyicha)</CardTitle>
            </CardHeader>
            <CardContent className="px-0 pb-0">
              {ranking.length === 0 ? (
                <EmptyState title="Qarzdor mijozlar yoʻq" />
              ) : (
                <Table>
                  <THead>
                    <tr>
                      <TH className="w-10">#</TH>
                      <TH>Mijoz</TH>
                      <TH className="hidden md:table-cell text-right">Jami qarz</TH>
                      <TH className="text-right">Qoldiq</TH>
                      <TH className="hidden sm:table-cell text-right">Muddati oʻtgan</TH>
                    </tr>
                  </THead>
                  <TBody>
                    {ranking.map((r, i) => (
                      <TR key={r.id}>
                        <TD className="tabular text-muted-foreground">{i + 1}</TD>
                        <TD>
                          <Link href={`/dashboard/customers/${r.id}`} className="font-medium hover:underline">
                            {r.full_name}
                          </Link>
                        </TD>
                        <TD className="hidden md:table-cell text-right">
                          <Money value={num(r.total_debt)} tone="muted" />
                        </TD>
                        <TD className="text-right font-medium">
                          <Money value={num(r.remaining_amount)} />
                        </TD>
                        <TD className="hidden sm:table-cell text-right">
                          {num(r.overdue_amount) > 0 ? <Money value={num(r.overdue_amount)} tone="danger" /> : "—"}
                        </TD>
                      </TR>
                    ))}
                  </TBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </div>
      ) : (
        <Card>
          <EmptyState
            icon={<Lock />}
            title="Kengaytirilgan hisobotlar"
            description="Qarzlar yoshi (1–7, 8–30, 31–60, 60+ kun) va mijozlar reytingi BUSINESS va PRO tariflarida mavjud."
            action={
              ctx.role === "owner" ? (
                <Button asChild>
                  <Link href="/dashboard/subscription">Tarifni yangilash</Link>
                </Button>
              ) : undefined
            }
          />
        </Card>
      )}
    </>
  );
}
