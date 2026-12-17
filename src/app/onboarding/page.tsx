import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Logo } from "@/components/brand";
import { Card, CardContent } from "@/components/ui/card";
import { CompanyForm } from "@/components/onboarding/company-form";
import { getAuthContext, getUser } from "@/lib/auth";
import { logoutAction } from "@/app/actions/auth";

export const metadata: Metadata = { title: "Biznesni sozlash" };

export default async function OnboardingPage() {
  const user = await getUser();
  if (!user) redirect("/login?next=/onboarding");
  if (await getAuthContext()) redirect("/dashboard");

  const fullName = (user.user_metadata?.full_name as string | undefined) ?? "";

  return (
    <div className="min-h-dvh bg-background">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
        <Logo href="/onboarding" />
        <form action={logoutAction}>
          <button className="text-sm text-muted-foreground hover:text-foreground">Chiqish</button>
        </form>
      </header>
      <main className="mx-auto max-w-xl px-4 pb-16 pt-4">
        <p className="text-sm font-medium text-accent">1-qadam · Biznes maʼlumotlari</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">Biznesingizni sozlaymiz</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Bu maʼlumotlar hisobotlarda va mijozlarga yuboriladigan eslatmalarda koʻrinadi. Keyin sozlamalardan oʻzgartirish mumkin.
        </p>
        <Card className="mt-6">
          <CardContent className="p-6">
            <CompanyForm mode="create" defaults={{ ownerName: fullName }} />
          </CardContent>
        </Card>
        <p className="mt-4 text-center text-xs text-muted-foreground">
          Jamoaga taklif qilinganmisiz? Taklifnomadagi havolani oching.
        </p>
      </main>
    </div>
  );
}
