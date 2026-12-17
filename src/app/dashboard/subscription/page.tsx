import type { Metadata } from "next";
import { Check } from "lucide-react";
import { requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { SUBSCRIPTION_STATUS_LABELS } from "@/lib/domain";
import { formatDate, formatDateTime, formatMoney } from "@/lib/format";
import { PLAN_ORDER, PLANS } from "@/lib/plans";
import { onlinePaymentsAvailable } from "@/lib/billing";
import { cn } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge, EmptyState, PageHeader, Table, TBody, TD, TH, THead, TR } from "@/components/ui/misc";
import { RequestPlanButton } from "@/components/app/team-controls";

export const metadata: Metadata = { title: "Obuna" };

const EVENT_LABELS: Record<string, string> = {
  trial_started: "Sinov muddati boshlandi",
  plan_change_requested: "Tarif oʻzgartirish soʻrovi",
  activated: "Obuna faollashtirildi",
  renewed: "Obuna uzaytirildi",
  plan_changed: "Tarif oʻzgartirildi",
  canceled: "Obuna bekor qilindi",
  expired: "Obuna muddati tugadi",
  payment_received: "Toʻlov qabul qilindi",
  payment_failed: "Toʻlov amalga oshmadi",
};

export default async function SubscriptionPage() {
  const ctx = await requirePermission("billing.manage");
  const supabase = await createClient();
  const sub = ctx.subscription;
  const [{ count: customers }, { count: members }, { data: events }] = await Promise.all([
    supabase.from("customers").select("id", { count: "exact", head: true }).is("archived_at", null),
    supabase.from("company_members").select("id", { count: "exact", head: true }),
    supabase
      .from("subscription_events")
      .select("id, event_type, plan, amount, provider, note, created_at")
      .order("created_at", { ascending: false })
      .limit(50),
  ]);
  const plan = PLANS[sub.plan];
  const statusTone = sub.status === "active" ? "success" : sub.status === "trialing" ? "info" : "danger";
  const pendingRequest = (events ?? []).find((e) => e.event_type === "plan_change_requested");

  return (
    <>
      <PageHeader title="Obuna" description="Tarif rejasi, foydalanish va toʻlovlar tarixi" />

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Joriy tarif</CardTitle>
            <Badge tone={statusTone}>{SUBSCRIPTION_STATUS_LABELS[sub.status]}</Badge>
          </CardHeader>
          <CardContent className="grid gap-6 sm:grid-cols-3">
            <div>
              <p className="text-sm text-muted-foreground">Tarif</p>
              <p className="mt-1 text-xl font-semibold">{plan.name}</p>
              <p className="text-sm text-muted-foreground">{formatMoney(plan.priceMonthly)} / oy</p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">{sub.status === "trialing" ? "Sinov tugaydi" : "Amal qiladi"}</p>
              <p className="mt-1 text-xl font-semibold">{formatDate(sub.current_period_end, ctx.company.timezone)}</p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Foydalanish</p>
              <p className="mt-1 text-sm">
                Mijozlar: <b>{customers ?? 0}</b>
                {plan.limits.maxCustomers ? ` / ${plan.limits.maxCustomers}` : " (cheksiz)"}
              </p>
              <p className="text-sm">
                Jamoa: <b>{members ?? 0}</b> / {plan.limits.maxMembers}
              </p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Toʻlov</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm text-muted-foreground">
            {onlinePaymentsAvailable() ? (
              <p>Click yoki Payme orqali toʻlang.</p>
            ) : (
              <>
                <p>Click va Payme orqali online toʻlov tez orada qoʻshiladi.</p>
                <p>
                  Hozircha tarifni tanlang — soʻrovingiz qayd etiladi va toʻlov (bank oʻtkazmasi yoki naqd) tasdiqlangach, obuna administrator
                  tomonidan faollashtiriladi.
                </p>
              </>
            )}
            {pendingRequest && (
              <p className="rounded-md bg-info-soft px-3 py-2 text-info">
                Soʻrov: {String(pendingRequest.plan).toUpperCase()} · {formatDate(pendingRequest.created_at, ctx.company.timezone)}
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      <h2 className="mb-4 mt-10 text-lg font-semibold">Tariflar</h2>
      <div className="grid gap-4 md:grid-cols-3">
        {PLAN_ORDER.map((code) => {
          const p = PLANS[code];
          const current = code === sub.plan && (sub.status === "active" || sub.status === "trialing");
          return (
            <Card key={code} className={cn("flex flex-col", current && "border-accent ring-1 ring-accent")}>
              <CardContent className="flex flex-1 flex-col">
                <div className="flex items-center justify-between">
                  <p className="font-semibold tracking-wide">{p.name}</p>
                  {current && <Badge tone="success">Joriy</Badge>}
                </div>
                <p className="mt-1 text-sm text-muted-foreground">{p.tagline}</p>
                <p className="mt-4 text-2xl font-semibold">
                  {formatMoney(p.priceMonthly)}
                  <span className="text-sm font-normal text-muted-foreground"> / oy</span>
                </p>
                <ul className="mt-4 flex-1 space-y-2 text-sm">
                  {p.features.map((f) => (
                    <li key={f} className="flex gap-2">
                      <Check className="mt-0.5 size-4 shrink-0 text-accent" /> {f}
                    </li>
                  ))}
                </ul>
                <div className="mt-6">
                  {current && sub.status === "active" ? (
                    <RequestPlanButton plan={code} label="Uzaytirishni soʻrash" />
                  ) : (
                    <RequestPlanButton plan={code} label={current ? "Shu tarifni faollashtirish" : "Ushbu tarifni tanlash"} variant={code === "business" ? "accent" : "outline"} />
                  )}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <Card className="mt-10">
        <CardHeader>
          <CardTitle>Obuna tarixi</CardTitle>
        </CardHeader>
        <CardContent className="px-0 pb-0">
          {(events ?? []).length === 0 ? (
            <EmptyState title="Tarix boʻsh" />
          ) : (
            <Table>
              <THead>
                <tr>
                  <TH>Sana</TH>
                  <TH>Hodisa</TH>
                  <TH>Tarif</TH>
                  <TH className="text-right">Summa</TH>
                </tr>
              </THead>
              <TBody>
                {(events ?? []).map((e) => (
                  <TR key={e.id}>
                    <TD className="tabular whitespace-nowrap">{formatDateTime(e.created_at, ctx.company.timezone)}</TD>
                    <TD>
                      {EVENT_LABELS[e.event_type] ?? e.event_type}
                      {e.note && <p className="text-xs text-muted-foreground">{e.note}</p>}
                    </TD>
                    <TD>{e.plan ? String(e.plan).toUpperCase() : "—"}</TD>
                    <TD className="text-right">{e.amount ? formatMoney(Number(e.amount)) : "—"}</TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </>
  );
}
