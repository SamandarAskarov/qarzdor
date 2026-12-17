import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Logo } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { AcceptInviteButton } from "@/components/onboarding/accept-invite";
import { getAuthContext, getUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Jamoaga taklif" };

export default async function InvitePage({ params }: PageProps<"/invite/[token]">) {
  const { token } = await params;
  const user = await getUser();
  if (user && (await getAuthContext())) redirect("/dashboard");
  const next = encodeURIComponent(`/invite/${token}`);

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-background px-4">
      <Logo />
      <Card className="w-full max-w-md">
        <CardContent className="space-y-4 p-6 sm:p-8">
          <h1 className="text-xl font-semibold tracking-tight">Siz jamoaga taklif qilindingiz</h1>
          {user ? (
            <>
              <p className="text-sm text-muted-foreground">
                <span className="font-medium text-foreground">{user.email}</span> hisobi bilan qoʻshilasiz. Taklifnoma aynan shu
                email uchun yuborilgan boʻlishi kerak.
              </p>
              <AcceptInviteButton token={token} />
            </>
          ) : (
            <>
              <p className="text-sm text-muted-foreground">
                Davom etish uchun taklifnoma yuborilgan email bilan roʻyxatdan oʻting yoki tizimga kiring.
              </p>
              <div className="flex gap-2">
                <Button asChild className="flex-1">
                  <Link href={`/login?next=${next}`}>Kirish</Link>
                </Button>
                <Button asChild variant="outline" className="flex-1">
                  <Link href={`/register?next=${next}`}>Roʻyxatdan oʻtish</Link>
                </Button>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
