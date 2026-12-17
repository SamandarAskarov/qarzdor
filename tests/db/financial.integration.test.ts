import { randomUUID } from "node:crypto";
import type { PGlite, Transaction } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { asService, asUser, createCompanyFor, createTestDb, createUser, expectDbError, expectTxError } from "./harness";

let db: PGlite;
let ownerA: string;
let ownerB: string;
let employeeA: string;
let companyA: string;
let companyB: string;

async function addCustomer(tx: Transaction, companyId: string, name: string, phone: string | null = null) {
  const r = await tx.query<{ id: string }>(
    `insert into public.customers (company_id, full_name, phone, created_by)
     values ($1, $2, $3, auth.uid()) returning id`,
    [companyId, name, phone],
  );
  return r.rows[0]!.id;
}

async function addDebt(
  tx: Transaction,
  companyId: string,
  customerId: string,
  amount: number,
  dueOffsetDays: number | null = 30,
) {
  const r = await tx.query<{ id: string }>(
    `insert into public.debts (company_id, customer_id, title, original_amount, issued_on, due_date, created_by)
     values ($1, $2, 'Test yuk', $3, current_date - 90,
             case when $4::int is null then null else current_date + $4::int end, auth.uid())
     returning id`,
    [companyId, customerId, amount, dueOffsetDays],
  );
  return r.rows[0]!.id;
}

async function pay(tx: Transaction, debtId: string, amount: number, key: string = randomUUID()) {
  const r = await tx.query<{ id: string; amount: string }>(
    `select id, amount from public.record_payment($1, $2, 'cash', null, null, $3)`,
    [debtId, amount, key],
  );
  return r.rows[0]!;
}

async function balance(tx: Transaction, debtId: string) {
  const r = await tx.query<{ paid_amount: number; remaining_amount: number; status: string; days_overdue: number }>(
    `select paid_amount::float8 as paid_amount, remaining_amount::float8 as remaining_amount, status, days_overdue
     from public.debt_balances where id = $1`,
    [debtId],
  );
  return r.rows[0]!;
}

beforeAll(async () => {
  db = await createTestDb();
  ownerA = await createUser(db, "owner-a@qarzdor.test", "Owner A");
  ownerB = await createUser(db, "owner-b@qarzdor.test", "Owner B");
  employeeA = await createUser(db, "employee-a@qarzdor.test", "Employee A");
  companyA = await createCompanyFor(db, ownerA, "TEST Kompaniya A");
  companyB = await createCompanyFor(db, ownerB, "TEST Kompaniya B");

  const token = await asUser(db, ownerA, async (tx) => {
    const r = await tx.query<{ t: string }>(`select public.create_invitation('employee-a@qarzdor.test', 'employee') as t`);
    return r.rows[0]!.t;
  });
  await asUser(db, employeeA, (tx) => tx.query(`select public.accept_invitation($1)`, [token]));
}, 60_000);

describe("onboarding", () => {
  it("creates company, owner membership and a 14-day business trial", async () => {
    const r = await asUser(db, ownerA, (tx) =>
      tx.query<{ plan: string; status: string; role: string }>(
        `select s.plan, s.status, m.role from public.subscriptions s
         join public.company_members m on m.company_id = s.company_id where m.user_id = auth.uid()`,
      ),
    );
    expect(r.rows[0]!).toEqual({ plan: "business", status: "trialing", role: "owner" });
  });

  it("refuses a second workspace for the same user", async () => {
    await expectDbError(createCompanyFor(db, ownerA, "Ikkinchi"), "ALREADY_MEMBER");
  });
});

