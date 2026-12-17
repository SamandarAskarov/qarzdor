import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { CustomerOption } from "@/components/app/debt-dialog";
import type { OpenDebtOption } from "@/components/app/payment-dialog";
import { num } from "@/lib/types";

/** Active customers for pickers (RLS scopes to the caller's company). */
export async function customerOptions(limit = 1000): Promise<CustomerOption[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("customers")
    .select("id, full_name, phone")
    .is("archived_at", null)
    .order("full_name")
    .limit(limit);
  return (data ?? []) as CustomerOption[];
}

/** Debts with a remaining balance, for the payment dialog. */
export async function openDebtOptions(filter?: { customerId?: string; debtId?: string }): Promise<OpenDebtOption[]> {
  const supabase = await createClient();
  let q = supabase
    .from("debt_balances")
    .select("id, title, customer_name, remaining_amount")
    .gt("remaining_amount", 0)
    .order("due_date", { ascending: true, nullsFirst: false })
    .limit(1000);
  if (filter?.customerId) q = q.eq("customer_id", filter.customerId);
  if (filter?.debtId) q = q.eq("id", filter.debtId);
  const { data } = await q;
  return (data ?? []).map((d) => ({ ...(d as OpenDebtOption), remaining_amount: num(d.remaining_amount) }));
}
