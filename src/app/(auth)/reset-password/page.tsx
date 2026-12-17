import type { Metadata } from "next";
import { Card, CardContent } from "@/components/ui/card";
import { ResetPasswordForm } from "@/components/auth/password-forms";

export const metadata: Metadata = { title: "Yangi parol" };

export default function ResetPasswordPage() {
  return (
    <Card>
      <CardContent className="p-6 sm:p-8">
        <h1 className="text-2xl font-semibold tracking-tight">Yangi parol oʻrnatish</h1>
        <p className="mt-1 text-sm text-muted-foreground">Hisobingiz uchun yangi parol kiriting.</p>
        <div className="mt-6">
          <ResetPasswordForm />
        </div>
      </CardContent>
    </Card>
  );
}
