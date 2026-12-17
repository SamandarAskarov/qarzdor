import { addDays } from "./format";

export type RangePreset = "today" | "7d" | "30d" | "month" | "custom" | "all";

export const RANGE_LABELS: Record<RangePreset, string> = {
  today: "Bugun",
  "7d": "Oxirgi 7 kun",
  "30d": "Oxirgi 30 kun",
  month: "Shu oy",
  custom: "Boshqa davr",
  all: "Barcha vaqt",
};

export interface DateRange {
  preset: RangePreset;
  from: string | null; // inclusive YYYY-MM-DD
  to: string | null; // inclusive YYYY-MM-DD
}

const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** Resolves a preset (or custom from/to) against "today" in the company timezone. */
export function resolveRange(
  preset: string | undefined,
  from: string | undefined,
  to: string | undefined,
  today: string,
  fallback: RangePreset = "30d",
): DateRange {
  const p = (preset && preset in RANGE_LABELS ? preset : fallback) as RangePreset;
  switch (p) {
    case "today":
      return { preset: p, from: today, to: today };
    case "7d":
      return { preset: p, from: addDays(today, -6), to: today };
    case "30d":
      return { preset: p, from: addDays(today, -29), to: today };
    case "month":
      return { preset: p, from: `${today.slice(0, 8)}01`, to: today };
    case "all":
      return { preset: p, from: null, to: null };
    case "custom": {
      const f = from && ISO.test(from) ? from : addDays(today, -29);
      const t = to && ISO.test(to) ? to : today;
      return f <= t ? { preset: p, from: f, to: t } : { preset: p, from: t, to: f };
    }
  }
}

/** UTC offset for the supported Uzbekistan timezones (no DST since 1992). */
export function tzOffset(timeZone: string): string {
  return timeZone === "Asia/Tashkent" || timeZone === "Asia/Samarkand" ? "+05:00" : "+00:00";
}

/** Converts an inclusive local date range to [startISO, endExclusiveISO) timestamps. */
export function rangeToTimestamps(range: DateRange, timeZone: string): { gte: string | null; lt: string | null } {
  const off = tzOffset(timeZone);
  return {
    gte: range.from ? `${range.from}T00:00:00${off}` : null,
    lt: range.to ? `${addDays(range.to, 1)}T00:00:00${off}` : null,
  };
}
