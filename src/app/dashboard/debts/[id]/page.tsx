import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Ban, HandCoins, Pencil, Undo2 } from "lucide-react";
import { requireContext } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { can, PAYMENT_METHOD_LABELS, REMINDER_TYPE_LABELS } from "@/lib/domain";
import { formatDate, formatDateTime } from "@/lib/format";
import { describeActivity } from "@/lib/activity";
import { hasFeature } from "@/lib/plans";
import { renderReminder } from "@/lib/telegram/templates";
import { num, type ActivityLog, type DebtBalance, type NotificationLog, type Payment, type TelegramConnection } from "@/lib/types";
import { uuidSchema } from "@/lib/action";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge, EmptyState, Table, TBody, TD, TH, THead, TR } from "@/components/ui/misc";
import { DebtStatusBadge, Money, PaidProgress } from "@/components/app/status";
import { EditDebtDialog } from "@/components/app/debt-dialog";
import { PaymentDialog } from "@/components/app/payment-dialog";
import { ConfirmAction } from "@/components/app/confirm-action";
import { SendReminderButton } from "@/components/app/telegram-controls";
import { cancelDebtAction } from "@/app/actions/debts";
import { voidPaymentAction } from "@/app/actions/payments";

export const metadata: Metadata = { title: "Qarz" };

