import { z } from "zod";
import { parseMoneyInput } from "./format";

/** Shared validation schemas — used by client forms AND re-checked in server actions. */

const MAX_AMOUNT = 1_000_000_000_000; // 1 trillion so'm (matches DB check)

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Koʻpi bilan ${max} ta belgi`)
    .optional()
    .transform((v) => (v ? v : undefined));

/** "+998 90 123 45 67" style; accepts 9 local digits or 12 with 998 prefix. */
export function normalizeUzPhone(input: string): string | null {
  const digits = input.replace(/\D/g, "");
  const local = digits.length === 12 && digits.startsWith("998") ? digits.slice(3) : digits.length === 9 ? digits : null;
  if (!local) return null;
  return `+998 ${local.slice(0, 2)} ${local.slice(2, 5)} ${local.slice(5, 7)} ${local.slice(7, 9)}`;
}

const phoneRequired = z
  .string()
  .trim()
  .min(1, "Telefon raqamini kiriting")
  .transform((v, ctx) => {
    const n = normalizeUzPhone(v);
    if (!n) {
      ctx.addIssue({ code: "custom", message: "Toʻgʻri raqam kiriting: +998 90 123 45 67" });
      return z.NEVER;
    }
    return n;
  });

const phoneOptional = z
  .string()
  .trim()
  .optional()
  .transform((v, ctx) => {
    if (!v) return undefined;
    const n = normalizeUzPhone(v);
    if (!n) {
      ctx.addIssue({ code: "custom", message: "Toʻgʻri raqam kiriting: +998 90 123 45 67" });
      return z.NEVER;
    }
    return n;
  });

export const moneySchema = z.union([z.string(), z.number()]).transform((v, ctx) => {
  const n = parseMoneyInput(v);
  if (n === null) {
    ctx.addIssue({ code: "custom", message: "Summani butun soʻmda kiriting (masalan: 1 500 000)" });
    return z.NEVER;
  }
  if (n > MAX_AMOUNT) {
    ctx.addIssue({ code: "custom", message: "Summa juda katta" });
    return z.NEVER;
  }
  return n;
});

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Sanani tanlang");
const optionalIsoDate = z
  .string()
  .optional()
  .transform((v, ctx) => {
    if (!v) return undefined;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) {
      ctx.addIssue({ code: "custom", message: "Notoʻgʻri sana" });
      return z.NEVER;
    }
    return v;
  });

// --- Auth ------------------------------------------------------------------
export const emailSchema = z.string().trim().toLowerCase().email("Toʻgʻri email kiriting").max(254);

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Parolni kiriting"),
});

const passwordSchema = z
  .string()
  .min(8, "Parol kamida 8 ta belgidan iborat boʻlsin")
  .max(72, "Parol juda uzun")
  .regex(/[A-Za-z]/, "Parolda kamida bitta harf boʻlsin")
  .regex(/\d/, "Parolda kamida bitta raqam boʻlsin");

export const registerSchema = z
  .object({
    fullName: z.string().trim().min(2, "Ismingizni kiriting").max(120),
    email: emailSchema,
    password: passwordSchema,
    confirmPassword: z.string(),
    acceptTerms: z.literal(true, { message: "Shartlarga rozilik bildiring" }),
  })
  .refine((d) => d.password === d.confirmPassword, { path: ["confirmPassword"], message: "Parollar mos emas" });

export const forgotPasswordSchema = z.object({ email: emailSchema });

export const resetPasswordSchema = z
  .object({ password: passwordSchema, confirmPassword: z.string() })
  .refine((d) => d.password === d.confirmPassword, { path: ["confirmPassword"], message: "Parollar mos emas" });

// --- Onboarding / settings -------------------------------------------------
export const BUSINESS_TYPES = ["wholesale", "construction", "auto_parts", "clothing", "retail", "other"] as const;
export const TIMEZONES = ["Asia/Tashkent", "Asia/Samarkand"] as const;

export const companySchema = z.object({
  businessName: z.string().trim().min(2, "Biznes nomini kiriting").max(120),
  ownerName: z.string().trim().min(2, "Ismingizni kiriting").max(120),
  phone: phoneRequired,
  businessType: z.enum(BUSINESS_TYPES, { message: "Faoliyat turini tanlang" }),
  language: z.enum(["uz", "ru"]),
  timezone: z.enum(TIMEZONES),
});

export const reminderSettingsSchema = z.object({
  autoReminders: z.boolean(),
  reminderDaysBefore: z.coerce.number().int().min(0).max(14),
});

// --- Customers ---------------------------------------------------------------
export const customerSchema = z.object({
  fullName: z.string().trim().min(2, "Mijoz ismini kiriting").max(120),
  phone: phoneOptional,
  businessName: optionalText(120),
  address: optionalText(255),
  notes: optionalText(2000),
});

// --- Debts -------------------------------------------------------------------
export const debtSchema = z
  .object({
    customerId: z.string().uuid("Mijozni tanlang"),
    title: z.string().trim().min(2, "Qarz nomini kiriting").max(160),
    description: optionalText(2000),
    amount: moneySchema,
    issuedOn: isoDate,
    dueDate: optionalIsoDate,
  })
  .refine((d) => !d.dueDate || d.dueDate >= d.issuedOn, {
    path: ["dueDate"],
    message: "Toʻlov muddati berilgan sanadan oldin boʻlmasin",
  });

export const debtEditSchema = z.object({
  title: z.string().trim().min(2, "Qarz nomini kiriting").max(160),
  description: optionalText(2000),
  dueDate: optionalIsoDate,
});

export const reasonSchema = z.object({
  reason: z.string().trim().min(3, "Sababini yozing").max(500),
});

// --- Payments ----------------------------------------------------------------
export const PAYMENT_METHODS = ["cash", "bank_transfer", "other"] as const;

export const paymentSchema = z.object({
  debtId: z.string().uuid("Qarzni tanlang"),
  amount: moneySchema,
  method: z.enum(PAYMENT_METHODS),
  note: optionalText(500),
  paidAt: z
    .string()
    .optional()
    .transform((v, ctx) => {
      if (!v) return undefined;
      const d = new Date(v);
      if (Number.isNaN(d.getTime())) {
        ctx.addIssue({ code: "custom", message: "Notoʻgʻri sana" });
        return z.NEVER;
      }
      if (d.getTime() > Date.now() + 5 * 60_000) {
        ctx.addIssue({ code: "custom", message: "Kelajakdagi sana boʻlishi mumkin emas" });
        return z.NEVER;
      }
      return d.toISOString();
    }),
  idempotencyKey: z.string().uuid(),
});

// --- Team ----------------------------------------------------------------------
export const inviteSchema = z.object({
  email: emailSchema,
  role: z.enum(["admin", "employee"]),
});

export type CustomerInput = z.input<typeof customerSchema>;
export type DebtInput = z.input<typeof debtSchema>;
export type PaymentInput = z.input<typeof paymentSchema>;

/** First error message per field, for server-action responses. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_form";
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}
