"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle2 } from "lucide-react";
import { registerAction } from "@/app/actions/auth";
import { Button } from "@/components/ui/button";
import { Field, FormError, Input } from "@/components/ui/form-controls";
import { registerSchema } from "@/lib/validation";

export function RegisterForm({ next }: { next?: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const form = useForm({
    resolver: zodResolver(registerSchema),
    defaultValues: { fullName: "", email: "", password: "", confirmPassword: "", acceptTerms: false as unknown as true },
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit((values) => {
    setError(null);
    startTransition(async () => {
      const res = await registerAction(values, next);
      if (!res.ok) {
        setError(res.error);
        if (res.fieldErrors) {
          for (const [k, v] of Object.entries(res.fieldErrors)) form.setError(k as "email", { message: v });
        }
        return;
      }
      if (res.data?.redirectTo) {
        router.replace(res.data.redirectTo);
        router.refresh();
      } else {
        setDone(res.message ?? "Emailingizni tekshiring.");
      }
    });
  });

  if (done) {
    return (
      <div className="rounded-lg border border-accent/30 bg-accent-soft p-4 text-sm text-emerald-800" role="status">
        <CheckCircle2 className="mb-2 size-5" aria-hidden />
        {done}
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <FormError message={error} />
      <Field label="Ismingiz" htmlFor="fullName" error={errors.fullName?.message} required>
        <Input id="fullName" autoComplete="name" aria-invalid={!!errors.fullName} {...form.register("fullName")} />
      </Field>
      <Field label="Email" htmlFor="email" error={errors.email?.message} required>
        <Input id="email" type="email" autoComplete="email" aria-invalid={!!errors.email} {...form.register("email")} />
      </Field>
      <Field label="Parol" htmlFor="password" error={errors.password?.message} hint="Kamida 8 ta belgi, harf va raqam" required>
        <Input id="password" type="password" autoComplete="new-password" aria-invalid={!!errors.password} {...form.register("password")} />
      </Field>
      <Field label="Parolni takrorlang" htmlFor="confirmPassword" error={errors.confirmPassword?.message} required>
        <Input
          id="confirmPassword"
          type="password"
          autoComplete="new-password"
          aria-invalid={!!errors.confirmPassword}
          {...form.register("confirmPassword")}
        />
      </Field>
      <div>
        <label className="flex items-start gap-2 text-sm text-muted-foreground">
          <input type="checkbox" className="mt-0.5 size-4 accent-emerald-600" {...form.register("acceptTerms")} />
          <span>
            <Link href="/terms" className="text-foreground underline" target="_blank">
              Foydalanish shartlari
            </Link>{" "}
            va{" "}
            <Link href="/privacy" className="text-foreground underline" target="_blank">
              maxfiylik siyosati
            </Link>
            ga roziman
          </span>
        </label>
        {errors.acceptTerms && <p className="mt-1 text-xs text-danger">{errors.acceptTerms.message}</p>}
      </div>
      <Button type="submit" className="w-full" loading={pending}>
        Roʻyxatdan oʻtish
      </Button>
    </form>
  );
}
