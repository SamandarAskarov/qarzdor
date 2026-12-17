"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { authorize } from "@/lib/auth";
import { safeAction, uuidSchema } from "@/lib/action";
import { createClient } from "@/lib/supabase/server";
import { isAdminClientConfigured } from "@/lib/supabase/admin";
import { dbErrorMessage, type ActionResult } from "@/lib/errors";
import { isTelegramConfigured } from "@/lib/telegram/bot";
import { deepLink } from "@/lib/telegram/webhook";
import { deliverClaimedReminder, type ReminderClaim } from "@/lib/telegram/reminders";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { headers } from "next/headers";

export async function createTelegramLinkAction(customerId: string): Promise<ActionResult<{ link: string }>> {
  return safeAction(async () => {
    await authorize("telegram.manage", { write: true, feature: "telegram" });
    if (!uuidSchema.safeParse(customerId).success) return { ok: false, error: "Mijoz topilmadi." };
    if (!isTelegramConfigured()) {
      return { ok: false, error: "Telegram bot hali sozlanmagan. Administrator TELEGRAM_BOT_TOKEN va boshqa kalitlarni kiritishi kerak." };
    }
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("create_telegram_link", { p_customer_id: customerId });
    if (error) return { ok: false, error: dbErrorMessage(error) };
    revalidatePath(`/dashboard/customers/${customerId}`);
    return { ok: true, data: { link: deepLink(process.env.TELEGRAM_BOT_USERNAME!, data as string) } };
  });
}

const reminderSchema = z.object({ debtId: z.string().uuid(), type: z.enum(["upcoming", "overdue"]) });

export async function sendReminderAction(input: unknown): Promise<ActionResult> {
  return safeAction(async () => {
    const ctx = await authorize("telegram.manage", { write: true, feature: "telegram" });
    const parsed = reminderSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "Soʻrov notoʻgʻri." };
    if (!isTelegramConfigured() || !isAdminClientConfigured()) {
      return { ok: false, error: "Telegram bot hali sozlanmagan — xabar yuborilmadi." };
    }
    const rl = rateLimit(`reminder:${ctx.company.id}:${clientIp(await headers())}`, 30, 60_000);
    if (!rl.allowed) return { ok: false, error: "Juda koʻp soʻrov. Birozdan soʻng urinib koʻring." };

    const supabase = await createClient();
    // DB checks role, plan, consent (active link, not opted out) and per-day dedupe.
    const { data, error } = await supabase.rpc("claim_reminder", { p_debt_id: parsed.data.debtId, p_type: parsed.data.type });
    if (error) return { ok: false, error: dbErrorMessage(error) };

    const result = await deliverClaimedReminder(data as ReminderClaim);
    revalidatePath("/dashboard", "layout");
    if (!result.ok) return { ok: false, error: `Xabar yuborilmadi: ${result.error}` };
    return { ok: true, message: "Eslatma yuborildi" };
  });
}
