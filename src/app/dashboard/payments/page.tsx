import type { Metadata } from "next";
import Link from "next/link";
import { DownloadLink } from "@/components/ui/download-link";
import { Download, FileSpreadsheet, HandCoins } from "lucide-react";
import { requireContext } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { can, PAYMENT_METHOD_LABELS } from "@/lib/domain";
import { formatDate, formatDateTime, formatMoney, todayIn } from "@/lib/format";
import { rangeToTimestamps, resolveRange } from "@/lib/date-range";
import { hasFeature } from "@/lib/plans";
import { openDebtOptions } from "@/lib/queries";
import { num, type PaymentWithRefs } from "@/lib/types";
import { firstParam } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState, PageHeader, Table, TBody, TD, TH, THead, TR } from "@/components/ui/misc";
import { Money } from "@/components/app/status";
import { PaymentDialog } from "@/components/app/payment-dialog";
import { FilterForm, Pagination, SelectFilter, pageParam } from "@/components/app/list-controls";
import { RangeFilter } from "@/components/app/range-filter";

export const metadata: Metadata = { title: "Toʻlovlar" };

const PAGE_SIZE = 30;
const METHODS = ["cash", "bank_transfer", "other"] as const;

export default async function PaymentsPage({ searchParams }: PageProps<"/dashboard/payments">) {
  const ctx = await requireContext();
  const sp = await searchParams;
  const tz = ctx.company.timezone;
  const range = resolveRange(firstParam(sp.range), firstParam(sp.from), firstParam(sp.to), todayIn(tz), "30d");
  const { gte, lt } = rangeToTimestamps(range, tz);
  const method = firstParam(sp.method) ?? "";
  const voided = firstParam(sp.voided) ?? "hide";
  const page = pageParam(firstParam(sp.page));

  const supabase = await createClient();
  const validMethod = (METHODS as readonly string[]).includes(method) ? (method as (typeof METHODS)[number]) : null;

  let listQuery = supabase
    .from("payments")
    .select("id, amount, payment_method, note, paid_at, voided_at, void_reason, debt_id, customer_id, customers(full_name), debts(title)", {
      count: "exact",
    });
  if (gte) listQuery = listQuery.gte("paid_at", gte);
  if (lt) listQuery = listQuery.lt("paid_at", lt);
  if (validMethod) listQuery = listQuery.eq("payment_method", validMethod);
  if (voided === "hide") listQuery = listQuery.is("voided_at", null);

  const [{ data, count, error }, totals, openDebts] = await Promise.all([
    listQuery.order("paid_at", { ascending: false }).order("id").range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1),
    supabase.rpc("collections_summary", { p_from: range.from ?? "1900-01-01", p_to: range.to ?? "2999-12-31" }).single(),
    openDebtOptions(),
  ]);
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as unknown as PaymentWithRefs[];
  const t = (totals.data ?? {}) as Record<string, unknown>;
  const sum = num(validMethod ? t[validMethod] : t.total);

  const qs = new URLSearchParams({
    range: range.preset,
    ...(range.preset === "custom" && range.from ? { from: range.from } : {}),
    ...(range.preset === "custom" && range.to ? { to: range.to } : {}),
    ...(method ? { method } : {}),
  });
  const xlsxAllowed = hasFeature(ctx.subscription.plan, ctx.subscription.status, "importExport");

  return (
    <>
      <PageHeader
        title="Toʻlovlar"
        description={
          <>
            {range.from ? `${formatDate(range.from)} — ${formatDate(range.to)}` : "Barcha vaqt"} · Jami:{" "}
            <span className="font-medium text-foreground">{formatMoney(sum)}</span>
          </>
        }
        actions={
          <>
            {can(ctx.role, "data.export") && (
              <>
                <Button asChild variant="outline">
                  <DownloadLink href={`/api/export/payments?format=csv&${qs.toString()}`}>
                    <Download /> CSV
                  </DownloadLink>
                </Button>
                {xlsxAllowed && (
                  <Button asChild variant="outline">
                    <DownloadLink href={`/api/export/payments?format=xlsx&${qs.toString()}`}>
                      <FileSpreadsheet /> Excel
                    </DownloadLink>
                  </Button>
                )}
              </>
            )}
            {ctx.writable && can(ctx.role, "payments.create") && (
              <PaymentDialog debts={openDebts}>
                <Button variant="accent">
                  <HandCoins /> Toʻlov qabul qilish
                </Button>
              </PaymentDialog>
            )}
          </>
        }
      />
      <Card>
        <FilterForm action="/dashboard/payments">
          <RangeFilter range={range} presets={["today", "7d", "30d", "month", "custom", "all"]} />
          <SelectFilter
            name="method"
            label="Toʻlov usuli"
            value={method}
            options={[{ value: "", label: "Barcha usullar" }, ...METHODS.map((m) => ({ value: m, label: PAYMENT_METHOD_LABELS[m] }))]}
          />
          <SelectFilter
            name="voided"
            label="Bekor qilinganlar"
            value={voided}
            options={[
              { value: "hide", label: "Faqat amaldagilar" },
              { value: "show", label: "Bekor qilinganlar bilan" },
            ]}
          />
        </FilterForm>
        {rows.length === 0 ? (
          <EmptyState icon={<HandCoins />} title="Bu davrda toʻlov yoʻq" />
        ) : (
          <Table>
            <THead>
              <tr>
                <TH>Sana</TH>
                <TH>Mijoz</TH>
                <TH className="hidden md:table-cell">Qarz</TH>
                <TH className="hidden sm:table-cell">Usul</TH>
                <TH className="text-right">Summa</TH>
              </tr>
            </THead>
            <TBody>
              {rows.map((p) => (
                <TR key={p.id} className={p.voided_at ? "opacity-60" : undefined}>
                  <TD className="tabular whitespace-nowrap">{formatDateTime(p.paid_at, tz)}</TD>
                  <TD>
                    <Link href={`/dashboard/customers/${p.customer_id}`} className="font-medium hover:underline">
                      {p.customers?.full_name}
                    </Link>
                    {p.voided_at && <p className="text-xs text-danger">Bekor qilingan: {p.void_reason}</p>}
                  </TD>
                  <TD className="hidden md:table-cell">
                    <Link href={`/dashboard/debts/${p.debt_id}`} className="text-muted-foreground hover:underline">
                      {p.debts?.title}
                    </Link>
                  </TD>
                  <TD className="hidden sm:table-cell text-muted-foreground">{PAYMENT_METHOD_LABELS[p.payment_method]}</TD>
                  <TD className={`text-right font-medium ${p.voided_at ? "line-through" : ""}`}>
                    <Money value={num(p.amount)} tone={p.voided_at ? "muted" : "success"} />
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        )}
        <Pagination
          page={page}
          pageSize={PAGE_SIZE}
          total={count ?? 0}
          baseHref="/dashboard/payments"
          params={{ range: range.preset, from: range.preset === "custom" ? (range.from ?? undefined) : undefined, to: range.preset === "custom" ? (range.to ?? undefined) : undefined, method, voided }}
        />
      </Card>
    </>
  );
}
