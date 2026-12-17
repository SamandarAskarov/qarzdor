import type { Metadata } from "next";
import Link from "next/link";
import { DownloadLink } from "@/components/ui/download-link";
import { Download, Plus, ReceiptText } from "lucide-react";
import { requireContext } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { can } from "@/lib/domain";
import { formatDate, todayIn } from "@/lib/format";
import { customerOptions } from "@/lib/queries";
import { num, type DebtBalance } from "@/lib/types";
import { firstParam, sanitizeSearch } from "@/lib/utils";
import { uuidSchema } from "@/lib/action";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/form-controls";
import { EmptyState, PageHeader, Table, TBody, TD, TH, THead, TR } from "@/components/ui/misc";
import { DebtStatusBadge, Money, PaidProgress } from "@/components/app/status";
import { NewDebtDialog } from "@/components/app/debt-dialog";
import { FilterForm, Pagination, SearchInput, SelectFilter, pageParam } from "@/components/app/list-controls";

export const metadata: Metadata = { title: "Qarzdorliklar" };

const PAGE_SIZE = 25;
const SORTS = {
  due_date: { column: "due_date", ascending: true },
  amount_desc: { column: "remaining_amount", ascending: false },
  amount_asc: { column: "remaining_amount", ascending: true },
  created: { column: "created_at", ascending: false },
} as const;
const STATUSES = ["unpaid", "partially_paid", "overdue", "paid", "cancelled"] as const;
const isDate = (v?: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined);

export default async function DebtsPage({ searchParams }: PageProps<"/dashboard/debts">) {
  const ctx = await requireContext();
  const sp = await searchParams;
  const q = firstParam(sp.q) ?? "";
  const status = firstParam(sp.status) ?? "open";
  const customer = firstParam(sp.customer) ?? "";
  const from = isDate(firstParam(sp.from));
  const to = isDate(firstParam(sp.to));
  const sortKey = (firstParam(sp.sort) ?? "due_date") as keyof typeof SORTS;
  const sort = SORTS[sortKey] ?? SORTS.due_date;
  const page = pageParam(firstParam(sp.page));

  const supabase = await createClient();
  let query = supabase.from("debt_balances").select("*", { count: "exact" });
  if (status === "open") query = query.gt("remaining_amount", 0);
  else if ((STATUSES as readonly string[]).includes(status)) query = query.eq("status", status);
  if (customer && uuidSchema.safeParse(customer).success) query = query.eq("customer_id", customer);
  if (from) query = query.gte("issued_on", from);
  if (to) query = query.lte("issued_on", to);
  const term = sanitizeSearch(q);
  if (term) query = query.or(`title.ilike.%${term}%,customer_name.ilike.%${term}%`);

  const { data, count, error } = await query
    .order(sort.column, { ascending: sort.ascending, nullsFirst: false })
    .order("id")
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as DebtBalance[];
  const customers = await customerOptions();
  const exportQs = new URLSearchParams({ format: "csv", status, ...(customer ? { customer } : {}), ...(from ? { from } : {}), ...(to ? { to } : {}) });

  return (
    <>
      <PageHeader
        title="Qarzdorliklar"
        description="Holat toʻlovlar va muddat asosida avtomatik hisoblanadi"
        actions={
          <>
            {can(ctx.role, "data.export") && (
              <Button asChild variant="outline">
                <DownloadLink href={`/api/export/debts?${exportQs.toString()}`}>
                  <Download /> CSV
                </DownloadLink>
              </Button>
            )}
            {ctx.writable && can(ctx.role, "debts.create") && (
              <NewDebtDialog customers={customers} today={todayIn(ctx.company.timezone)}>
                <Button>
                  <Plus /> Qarz qoʻshish
                </Button>
              </NewDebtDialog>
            )}
          </>
        }
      />
      <Card>
        <FilterForm action="/dashboard/debts">
          <SearchInput defaultValue={q} placeholder="Qarz nomi yoki mijoz…" />
          <SelectFilter
            name="status"
            label="Holat"
            value={status}
            options={[
              { value: "open", label: "Toʻlanmaganlar (barchasi)" },
              { value: "overdue", label: "Muddati oʻtgan" },
              { value: "unpaid", label: "Toʻlanmagan" },
              { value: "partially_paid", label: "Qisman toʻlangan" },
              { value: "paid", label: "Toʻlangan" },
              { value: "cancelled", label: "Bekor qilingan" },
              { value: "all", label: "Hammasi" },
            ]}
          />
          <SelectFilter
            name="customer"
            label="Mijoz"
            value={customer}
            options={[{ value: "", label: "Barcha mijozlar" }, ...customers.map((c) => ({ value: c.id, label: c.full_name }))]}
          />
          <div className="flex items-center gap-1.5">
            <Input type="date" name="from" defaultValue={from} aria-label="Sanadan" className="md:w-40" />
            <span className="text-muted-foreground">—</span>
            <Input type="date" name="to" defaultValue={to} aria-label="Sanagacha" className="md:w-40" />
          </div>
          <SelectFilter
            name="sort"
            label="Saralash"
            value={sortKey}
            options={[
              { value: "due_date", label: "Muddat boʻyicha" },
              { value: "amount_desc", label: "Summa (kattadan)" },
              { value: "amount_asc", label: "Summa (kichikdan)" },
              { value: "created", label: "Yangi qoʻshilganlar" },
            ]}
          />
        </FilterForm>

        {rows.length === 0 ? (
          <EmptyState icon={<ReceiptText />} title="Qarz topilmadi" description="Filtrlarni oʻzgartiring yoki yangi qarz qoʻshing." />
        ) : (
          <Table>
            <THead>
              <tr>
                <TH>Qarz</TH>
                <TH className="hidden md:table-cell">Mijoz</TH>
                <TH className="hidden sm:table-cell">Muddat</TH>
                <TH className="hidden lg:table-cell text-right">Asl summa</TH>
                <TH className="text-right">Qoldiq</TH>
                <TH className="hidden xl:table-cell w-36">Toʻlangan</TH>
                <TH>Holat</TH>
              </tr>
            </THead>
            <TBody>
              {rows.map((d) => (
                <TR key={d.id}>
                  <TD>
                    <Link href={`/dashboard/debts/${d.id}`} className="font-medium hover:underline">
                      {d.title}
                    </Link>
                    <p className="text-xs text-muted-foreground md:hidden">{d.customer_name}</p>
                  </TD>
                  <TD className="hidden md:table-cell">
                    <Link href={`/dashboard/customers/${d.customer_id}`} className="hover:underline">
                      {d.customer_name}
                    </Link>
                  </TD>
                  <TD className="hidden sm:table-cell tabular whitespace-nowrap">
                    {formatDate(d.due_date)}
                    {d.days_overdue > 0 && <p className="text-xs text-danger">{d.days_overdue} kun kechikdi</p>}
                  </TD>
                  <TD className="hidden lg:table-cell text-right">
                    <Money value={num(d.original_amount)} tone="muted" />
                  </TD>
                  <TD className="text-right font-medium">
                    <Money value={num(d.remaining_amount)} />
                  </TD>
                  <TD className="hidden xl:table-cell">
                    <PaidProgress paid={num(d.paid_amount)} total={num(d.original_amount)} />
                  </TD>
                  <TD>
                    <DebtStatusBadge status={d.status} />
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
          baseHref="/dashboard/debts"
          params={{ q, status, customer, from, to, sort: sortKey }}
        />
      </Card>
    </>
  );
}
