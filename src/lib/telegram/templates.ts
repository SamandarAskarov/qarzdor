import { formatDate, formatNumber } from "@/lib/format";
import type { ReminderType } from "@/lib/domain";

export interface ReminderVars {
  customerName: string;
  businessName: string;
  businessPhone: string;
  remainingAmount: number;
  dueDate: string | null;
  type: ReminderType;
}

/** Escape for Telegram parse_mode=HTML. */
export function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** Plain-text reminder (sent without parse_mode, so no escaping is needed). */
export function renderReminder(v: ReminderVars): string {
  const due = v.dueDate ? formatDate(v.dueDate) : "belgilanmagan";
  const intro =
    v.type === "overdue"
      ? `Sizning ${v.businessName} oldidagi toʻlovingiz muddati oʻtgan:`
      : `Sizning ${v.businessName} oldidagi toʻlovingiz boʻyicha eslatma:`;
  return [
    `Assalomu alaykum, ${v.customerName}!`,
    "",
    intro,
    `Qolgan qarz: ${formatNumber(v.remainingAmount)} soʻm`,
    `Toʻlov muddati: ${due}`,
    "",
    `Savollar boʻlsa, ${v.businessPhone} orqali bogʻlanishingiz mumkin.`,
    "Rahmat!",
    "",
    "Eslatmalarni toʻxtatish uchun /stop yuboring.",
  ].join("\n");
}

export const BOT_TEXT = {
  linked: (customer: string, company: string) =>
    `Rahmat, ${customer}! Siz ${company} dan toʻlov eslatmalarini olishga rozilik berdingiz.\n\nIstalgan vaqtda /stop buyrugʻi bilan eslatmalarni toʻxtatishingiz mumkin.`,
  invalidLink:
    "Havola yaroqsiz yoki muddati oʻtgan. Iltimos, sotuvchidan yangi havola soʻrang.",
  welcome:
    "Assalomu alaykum! Bu QARZDOR boti. Eslatmalarni olish uchun sotuvchi bergan maxsus havola orqali kiring.",
  stopped: "Eslatmalar toʻxtatildi. Qayta yoqish uchun sotuvchidan yangi havola soʻrang.",
  notLinked: "Sizga hech qanday eslatma ulanmagan.",
  help: "Buyruqlar:\n/stop — eslatmalarni toʻxtatish",
};