describe("customers and debts", () => {
  it("creates a customer and a debt with derived status 'unpaid'", async () => {
    await asUser(db, ownerA, async (tx) => {
      const c = await addCustomer(tx, companyA, "Test Mijoz 1", "+998 90 111 22 33");
      const d = await addDebt(tx, companyA, c, 1_000_000);
      const b = await balance(tx, d);
      expect(b).toMatchObject({ paid_amount: 0, remaining_amount: 1_000_000, status: "unpaid" });
    });
  });

  it("prevents duplicate active customers with the same phone", async () => {
    await asUser(db, ownerA, async (tx) => {
      await addCustomer(tx, companyA, "Dublikat 1", "+998 90 555 00 01");
      await expectTxError(tx, () => addCustomer(tx, companyA, "Dublikat 2", "998905550001"), "customers_company_phone_unique");
    });
  });

  it("does not allow changing a debt's amount after creation", async () => {
    await asUser(db, ownerA, async (tx) => {
      const c = await addCustomer(tx, companyA, "Immutable Mijoz");
      const d = await addDebt(tx, companyA, c, 500_000);
      await expectTxError(tx, () => tx.query(`update public.debts set original_amount = 1 where id = $1`, [d]), "permission denied");
    });
  });

  it("blocks deleting a customer that has financial records", async () => {
    await asUser(db, ownerA, async (tx) => {
      const c = await addCustomer(tx, companyA, "Qarzli Mijoz");
      await addDebt(tx, companyA, c, 100_000);
      await expectTxError(tx, () => tx.query(`delete from public.customers where id = $1`, [c]), "debts_customer_fk");
    });
  });
});

describe("payments", () => {
  it("records a partial payment and derives 'partially_paid'", async () => {
    await asUser(db, ownerA, async (tx) => {
      const c = await addCustomer(tx, companyA, "Qisman Mijoz");
      const d = await addDebt(tx, companyA, c, 1_000_000);
      await pay(tx, d, 400_000);
      expect(await balance(tx, d)).toMatchObject({ paid_amount: 400_000, remaining_amount: 600_000, status: "partially_paid" });
    });
  });

  it("records a full payment, derives 'paid' and excludes it from outstanding", async () => {
    await asUser(db, ownerB, async (tx) => {
      const c = await addCustomer(tx, companyB, "To'liq Mijoz");
      const d = await addDebt(tx, companyB, c, 750_000, -10); // overdue before payment
      expect((await balance(tx, d)).status).toBe("overdue");
      await pay(tx, d, 250_000);
      await pay(tx, d, 500_000);
      expect(await balance(tx, d)).toMatchObject({ remaining_amount: 0, status: "paid", days_overdue: 0 });
      const m = await tx.query<{ m: { total_outstanding: number; overdue: number } }>(`select public.dashboard_metrics() as m`);
      expect(Number(m.rows[0]!.m.total_outstanding)).toBe(0);
      expect(Number(m.rows[0]!.m.overdue)).toBe(0);
    });
  });

  it("rejects overpayment and non-positive amounts", async () => {
    await asUser(db, ownerA, async (tx) => {
      const c = await addCustomer(tx, companyA, "Ortiqcha Mijoz");
      const d = await addDebt(tx, companyA, c, 100_000);
      await pay(tx, d, 60_000);
      await expectTxError(tx, () => pay(tx, d, 40_001), "OVERPAYMENT");
      await expectTxError(tx, () => pay(tx, d, 0), "INVALID_AMOUNT");
      await expectTxError(tx, () => pay(tx, d, -5), "INVALID_AMOUNT");
    });
  });

  it("is idempotent: the same key never creates a second payment", async () => {
    await asUser(db, ownerA, async (tx) => {
      const c = await addCustomer(tx, companyA, "Idempotent Mijoz");
      const d = await addDebt(tx, companyA, c, 300_000);
      const key = randomUUID();
      const first = await pay(tx, d, 100_000, key);
      const second = await pay(tx, d, 100_000, key);
      expect(second.id).toBe(first.id);
      const n = await tx.query<{ n: number }>(`select count(*)::int as n from public.payments where debt_id = $1`, [d]);
      expect(n.rows[0]!.n).toBe(1);
      await expectTxError(tx, () => pay(tx, d, 50_000, key), "IDEMPOTENCY_CONFLICT");
    });
  });

  it("cannot be inserted or edited directly, only via RPC", async () => {
    await asUser(db, ownerA, async (tx) => {
      const c = await addCustomer(tx, companyA, "Direct Mijoz");
      const d = await addDebt(tx, companyA, c, 100_000);
      await expectTxError(tx, () =>
        tx.query(
          `insert into public.payments (company_id, debt_id, customer_id, amount, idempotency_key)
           values ($1, $2, $3, 1000, gen_random_uuid())`,
          [companyA, d, c],
        ),
        "permission denied",
      );
      const p = await pay(tx, d, 10_000);
      await expectTxError(tx, () => tx.query(`update public.payments set amount = 1 where id = $1`, [p.id]), "permission denied");
    });
  });

  it("voiding a payment restores the balance and keeps an audit trail", async () => {
    await asUser(db, ownerA, async (tx) => {
      const c = await addCustomer(tx, companyA, "Void Mijoz");
      const d = await addDebt(tx, companyA, c, 200_000);
      const p = await pay(tx, d, 200_000);
      expect((await balance(tx, d)).status).toBe("paid");
      await tx.query(`select public.void_payment($1, 'Xato kiritilgan')`, [p.id]);
      expect(await balance(tx, d)).toMatchObject({ remaining_amount: 200_000, status: "unpaid" });
      const log = await tx.query<{ action: string }>(
        `select action from public.activity_logs where entity_id = $1 order by id`,
        [p.id],
      );
      expect(log.rows.map((r) => r.action)).toEqual(["payment.recorded", "payment.voided"]);
    });
  });

  it("employees can record payments but cannot void them or edit customers", async () => {
    const { debtId, customerId } = await asUser(db, ownerA, async (tx) => {
      const c = await addCustomer(tx, companyA, "Xodim Mijoz");
      return { customerId: c, debtId: await addDebt(tx, companyA, c, 90_000) };
    });
    const p = await asUser(db, employeeA, (tx) => pay(tx, debtId, 10_000));
    await expectDbError(
      asUser(db, employeeA, (tx) => tx.query(`select public.void_payment($1, 'test sabab')`, [p.id])),
      "NOT_AUTHORIZED",
    );
    const upd = await asUser(db, employeeA, (tx) =>
      tx.query(`update public.customers set full_name = 'Hacked' where id = $1`, [customerId]),
    );
    expect(upd.affectedRows ?? 0).toBe(0);
  });
});

