"use server";

import { revalidatePath } from "next/cache";
import { authorize } from "@/lib/auth";
import { safeAction, uuidSchema } from "@/lib/action";
import { createClient } from "@/lib/supabase/server";
import { dbErrorMessage, type ActionResult } from "@/lib/errors";
import { fieldErrors, paymentSchema, reasonSchema } from "@/lib/validation";

/**
 * Records a payment through the transactional `record_payment` RPC, which locks
 * the debt row, rejects overpayment and deduplicates by idempotency key.
 */
export async function recordPaymentAction(input: unknown): Promise<ActionResult<{ id: string }>> {
  return safeAction(async () => {
    await authorize("payments.create", { write: true });
    const parsed = paymentSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "Maʼlumotlarni tekshiring", fieldErrors: fieldErrors(parsed.error) };
    const p = parsed.data;

    const supabase = await createClient();
    const { data, error } = await supabase.rpc("record_payment", {
      p_debt_id: p.debtId,
      p_amount: p.amount,
      p_method: p.method,
      p_note: p.note ?? null,
      p_paid_at: p.paidAt ?? null,
      p_idempotency_key: p.idempotencyKey,
    });
    if (error) {
      const msg = dbErrorMessage(error);
      return { ok: false, error: msg, fieldErrors: error.message.includes("OVERPAYMENT") ? { amount: msg } : undefined };
    }

    revalidatePath("/dashboard", "layout");
    return { ok: true, data: { id: (data as { id: string }).id }, message: "Toʻlov qabul qilindi" };
  });
}

export async function voidPaymentAction(id: string, input: unknown): Promise<ActionResult> {
  return safeAction(async () => {
    await authorize("payments.void", { write: true });
    if (!uuidSchema.safeParse(id).success) return { ok: false, error: "Toʻlov topilmadi." };
    const parsed = reasonSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "Sababini yozing", fieldErrors: fieldErrors(parsed.error) };

    const supabase = await createClient();
    const { error } = await supabase.rpc("void_payment", { p_payment_id: id, p_reason: parsed.data.reason });
    if (error) return { ok: false, error: dbErrorMessage(error) };
    revalidatePath("/dashboard", "layout");
    return { ok: true, message: "Toʻlov bekor qilindi" };
  });
}
