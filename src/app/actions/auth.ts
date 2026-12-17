"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { appUrl, isSupabaseConfigured } from "@/lib/env";
import { authErrorMessage, type ActionResult } from "@/lib/errors";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import {
  fieldErrors,
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
} from "@/lib/validation";

const NOT_CONFIGURED: ActionResult = {
  ok: false,
  error: "Server hali sozlanmagan (Supabase kalitlari yoʻq). README dagi sozlash boʻlimiga qarang.",
};

async function limited(bucket: string, limit: number, windowMs: number): Promise<ActionResult | null> {
  const ip = clientIp(await headers());
  const r = rateLimit(`${bucket}:${ip}`, limit, windowMs);
  if (!r.allowed) {
    return { ok: false, error: `Juda koʻp urinish. ${r.retryAfterSeconds} soniyadan soʻng qayta urinib koʻring.` };
  }
  return null;
}

/** Only allow same-site relative redirects. */
function safeNext(next: unknown): string {
  return typeof next === "string" && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\")
    ? next
    : "/dashboard";
}

export async function loginAction(input: unknown, next?: string): Promise<ActionResult<{ redirectTo: string }>> {
  if (!isSupabaseConfigured()) return NOT_CONFIGURED;
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Maʼlumotlarni tekshiring", fieldErrors: fieldErrors(parsed.error) };

  const blocked =
    (await limited("login", 10, 60_000)) ?? (await limited(`login:${parsed.data.email}`, 5, 60_000));
  if (blocked) return blocked;

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return { ok: false, error: authErrorMessage(error) };
  return { ok: true, data: { redirectTo: safeNext(next) } };
}

export async function registerAction(input: unknown, next?: string): Promise<ActionResult<{ redirectTo?: string }>> {
  const after = next && next.startsWith("/invite/") ? safeNext(next) : "/onboarding";
  if (!isSupabaseConfigured()) return NOT_CONFIGURED;
  const parsed = registerSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Maʼlumotlarni tekshiring", fieldErrors: fieldErrors(parsed.error) };

  const blocked = await limited("register", 5, 10 * 60_000);
  if (blocked) return blocked;

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: { full_name: parsed.data.fullName },
      emailRedirectTo: `${appUrl()}/auth/confirm?next=${encodeURIComponent(after)}`,
    },
  });
  if (error) return { ok: false, error: authErrorMessage(error) };

  if (data.session) return { ok: true, data: { redirectTo: after } };
  return {
    ok: true,
    message: "Roʻyxatdan oʻtdingiz! Emailingizga tasdiqlash havolasi yuborildi. Havolani bosib, davom eting.",
  };
}

export async function forgotPasswordAction(input: unknown): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return NOT_CONFIGURED;
  const parsed = forgotPasswordSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Emailni tekshiring", fieldErrors: fieldErrors(parsed.error) };

  const blocked = await limited("forgot", 3, 10 * 60_000);
  if (blocked) return blocked;

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${appUrl()}/auth/confirm?next=/reset-password`,
  });
  if (error) console.error("[auth] resetPasswordForEmail", error.message);
  // Same answer whether or not the e-mail exists (no account enumeration).
  return {
    ok: true,
    message: "Agar bu email roʻyxatdan oʻtgan boʻlsa, parolni tiklash havolasi yuborildi.",
  };
}

export async function resetPasswordAction(input: unknown): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return NOT_CONFIGURED;
  const parsed = resetPasswordSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Parolni tekshiring", fieldErrors: fieldErrors(parsed.error) };

  const supabase = await createClient();
  const { data: user } = await supabase.auth.getUser();
  if (!user.user) return { ok: false, error: "Havola muddati oʻtgan. Parolni tiklashni qaytadan boshlang." };

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return { ok: false, error: authErrorMessage(error) };
  return { ok: true, message: "Parol yangilandi." };
}

export async function logoutAction(): Promise<void> {
  if (isSupabaseConfigured()) {
    const supabase = await createClient();
    await supabase.auth.signOut();
  }
  redirect("/login");
}
