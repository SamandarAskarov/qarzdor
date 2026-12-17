import { formatMoney } from "./format";
import { PAYMENT_METHOD_LABELS, ROLE_LABELS, type MemberRole, type PaymentMethod } from "./domain";
import type { ActivityLog } from "./types";

/** Human-readable Uzbek description of an audit-log entry. */
export function describeActivity(log: Pick<ActivityLog, "action" | "metadata">): string {
  const m = log.metadata ?? {};
  const s = (k: string) => (typeof m[k] === "string" ? (m[k] as string) : "");
  const n = (k: string) => Number(m[k] ?? 0);
  switch (log.action) {
    case "company.created":
      return `Biznes maydoni yaratildi: ${s("name")}`;
    case "customer.created":
      return `Yangi mijoz qoʻshildi: ${s("full_name")}`;
    case "customer.updated":
      return `Mijoz maʼlumotlari yangilandi: ${s("full_name")}`;
    case "customer.archived":
      return `Mijoz arxivlandi: ${s("full_name")}`;
    case "customer.restored":
      return `Mijoz arxivdan tiklandi: ${s("full_name")}`;
    case "customer.deleted":
      return `Mijoz oʻchirildi: ${s("full_name")}`;
    case "debt.created":
      return `Qarz qoʻshildi: ${s("title")} — ${formatMoney(n("amount"))}`;
    case "debt.updated":
      return `Qarz tahrirlandi: ${s("title")}`;
    case "debt.cancelled":
      return `Qarz bekor qilindi: ${s("title")} (${s("reason")})`;
    case "payment.recorded":
      return `Toʻlov qabul qilindi: ${formatMoney(n("amount"))} · ${PAYMENT_METHOD_LABELS[s("method") as PaymentMethod] ?? ""}`;
    case "payment.voided":
      return `Toʻlov bekor qilindi: ${formatMoney(n("amount"))} (${s("reason")})`;
    case "team.invited":
      return `Jamoaga taklif yuborildi: ${s("email")} (${ROLE_LABELS[s("role") as MemberRole] ?? s("role")})`;
    case "team.joined":
      return `Jamoaga qoʻshildi: ${s("email")}`;
    case "team.removed":
      return "Xodim jamoadan chiqarildi";
    case "team.role_changed":
      return `Xodim roli oʻzgartirildi: ${ROLE_LABELS[s("role") as MemberRole] ?? s("role")}`;
    case "telegram.link_created":
      return "Telegram ulanish havolasi yaratildi";
    case "telegram.linked":
      return "Mijoz Telegram botga ulandi";
    case "telegram.opted_out":
      return "Mijoz Telegram eslatmalarni oʻchirdi";
    case "billing.plan_change_requested":
      return `Tarifni oʻzgartirish soʻrovi: ${s("plan").toUpperCase()}`;
    case "import.customers":
      return `Mijozlar import qilindi: ${n("count")} ta`;
    default:
      return log.action;
  }
}
