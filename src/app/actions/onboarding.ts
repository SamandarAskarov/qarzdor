"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getUser } from "@/lib/auth";
import { dbErrorMessage, type ActionResult } from "@/lib/errors";
import { companySchema, fieldErrors } from "@/lib/validation";

export async function createCompanyAction(input: unknown): Promise<ActionResult> {
  const user = await getUser();
  if (!user) return { ok: false, error: "Iltimos, tizimga qayta kiring." };

  const parsed = companySchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Maʼlumotlarni tekshiring", fieldErrors: fieldErrors(parsed.error) };
  const d = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase.rpc("create_company", {
    p_name: d.businessName,
    p_owner_name: d.ownerName,
    p_phone: d.phone,
    p_business_type: d.businessType,
    p_language: d.language,
    p_timezone: d.timezone,
  });
  if (error) {
    console.error("[onboarding] create_company", error.message);
    return { ok: false, error: dbErrorMessage(error) };
  }
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function acceptInvitationAction(token: string): Promise<ActionResult> {
  const user = await getUser();
  if (!user) return { ok: false, error: "Iltimos, avval tizimga kiring." };
  if (!/^[a-f0-9]{64}$/.test(token)) return { ok: false, error: "Taklifnoma yaroqsiz." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("accept_invitation", { p_token: token });
  if (error) return { ok: false, error: dbErrorMessage(error) };
  revalidatePath("/", "layout");
  return { ok: true };
}
