"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { authorize, getUser } from "@/lib/auth";
import { safeAction } from "@/lib/action";
import { createClient } from "@/lib/supabase/server";
import { dbErrorMessage, type ActionResult } from "@/lib/errors";
import { companySchema, fieldErrors, reminderSettingsSchema } from "@/lib/validation";

export async function updateCompanyAction(input: unknown): Promise<ActionResult> {
  return safeAction(async () => {
    const ctx = await authorize("settings.manage", { write: true });
    const parsed = companySchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "Maʼlumotlarni tekshiring", fieldErrors: fieldErrors(parsed.error) };
    const d = parsed.data;
    const supabase = await createClient();
    const { error } = await supabase
      .from("companies")
      .update({
        name: d.businessName,
        owner_name: d.ownerName,
        phone: d.phone,
        business_type: d.businessType,
        language: d.language,
        timezone: d.timezone,
      })
      .eq("id", ctx.company.id);
    if (error) return { ok: false, error: dbErrorMessage(error) };
    revalidatePath("/dashboard", "layout");
    return { ok: true, message: "Sozlamalar saqlandi" };
  });
}

export async function updateReminderSettingsAction(input: unknown): Promise<ActionResult> {
  return safeAction(async () => {
    const ctx = await authorize("settings.manage", { write: true });
    const parsed = reminderSettingsSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "Maʼlumotlarni tekshiring" };
    const supabase = await createClient();
    const { error } = await supabase
      .from("companies")
      .update({ auto_reminders: parsed.data.autoReminders, reminder_days_before: parsed.data.reminderDaysBefore })
      .eq("id", ctx.company.id);
    if (error) return { ok: false, error: dbErrorMessage(error) };
    revalidatePath("/dashboard", "layout");
    return { ok: true, message: "Eslatma sozlamalari saqlandi" };
  });
}

const profileSchema = z.object({ fullName: z.string().trim().min(2, "Ismingizni kiriting").max(120) });

export async function updateProfileAction(input: unknown): Promise<ActionResult> {
  return safeAction(async () => {
    const user = await getUser();
    if (!user) return { ok: false, error: "Iltimos, tizimga qayta kiring." };
    const parsed = profileSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "Ismingizni kiriting", fieldErrors: fieldErrors(parsed.error) };
    const supabase = await createClient();
    const { error } = await supabase.from("profiles").update({ full_name: parsed.data.fullName }).eq("id", user.id);
    if (error) return { ok: false, error: dbErrorMessage(error) };
    revalidatePath("/dashboard", "layout");
    return { ok: true, message: "Profil yangilandi" };
  });
}
