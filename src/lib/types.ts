import type { DebtStatus, PaymentMethod, ReminderType } from "./domain";

/** Row of the `debt_balances` view. */
export interface DebtBalance {
  id: string;
  company_id: string;
  customer_id: string;
  customer_name: string;
  customer_phone: string | null;
  title: string;
  description: string | null;
  original_amount: number;
  paid_amount: number;
  remaining_amount: number;
  issued_on: string;
  due_date: string | null;
  cancelled_at: string | null;
  cancel_reason: string | null;
  last_paid_at: string | null;
  created_at: string;
  status: DebtStatus;
  days_overdue: number;
}

/** Row of the `customer_balances` view. */
export interface CustomerBalance {
  id: string;
  full_name: string;
  phone: string | null;
  business_name: string | null;
  address: string | null;
  notes: string | null;
  archived_at: string | null;
  created_at: string;
  total_debt: number;
  total_paid: number;
  remaining_amount: number;
  overdue_amount: number;
  active_debts: number;
}

export interface Payment {
  id: string;
  debt_id: string;
  customer_id: string;
  amount: number;
  payment_method: PaymentMethod;
  note: string | null;
  paid_at: string;
  created_at: string;
  voided_at: string | null;
  void_reason: string | null;
  received_by: string | null;
}

export interface PaymentWithRefs extends Payment {
  customers: { full_name: string } | null;
  debts: { title: string } | null;
}

export interface ActivityLog {
  id: number;
  action: string;
  entity_type: string;
  entity_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
  actor_id: string | null;
}

export interface NotificationLog {
  id: string;
  customer_id: string;
  debt_id: string;
  reminder_type: ReminderType;
  status: "queued" | "sent" | "failed";
  message: string | null;
  error: string | null;
  attempts: number;
  created_at: string;
  sent_at: string | null;
  triggered_by: string | null;
}

export interface TelegramConnection {
  customer_id: string;
  status: "pending" | "active" | "opted_out";
  telegram_username: string | null;
  linked_at: string | null;
  opted_out_at: string | null;
  link_token_expires_at: string | null;
}

export interface DashboardMetrics {
  total_outstanding: number;
  overdue: number;
  overdue_count: number;
  customers_with_debt: number;
  paid_today: number;
  paid_this_month: number;
}

/** Supabase returns bigint columns as numbers (or strings for very large ones). */
export function num(v: unknown): number {
  const n = typeof v === "number" ? v : Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
}
