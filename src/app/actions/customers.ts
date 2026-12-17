"use server";

import { revalidatePath } from "next/cache";
import { authorize } from "@/lib/auth";
import { safeAction, uuidSchema } from "@/lib/action";
import { createClient } from "@/lib/supabase/server";
import { dbErrorMessage, type ActionResult } from "@/lib/errors";
import { customerSchema, fieldErrors } from "@/lib/validation";

function toRow(d: ReturnType<typeof customerSchema.parse>) {
  return {
    full_name: d.fullName,
    phone: d.phone ?? null,
    business_name: d.businessName ?? null,
    address: d.address ?? null,
    notes: d.notes ?? null,
  };
}

export async function createCustomerAction(input: unknown): Promise<ActionResult<{ id: string }>> {
  return safeAction(async () => {
    const ctx = await authorize("customers.create", { write: true });
    const parsed = customerSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "Maʼlumotlarni tekshiring", fieldErrors: fieldErrors(parsed.error) };

    const supabase = await createClient();
    const { data, error } = await supabase
      .from("customers")
      .insert({ ...toRow(parsed.data), company_id: ctx.company.id, created_by: ctx.userId })
      .select("id")
      .single();
    if (error) return { ok: false, error: dbErrorMessage(error) };

    revalidatePath("/dashboard", "layout");
    return { ok: true, data: { id: data.id as string }, message: "Mijoz qoʻshildi" };
  });
}

export async function updateCustomerAction(id: string, input: unknown): Promise<ActionResult> {
  return safeAction(async () => {
    await authorize("customers.edit", { write: true });
    if (!uuidSchema.safeParse(id).success) return { ok: false, error: "Mijoz topilmadi." };
    const parsed = customerSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "Maʼlumotlarni tekshiring", fieldErrors: fieldErrors(parsed.error) };

    const supabase = await createClient();
    const { data, error } = await supabase.from("customers").update(toRow(parsed.data)).eq("id", id).select("id");
    if (error) return { ok: false, error: dbErrorMessage(error) };
    if (!data?.length) return { ok: false, error: "Mijoz topilmadi." };

    revalidatePath("/dashboard", "layout");
    return { ok: true, message: "Oʻzgarishlar saqlandi" };
  });
}

export async function setCustomerArchivedAction(id: string, archived: boolean): Promise<ActionResult> {
  return safeAction(async () => {
    await authorize("customers.archive", { write: true });
    if (!uuidSchema.safeParse(id).success) return { ok: false, error: "Mijoz topilmadi." };
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("customers")
      .update({ archived_at: archived ? new Date().toISOString() : null })
      .eq("id", id)
      .select("id");
    if (error) return { ok: false, error: dbErrorMessage(error) };
    if (!data?.length) return { ok: false, error: "Mijoz topilmadi." };
    revalidatePath("/dashboard", "layout");
    return { ok: true, message: archived ? "Mijoz arxivlandi" : "Mijoz qayta tiklandi" };
  });
}

/** Hard delete — only succeeds for customers without any debts (DB FK restrict). */
export async function deleteCustomerAction(id: string): Promise<ActionResult> {
  return safeAction(async () => {
    await authorize("customers.archive", { write: true });
    if (!uuidSchema.safeParse(id).success) return { ok: false, error: "Mijoz topilmadi." };
    const supabase = await createClient();
    const { count } = await supabase.from("debts").select("id", { count: "exact", head: true }).eq("customer_id", id);
    if ((count ?? 0) > 0) {
      return { ok: false, error: "Moliyaviy yozuvlari bor mijozni oʻchirib boʻlmaydi. Uni arxivlang." };
    }
    const { data, error } = await supabase.from("customers").delete().eq("id", id).select("id");
    if (error) return { ok: false, error: dbErrorMessage(error) };
    if (!data?.length) return { ok: false, error: "Mijoz topilmadi." };
    revalidatePath("/dashboard", "layout");
    return { ok: true, message: "Mijoz oʻchirildi" };
  });
}
