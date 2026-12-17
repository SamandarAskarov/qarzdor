import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Archive, ArchiveRestore, ArrowLeft, HandCoins, MapPin, Pencil, Phone, Plus, Store, Trash2 } from "lucide-react";
import { requireContext } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { can, PAYMENT_METHOD_LABELS } from "@/lib/domain";
import { formatDate, formatDateTime, todayIn } from "@/lib/format";
import { describeActivity } from "@/lib/activity";
import { hasFeature } from "@/lib/plans";
import { num, type ActivityLog, type CustomerBalance, type DebtBalance, type Payment, type TelegramConnection } from "@/lib/types";
import { uuidSchema } from "@/lib/action";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge, EmptyState, Table, TBody, TD, TH, THead, TR } from "@/components/ui/misc";
import { DebtStatusBadge, Money, PaidProgress, StatCard } from "@/components/app/status";
import { CustomerDialog } from "@/components/app/customer-dialog";
import { NewDebtDialog } from "@/components/app/debt-dialog";
import { PaymentDialog } from "@/components/app/payment-dialog";
import { ConfirmAction } from "@/components/app/confirm-action";
import { TelegramLinkButton } from "@/components/app/telegram-controls";
import { deleteCustomerAction, setCustomerArchivedAction } from "@/app/actions/customers";

export const metadata: Metadata = { title: "Mijoz" };

