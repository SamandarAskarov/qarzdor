import "server-only";

export function isTelegramConfigured(): boolean {
  return Boolean(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_BOT_USERNAME && process.env.TELEGRAM_WEBHOOK_SECRET);
}

export type SendResult =
  | { ok: true; messageId: string }
  | { ok: false; error: string; retryable: boolean };

const MAX_ATTEMPTS = 3;

/**
 * Sends a plain-text message. Retries only on transient failures
 * (HTTP 429 honouring retry_after, 5xx, network errors). 400/403 (e.g. the user
 * blocked the bot) are permanent and returned immediately.
 */
export async function sendMessage(chatId: number | string, text: string): Promise<SendResult> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) return { ok: false, error: "TELEGRAM_BOT_TOKEN sozlanmagan", retryable: false };

  let lastError = "unknown";
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ chat_id: chatId, text, disable_web_page_preview: true }),
        signal: AbortSignal.timeout(10_000),
      });
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        result?: { message_id?: number };
        description?: string;
        parameters?: { retry_after?: number };
      };
      if (res.ok && json.ok) return { ok: true, messageId: String(json.result?.message_id ?? "") };

      lastError = `${res.status}: ${json.description ?? "error"}`;
      const retryable = res.status === 429 || res.status >= 500;
      if (!retryable || attempt === MAX_ATTEMPTS) return { ok: false, error: lastError, retryable };
      const waitSec = Math.min(json.parameters?.retry_after ?? attempt * 2, 10);
      await new Promise((r) => setTimeout(r, waitSec * 1000));
    } catch (e) {
      lastError = e instanceof Error ? e.message : "network error";
      if (attempt === MAX_ATTEMPTS) return { ok: false, error: lastError, retryable: true };
      await new Promise((r) => setTimeout(r, attempt * 1000));
    }
  }
  return { ok: false, error: lastError, retryable: true };
}