export default async function DebtPage({ params }: PageProps<"/dashboard/debts/[id]">) {
  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) notFound();
  const ctx = await requireContext();
  const tz = ctx.company.timezone;
  const supabase = await createClient();

  const { data: debtRow } = await supabase.from("debt_balances").select("*").eq("id", id).maybeSingle();
  const debt = debtRow as DebtBalance | null;
  if (!debt) notFound();

  const [paymentsRes, activityRes, telegramRes, logsRes] = await Promise.all([
    supabase
      .from("payments")
      .select("id, amount, payment_method, note, paid_at, voided_at, void_reason, created_at")
      .eq("debt_id", id)
      .order("paid_at", { ascending: false }),
    supabase
      .from("activity_logs")
      .select("id, action, metadata, created_at")
      .or(`entity_id.eq.${id},metadata->>debt_id.eq.${id}`)
      .order("created_at", { ascending: false })
      .limit(30),
    supabase.from("telegram_connections").select("status").eq("customer_id", debt.customer_id).maybeSingle(),
    supabase
      .from("notification_logs")
      .select("id, reminder_type, status, error, created_at, sent_at, attempts")
      .eq("debt_id", id)
      .order("created_at", { ascending: false })
      .limit(10),
  ]);
  const payments = (paymentsRes.data ?? []) as Payment[];
  const activity = (activityRes.data ?? []) as ActivityLog[];
  const telegram = telegramRes.data as Pick<TelegramConnection, "status"> | null;
  const logs = (logsRes.data ?? []) as NotificationLog[];

  const remaining = num(debt.remaining_amount);
  const cancelled = debt.status === "cancelled";
  const activePayments = payments.filter((p) => !p.voided_at).length;
  const reminderType = debt.status === "overdue" ? "overdue" : "upcoming";
  const canRemind =
    ctx.writable &&
    can(ctx.role, "telegram.manage") &&
    hasFeature(ctx.subscription.plan, ctx.subscription.status, "telegram") &&
    telegram?.status === "active" &&
    remaining > 0;
  const preview = renderReminder({
    customerName: debt.customer_name,
    businessName: ctx.company.name,
    businessPhone: ctx.company.phone,
    remainingAmount: remaining,
    dueDate: debt.due_date,
    type: reminderType,
  });

  return (
    <>
      <Link
        href={`/dashboard/customers/${debt.customer_id}`}
        className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" /> {debt.customer_name}
      </Link>

      <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">{debt.title}</h1>
            <DebtStatusBadge status={debt.status} />
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {formatDate(debt.issued_on)} da berilgan · Muddat: {formatDate(debt.due_date)}
            {debt.days_overdue > 0 && <span className="text-danger"> · {debt.days_overdue} kun kechikdi</span>}
          </p>
          {debt.description && <p className="mt-2 max-w-2xl text-sm">{debt.description}</p>}
          {cancelled && <p className="mt-2 text-sm text-danger">Bekor qilingan: {debt.cancel_reason}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          {ctx.writable && can(ctx.role, "payments.create") && remaining > 0 && (
            <PaymentDialog
              debtId={debt.id}
              debts={[{ id: debt.id, title: debt.title, customer_name: debt.customer_name, remaining_amount: remaining }]}
            >
              <Button size="lg" variant="accent">
                <HandCoins /> Toʻlov qabul qilish
              </Button>
            </PaymentDialog>
          )}
          {canRemind && <SendReminderButton debtId={debt.id} type={reminderType} preview={preview} />}
        </div>
      </div>

      <Card>
        <CardContent className="grid gap-6 sm:grid-cols-3">
          <div>
            <p className="text-sm text-muted-foreground">Asl summa</p>
            <p className="mt-1 text-xl font-semibold">
              <Money value={num(debt.original_amount)} />
            </p>
          </div>
          <div>
            <p className="text-sm text-muted-foreground">Toʻlangan</p>
            <p className="mt-1 text-xl font-semibold">
              <Money value={num(debt.paid_amount)} tone="success" />
            </p>
          </div>
          <div>
            <p className="text-sm text-muted-foreground">Qolgan qarz</p>
            <p className="mt-1 text-xl font-semibold">
              <Money value={remaining} tone={debt.status === "overdue" ? "danger" : undefined} />
            </p>
          </div>
          <div className="sm:col-span-3">
            <PaidProgress paid={num(debt.paid_amount)} total={num(debt.original_amount)} />
          </div>
        </CardContent>
      </Card>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle>Toʻlovlar</CardTitle>
          </CardHeader>
          <CardContent className="px-0 pb-0">
            {payments.length === 0 ? (
              <EmptyState title="Hali toʻlov yoʻq" />
            ) : (
              <Table>
                <THead>
                  <tr>
                    <TH>Sana</TH>
                    <TH className="hidden sm:table-cell">Usul</TH>
                    <TH className="hidden md:table-cell">Izoh</TH>
                    <TH className="text-right">Summa</TH>
                    <TH className="w-10">
                      <span className="sr-only">Amallar</span>
                    </TH>
                  </tr>
                </THead>
                <TBody>
                  {payments.map((p) => (
                    <TR key={p.id} className={p.voided_at ? "opacity-60" : undefined}>
                      <TD className="tabular whitespace-nowrap">
                        {formatDateTime(p.paid_at, tz)}
                        {p.voided_at && <p className="text-xs text-danger">Bekor qilingan: {p.void_reason}</p>}
                      </TD>
                      <TD className="hidden sm:table-cell text-muted-foreground">{PAYMENT_METHOD_LABELS[p.payment_method]}</TD>
                      <TD className="hidden md:table-cell text-muted-foreground">{p.note ?? "—"}</TD>
                      <TD className={`text-right font-medium ${p.voided_at ? "line-through" : ""}`}>
                        <Money value={num(p.amount)} tone={p.voided_at ? "muted" : "success"} />
                      </TD>
                      <TD>
                        {!p.voided_at && ctx.writable && can(ctx.role, "payments.void") && (
                          <ConfirmAction
                            trigger={
                              <Button variant="ghost" size="icon" aria-label="Toʻlovni bekor qilish" title="Toʻlovni bekor qilish">
                                <Undo2 />
                              </Button>
                            }
                            title="Toʻlovni bekor qilish"
                            description="Toʻlov oʻchirilmaydi — bekor qilingan deb belgilanadi va qarz qoldigʻi qayta hisoblanadi. Sabab audit jurnaliga yoziladi."
                            confirmLabel="Bekor qilish"
                            requireReason
                            action={voidPaymentAction.bind(null, p.id)}
                          />
                        )}
                      </TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <div className="space-y-6">
          {logs.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Yuborilgan eslatmalar</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="space-y-2 text-sm">
                  {logs.map((l) => (
                    <li key={l.id} className="flex items-start justify-between gap-2">
                      <div>
                        <p>{REMINDER_TYPE_LABELS[l.reminder_type]}</p>
                        <p className="text-xs text-muted-foreground">{formatDateTime(l.sent_at ?? l.created_at, tz)}</p>
                        {l.error && <p className="text-xs text-danger">{l.error}</p>}
                      </div>
                      <Badge tone={l.status === "sent" ? "success" : l.status === "failed" ? "danger" : "warning"}>
                        {l.status === "sent" ? "Yuborildi" : l.status === "failed" ? "Xato" : "Navbatda"}
                      </Badge>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle>Tarix</CardTitle>
            </CardHeader>
            <CardContent>
              <ol className="relative space-y-4 border-l border-border pl-4">
                {activity.map((a) => (
                  <li key={a.id} className="text-sm">
                    <span className="absolute -left-[5px] mt-1.5 size-2.5 rounded-full border-2 border-surface bg-navy-600" aria-hidden />
                    <p>{describeActivity(a)}</p>
                    <p className="text-xs text-muted-foreground">{formatDateTime(a.created_at, tz)}</p>
                  </li>
                ))}
              </ol>
            </CardContent>
          </Card>

          {ctx.writable && !cancelled && (can(ctx.role, "debts.edit") || can(ctx.role, "debts.cancel")) && (
            <Card>
              <CardHeader>
                <CardTitle>Boshqarish</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-wrap gap-2">
                {can(ctx.role, "debts.edit") && (
                  <EditDebtDialog debt={debt}>
                    <Button variant="outline" size="sm">
                      <Pencil /> Tahrirlash
                    </Button>
                  </EditDebtDialog>
                )}
                {can(ctx.role, "debts.cancel") && activePayments === 0 && (
                  <ConfirmAction
                    trigger={
                      <Button variant="ghost" size="sm" className="text-danger">
                        <Ban /> Qarzni bekor qilish
                      </Button>
                    }
                    title="Qarzni bekor qilish"
                    description="Xato kiritilgan qarzni bekor qilish. Yozuv saqlanadi, lekin qarzdorlik hisobiga kirmaydi."
                    confirmLabel="Bekor qilish"
                    requireReason
                    action={cancelDebtAction.bind(null, debt.id)}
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
