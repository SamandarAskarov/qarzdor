import { timingSafeEqual } from "node:crypto";

/**
 * Telegram webhook verification and update parsing (pure functions, unit-tested).
 * Telegram sends the `secret_token` passed to setWebhook in the
 * `X-Telegram-Bot-Api-Secret-Token` header on every request.
 */
export function verifyWebhookSecret(headerValue: string | null, expected: string | undefined): boolean {
  if (!expected || !headerValue) return false;
  const a = Buffer.from(headerValue, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export type BotCommand =
  | { kind: "link"; token: string; chatId: number; username: string | null }
  | { kind: "start"; chatId: number }
  | { kind: "stop"; chatId: number }
  | { kind: "help"; chatId: number }
  | { kind: "ignore" };

const TOKEN_RE = /^[a-f0-9]{64}$/;

interface TelegramUpdate {
  message?: {
    text?: string;
    chat?: { id?: number; type?: string };
    from?: { username?: string };
  };
}

export function parseUpdate(body: unknown): BotCommand {
  const update = body as TelegramUpdate;
  const msg = update?.message;
  const chatId = msg?.chat?.id;
  const text = msg?.text?.trim();
  // Only private chats can consent to reminders.
  if (typeof chatId !== "number" || !text || msg?.chat?.type !== "private") return { kind: "ignore" };

  const [command, payload] = text.split(/\s+/, 2);
  const cmd = command?.split("@")[0]?.toLowerCase();
  if (cmd === "/start") {
    if (payload && TOKEN_RE.test(payload)) {
      return { kind: "link", token: payload, chatId, username: msg?.from?.username ?? null };
    }
    return { kind: "start", chatId };
  }
  if (cmd === "/stop") return { kind: "stop", chatId };
  if (cmd === "/help") return { kind: "help", chatId };
  return { kind: "ignore" };
}

export function deepLink(botUsername: string, token: string): string {
  return `https://t.me/${botUsername.replace(/^@/, "")}?start=${token}`;
}
