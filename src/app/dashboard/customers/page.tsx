import type { Metadata } from "next";
import Link from "next/link";
import { DownloadLink } from "@/components/ui/download-link";
import { Download, Plus, Upload, Users } from "lucide-react";
import { requireContext } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { can } from "@/lib/domain";
import { PLANS } from "@/lib/plans";
import { num, type CustomerBalance } from "@/lib/types";
import { firstParam, sanitizeSearch } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge, EmptyState, PageHeader, Table, TBody, TD, TH, THead, TR } from "@/components/ui/misc";
import { Money } from "@/components/app/status";
import { CustomerDialog } from "@/components/app/customer-dialog";
import { FilterForm, Pagination, SearchInput, SelectFilter, pageParam } from "@/components/app/list-controls";

export const metadata: Metadata = { title: "Mijozlar" };

const PAGE_SIZE = 25;
const SORTS = {
  name: { column: "full_name", ascending: true },
  debt: { column: "remaining_amount", ascending: false },
  overdue: { column: "overdue_amount", ascending: false },
  created: { column: "created_at", ascending: false },
} as const;

export default async function CustomersPage({ searchParams }: PageProps<"/dashboard/customers">) {
  const ctx = await requireContext();
  const sp = await searchParams;
  const q = firstParam(sp.q) ?? "";
  const filter = firstParam(sp.filter) ?? "active";
  const sortKey = (firstParam(sp.sort) ?? "name") as keyof typeof SORTS;
  const sort = SORTS[sortKey] ?? SORTS.name;
  const page = pageParam(firstParam(sp.page));

  const supabase = await createClient();
  let query = supabase
    .from("customer_balances")
    .select("id, full_name, phone, business_name, archived_at, remaining_amount, overdue_amount, active_debts, total_paid", {
      count: "exact",
    });

  if (filter === "archived") query = query.not("archived_at", "is", null);
  else query = query.is("archived_at", null);
  if (filter === "with_debt") query = query.gt("remaining_amount", 0);
  if (filter === "overdue") query = query.gt("overdue_amount", 0);
  if (filter === "settled") query = query.eq("remaining_amount", 0);

  const term = sanitizeSearch(q);
  if (term) {
    const digits = term.replace(/\D/g, "");
    query = digits.length >= 3
      ? query.or(`full_name.ilike.%${term}%,phone_normalized.ilike.%${digits}%,business_name.ilike.%${term}%`)
      : query.or(`full_name.ilike.%${term}%,business_name.ilike.%${term}%`);
  }

  const { data, count, error } = await query
    .order(sort.column, { ascending: sort.ascending })
    .order("id")
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as CustomerBalance[];

  const { count: activeCount } = await supabase
    .from("customers")
    .select("id", { count: "exact", head: true })
    .is("archived_at", null);
  const limit = PLANS[ctx.subscription.plan].limits.maxCustomers;

  return (
    <>
      <PageHeader
        title="Mijozlar"
        description={
          limit ? `${activeCount ?? 0} / ${limit} ta faol mijoz (${PLANS[ctx.subscription.plan].name} tarifi)` : `${activeCount ?? 0} ta faol mijoz`
        }
        actions={
          <>
            {can(ctx.role, "data.export") && (
              <Button asChild variant="outline">
                <DownloadLink href="/api/export/customers?format=csv">
                  <Download /> CSV
                </DownloadLink>
              </Button>
            )}
            {can(ctx.role, "data.import") && ctx.writable && (
              <Button asChild variant="outline">
                <Link href="/dashboard/customers/import">
                  <Upload /> Import
                </Link>
              </Button>
            )}
            {ctx.writable && can(ctx.role, "customers.create") && (
              <CustomerDialog>
                <Button>
                  <Plus /> Yangi mijoz
                </Button>
              </CustomerDialog>
            )}
          </>
        }
      />

      <Card>
        <FilterForm action="/dashboard/customers">
          <SearchInput defaultValue={q} placeholder="Ism, telefon yoki firma…" />
          <SelectFilter
            name="filter"
            label="Filtr"
            value={filter}
            options={[
              { value: "active", label: "Barcha faol mijozlar" },
              { value: "with_debt", label: "Qarzi borlar" },
              { value: "overdue", label: "Muddati oʻtganlar" },
              { value: "settled", label: "Qarzi yoʻqlar" },
              { value: "archived", label: "Arxiv" },
            ]}
          />
          <SelectFilter
            name="sort"
            label="Saralash"
            value={sortKey}
            options={[
              { value: "name", label: "Ism boʻyicha" },
              { value: "debt", label: "Qarz (kattadan)" },
              { value: "overdue", label: "Muddati oʻtgan (kattadan)" },
              { value: "created", label: "Yangi qoʻshilganlar" },
            ]}
          />
        </FilterForm>

        {rows.length === 0 ? (
          <EmptyState
            icon={<Users />}
            title={q || filter !== "active" ? "Hech narsa topilmadi" : "Hali mijoz yoʻq"}
            description={q || filter !== "active" ? "Qidiruv yoki filtrni oʻzgartirib koʻring." : "Birinchi mijozingizni qoʻshing yoki Excel’dan import qiling."}
            action={
              !q && filter === "active" && ctx.writable ? (
                <CustomerDialog>
                  <Button>
                    <Plus /> Yangi mijoz
                  </Button>
                </CustomerDialog>
              ) : undefined
            }
          />
        ) : (
          <Table>
            <THead>
              <tr>
                <TH>Mijoz</TH>
                <TH className="hidden md:table-cell">Telefon</TH>
                <TH className="hidden sm:table-cell text-center">Faol qarzlar</TH>
                <TH className="text-right">Qoldiq</TH>
                <TH className="hidden lg:table-cell text-right">Muddati oʻtgan</TH>
              </tr>
            </THead>
            <TBody>
              {rows.map((c) => (
                <TR key={c.id}>
                  <TD>
                    <Link href={`/dashboard/customers/${c.id}`} className="font-medium hover:underline">
                      {c.full_name}
                    </Link>
                    {c.business_name && <p className="text-xs text-muted-foreground">{c.business_name}</p>}
                    {c.archived_at && <Badge className="mt-1">Arxivda</Badge>}
                  </TD>
                  <TD className="hidden md:table-cell tabular text-muted-foreground">{c.phone ?? "—"}</TD>
                  <TD className="hidden sm:table-cell text-center tabular">{c.active_debts}</TD>
                  <TD className="text-right font-medium">
                    <Money value={num(c.remaining_amount)} tone={num(c.remaining_amount) === 0 ? "muted" : undefined} />
                  </TD>
                  <TD className="hidden lg:table-cell text-right">
                    {num(c.overdue_amount) > 0 ? <Money value={num(c.overdue_amount)} tone="danger" /> : <span className="text-muted-foreground">—</span>}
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
          baseHref="/dashboard/customers"
          params={{ q, filter, sort: sortKey }}
        />
      </Card>
    </>
  );
}
