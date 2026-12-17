import { describe, expect, it } from "vitest";
import {
  addDays,
  daysBetween,
  formatCompact,
  formatDate,
  formatDateLong,
  formatDateTime,
  formatMoney,
  formatMonthShort,
  formatNumber,
  parseMoneyInput,
  todayIn,
} from "@/lib/format";

const NBSP = " ";
const plain = (s: string) => s.replaceAll(NBSP, " ");

describe("money formatting", () => {
  it("groups thousands with non-breaking spaces", () => {
    expect(plain(formatNumber(12_500_000))).toBe("12 500 000");
    expect(plain(formatNumber("1000"))).toBe("1 000");
    expect(formatNumber(999)).toBe("999");
    expect(formatNumber(0)).toBe("0");
    expect(plain(formatNumber(-1500))).toBe("-1 500");
    expect(plain(formatNumber(10n ** 15n))).toBe("1 000 000 000 000 000");
  });

  it("handles empty and invalid values safely", () => {
    expect(formatNumber(null)).toBe("0");
    expect(formatNumber(undefined)).toBe("0");
    expect(formatNumber("abc")).toBe("0");
  });

  it("formats amounts as so'm", () => {
    expect(plain(formatMoney(12_500_000))).toBe("12 500 000 soʻm");
    expect(plain(formatMoney("350000"))).toBe("350 000 soʻm");
  });

  it("compacts large values for chart axes", () => {
    expect(formatCompact(12_500_000)).toBe("12,5 mln");
    expect(formatCompact(2_000_000_000)).toBe("2 mlrd");
    expect(formatCompact(45_000)).toBe("45 ming");
    expect(formatCompact(500)).toBe("500");
  });
});

describe("parseMoneyInput", () => {
  it.each([
    ["12 500 000", 12_500_000],
    ["12 500 000", 12_500_000],
    ["12,500,000", 12_500_000],
    ["12.500.000", 12_500_000],
    ["1500000", 1_500_000],
    ["1 500 000 soʻm", 1_500_000],
    ["750000 so'm", 750_000],
    [" 42 ", 42],
  ])("parses %s", (input, expected) => {
    expect(parseMoneyInput(input)).toBe(expected);
  });

  it.each(["", "0", "-5000", "12,5", "1.5", "abc", "12 500 abc", "1,50,000"])("rejects %j", (input) => {
    expect(parseMoneyInput(input)).toBeNull();
  });

  it("accepts only positive safe integers when given numbers", () => {
    expect(parseMoneyInput(5000)).toBe(5000);
    expect(parseMoneyInput(0)).toBeNull();
    expect(parseMoneyInput(-1)).toBeNull();
    expect(parseMoneyInput(10.5)).toBeNull();
    expect(parseMoneyInput(Number.MAX_SAFE_INTEGER + 2)).toBeNull();
  });
});

describe("dates", () => {
  it("formats plain calendar dates without timezone shifts", () => {
    expect(formatDate("2026-12-17")).toBe("17.12.2026");
    expect(formatDate("2026-01-01", "America/Los_Angeles")).toBe("01.01.2026");
    expect(formatDate(null)).toBe("—");
  });

  it("formats instants in the company timezone (UTC+5)", () => {
    // 20:30 UTC on Dec 31 is already Jan 1 in Tashkent.
    expect(formatDateTime("2026-12-31T20:30:00Z")).toBe("01.01.2027, 01:30");
    expect(formatDate("2026-12-31T20:30:00Z")).toBe("01.01.2027");
  });

  it("formats long dates and months in Uzbek", () => {
    expect(formatDateLong("2026-12-17")).toBe("17-dekabr, 2026");
    expect(formatMonthShort("2026-06-01")).toBe("Iyun 2026");
  });

  it("computes today in the given timezone", () => {
    const now = new Date("2026-12-17T19:30:00Z");
    expect(todayIn("Asia/Tashkent", now)).toBe("2026-12-18");
    expect(todayIn("UTC", now)).toBe("2026-12-17");
  });

  it("does calendar arithmetic across month/year boundaries", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(addDays("2028-03-01", -1)).toBe("2028-02-29");
    expect(daysBetween("2026-12-01", "2026-12-17")).toBe(16);
    expect(daysBetween("2026-12-17", "2026-12-01")).toBe(-16);
  });
});
