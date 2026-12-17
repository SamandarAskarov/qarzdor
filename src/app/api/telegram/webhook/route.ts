import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient, isAdminClientConfigured } from "@/lib/supabase/admin";
import { isTelegramConfigured, sendMessage } from "@/lib/telegram/bot";
import { BOT_TEXT } from "@/lib/telegram/templates";
import { parseUpdate, verifyWebhookSecret } from "@/lib/telegram/webhook";
import { clientIp, rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const MAX_BODY = 64 * 1024;

/**
 * Telegram Bot webhook. Verified via the secret_token header set in setWebhook.
 * Handles the explicit opt-in flow (/start <token>) and opt-out (/stop).
 * Always answers 200 for verified requests so Telegram does not retry forever.
 */
export async function POST(request: NextRequest) {
  if (!isTelegramConfigured() || !isAdminClientConfigured()) {
    return NextResponse.json({ ok: false, error: "not configured" }, { status: 503 });
  }
  if (!verifyWebhookSecret(request.headers.get("x-telegram-bot-api-secret-token"), process.env.TELEGRAM_WEBHOOK_SECRET)) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  if (!rateLimit(`tg-webhook:${clientIp(request.headers)}`, 300, 60_000).allowed) {
    return NextResponse.json({ ok: false }, { status: 429 });
  }
  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > MAX_BODY) return NextResponse.json({ ok: true });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: true });
  }

  const cmd = parseUpdate(body);
  if (cmd.kind === "ignore") return NextResponse.json({ ok: true });

  // per-chat throttle against spam / token guessing
  if (!rateLimit(`tg-chat:${cmd.chatId}`, 10, 60_000).allowed) return NextResponse.json({ ok: true });

  const admin = createAdminClient();
  try {
    if (cmd.kind === "link") {
      const { data, error } = await admin.rpc("telegram_link_chat", {
        p_token: cmd.token,
        p_chat_id: cmd.chatId,
        p_username: cmd.username,
      });
      const row = Array.isArray(data) ? (data[0] as { customer_name: string; company_name: string } | undefined) : undefined;
      if (error) console.error("[telegram] link failed", error.message);
      await sendMessage(cmd.chatId, row ? BOT_TEXT.linked(row.customer_name, row.company_name) : BOT_TEXT.invalidLink);
    } else if (cmd.kind === "stop") {
      const { data } = await admin.rpc("telegram_opt_out", { p_chat_id: cmd.chatId });
      await sendMessage(cmd.chatId, Number(data ?? 0) > 0 ? BOT_TEXT.stopped : BOT_TEXT.notLinked);
    } else if (cmd.kind === "help") {
      await sendMessage(cmd.chatId, BOT_TEXT.help);
    } else {
      await sendMessage(cmd.chatId, BOT_TEXT.welcome);
    }
  } catch (e) {
    console.error("[telegram] webhook handler error", e);
  }
  return NextResponse.json({ ok: true });
}