describe("overdue and analytics", () => {
  it("calculates overdue debt and aging buckets from remaining balances", async () => {
    const db2 = await createTestDb();
    const u = await createUser(db2, "aging@qarzdor.test");
    const cid = await createCompanyFor(db2, u, "TEST Aging");
    await asUser(db2, u, async (tx) => {
      const c = await addCustomer(tx, cid, "Aging Mijoz");
      const d1 = await addDebt(tx, cid, c, 100_000, -3); // 1-7
      await addDebt(tx, cid, c, 200_000, -20); // 8-30
      await addDebt(tx, cid, c, 300_000, -45); // 31-60
      await addDebt(tx, cid, c, 400_000, -80); // 60+
      await addDebt(tx, cid, c, 500_000, 10); // not overdue
      await addDebt(tx, cid, c, 600_000, null); // no due date
      await pay(tx, d1, 40_000);

      const m = await tx.query<{ m: Record<string, number> }>(`select public.dashboard_metrics() as m`);
      expect(Number(m.rows[0]!.m.total_outstanding)).toBe(2_060_000);
      expect(Number(m.rows[0]!.m.overdue)).toBe(960_000);
      expect(Number(m.rows[0]!.m.customers_with_debt)).toBe(1);
      expect(Number(m.rows[0]!.m.paid_today)).toBe(40_000);

      const aging = await tx.query<{ bucket: string; amount: number; debts_count: number }>(
        `select bucket, amount::float8 as amount, debts_count::int as debts_count from public.aging_report()`,
      );
      expect(aging.rows).toEqual([
        { bucket: "1-7", amount: 60_000, debts_count: 1 },
        { bucket: "8-30", amount: 200_000, debts_count: 1 },
        { bucket: "31-60", amount: 300_000, debts_count: 1 },
        { bucket: "60+", amount: 400_000, debts_count: 1 },
      ]);
    });
  });
});

