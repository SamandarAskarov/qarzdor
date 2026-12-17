"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { authorize } from "@/lib/auth";
import { safeAction } from "@/lib/action";
import { createClient } from "@/lib/supabase/server";
import { dbErrorMessage, type ActionResult } from "@/lib/errors";
import { PLANS } from "@/lib/plans";

const planSchema = z.enum(["start", "business", "pro"]);

/**
 * Records the owner's request to switch plan. It does NOT change the
 * subscription: activation happens only after a verified payment
 * (provider webhook) or by an authorized administrator.
 */
export async function requestPlanChangeAction(plan: string): Promise<ActionResult> {
  return safeAction(async () => {
    const ctx = await authorize("billing.manage");
    const parsed = planSchema.safeParse(plan);
    if (!parsed.success) return { ok: false, error: "Tarif notoʻgʻri." };
    const supabase = await createClient();
    const { error } = await supabase.rpc("request_plan_change", {
      p_plan: parsed.data,
      p_note: `${ctx.email} · ${PLANS[parsed.data].name}`,
    });
    if (error) return { ok: false, error: dbErrorMessage(error) };
    revalidatePath("/dashboard/subscription");
    return {
      ok: true,
      message: `${PLANS[parsed.data].name} tarifiga oʻtish soʻrovi qabul qilindi. Toʻlov tasdiqlangach tarif faollashtiriladi.`,
    };
  });
}
