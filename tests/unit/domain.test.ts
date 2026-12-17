import { describe, expect, it } from "vitest";
import { agingBucket, can, deriveDebtStatus, normalizePhone, remainingAmount, validatePaymentAmount } from "@/lib/domain";
import { canAddCustomer, effectiveStatus, hasFeature, isWritableStatus, PLANS } from "@/lib/plans";

const TODAY = "2026-12-17";

describe("debt status (mirrors the debt_balances view)", () => {
  it("new debt with no payments is unpaid", () => {
    expect(deriveDebtStatus({ originalAmount: 1_000_000, paidAmount: 0, dueDate: "2026-12-30", today: TODAY })).toBe("unpaid");
  });

  it("debt without a due date never becomes overdue", () => {
    expect(deriveDebtStatus({ originalAmount: 1_000_000, paidAmount: 0, dueDate: null, today: TODAY })).toBe("unpaid");
  });

  it("partial payment -> partially paid", () => {
    expect(deriveDebtStatus({ originalAmount: 1_000_000, paidAmount: 400_000, dueDate: "2026-12-30", today: TODAY })).toBe(
      "partially_paid",
    );
  });

  it("full payment -> paid, even after the due date", () => {
    expect(deriveDebtStatus({ originalAmount: 1_000_000, paidAmount: 1_000_000, dueDate: "2026-12-01", today: TODAY })).toBe("paid");
  });

  it("due today is not overdue yet; due yesterday is", () => {
    expect(deriveDebtStatus({ originalAmount: 500, paidAmount: 0, dueDate: TODAY, today: TODAY })).toBe("unpaid");
    expect(deriveDebtStatus({ originalAmount: 500, paidAmount: 0, dueDate: "2026-12-16", today: TODAY })).toBe("overdue");
    expect(deriveDebtStatus({ originalAmount: 500, paidAmount: 200, dueDate: "2026-12-16", today: TODAY })).toBe("overdue");
  });

  it("cancelled wins over everything", () => {
    expect(
      deriveDebtStatus({ originalAmount: 500, paidAmount: 0, dueDate: "2026-01-01", today: TODAY, cancelled: true }),
    ).toBe("cancelled");
  });

  it("remaining balance is exact and never negative", () => {
    expect(remainingAmount(12_500_000, 4_750_000)).toBe(7_750_000);
    expect(remainingAmount(1_000, 1_000)).toBe(0);
    expect(remainingAmount(1_000, 2_000)).toBe(0);
    // large values stay exact (integer so'm, no floats)
    expect(remainingAmount(999_999_999_999, 1)).toBe(999_999_999_998);
  });
});

describe("payment validation (mirrors record_payment())", () => {
  it("accepts amounts up to the remaining balance", () => {
    expect(validatePaymentAmount(1, 1000)).toBe("ok");
    expect(validatePaymentAmount(1000, 1000)).toBe("ok");
  });
  it("rejects overpayment", () => {
    expect(validatePaymentAmount(1001, 1000)).toBe("overpayment");
    expect(validatePaymentAmount(1, 0)).toBe("overpayment");
  });
  it("rejects zero, negative and fractional amounts", () => {
    expect(validatePaymentAmount(0, 1000)).toBe("invalid");
    expect(validatePaymentAmount(-5, 1000)).toBe("invalid");
    expect(validatePaymentAmount(10.5, 1000)).toBe("invalid");
    expect(validatePaymentAmount(Number.NaN, 1000)).toBe("invalid");
  });
});

describe("aging buckets", () => {
  it.each([
    [0, null],
    [-3, null],
    [1, "1-7"],
    [7, "1-7"],
    [8, "8-30"],
    [30, "8-30"],
    [31, "31-60"],
    [60, "31-60"],
    [61, "60+"],
    [400, "60+"],
  ])("%i days -> %s", (days, bucket) => {
    expect(agingBucket(days)).toBe(bucket);
  });
});

describe("phone normalization", () => {
  it("keeps digits only, like the DB generated column", () => {
    expect(normalizePhone("+998 (90) 123-45-67")).toBe("998901234567");
    expect(normalizePhone(null)).toBe("");
  });
});

describe("role permissions", () => {
  it("owner can do everything including billing and team", () => {
    expect(can("owner", "billing.manage")).toBe(true);
    expect(can("owner", "team.manage")).toBe(true);
  });
  it("admin manages data but not billing/team", () => {
    expect(can("admin", "payments.void")).toBe(true);
    expect(can("admin", "team.manage")).toBe(false);
    expect(can("admin", "billing.manage")).toBe(false);
  });
  it("employee can only create records", () => {
    expect(can("employee", "payments.create")).toBe(true);
    expect(can("employee", "debts.create")).toBe(true);
    expect(can("employee", "payments.void")).toBe(false);
    expect(can("employee", "debts.cancel")).toBe(false);
    expect(can("employee", "data.export")).toBe(false);
    expect(can("employee", "reports.view")).toBe(false);
  });
  it("no role -> no permissions", () => {
    expect(can(null, "customers.create")).toBe(false);
  });
});

describe("plans and subscription rules", () => {
  it("prices match the published plans", () => {
    expect(PLANS.start.priceMonthly).toBe(99_000);
    expect(PLANS.business.priceMonthly).toBe(199_000);
    expect(PLANS.pro.priceMonthly).toBe(349_000);
  });

  it("START is limited to 100 customers; others unlimited", () => {
    expect(canAddCustomer("start", 99)).toBe(true);
    expect(canAddCustomer("start", 100)).toBe(false);
    expect(canAddCustomer("business", 100_000)).toBe(true);
  });

  it("member limits: owner + 3 employees on BUSINESS, + 10 on PRO", () => {
    expect(PLANS.start.limits.maxMembers).toBe(1);
    expect(PLANS.business.limits.maxMembers).toBe(4);
    expect(PLANS.pro.limits.maxMembers).toBe(11);
  });

  it("Telegram and import/export need BUSINESS or higher and a live subscription", () => {
    expect(hasFeature("start", "active", "telegram")).toBe(false);
    expect(hasFeature("business", "active", "telegram")).toBe(true);
    expect(hasFeature("business", "trialing", "importExport")).toBe(true);
    expect(hasFeature("pro", "expired", "telegram")).toBe(false);
    expect(hasFeature("pro", "canceled", "advancedReports")).toBe(false);
  });

  it("a lapsed period is treated as expired (read-only)", () => {
    const now = new Date("2026-12-17T10:00:00Z");
    expect(effectiveStatus("active", "2026-12-17T09:59:59Z", now)).toBe("expired");
    expect(effectiveStatus("trialing", "2026-12-31T00:00:00Z", now)).toBe("trialing");
    expect(effectiveStatus("canceled", "2026-12-31T00:00:00Z", now)).toBe("canceled");
    expect(isWritableStatus("expired")).toBe(false);
    expect(isWritableStatus("past_due")).toBe(true);
  });
});
