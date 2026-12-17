import { beforeEach, describe, expect, it } from "vitest";
import { exportFilename, sanitizeCell, toCsv, toXlsx } from "@/lib/export";
import { guessMapping, MAX_IMPORT_ROWS, validateImportRows } from "@/lib/import";
import { rangeToTimestamps, resolveRange } from "@/lib/date-range";
import { clientIp, rateLimit, resetRateLimits } from "@/lib/rate-limit";

describe("CSV export", () => {
  it("neutralizes spreadsheet formula injection", () => {
    expect(sanitizeCell("=HYPERLINK(\"x\")")).toBe("'=HYPERLINK(\"x\")");
    expect(sanitizeCell("+998901234567")).toBe("'+998901234567");
    expect(sanitizeCell("-1")).toBe("'-1");
    expect(sanitizeCell("@SUM(A1)")).toBe("'@SUM(A1)");
    expect(sanitizeCell("Alisher")).toBe("Alisher");
  });

  it("writes a BOM, quotes special characters and keeps numbers raw", () => {
    const csv = toCsv(
      [{ name: 'Doʻkon "Baraka", Toshkent', amount: 1_500_000, note: null }],
      [
        { header: "Nomi", value: (r) => r.name },
        { header: "Summa", value: (r) => r.amount, numeric: true },
        { header: "Izoh", value: (r) => r.note },
      ],
    );
    expect(csv.startsWith("﻿")).toBe(true);
    expect(csv).toBe('﻿Nomi,Summa,Izoh\r\n"Doʻkon ""Baraka"", Toshkent",1500000,\r\n');
  });

  it("produces a valid xlsx workbook", async () => {
    const buf = await toXlsx([{ a: "x", n: 5 }], [{ header: "A", value: (r) => r.a }, { header: "N", value: (r) => r.n, numeric: true }], "Mijozlar");
    expect(buf.subarray(0, 2).toString()).toBe("PK"); // zip container
    expect(buf.length).toBeGreaterThan(1000);
  });

  it("builds filenames", () => {
    expect(exportFilename("qarzlar", "xlsx", "2026-12-17")).toBe("qarzlar-2026-12-17.xlsx");
  });
});

describe("customer import", () => {
  it("guesses column mapping from Uzbek / Russian / English headers", () => {
    expect(guessMapping(["F.I.Sh.", "Telefon", "Doʻkon", "Manzil", "Izoh"])).toEqual({
      fullName: 0,
      phone: 1,
      businessName: 2,
      address: 3,
      notes: 4,
    });
    expect(guessMapping(["Телефон", "ФИО"])).toEqual({ fullName: 1, phone: 0 });
    expect(guessMapping(["Name", "Phone"])).toEqual({ fullName: 0, phone: 1 });
    expect(guessMapping(["foo", "bar"])).toEqual({});
  });

  it("validates rows, reports errors and in-file duplicates, skips blank lines", () => {
    const rows = [
      ["Alisher Karimov", "+998 90 123 45 67", "Baraka"],
      ["", "", ""],
      ["B", "901234567", ""],
      ["Dilshod", "12345", ""],
      ["Aziza", "998 90 123 45 67", ""],
      ["Kamola", "", ""],
    ];
    const res = validateImportRows(rows, { fullName: 0, phone: 1, businessName: 2 });
    expect(res.map((r) => [r.rowNumber, r.status])).toEqual([
      [1, "valid"],
      [3, "invalid"],
      [4, "invalid"],
      [5, "duplicate_in_file"],
      [6, "valid"],
    ]);
    expect(res[0]!.data).toMatchObject({ fullName: "Alisher Karimov", phone: "+998 90 123 45 67", businessName: "Baraka" });
  });

  it("caps the number of processed rows", () => {
    const rows = Array.from({ length: MAX_IMPORT_ROWS + 50 }, (_, i) => [`Mijoz ${i}`]);
    expect(validateImportRows(rows, { fullName: 0 })).toHaveLength(MAX_IMPORT_ROWS);
  });
});

describe("date ranges", () => {
  const today = "2026-12-17";
  it("resolves presets", () => {
    expect(resolveRange("today", undefined, undefined, today)).toEqual({ preset: "today", from: today, to: today });
    expect(resolveRange("7d", undefined, undefined, today)).toEqual({ preset: "7d", from: "2026-12-11", to: today });
    expect(resolveRange("month", undefined, undefined, today)).toEqual({ preset: "month", from: "2026-12-01", to: today });
    expect(resolveRange("all", undefined, undefined, today)).toEqual({ preset: "all", from: null, to: null });
    expect(resolveRange("bogus", undefined, undefined, today).preset).toBe("30d");
  });
  it("normalizes custom ranges (swaps reversed, ignores invalid)", () => {
    expect(resolveRange("custom", "2026-12-10", "2026-12-01", today)).toEqual({
      preset: "custom",
      from: "2026-12-01",
      to: "2026-12-10",
    });
    expect(resolveRange("custom", "'; drop table", undefined, today)).toEqual({
      preset: "custom",
      from: "2026-11-18",
      to: today,
    });
  });
  it("converts to Tashkent-local timestamp bounds with exclusive end", () => {
    expect(rangeToTimestamps({ preset: "custom", from: "2026-12-01", to: "2026-12-31" }, "Asia/Tashkent")).toEqual({
      gte: "2026-12-01T00:00:00+05:00",
      lt: "2027-01-01T00:00:00+05:00",
    });
  });
});

describe("rate limiting", () => {
  beforeEach(() => resetRateLimits());
  it("allows up to the limit per window, then blocks until reset", () => {
    const t = 1_000_000;
    expect(rateLimit("login:1.2.3.4", 2, 60_000, t).allowed).toBe(true);
    expect(rateLimit("login:1.2.3.4", 2, 60_000, t + 1).allowed).toBe(true);
    const blocked = rateLimit("login:1.2.3.4", 2, 60_000, t + 2);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBe(60);
    expect(rateLimit("login:5.6.7.8", 2, 60_000, t + 2).allowed).toBe(true);
    expect(rateLimit("login:1.2.3.4", 2, 60_000, t + 60_000).allowed).toBe(true);
  });
  it("reads the client IP from proxy headers", () => {
    expect(clientIp(new Headers({ "x-forwarded-for": "10.0.0.1, 10.0.0.2" }))).toBe("10.0.0.1");
    expect(clientIp(new Headers({ "x-real-ip": "10.0.0.9" }))).toBe("10.0.0.9");
    expect(clientIp(new Headers())).toBe("unknown");
  });
});
