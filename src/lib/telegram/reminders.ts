import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import type { ReminderType } from "@/lib/domain";
import { sendMessage } from "./bot";
import { renderReminder } from "./templates";

/** Shape returned by public.claim_reminder / claim_reminder_system. */
export interface ReminderClaim {
  log_id: string;
  chat_id: number;
  customer_name: string;
  business_name: string;
  business_phone: string;
  remaining_amount: number;
  due_date: string | null;
  type: ReminderType;
}

/**
 * Delivers a reminder whose slot was already reserved (deduplicated, consent and
 * plan checked) by the database, then records the real delivery outcome.
 */
export async function deliverClaimedReminder(claim: ReminderClaim): Promise<{ ok: boolean; error?: string }> {
  const message = renderReminder({
    customerName: claim.customer_name,
    businessName: claim.business_name,
    businessPhone: claim.business_phone,
    remainingAmount: Number(claim.remaining_amount),
    dueDate: claim.due_date,
    type: claim.type,
  });

  const result = await sendMessage(claim.chat_id, message);
  const admin = createAdminClient();
  const { error } = await admin.rpc("complete_reminder", {
    p_log_id: claim.log_id,
    p_status: result.ok ? "sent" : "failed",
    p_message: message,
    p_error: result.ok ? null : result.error,
    p_provider_message_id: result.ok ? result.messageId : null,
  });
  if (error) console.error("[telegram] complete_reminder failed", error.message);

  // 403 = the customer blocked the bot: treat as withdrawn consent.
  if (!result.ok && result.error.startsWith("403")) {
    await admin.rpc("telegram_opt_out", { p_chat_id: claim.chat_id });
  }
  return result.ok ? { ok: true } : { ok: false, error: result.error };
}
