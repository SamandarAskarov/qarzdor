import type { Metadata } from "next";
import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { ForgotPasswordForm } from "@/components/auth/password-forms";

export const metadata: Metadata = { title: "Parolni tiklash" };

export default function ForgotPasswordPage() {
  return (
    <Card>
      <CardContent className="p-6 sm:p-8">
        <h1 className="text-2xl font-semibold tracking-tight">Parolni tiklash</h1>
        <p className="mt-1 text-sm text-muted-foreground">Emailingizni kiriting — parolni tiklash havolasini yuboramiz.</p>
        <div className="mt-6">
          <ForgotPasswordForm />
        </div>
        <p className="mt-6 text-center text-sm">
          <Link href="/login" className="text-muted-foreground hover:text-foreground">
            Kirish sahifasiga qaytish
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}
