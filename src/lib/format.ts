/**
 * Uzbek (Latin) number, currency and date formatting.
 * Amounts are whole so'm held in JS numbers (exact up to 9e15).
 */

const NBSP = " ";
const MONTHS_SHORT = ["Yan", "Fev", "Mar", "Apr", "May", "Iyun", "Iyul", "Avg", "Sen", "Okt", "Noy", "Dek"];
const MONTHS_LONG = [
  "yanvar", "fevral", "mart", "aprel", "may", "iyun",
  "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr",
];

/** 12500000 -> "12 500 000" (non-breaking spaces as group separators). */
export function formatNumber(value: number | string | bigint | null | undefined): string {
  if (value === null || value === undefined || value === "") return "0";
  const str = typeof value === "bigint" ? value.toString() : String(Math.trunc(Number(value)));
  if (!/^-?\d+$/.test(str)) return "0";
  const negative = str.startsWith("-");
  const digits = negative ? str.slice(1) : str;
  const grouped = digits.replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);
  return negative ? `-${grouped}` : grouped;
}

/** 12500000 -> "12 500 000 soʻm" */
export function formatMoney(value: number | string | bigint | null | undefined): string {
  return `${formatNumber(value)}${NBSP}soʻm`;
}

/** Compact form for chart axes: 12 500 000 -> "12,5 mln" */
export function formatCompact(value: number): string {
  const abs = Math.abs(value);
  const fmt = (n: number) => (Math.round(n * 10) / 10).toString().replace(".", ",");
  if (abs >= 1_000_000_000) return `${fmt(value / 1_000_000_000)} mlrd`;
  if (abs >= 1_000_000) return `${fmt(value / 1_000_000)} mln`;
  if (abs >= 1_000) return `${fmt(value / 1_000)} ming`;
  return String(value);
}

/**
 * Parses user-typed amounts: "12 500 000", "12,500,000", "12.500.000", "1500000".
 * Returns null for anything that is not a positive whole number of so'm.
 */
export function parseMoneyInput(input: string | number): number | null {
  if (typeof input === "number") {
    return Number.isSafeInteger(input) && input > 0 ? input : null;
  }
  const cleaned = input.replace(/[\s  ]/g, "").replace(/soʻm|so'm|som|uzs/gi, "");
  if (!/^\d{1,3}([.,]\d{3})*$|^\d+$/.test(cleaned)) return null;
  const n = Number(cleaned.replace(/[.,]/g, ""));
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

function toDate(value: string | Date): Date {
  if (value instanceof Date) return value;
  // Plain dates (YYYY-MM-DD) are calendar dates, not instants.
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [y, m, d] = value.split("-").map(Number) as [number, number, number];
    return new Date(Date.UTC(y, m - 1, d, 12));
  }
  return new Date(value);
}

function parts(value: string | Date, timeZone: string) {
  const date = toDate(value);
  const isPlain = typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
  const fmt = new Intl.DateTimeFormat("en-GB", {
    timeZone: isPlain ? "UTC" : timeZone,
    year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false,
  });
  const p = Object.fromEntries(fmt.formatToParts(date).map((x) => [x.type, x.value]));
  return { year: p.year ?? "", month: p.month ?? "", day: p.day ?? "", hour: p.hour ?? "", minute: p.minute ?? "" };
}

/** "17.12.2026" */
export function formatDate(value: string | Date | null | undefined, timeZone = "Asia/Tashkent"): string {
  if (!value) return "—";
  const p = parts(value, timeZone);
  return `${p.day}.${p.month}.${p.year}`;
}

/** "17.12.2026, 14:05" */
export function formatDateTime(value: string | Date | null | undefined, timeZone = "Asia/Tashkent"): string {
  if (!value) return "—";
  const p = parts(value, timeZone);
  return `${p.day}.${p.month}.${p.year}, ${p.hour === "24" ? "00" : p.hour}:${p.minute}`;
}

/** "17-dekabr, 2026" */
export function formatDateLong(value: string | Date, timeZone = "Asia/Tashkent"): string {
  const p = parts(value, timeZone);
  return `${Number(p.day)}-${MONTHS_LONG[Number(p.month) - 1]}, ${p.year}`;
}

/** "2026-12-01" -> "Dek 2026" */
export function formatMonthShort(isoDate: string): string {
  const [y, m] = isoDate.split("-");
  return `${MONTHS_SHORT[Number(m) - 1]} ${y}`;
}

/** Today's calendar date (YYYY-MM-DD) in the given timezone. */
export function todayIn(timeZone = "Asia/Tashkent", now: Date = new Date()): string {
  const p = parts(now, timeZone);
  return `${p.year}-${p.month}-${p.day}`;
}

export function addDays(isoDate: string, days: number): string {
  const d = toDate(isoDate);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function daysBetween(fromIso: string, toIso: string): number {
  return Math.round((toDate(toIso).getTime() - toDate(fromIso).getTime()) / 86_400_000);
}
