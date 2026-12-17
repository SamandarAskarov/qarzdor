import "server-only";
import { z } from "zod";
import { ForbiddenError } from "@/lib/auth";
import { GENERIC_ERROR, type ActionResult } from "@/lib/errors";

export const uuidSchema = z.string().uuid();

/** Wraps a server action body: converts authorization errors into safe results. */
export async function safeAction<T>(fn: () => Promise<ActionResult<T>>): Promise<ActionResult<T>> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof ForbiddenError) return { ok: false, error: e.message };
    // Let Next.js control-flow errors (redirect/notFound) propagate.
    if (e && typeof e === "object" && "digest" in e) throw e;
    console.error("[action] unexpected error", e);
    return { ok: false, error: GENERIC_ERROR };
  }
}