describe("tenant isolation (RLS)", () => {
  it("company B cannot read, modify or pay company A's records", async () => {
    const { customerId, debtId } = await asUser(db, ownerA, async (tx) => {
      const c = await addCustomer(tx, companyA, "Maxfiy Mijoz");
      return { customerId: c, debtId: await addDebt(tx, companyA, c, 1_000) };
    });

    await asUser(db, ownerB, async (tx) => {
      const seen = await tx.query(`select id from public.customers where company_id = $1`, [companyA]);
      expect(seen.rows).toHaveLength(0);
      const seenDebts = await tx.query(`select id from public.debt_balances where company_id = $1`, [companyA]);
      expect(seenDebts.rows).toHaveLength(0);
      const seenCompany = await tx.query(`select id from public.companies where id = $1`, [companyA]);
      expect(seenCompany.rows).toHaveLength(0);
      const upd = await tx.query(`update public.customers set full_name = 'X' where id = $1`, [customerId]);
      expect(upd.affectedRows ?? 0).toBe(0);
    });

    await expectDbError(
      asUser(db, ownerB, (tx) => addCustomer(tx, companyA, "Begona")),
      "row-level security",
    );
    await expectDbError(asUser(db, ownerB, (tx) => pay(tx, debtId, 1)), "DEBT_NOT_FOUND");
    await expectDbError(
      asUser(db, ownerB, (tx) => tx.query(`select public.cancel_debt($1, 'boshqa kompaniya')`, [debtId])),
      "DEBT_NOT_FOUND",
    );
  });

  it("company B cannot attach a debt to company A's customer", async () => {
    const customerId = await asUser(db, ownerA, (tx) => addCustomer(tx, companyA, "FK Mijoz"));
    await expectDbError(asUser(db, ownerB, (tx) => addDebt(tx, companyB, customerId, 1_000)), "debts_customer_fk");
  });
});

describe("subscription limits", () => {
  it("enforces the START plan's 100-customer limit on the server", async () => {
    const db3 = await createTestDb();
    const u = await createUser(db3, "limit@qarzdor.test");
    const cid = await createCompanyFor(db3, u, "TEST Limit");
    await asService(db3, (tx) =>
      tx.query(`select public.admin_set_subscription($1, 'start', 'active', now() + interval '30 days')`, [cid]),
    );
    await asUser(db3, u, async (tx) => {
      await tx.query(
        `insert into public.customers (company_id, full_name, created_by)
         select $1, 'Limit Mijoz ' || g, auth.uid() from generate_series(1, 100) g`,
        [cid],
      );
    });
    await expectDbError(asUser(db3, u, (tx) => addCustomer(tx, cid, "101-mijoz")), "PLAN_LIMIT_CUSTOMERS");
    // START has no team seats beyond the owner
    await expectDbError(
      asUser(db3, u, (tx) => tx.query(`select public.create_invitation('x@qarzdor.test', 'admin')`)),
      "PLAN_LIMIT_MEMBERS",
    );
    // START has no Telegram reminders
    const custId = await asUser(db3, u, (tx) =>
      tx.query<{ id: string }>(`select id from public.customers limit 1`).then((r) => r.rows[0]!.id),
    );
    await expectDbError(
      asUser(db3, u, (tx) => tx.query(`select public.create_telegram_link($1)`, [custId])),
      "PLAN_FEATURE_TELEGRAM",
    );
  });

  it("makes the workspace read-only once the subscription expires", async () => {
    const db4 = await createTestDb();
    const u = await createUser(db4, "expired@qarzdor.test");
    const cid = await createCompanyFor(db4, u, "TEST Expired");
    const debtId = await asUser(db4, u, async (tx) => addDebt(tx, cid, await addCustomer(tx, cid, "E Mijoz"), 5_000));
    await asService(db4, (tx) =>
      tx.query(`update public.subscriptions set current_period_end = now() - interval '1 day' where company_id = $1`, [cid]),
    );
    await expectDbError(asUser(db4, u, (tx) => addCustomer(tx, cid, "Yangi")), "row-level security");
    await expectDbError(asUser(db4, u, (tx) => pay(tx, debtId, 1_000)), "SUBSCRIPTION_INACTIVE");
    // still readable
    const r = await asUser(db4, u, (tx) => tx.query(`select id from public.debts`));
    expect(r.rows).toHaveLength(1);
  });

  it("does not let clients change their own subscription", async () => {
    await expectDbError(
      asUser(db, ownerA, (tx) => tx.query(`update public.subscriptions set plan = 'pro'`)),
      "permission denied",
    );
    await expectDbError(
      asUser(db, ownerA, (tx) =>
        tx.query(`select public.admin_set_subscription($1, 'pro', 'active', now() + interval '1 year')`, [companyA]),
      ),
      "permission denied",
    );
  });
});

