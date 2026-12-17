import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { can, type MemberRole, type Permission, type PlanCode, type SubscriptionStatus } from "@/lib/domain";
import { effectiveStatus, hasFeature, isWritableStatus, type Feature } from "@/lib/plans";

export interface Company {
  id: string;
  name: string;
  owner_name: string;
  phone: string;
  business_type: string;
  language: string;
  timezone: string;
  reminder_days_before: number;
  auto_reminders: boolean;
}

export interface Subscription {
  plan: PlanCode;
  status: SubscriptionStatus; // effective status
  current_period_start: string;
  current_period_end: string;
  provider: string;
}

export interface AuthContext {
  userId: string;
  email: string;
  fullName: string;
  role: MemberRole;
  company: Company;
  subscription: Subscription;
  writable: boolean;
}

/** The signed-in user (JWT verified by Supabase Auth), or null. */
export const getUser = cache(async () => {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;
  return data.user;
});

/**
 * Resolves the caller's workspace from their authenticated session and DB
 * membership. company_id is NEVER taken from the browser.
 */
export const getAuthContext = cache(async (): Promise<AuthContext | null> => {
  const user = await getUser();
  if (!user) return null;
  const supabase = await createClient();

  const { data: member } = await supabase
    .from("company_members")
    .select("role, company_id, companies(id, name, owner_name, phone, business_type, language, timezone, reminder_days_before, auto_reminders)")
    .eq("user_id", user.id)
    .maybeSingle();
  if (!member || !member.companies) return null;

  const company = (Array.isArray(member.companies) ? member.companies[0] : member.companies) as Company;
  const [{ data: sub }, { data: profile }] = await Promise.all([
    supabase
      .from("subscriptions")
      .select("plan, status, current_period_start, current_period_end, provider")
      .eq("company_id", company.id)
      .maybeSingle(),
    supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle(),
  ]);

  const subscription: Subscription = sub
    ? { ...(sub as Subscription), status: effectiveStatus(sub.status as SubscriptionStatus, sub.current_period_end) }
    : { plan: "start", status: "expired", current_period_start: "", current_period_end: new Date(0).toISOString(), provider: "manual" };

  return {
    userId: user.id,
    email: user.email ?? "",
    fullName: (profile?.full_name as string | undefined) || user.email || "",
    role: member.role as MemberRole,
    company,
    subscription,
    writable: isWritableStatus(subscription.status),
  };
});

/** For pages: redirects to /login or /onboarding when there is no workspace. */
export async function requireContext(): Promise<AuthContext> {
  const ctx = await getAuthContext();
  if (ctx) return ctx;
  const user = await getUser();
  redirect(user ? "/onboarding" : "/login");
}

/** For pages: requires a permission or shows the 403 screen. */
export async function requirePermission(permission: Permission): Promise<AuthContext> {
  const ctx = await requireContext();
  if (!can(ctx.role, permission)) redirect("/dashboard?denied=1");
  return ctx;
}

export class ForbiddenError extends Error {
  constructor(message = "Bu amal uchun ruxsatingiz yoʻq.") {
    super(message);
  }
}

/** For server actions / route handlers: throws instead of redirecting. */
export async function authorize(permission?: Permission, opts: { write?: boolean; feature?: Feature } = {}) {
  const ctx = await getAuthContext();
  if (!ctx) throw new ForbiddenError("Iltimos, tizimga qayta kiring.");
  if (permission && !can(ctx.role, permission)) throw new ForbiddenError();
  if (opts.write && !ctx.writable) {
    throw new ForbiddenError("Obuna muddati tugagan. Maʼlumotlar faqat koʻrish rejimida.");
  }
  if (opts.feature && !hasFeature(ctx.subscription.plan, ctx.subscription.status, opts.feature)) {
    throw new ForbiddenError("Bu imkoniyat joriy tarif rejangizda mavjud emas.");
  }
  return ctx;
}
