import { describe, expect, it } from "vitest";
import { deepLink, parseUpdate, verifyWebhookSecret } from "@/lib/telegram/webhook";
import { escapeHtml, renderReminder } from "@/lib/telegram/templates";

const TOKEN = "a".repeat(32) + "0123456789abcdef0123456789abcdef";

describe("verifyWebhookSecret", () => {
  it("accepts only the exact configured secret", () => {
    expect(verifyWebhookSecret("s3cret-value", "s3cret-value")).toBe(true);
    expect(verifyWebhookSecret("s3cret-valuX", "s3cret-value")).toBe(false);
    expect(verifyWebhookSecret("short", "s3cret-value")).toBe(false);
  });
  it("fails closed when the header or the secret is missing", () => {
    expect(verifyWebhookSecret(null, "s3cret-value")).toBe(false);
    expect(verifyWebhookSecret("", "s3cret-value")).toBe(false);
    expect(verifyWebhookSecret("anything", undefined)).toBe(false);
    expect(verifyWebhookSecret("", "")).toBe(false);
  });
});

const msg = (text: string, type = "private") => ({
  update_id: 1,
  message: { text, chat: { id: 555, type }, from: { username: "mijoz" } },
});

describe("parseUpdate", () => {
  it("recognizes a deep-link /start with a valid token", () => {
    expect(parseUpdate(msg(`/start ${TOKEN}`))).toEqual({ kind: "link", token: TOKEN, chatId: 555, username: "mijoz" });
  });
  it("treats a malformed token as a plain /start", () => {
    expect(parseUpdate(msg("/start not-a-token"))).toEqual({ kind: "start", chatId: 555 });
    expect(parseUpdate(msg(`/start ${TOKEN.toUpperCase()}`))).toEqual({ kind: "start", chatId: 555 });
  });
  it("handles /stop and /help, including @bot suffix", () => {
    expect(parseUpdate(msg("/stop"))).toEqual({ kind: "stop", chatId: 555 });
    expect(parseUpdate(msg("/STOP@QarzdorBot"))).toEqual({ kind: "stop", chatId: 555 });
    expect(parseUpdate(msg("/help"))).toEqual({ kind: "help", chatId: 555 });
  });
  it("ignores group chats, non-text and garbage", () => {
    expect(parseUpdate(msg(`/start ${TOKEN}`, "group"))).toEqual({ kind: "ignore" });
    expect(parseUpdate({ message: { chat: { id: 1, type: "private" } } })).toEqual({ kind: "ignore" });
    expect(parseUpdate(null)).toEqual({ kind: "ignore" });
    expect(parseUpdate("x")).toEqual({ kind: "ignore" });
    expect(parseUpdate(msg("salom"))).toEqual({ kind: "ignore" });
  });
});

describe("deepLink", () => {
  it("builds a t.me start link", () => {
    expect(deepLink("@QarzdorBot", TOKEN)).toBe(`https://t.me/QarzdorBot?start=${TOKEN}`);
  });
});

describe("reminder template", () => {
  it("renders the Uzbek reminder with formatted amount and date", () => {
    const text = renderReminder({
      customerName: "Alisher",
      businessName: "Baraka Savdo",
      businessPhone: "+998 90 123 45 67",
      remainingAmount: 2_450_000,
      dueDate: "2026-12-20",
      type: "upcoming",
    }).replaceAll(" ", " ");
    expect(text).toContain("Assalomu alaykum, Alisher!");
    expect(text).toContain("Sizning Baraka Savdo oldidagi toʻlovingiz boʻyicha eslatma:");
    expect(text).toContain("Qolgan qarz: 2 450 000 soʻm");
    expect(text).toContain("Toʻlov muddati: 20.12.2026");
    expect(text).toContain("+998 90 123 45 67");
    expect(text).toContain("/stop");
  });
  it("uses overdue wording and handles missing due dates", () => {
    const text = renderReminder({
      customerName: "A",
      businessName: "B",
      businessPhone: "C",
      remainingAmount: 1,
      dueDate: null,
      type: "overdue",
    });
    expect(text).toContain("muddati oʻtgan");
    expect(text).toContain("Toʻlov muddati: belgilanmagan");
  });
  it("escapes HTML", () => {
    expect(escapeHtml("<b>&</b>")).toBe("&lt;b&gt;&amp;&lt;/b&gt;");
  });
});
