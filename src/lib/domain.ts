/**
 * Domain types, labels and pure business rules.
 * The database (view `debt_balances`) is the source of truth for balances and
 * status; `deriveDebtStatus` mirrors that SQL so the rule is unit-tested and can
 * be reused for previews (e.g. "after this payment the debt will be paid").
 */

export type MemberRole = "owner" | "admin" | "employee";
export type PaymentMethod = "cash" | "bank_transfer" | "other";
export type DebtStatus = "unpaid" | "partially_paid" | "paid" | "overdue" | "cancelled";
export type PlanCode = "start" | "business" | "pro";
export type SubscriptionStatus = "trialing" | "active" | "past_due" | "canceled" | "expired";
export type ReminderType = "upcoming" | "overdue";
export type BusinessType = "wholesale" | "construction" | "auto_parts" | "clothing" | "retail" | "other";

export const DEBT_STATUS_LABELS: Record<DebtStatus, string> = {
  unpaid: "Toʻlanmagan",
  partially_paid: "Qisman toʻlangan",
  paid: "Toʻlangan",
  overdue: "Muddati oʻtgan",
  cancelled: "Bekor qilingan",
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: "Naqd pul",
  bank_transfer: "Bank oʻtkazmasi",
  other: "Boshqa",
};

export const ROLE_LABELS: Record<MemberRole, string> = {
  owner: "Egasi",
  admin: "Administrator",
  employee: "Xodim",
};

export const BUSINESS_TYPE_LABELS: Record<BusinessType, string> = {
  wholesale: "Ulgurji savdo",
  construction: "Qurilish mollari",
  auto_parts: "Avto ehtiyot qismlar",
  clothing: "Kiyim-kechak",
  retail: "Chakana savdo",
  other: "Boshqa",
};

export const SUBSCRIPTION_STATUS_LABELS: Record<SubscriptionStatus, string> = {
  trialing: "Sinov muddati",
  active: "Faol",
  past_due: "Toʻlov kutilmoqda",
  canceled: "Bekor qilingan",
  expired: "Muddati tugagan",
};

export const REMINDER_TYPE_LABELS: Record<ReminderType, string> = {
  upcoming: "Yaqinlashayotgan muddat",
  overdue: "Muddati oʻtgan",
};

export interface DebtStatusInput {
  originalAmount: number;
  paidAmount: number;
  dueDate: string | null; // YYYY-MM-DD
  today: string; // YYYY-MM-DD in the company's timezone
  cancelled?: boolean;
}

export function remainingAmount(originalAmount: number, paidAmount: number): number {
  return Math.max(originalAmount - paidAmount, 0);
}

export function deriveDebtStatus({ originalAmount, paidAmount, dueDate, today, cancelled }: DebtStatusInput): DebtStatus {
  if (cancelled) return "cancelled";
  if (originalAmount - paidAmount <= 0) return "paid";
  if (dueDate !== null && dueDate < today) return "overdue";
  if (paidAmount > 0) return "partially_paid";
  return "unpaid";
}

export type AgingBucket = "1-7" | "8-30" | "31-60" | "60+";

export const AGING_LABELS: Record<AgingBucket, string> = {
  "1-7": "1–7 kun",
  "8-30": "8–30 kun",
  "31-60": "31–60 kun",
  "60+": "60+ kun",
};

export function agingBucket(daysOverdue: number): AgingBucket | null {
  if (daysOverdue <= 0) return null;
  if (daysOverdue <= 7) return "1-7";
  if (daysOverdue <= 30) return "8-30";
  if (daysOverdue <= 60) return "31-60";
  return "60+";
}

/** Validates a payment against a debt's remaining balance (mirrors record_payment()). */
export function validatePaymentAmount(amount: number, remaining: number): "ok" | "invalid" | "overpayment" {
  if (!Number.isSafeInteger(amount) || amount <= 0) return "invalid";
  if (amount > remaining) return "overpayment";
  return "ok";
}

/** Normalizes phone numbers the same way the DB does (digits only). */
export function normalizePhone(phone: string | null | undefined): string {
  return (phone ?? "").replace(/\D/g, "");
}

// ---------------------------------------------------------------------------
// Permissions (UI + server-action layer; the database enforces the same rules)
// ---------------------------------------------------------------------------
export type Permission =
  | "customers.create"
  | "customers.edit"
  | "customers.archive"
  | "debts.create"
  | "debts.edit"
  | "debts.cancel"
  | "payments.create"
  | "payments.void"
  | "reports.view"
  | "data.export"
  | "data.import"
  | "telegram.manage"
  | "team.manage"
  | "billing.manage"
  | "settings.manage";

const ROLE_PERMISSIONS: Record<MemberRole, ReadonlySet<Permission>> = {
  owner: new Set<Permission>([
    "customers.create", "customers.edit", "customers.archive",
    "debts.create", "debts.edit", "debts.cancel",
    "payments.create", "payments.void",
    "reports.view", "data.export", "data.import",
    "telegram.manage", "team.manage", "billing.manage", "settings.manage",
  ]),
  admin: new Set<Permission>([
    "customers.create", "customers.edit", "customers.archive",
    "debts.create", "debts.edit", "debts.cancel",
    "payments.create", "payments.void",
    "reports.view", "data.export", "data.import", "telegram.manage",
  ]),
  employee: new Set<Permission>(["customers.create", "debts.create", "payments.create"]),
};

export function can(role: MemberRole | null | undefined, permission: Permission): boolean {
  return role ? ROLE_PERMISSIONS[role].has(permission) : false;
}
