/**
 * Maps database / auth error messages to safe, user-facing Uzbek messages.
 * Raw errors are logged on the server, never shown to users.
 */

const DB_ERRORS: Record<string, string> = {
  NOT_AUTHENTICATED: "Iltimos, tizimga qayta kiring.",
  NOT_AUTHORIZED: "Bu amal uchun ruxsatingiz yoʻq.",
  ALREADY_MEMBER: "Siz allaqachon biznes maydoniga biriktirilgansiz.",
  INVALID_TIMEZONE: "Vaqt mintaqasi notoʻgʻri.",
  IDEMPOTENCY_KEY_REQUIRED: "Soʻrov notoʻgʻri. Sahifani yangilang.",
  IDEMPOTENCY_CONFLICT: "Bu toʻlov allaqachon boshqa summa bilan yuborilgan. Sahifani yangilang.",
  INVALID_AMOUNT: "Summa noldan katta boʻlishi kerak.",
  PAYMENT_IN_FUTURE: "Toʻlov sanasi kelajakda boʻlishi mumkin emas.",
  SUBSCRIPTION_INACTIVE: "Obuna muddati tugagan. Maʼlumotlar faqat koʻrish rejimida.",
  DEBT_NOT_FOUND: "Qarz topilmadi.",
  DEBT_CANCELLED: "Bu qarz bekor qilingan.",
  OVERPAYMENT: "Toʻlov summasi qolgan qarzdan oshib ketdi.",
  REASON_REQUIRED: "Sababini yozing.",
  PAYMENT_NOT_FOUND: "Toʻlov topilmadi yoki allaqachon bekor qilingan.",
  DEBT_HAS_PAYMENTS: "Toʻlovlari bor qarzni bekor qilib boʻlmaydi. Avval toʻlovlarni bekor qiling.",
  DEBT_IMMUTABLE_FIELDS: "Qarz summasini oʻzgartirib boʻlmaydi.",
  PLAN_LIMIT_CUSTOMERS: "Tarif rejangizdagi mijozlar chegarasiga yetdingiz. Tarifni yangilang.",
  PLAN_LIMIT_MEMBERS: "Tarif rejangizdagi xodimlar chegarasiga yetdingiz.",
  PLAN_FEATURE_TELEGRAM: "Telegram eslatmalari BUSINESS va PRO tariflarida mavjud.",
  INVALID_ROLE: "Rol notoʻgʻri.",
  INVITATION_INVALID: "Taklifnoma yaroqsiz yoki muddati oʻtgan.",
  INVITATION_EMAIL_MISMATCH: "Taklifnoma boshqa email manzil uchun yuborilgan.",
  CANNOT_REMOVE_SELF: "Oʻzingizni jamoadan oʻchira olmaysiz.",
  MEMBER_NOT_FOUND: "Xodim topilmadi.",
  CUSTOMER_NOT_FOUND: "Mijoz topilmadi.",
  TELEGRAM_NOT_LINKED: "Mijoz Telegram botga ulanmagan yoki obunani bekor qilgan.",
  REMINDER_DUPLICATE: "Bu qarz boʻyicha bugun eslatma allaqachon yuborilgan.",
  DEBT_SETTLED: "Bu qarz toʻliq toʻlangan.",
  DEBT_NOT_OVERDUE: "Qarz muddati hali oʻtmagan.",
  DEBT_ALREADY_OVERDUE: "Qarz muddati allaqachon oʻtgan — muddati oʻtgan eslatmasini yuboring.",
  customers_company_phone_unique: "Bu telefon raqamli mijoz allaqachon mavjud.",
  debts_customer_fk: "Moliyaviy yozuvlari bor mijozni oʻchirib boʻlmaydi. Uni arxivlang.",
  "row-level security": "Bu amal uchun ruxsat yoʻq yoki obuna faol emas.",
  "permission denied": "Bu amal uchun ruxsatingiz yoʻq.",
};

const AUTH_ERRORS: Record<string, string> = {
  "Invalid login credentials": "Email yoki parol notoʻgʻri.",
  "Email not confirmed": "Email manzilingizni tasdiqlang. Pochtangizni tekshiring.",
  "User already registered": "Bu email bilan roʻyxatdan oʻtilgan.",
  "rate limit": "Juda koʻp urinish. Birozdan soʻng qayta urinib koʻring.",
  "Password should be": "Parol talablarga javob bermaydi.",
};

export const GENERIC_ERROR = "Kutilmagan xatolik yuz berdi. Qayta urinib koʻring.";

export function dbErrorMessage(error: { message?: string; code?: string; details?: string } | null | undefined): string {
  if (!error) return GENERIC_ERROR;
  const text = `${error.message ?? ""} ${error.details ?? ""}`;
  for (const [key, msg] of Object.entries(DB_ERRORS)) {
    if (text.includes(key)) return msg;
  }
  if (error.code === "23505") return "Bunday yozuv allaqachon mavjud.";
  return GENERIC_ERROR;
}

export function authErrorMessage(error: { message?: string } | null | undefined): string {
  const text = error?.message ?? "";
  for (const [key, msg] of Object.entries(AUTH_ERRORS)) {
    if (text.toLowerCase().includes(key.toLowerCase())) return msg;
  }
  return GENERIC_ERROR;
}

export type ActionResult<T = undefined> =
  | { ok: true; data?: T; message?: string }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };
