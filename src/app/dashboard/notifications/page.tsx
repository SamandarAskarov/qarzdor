import type { Metadata } from "next";
import Link from "next/link";
import { Bell, CheckCircle2, CircleAlert } from "lucide-react";
import { requireContext } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { can, REMINDER_TYPE_LABELS } from "@/lib/domain";
import { formatDateTime } from "@/lib/format";
import { hasFeature } from "@/lib/plans";
import { isTelegramConfigured } from "@/lib/telegram/bot";
import type { NotificationLog } from "@/lib/types";
import { firstParam } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge, EmptyState, PageHeader, Table, TBody, TD, TH, THead, TR } from "@/components/ui/misc";
import { FilterForm, Pagination, SelectFilter, pageParam } from "@/components/app/list-controls";

export const metadata: Metadata = { title: "Eslatmalar" };

const PAGE_SIZE = 30;

export default async function NotificationsPage({ searchParams }: PageProps<"/dashboard/notifications">) {
  const ctx = await requireContext();
  const sp = await searchParams;
  const status = firstParam(sp.status) ?? "";
  const page = pageParam(firstParam(sp.page));
  const supabase = await createClient();

  let q = supabase
    .from("notification_logs")
    .select("id, debt_id, customer_id, reminder_type, status, error, attempts, created_at, sent_at, triggered_by, customers(full_name), debts(title)", {
      count: "exact",
    });
  if (status === "sent" || status === "failed" || status === "queued") q = q.eq("status", status);
  const [{ data, count }, linked, optedOut] = await Promise.all([
    q.order("created_at", { ascending: false }).range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1),
    supabase.from("telegram_connections").select("id", { count: "exact", head: true }).eq("status", "active"),
    supabase.from("telegram_connections").select("id", { count: "exact", head: true }).eq("status", "opted_out"),
  ]);
  const rows = (data ?? []) as unknown as (NotificationLog & { customers: { full_name: string } | null; debts: { title: string } | null })[];
  const configured = isTelegramConfigured();
  const feature = hasFeature(ctx.subscription.plan, ctx.subscription.status, "telegram");

  return (
    <>
      <PageHeader title="Eslatmalar" description="Telegram orqali yuborilgan toʻlov eslatmalari va ularning holati" />

      <div className="mb-6 grid gap-4 md:grid-cols-3">
        <Card>
          <CardContent className="flex items-start gap-3">
            {configured ? <CheckCircle2 className="size-5 text-accent" /> : <CircleAlert className="size-5 text-warning" />}
            <div className="text-sm">
              <p className="font-medium">Telegram bot</p>
              <p className="text-muted-foreground">
                {configured ? `@${process.env.TELEGRAM_BOT_USERNAME} ulangan` : "Sozlanmagan — xabarlar yuborilmaydi. README ga qarang."}
              </p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="text-sm">
            <p className="font-medium">Ulangan mijozlar</p>
            <p className="text-muted-foreground">
              {linked.count ?? 0} ta rozilik bergan · {optedOut.count ?? 0} ta rad etgan
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="text-sm">
            <p className="font-medium">Avtomatik eslatmalar</p>
            <p className="text-muted-foreground">
              {!feature
                ? "BUSINESS / PRO tariflarida"
                : ctx.company.auto_reminders
                  ? `Yoqilgan · muddatdan ${ctx.company.reminder_days_before} kun oldin va kechikkanda`
                  : "Oʻchirilgan"}
              {can(ctx.role, "settings.manage") && (
                <>
                  {" · "}
                  <Link href="/dashboard/settings#reminders" className="text-accent underline">
                    Sozlash
                  </Link>
                </>
              )}
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-0">
          <CardTitle>Yuborish tarixi</CardTitle>
        </CardHeader>
        <FilterForm action="/dashboard/notifications">
          <SelectFilter
            name="status"
            label="Holat"
            value={status}
            options={[
              { value: "", label: "Barcha holatlar" },
              { value: "sent", label: "Yuborilgan" },
              { value: "failed", label: "Xato" },
              { value: "queued", label: "Navbatda" },
            ]}
          />
        </FilterForm>
        {rows.length === 0 ? (
          <EmptyState icon={<Bell />} title="Hali eslatma yuborilmagan" description="Mijozni Telegram botga ulang va qarz sahifasidan eslatma yuboring." />
        ) : (
          <Table>
            <THead>
              <tr>
                <TH>Sana</TH>
                <TH>Mijoz</TH>
                <TH className="hidden md:table-cell">Turi</TH>
                <TH className="hidden sm:table-cell">Manba</TH>
                <TH>Holat</TH>
              </tr>
            </THead>
            <TBody>
              {rows.map((r) => (
                <TR key={r.id}>
                  <TD className="tabular whitespace-nowrap">{formatDateTime(r.sent_at ?? r.created_at, ctx.company.timezone)}</TD>
                  <TD>
                    <Link href={`/dashboard/debts/${r.debt_id}`} className="font-medium hover:underline">
                      {r.customers?.full_name}
                    </Link>
                    <p className="text-xs text-muted-foreground">{r.debts?.title}</p>
                  </TD>
                  <TD className="hidden md:table-cell">{REMINDER_TYPE_LABELS[r.reminder_type]}</TD>
                  <TD className="hidden sm:table-cell text-muted-foreground">{r.triggered_by ? "Qoʻlda" : "Avtomatik"}</TD>
                  <TD>
                    <Badge tone={r.status === "sent" ? "success" : r.status === "failed" ? "danger" : "warning"}>
                      {r.status === "sent" ? "Yuborildi" : r.status === "failed" ? "Xato" : "Navbatda"}
                    </Badge>
                    {r.error && <p className="mt-1 max-w-xs truncate text-xs text-danger" title={r.error}>{r.error}</p>}
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        )}
        <Pagination page={page} pageSize={PAGE_SIZE} total={count ?? 0} baseHref="/dashboard/notifications" params={{ status }} />
      </Card>
    </>
  );
}
