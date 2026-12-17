import type { Metadata } from "next";
import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { FormError } from "@/components/ui/form-controls";
import { LoginForm } from "@/components/auth/login-form";
import { firstParam } from "@/lib/utils";

export const metadata: Metadata = { title: "Kirish" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const sp = await searchParams;
  const next = firstParam(sp.next);
  const error = firstParam(sp.error);
  const setup = firstParam(sp.setup);
  return (
    <Card>
      <CardContent className="p-6 sm:p-8">
        <h1 className="text-2xl font-semibold tracking-tight">Tizimga kirish</h1>
        <p className="mt-1 text-sm text-muted-foreground">Biznesingiz hisobiga kiring</p>
        <div className="mt-6 space-y-4">
          {error === "link" && <FormError message="Havola yaroqsiz yoki muddati oʻtgan. Qayta urinib koʻring." />}
          {setup && <FormError message="Server hali sozlanmagan: Supabase kalitlarini .env.local fayliga kiriting." />}
          <LoginForm next={next} />
        </div>
        <p className="mt-6 text-center text-sm text-muted-foreground">
          Hisobingiz yoʻqmi?{" "}
          <Link href="/register" className="font-medium text-accent hover:underline">
            Roʻyxatdan oʻting
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}
