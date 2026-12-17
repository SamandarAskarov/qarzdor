"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { authorize } from "@/lib/auth";
import { safeAction, uuidSchema } from "@/lib/action";
import { createClient } from "@/lib/supabase/server";
import { appUrl } from "@/lib/env";
import { dbErrorMessage, type ActionResult } from "@/lib/errors";
import { fieldErrors, inviteSchema } from "@/lib/validation";

export async function inviteMemberAction(input: unknown): Promise<ActionResult<{ link: string }>> {
  return safeAction(async () => {
    await authorize("team.manage", { write: true });
    const parsed = inviteSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "Maʼlumotlarni tekshiring", fieldErrors: fieldErrors(parsed.error) };
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("create_invitation", { p_email: parsed.data.email, p_role: parsed.data.role });
    if (error) return { ok: false, error: dbErrorMessage(error) };
    revalidatePath("/dashboard/team");
    return { ok: true, data: { link: `${appUrl()}/invite/${data as string}` }, message: "Taklifnoma yaratildi" };
  });
}

const roleSchema = z.enum(["admin", "employee"]);

export async function changeMemberRoleAction(userId: string, role: string): Promise<ActionResult> {
  return safeAction(async () => {
    await authorize("team.manage", { write: true });
    if (!uuidSchema.safeParse(userId).success || !roleSchema.safeParse(role).success) {
      return { ok: false, error: "Soʻrov notoʻgʻri." };
    }
    const supabase = await createClient();
    const { error } = await supabase.rpc("change_member_role", { p_user_id: userId, p_role: role });
    if (error) return { ok: false, error: dbErrorMessage(error) };
    revalidatePath("/dashboard/team");
    return { ok: true, message: "Rol oʻzgartirildi" };
  });
}

export async function removeMemberAction(userId: string): Promise<ActionResult> {
  return safeAction(async () => {
    await authorize("team.manage");
    if (!uuidSchema.safeParse(userId).success) return { ok: false, error: "Soʻrov notoʻgʻri." };
    const supabase = await createClient();
    const { error } = await supabase.rpc("remove_member", { p_user_id: userId });
    if (error) return { ok: false, error: dbErrorMessage(error) };
    revalidatePath("/dashboard/team");
    return { ok: true, message: "Xodim jamoadan chiqarildi" };
  });
}
