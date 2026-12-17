import type { Metadata } from "next";
import Link from "next/link";
import { DownloadLink } from "@/components/ui/download-link";
import { requireContext } from "@/lib/auth";
import { can, ROLE_LABELS, type BusinessType } from "@/lib/domain";
import { hasFeature } from "@/lib/plans";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/misc";
import { CompanyForm } from "@/components/onboarding/company-form";
import { ProfileForm, ReminderSettingsForm } from "@/components/app/settings-forms";

export const metadata: Metadata = { title: "Sozlamalar" };

export default async function SettingsPage() {
  const ctx = await requireContext();
  const owner = can(ctx.role, "settings.manage");
  const c = ctx.company;
  const telegram = hasFeature(ctx.subscription.plan, ctx.subscription.status, "telegram");

  return (
    <>
      <PageHeader title="Sozlamalar" />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader className="flex-col items-start gap-1">
              <CardTitle>Biznes maʼlumotlari</CardTitle>
              <CardDescription>Eslatmalarda mijozlarga koʻrinadi</CardDescription>
            </CardHeader>
            <CardContent>
              {owner && ctx.writable ? (
                <CompanyForm
                  mode="edit"
                  defaults={{
                    businessName: c.name,
                    ownerName: c.owner_name,
                    phone: c.phone,
                    businessType: c.business_type as BusinessType,
                    language: c.language as "uz" | "ru",
                    timezone: c.timezone as "Asia/Tashkent" | "Asia/Samarkand",
                  }}
                />
              ) : (
                <dl className="grid gap-3 text-sm sm:grid-cols-2">
                  <div>
                    <dt className="text-muted-foreground">Nomi</dt>
                    <dd className="font-medium">{c.name}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Telefon</dt>
                    <dd className="font-medium">{c.phone}</dd>
                  </div>
                </dl>
              )}
            </CardContent>
          </Card>

          <Card id="reminders">
            <CardHeader className="flex-col items-start gap-1">
              <CardTitle>Telegram eslatmalar</CardTitle>
              <CardDescription>
                {telegram ? "Faqat botga ulanib, rozilik bergan mijozlarga yuboriladi" : "BUSINESS va PRO tariflarida mavjud"}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ReminderSettingsForm
                autoReminders={c.auto_reminders}
                daysBefore={c.reminder_days_before}
                disabled={!owner || !telegram || !ctx.writable}
              />
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader className="flex-col items-start gap-1">
              <CardTitle>Profil</CardTitle>
              <CardDescription>
                {ctx.email} · {ROLE_LABELS[ctx.role]}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <ProfileForm fullName={ctx.fullName} />
              <Button asChild variant="outline" size="sm">
                <Link href="/reset-password">Parolni oʻzgartirish</Link>
              </Button>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Maʼlumotlar</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm text-muted-foreground">
              <p>Barcha moliyaviy yozuvlar audit jurnalida saqlanadi. Toʻlovlar oʻchirilmaydi — faqat sabab koʻrsatilib bekor qilinadi.</p>
              {can(ctx.role, "data.export") && (
                <div className="flex flex-wrap gap-2 pt-2">
                  <Button asChild variant="outline" size="sm">
                    <DownloadLink href="/api/export/customers?format=csv">Mijozlar CSV</DownloadLink>
                  </Button>
                  <Button asChild variant="outline" size="sm">
                    <DownloadLink href="/api/export/debts?format=csv&status=all">Qarzlar CSV</DownloadLink>
                  </Button>
                  <Button asChild variant="outline" size="sm">
                    <DownloadLink href="/api/export/payments?format=csv&range=all">Toʻlovlar CSV</DownloadLink>
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
