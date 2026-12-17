import type { Metadata } from "next";
import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { RegisterForm } from "@/components/auth/register-form";
import { firstParam } from "@/lib/utils";

export const metadata: Metadata = { title: "Roʻyxatdan oʻtish" };

export default async function RegisterPage({ searchParams }: PageProps<"/register">) {
  const next = firstParam((await searchParams).next);
  return (
    <Card>
      <CardContent className="p-6 sm:p-8">
        <h1 className="text-2xl font-semibold tracking-tight">Bepul boshlash</h1>
        <p className="mt-1 text-sm text-muted-foreground">14 kunlik sinov muddati. Karta talab qilinmaydi.</p>
        <div className="mt-6">
          <RegisterForm next={next} />
        </div>
        <p className="mt-6 text-center text-sm text-muted-foreground">
          Hisobingiz bormi?{" "}
          <Link href="/login" className="font-medium text-accent hover:underline">
            Kirish
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}
