import { describe, expect, it } from "vitest";
import {
  customerSchema,
  debtSchema,
  fieldErrors,
  moneySchema,
  normalizeUzPhone,
  paymentSchema,
  registerSchema,
} from "@/lib/validation";

const UUID = "3f1c9a52-6a43-4b8e-9d0e-0c6f3b8a1e21";

describe("normalizeUzPhone", () => {
  it.each([
    ["+998 90 123 45 67", "+998 90 123 45 67"],
    ["998901234567", "+998 90 123 45 67"],
    ["901234567", "+998 90 123 45 67"],
    ["(90) 123-45-67", "+998 90 123 45 67"],
  ])("%s -> %s", (input, expected) => {
    expect(normalizeUzPhone(input)).toBe(expected);
  });

  it.each(["12345", "+7 912 345 67 89", "99890123456", ""])("rejects %j", (input) => {
    expect(normalizeUzPhone(input)).toBeNull();
  });
});

describe("moneySchema", () => {
  it("parses formatted amounts to integer so'm", () => {
    expect(moneySchema.parse("12 500 000")).toBe(12_500_000);
    expect(moneySchema.parse(5000)).toBe(5000);
  });
  it("rejects zero, negative, fractional and huge amounts", () => {
    for (const v of ["0", "-100", "10,5", "abc", 2_000_000_000_000]) {
      expect(moneySchema.safeParse(v).success).toBe(false);
    }
  });
});

describe("customerSchema", () => {
  it("requires a name and normalizes optional phone", () => {
    const r = customerSchema.parse({ fullName: "  Alisher Karimov ", phone: "901234567", notes: "" });
    expect(r).toEqual({
      fullName: "Alisher Karimov",
      phone: "+998 90 123 45 67",
      businessName: undefined,
      address: undefined,
      notes: undefined,
    });
  });
  it("rejects invalid phone and short names", () => {
    expect(customerSchema.safeParse({ fullName: "A" }).success).toBe(false);
    expect(customerSchema.safeParse({ fullName: "Alisher", phone: "123" }).success).toBe(false);
  });
});

describe("debtSchema", () => {
  const base = { customerId: UUID, title: "Sement 50 qop", amount: "2 500 000", issuedOn: "2026-12-17" };
  it("accepts a debt without due date", () => {
    const r = debtSchema.parse(base);
    expect(r.amount).toBe(2_500_000);
    expect(r.dueDate).toBeUndefined();
  });
  it("rejects a due date before the issue date", () => {
    const r = debtSchema.safeParse({ ...base, dueDate: "2026-12-01" });
    expect(r.success).toBe(false);
    if (!r.success) expect(fieldErrors(r.error).dueDate).toBeDefined();
  });
  it("rejects a non-uuid customer (company/customer ids are never trusted blindly)", () => {
    expect(debtSchema.safeParse({ ...base, customerId: "1" }).success).toBe(false);
  });
});

describe("paymentSchema", () => {
  const base = { debtId: UUID, amount: "100 000", method: "cash", idempotencyKey: UUID };
  it("accepts a valid cash payment", () => {
    const r = paymentSchema.parse(base);
    expect(r.amount).toBe(100_000);
    expect(r.paidAt).toBeUndefined();
  });
  it("requires an idempotency key", () => {
    expect(paymentSchema.safeParse({ ...base, idempotencyKey: undefined }).success).toBe(false);
  });
  it("rejects unknown methods, zero amounts and future dates", () => {
    expect(paymentSchema.safeParse({ ...base, method: "card" }).success).toBe(false);
    expect(paymentSchema.safeParse({ ...base, amount: "0" }).success).toBe(false);
    const future = new Date(Date.now() + 86_400_000).toISOString();
    expect(paymentSchema.safeParse({ ...base, paidAt: future }).success).toBe(false);
  });
});

describe("registerSchema", () => {
  const base = {
    fullName: "Dilshod",
    email: "Owner@Example.TEST",
    password: "secret123",
    confirmPassword: "secret123",
    acceptTerms: true,
  };
  it("lower-cases email", () => {
    expect(registerSchema.parse(base).email).toBe("owner@example.test");
  });
  it("requires matching passwords, a digit, and accepted terms", () => {
    expect(registerSchema.safeParse({ ...base, confirmPassword: "other123" }).success).toBe(false);
    expect(registerSchema.safeParse({ ...base, password: "onlyletters", confirmPassword: "onlyletters" }).success).toBe(false);
    expect(registerSchema.safeParse({ ...base, acceptTerms: false }).success).toBe(false);
  });
});