export default async function CustomerPage({ params }: PageProps<"/dashboard/customers/[id]">) {
  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) notFound();
  const ctx = await requireContext();
  const tz = ctx.company.timezone;
  const supabase = await createClient();

  const [customerRes, debtsRes, paymentsRes, activityRes, telegramRes] = await Promise.all([
    supabase.from("customer_balances").select("*").eq("id", id).maybeSingle(),
    supabase.from("debt_balances").select("*").eq("customer_id", id).order("created_at", { ascending: false }),
    supabase
      .from("payments")
      .select("id, debt_id, amount, payment_method, note, paid_at, voided_at, void_reason, debts(title)")
      .eq("customer_id", id)
      .order("paid_at", { ascending: false })
      .limit(100),
    supabase
      .from("activity_logs")
      .select("id, action, metadata, created_at")
      .or(`entity_id.eq.${id},metadata->>customer_id.eq.${id}`)
      .order("created_at", { ascending: false })
      .limit(30),
    supabase.from("telegram_connections").select("*").eq("customer_id", id).maybeSingle(),
  ]);

  const customer = customerRes.data as CustomerBalance | null;
  if (!customer) notFound();
  const debts = (debtsRes.data ?? []) as DebtBalance[];
  const payments = (paymentsRes.data ?? []) as unknown as (Payment & { debts: { title: string } | null })[];
  const activity = (activityRes.data ?? []) as ActivityLog[];
  const telegram = telegramRes.data as TelegramConnection | null;
  const openDebts = debts
    .filter((d) => num(d.remaining_amount) > 0)
    .map((d) => ({ id: d.id, title: d.title, customer_name: d.customer_name, remaining_amount: num(d.remaining_amount) }));
  const archived = Boolean(customer.archived_at);
  const canWrite = ctx.writable && !archived;
  const telegramFeature = hasFeature(ctx.subscription.plan, ctx.subscription.status, "telegram");

  return (
    <>
      <Link href="/dashboard/customers" className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Mijozlar
      </Link>

      <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">{customer.full_name}</h1>
            {archived && <Badge>Arxivda</Badge>}
          </div>
          <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted-foreground">
            {customer.phone && (
              <a href={`tel:${customer.phone.replace(/\s/g, "")}`} className="inline-flex items-center gap-1.5 hover:text-foreground">
                <Phone className="size-4" /> {customer.phone}
              </a>
            )}
            {customer.business_name && (
              <span className="inline-flex items-center gap-1.5">
                <Store className="size-4" /> {customer.business_name}
              </span>
            )}
            {customer.address && (
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="size-4" /> {customer.address}
              </span>
            )}
          </div>
          {customer.notes && <p className="mt-2 max-w-2xl text-sm text-muted-foreground">{customer.notes}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          {canWrite && can(ctx.role, "debts.create") && (
            <NewDebtDialog customers={[{ id: customer.id, full_name: customer.full_name, phone: customer.phone }]} customerId={customer.id} today={todayIn(tz)}>
              <Button size="lg">
                <Plus /> Qarz qoʻshish
              </Button>
            </NewDebtDialog>
          )}
          {ctx.writable && can(ctx.role, "payments.create") && openDebts.length > 0 && (
            <PaymentDialog debts={openDebts}>
              <Button size="lg" variant="accent">
                <HandCoins /> Toʻlov qabul qilish
              </Button>
            </PaymentDialog>
          )}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Jami qarz" value={<Money value={num(customer.total_debt)} />} />
        <StatCard label="Jami toʻlangan" value={<Money value={num(customer.total_paid)} />} tone="success" />
        <StatCard label="Qolgan qarz" value={<Money value={num(customer.remaining_amount)} />} />
        <StatCard
          label="Muddati oʻtgan"
          value={<Money value={num(customer.overdue_amount)} />}
          tone={num(customer.overdue_amount) > 0 ? "danger" : undefined}
        />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>Qarzlar</CardTitle>
            </CardHeader>
            <CardContent className="px-0 pb-0">
              {debts.length === 0 ? (
                <EmptyState title="Qarz yoʻq" description="Bu mijozga hali qarz yozilmagan." />
              ) : (
                <Table>
                  <THead>
                    <tr>
                      <TH>Qarz</TH>
                      <TH className="hidden sm:table-cell">Muddat</TH>
                      <TH className="text-right">Qoldiq</TH>
                      <TH className="hidden md:table-cell w-40">Toʻlangan</TH>
                      <TH>Holat</TH>
                    </tr>
                  </THead>
                  <TBody>
                    {debts.map((d) => (
                      <TR key={d.id}>
                        <TD>
                          <Link href={`/dashboard/debts/${d.id}`} className="font-medium hover:underline">
                            {d.title}
                          </Link>
                          <p className="text-xs text-muted-foreground">
                            <Money value={num(d.original_amount)} tone="muted" /> · {formatDate(d.issued_on)}
                          </p>
                        </TD>
                        <TD className="hidden sm:table-cell tabular">{formatDate(d.due_date)}</TD>
                        <TD className="text-right font-medium">
                          <Money value={num(d.remaining_amount)} />
                        </TD>
                        <TD className="hidden md:table-cell">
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
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Toʻlovlar tarixi</CardTitle>
            </CardHeader>
            <CardContent className="px-0 pb-0">
              {payments.length === 0 ? (
                <EmptyState title="Toʻlov yoʻq" />
              ) : (
                <Table>
                  <THead>
                    <tr>
                      <TH>Sana</TH>
                      <TH>Qarz</TH>
                      <TH className="hidden sm:table-cell">Usul</TH>
                      <TH className="text-right">Summa</TH>
                    </tr>
                  </THead>
                  <TBody>
                    {payments.map((p) => (
                      <TR key={p.id} className={p.voided_at ? "opacity-60" : undefined}>
                        <TD className="tabular whitespace-nowrap">{formatDateTime(p.paid_at, tz)}</TD>
                        <TD>
                          <Link href={`/dashboard/debts/${p.debt_id}`} className="hover:underline">
                            {p.debts?.title}
                          </Link>
                          {p.voided_at && <p className="text-xs text-danger">Bekor qilingan: {p.void_reason}</p>}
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
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Telegram eslatmalar</CardTitle>
              {telegram?.status === "active" && <Badge tone="success">Ulangan</Badge>}
              {telegram?.status === "opted_out" && <Badge tone="danger">Rad etgan</Badge>}
              {telegram?.status === "pending" && <Badge tone="warning">Kutilmoqda</Badge>}
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              {!telegramFeature ? (
                <p className="text-muted-foreground">
                  Telegram eslatmalari BUSINESS va PRO tariflarida mavjud.{" "}
                  {can(ctx.role, "billing.manage") && (
                    <Link href="/dashboard/subscription" className="text-accent underline">
                      Tarifni yangilash
                    </Link>
                  )}
                </p>
              ) : (
                <>
                  {telegram?.status === "active" ? (
                    <p className="text-muted-foreground">
                      Mijoz {formatDate(telegram.linked_at, tz)} da botga ulangan
                      {telegram.telegram_username ? ` (@${telegram.telegram_username})` : ""}. Eslatmalarni qarz sahifasidan yuborishingiz mumkin.
                    </p>
                  ) : telegram?.status === "opted_out" ? (
                    <p className="text-muted-foreground">
                      Mijoz {formatDate(telegram.opted_out_at, tz)} da eslatmalardan voz kechgan. Unga eslatma yuborilmaydi. Mijoz roziligi bilan yangi havola yaratish mumkin.
                    </p>
                  ) : (
                    <p className="text-muted-foreground">
                      Telegram bot faqat oʻzi bilan suhbat boshlagan mijozga xabar yubora oladi. Mijozga shaxsiy havola yuboring — u botni ishga tushirsa, eslatmalarga rozilik bergan boʻladi.
                    </p>
                  )}
                  {canWrite && can(ctx.role, "telegram.manage") && (
                    <TelegramLinkButton customerId={customer.id} relink={Boolean(telegram)} />
                  )}
                </>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Faoliyat tarixi</CardTitle>
            </CardHeader>
            <CardContent>
              {activity.length === 0 ? (
                <p className="text-sm text-muted-foreground">Hali harakat yoʻq.</p>
              ) : (
                <ol className="relative space-y-4 border-l border-border pl-4">
                  {activity.map((a) => (
                    <li key={a.id} className="text-sm">
                      <span className="absolute -left-[5px] mt-1.5 size-2.5 rounded-full border-2 border-surface bg-navy-600" aria-hidden />
                      <p>{describeActivity(a)}</p>
                      <p className="text-xs text-muted-foreground">{formatDateTime(a.created_at, tz)}</p>
                    </li>
                  ))}
                </ol>
              )}
            </CardContent>
          </Card>

          {ctx.writable && (can(ctx.role, "customers.edit") || can(ctx.role, "customers.archive")) && (
            <Card>
              <CardHeader>
                <CardTitle>Boshqarish</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-wrap gap-2">
                {can(ctx.role, "customers.edit") && !archived && (
                  <CustomerDialog
                    customer={{
                      id: customer.id,
                      fullName: customer.full_name,
                      phone: customer.phone,
                      businessName: customer.business_name,
                      address: customer.address,
                      notes: customer.notes,
                    }}
                  >
                    <Button variant="outline" size="sm">
                      <Pencil /> Tahrirlash
                    </Button>
                  </CustomerDialog>
                )}
                {can(ctx.role, "customers.archive") && (
                  <ConfirmAction
                    trigger={
                      <Button variant="outline" size="sm">
                        {archived ? <ArchiveRestore /> : <Archive />} {archived ? "Arxivdan chiqarish" : "Arxivlash"}
                      </Button>
                    }
                    title={archived ? "Mijozni arxivdan chiqarish" : "Mijozni arxivlash"}
                    description={
                      archived
                        ? "Mijoz yana faol roʻyxatda koʻrinadi."
                        : "Arxivlangan mijoz roʻyxatda koʻrinmaydi, lekin barcha qarz va toʻlov yozuvlari saqlanib qoladi."
                    }
                    variant="default"
                    confirmLabel={archived ? "Arxivdan chiqarish" : "Arxivlash"}
                    action={setCustomerArchivedAction.bind(null, customer.id, !archived)}
                  />
                )}
                {can(ctx.role, "customers.archive") && debts.length === 0 && (
                  <ConfirmAction
                    trigger={
                      <Button variant="ghost" size="sm" className="text-danger">
                        <Trash2 /> Oʻchirish
                      </Button>
                    }
                    title="Mijozni oʻchirish"
                    description="Mijoz butunlay oʻchiriladi. Bu amalni qaytarib boʻlmaydi."
                    confirmLabel="Oʻchirish"
                    action={deleteCustomerAction.bind(null, customer.id)}
                    redirectTo="/dashboard/customers"
                  />
                )}
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
