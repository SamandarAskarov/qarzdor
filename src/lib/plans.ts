import type { PlanCode, SubscriptionStatus } from "./domain";

/** Mirrors public.plan_limits() in the database, which is what is enforced. */
export interface PlanDefinition {
  code: PlanCode;
  name: string;
  priceMonthly: number;
  tagline: string;
  features: string[];
  limits: {
    maxCustomers: number | null;
    maxMembers: number;
    telegram: boolean;
    advancedReports: boolean;
    importExport: boolean;
  };
}

export const PLANS: Record<PlanCode, PlanDefinition> = {
  start: {
    code: "start",
    name: "START",
    priceMonthly: 99_000,
    tagline: "Kichik doʻkonlar uchun",
    features: ["100 tagacha mijoz", "Qarzlarni boshqarish", "Toʻlovlarni hisobga olish", "Asosiy hisobotlar", "CSV eksport"],
    limits: { maxCustomers: 100, maxMembers: 1, telegram: false, advancedReports: false, importExport: false },
  },
  business: {
    code: "business",
    name: "BUSINESS",
    priceMonthly: 199_000,
    tagline: "Oʻsib borayotgan biznes uchun",
    features: [
      "Cheksiz mijozlar",
      "Telegram eslatmalar",
      "3 tagacha xodim",
      "Kengaytirilgan hisobotlar",
      "Excel import / eksport",
    ],
    limits: { maxCustomers: null, maxMembers: 4, telegram: true, advancedReports: true, importExport: true },
  },
  pro: {
    code: "pro",
    name: "PRO",
    priceMonthly: 349_000,
    tagline: "Bir nechta filial uchun",
    features: [
      "BUSINESS rejasidagi hammasi",
      "10 tagacha xodim",
      "Kengaytirilgan ruxsatlar",
      "Kengaytirilgan hisobotlar",
      "Bir nechta filial (tez kunda)",
    ],
    limits: { maxCustomers: null, maxMembers: 11, telegram: true, advancedReports: true, importExport: true },
  },
};

export const PLAN_ORDER: PlanCode[] = ["start", "business", "pro"];
export const TRIAL_DAYS = 14;

export type Feature = "telegram" | "advancedReports" | "importExport";

export function isWritableStatus(status: SubscriptionStatus): boolean {
  return status === "trialing" || status === "active" || status === "past_due";
}

/** Effective status: a lapsed period counts as expired (mirrors effective_subscription()). */
export function effectiveStatus(status: SubscriptionStatus, periodEnd: string | Date, now: Date = new Date()): SubscriptionStatus {
  if (isWritableStatus(status) && new Date(periodEnd).getTime() < now.getTime()) return "expired";
  return status;
}

export function hasFeature(plan: PlanCode, status: SubscriptionStatus, feature: Feature): boolean {
  return isWritableStatus(status) && PLANS[plan].limits[feature];
}

export function canAddCustomer(plan: PlanCode, activeCustomers: number): boolean {
  const max = PLANS[plan].limits.maxCustomers;
  return max === null || activeCustomers < max;
}
