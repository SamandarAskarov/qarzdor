import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient, isAdminClientConfigured } from "@/lib/supabase/admin";
import { isTelegramConfigured } from "@/lib/telegram/bot";
import { deliverClaimedReminder, type ReminderClaim } from "@/lib/telegram/reminders";
import { verifyWebhookSecret } from "@/lib/telegram/webhook";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const MAX_REMINDERS_PER_RUN = 500;

/**
 * Daily job (Vercel Cron, see vercel.json):
 *  1. flips lapsed subscriptions to "expired" (billing history entry),
 *  2. sends automatic Telegram reminders for companies that enabled them.
 * Deduplication, consent and plan checks happen in the database
 * (claim_reminder_system), so re-running the job is safe.
 */
export async function GET(request: NextRequest) {
  const auth = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? null;
  if (!verifyWebhookSecret(auth, process.env.CRON_SECRET)) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  if (!isAdminClientConfigured()) {
    return NextResponse.json({ ok: false, error: "SUPABASE_SERVICE_ROLE_KEY not configured" }, { status: 503 });
  }

  const admin = createAdminClient();
  const summary = { expiredSubscriptions: 0, candidates: 0, sent: 0, failed: 0, skipped: 0, telegram: isTelegramConfigured() };

  const { data: expired, error: expErr } = await admin.rpc("expire_subscriptions");
  if (expErr) console.error("[cron] expire_subscriptions", expErr.message);
  summary.expiredSubscriptions = Number(expired ?? 0);

  if (summary.telegram) {
    const { data: candidates, error } = await admin.rpc("due_reminder_candidates");
    if (error) {
      console.error("[cron] due_reminder_candidates", error.message);
    } else {
      const list = (candidates ?? []) as { company_id: string; debt_id: string; reminder_type: "upcoming" | "overdue" }[];
      summary.candidates = list.length;
      for (const c of list.slice(0, MAX_REMINDERS_PER_RUN)) {
        const { data: claim, error: claimErr } = await admin.rpc("claim_reminder_system", {
          p_company_id: c.company_id,
          p_debt_id: c.debt_id,
          p_type: c.reminder_type,
        });
        if (claimErr) {
          summary.skipped++; // duplicate today, consent withdrawn, plan changed…
          continue;
        }
        const res = await deliverClaimedReminder(claim as ReminderClaim);
        if (res.ok) summary.sent++;
        else summary.failed++;
        await new Promise((r) => setTimeout(r, 50)); // stay well under Telegram's 30 msg/s
      }
    }
  }

  return NextResponse.json({ ok: true, ...summary });
}
