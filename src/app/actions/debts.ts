"use server";

import { revalidatePath } from "next/cache";
import { authorize } from "@/lib/auth";
import { safeAction, uuidSchema } from "@/lib/action";
import { createClient } from "@/lib/supabase/server";
import { dbErrorMessage, type ActionResult } from "@/lib/errors";
import { debtEditSchema, debtSchema, fieldErrors, reasonSchema } from "@/lib/validation";

export async function createDebtAction(input: unknown): Promise<ActionResult<{ id: string }>> {
  return safeAction(async () => {
    const ctx = await authorize("debts.create", { write: true });
    const parsed = debtSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "Maʼlumotlarni tekshiring", fieldErrors: fieldErrors(parsed.error) };
    const d = parsed.data;

    const supabase = await createClient();
    // RLS only exposes customers of the caller's company; this also rejects archived ones.
    const { data: customer } = await supabase
      .from("customers")
      .select("id, archived_at")
      .eq("id", d.customerId)
      .maybeSingle();
    if (!customer) return { ok: false, error: "Mijoz topilmadi.", fieldErrors: { customerId: "Mijozni tanlang" } };
    if (customer.archived_at) return { ok: false, error: "Arxivdagi mijozga qarz qoʻshib boʻlmaydi." };

    const { data, error } = await supabase
      .from("debts")
      .insert({
        company_id: ctx.company.id,
        customer_id: d.customerId,
        title: d.title,
        description: d.description ?? null,
        original_amount: d.amount,
        issued_on: d.issuedOn,
        due_date: d.dueDate ?? null,
        created_by: ctx.userId,
      })
      .select("id")
      .single();
    if (error) return { ok: false, error: dbErrorMessage(error) };

    revalidatePath("/dashboard", "layout");
    return { ok: true, data: { id: data.id as string }, message: "Qarz qoʻshildi" };
  });
}

export async function updateDebtAction(id: string, input: unknown): Promise<ActionResult> {
  return safeAction(async () => {
    await authorize("debts.edit", { write: true });
    if (!uuidSchema.safeParse(id).success) return { ok: false, error: "Qarz topilmadi." };
    const parsed = debtEditSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "Maʼlumotlarni tekshiring", fieldErrors: fieldErrors(parsed.error) };

    const supabase = await createClient();
    const { data: debt } = await supabase.from("debts").select("issued_on").eq("id", id).maybeSingle();
    if (!debt) return { ok: false, error: "Qarz topilmadi." };
    if (parsed.data.dueDate && parsed.data.dueDate < (debt.issued_on as string)) {
      return { ok: false, error: "Muddat berilgan sanadan oldin boʻlmasin", fieldErrors: { dueDate: "Notoʻgʻri sana" } };
    }

    // Only title/description/due_date are updatable (column-level grants in the DB).
    const { data, error } = await supabase
      .from("debts")
      .update({ title: parsed.data.title, description: parsed.data.description ?? null, due_date: parsed.data.dueDate ?? null })
      .eq("id", id)
      .select("id");
    if (error) return { ok: false, error: dbErrorMessage(error) };
    if (!data?.length) return { ok: false, error: "Qarz topilmadi." };

    revalidatePath("/dashboard", "layout");
    return { ok: true, message: "Oʻzgarishlar saqlandi" };
  });
}

export async function cancelDebtAction(id: string, input: unknown): Promise<ActionResult> {
  return safeAction(async () => {
    await authorize("debts.cancel", { write: true });
    if (!uuidSchema.safeParse(id).success) return { ok: false, error: "Qarz topilmadi." };
    const parsed = reasonSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "Sababini yozing", fieldErrors: fieldErrors(parsed.error) };

    const supabase = await createClient();
    const { error } = await supabase.rpc("cancel_debt", { p_debt_id: id, p_reason: parsed.data.reason });
    if (error) return { ok: false, error: dbErrorMessage(error) };
    revalidatePath("/dashboard", "layout");
    return { ok: true, message: "Qarz bekor qilindi" };
  });
}