describe("telegram linking and reminders", () => {
  it("links via one-time token, deduplicates reminders and respects opt-out", async () => {
    const { customerId, debtId } = await asUser(db, ownerA, async (tx) => {
      const c = await addCustomer(tx, companyA, "Telegram Mijoz");
      return { customerId: c, debtId: await addDebt(tx, companyA, c, 500_000, -5) };
    });
    // not linked yet -> cannot send
    await expectDbError(
      asUser(db, ownerA, (tx) => tx.query(`select public.claim_reminder($1, 'overdue')`, [debtId])),
      "TELEGRAM_NOT_LINKED",
    );

    const token = await asUser(db, ownerA, (tx) =>
      tx.query<{ t: string }>(`select public.create_telegram_link($1) as t`, [customerId]).then((r) => r.rows[0]!.t),
    );
    expect(token).toMatch(/^[a-f0-9]{64}$/);

    // wrong token does nothing
    const bad = await asService(db, (tx) => tx.query(`select * from public.telegram_link_chat('nope', 42, 'x')`));
    expect(bad.rows).toHaveLength(0);

    const linked = await asService(db, (tx) =>
      tx.query<{ customer_name: string }>(`select * from public.telegram_link_chat($1, 777001, 'mijoz')`, [token]),
    );
    expect(linked.rows[0]!.customer_name).toBe("Telegram Mijoz");

    // token is single-use
    const reuse = await asService(db, (tx) => tx.query(`select * from public.telegram_link_chat($1, 999, 'x')`, [token]));
    expect(reuse.rows).toHaveLength(0);

    const claim = await asUser(db, ownerA, (tx) =>
      tx.query<{ c: { chat_id: number; remaining_amount: number } }>(`select public.claim_reminder($1, 'overdue') as c`, [debtId]),
    );
    expect(Number(claim.rows[0]!.c.chat_id)).toBe(777001);
    expect(Number(claim.rows[0]!.c.remaining_amount)).toBe(500_000);

    await expectDbError(
      asUser(db, ownerA, (tx) => tx.query(`select public.claim_reminder($1, 'overdue')`, [debtId])),
      "REMINDER_DUPLICATE",
    );

    await asService(db, (tx) => tx.query(`select public.telegram_opt_out(777001)`));
    await asService(db, (tx) => tx.query(`delete from public.notification_logs where debt_id = $1`, [debtId]));
    await expectDbError(
      asUser(db, ownerA, (tx) => tx.query(`select public.claim_reminder($1, 'overdue')`, [debtId])),
      "TELEGRAM_NOT_LINKED",
    );
  });

  it("employees and other companies cannot claim reminders", async () => {
    const debtId = await asUser(db, ownerA, async (tx) => addDebt(tx, companyA, await addCustomer(tx, companyA, "R Mijoz"), 1_000, -2));
    await expectDbError(
      asUser(db, employeeA, (tx) => tx.query(`select public.claim_reminder($1, 'overdue')`, [debtId])),
      "NOT_AUTHORIZED",
    );
    await expectDbError(
      asUser(db, ownerB, (tx) => tx.query(`select public.claim_reminder($1, 'overdue')`, [debtId])),
      "DEBT_NOT_FOUND",
    );
  });
});
