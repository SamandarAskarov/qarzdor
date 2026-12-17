/**
 * Integration-test harness: runs the real Supabase migrations inside PGlite
 * (Postgres compiled to WASM) with a minimal stub of Supabase's `auth` schema
 * and roles, so RLS policies and RPCs are exercised exactly as written.
 *
 * TEST FIXTURES ONLY - every e-mail uses the reserved `.test` TLD.
 */
import { PGlite, type Transaction } from "@electric-sql/pglite";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";

const SUPABASE_STUB = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
  create schema auth;
  create table auth.users (
    id uuid primary key,
    email text not null,
    raw_user_meta_data jsonb not null default '{}'::jsonb
  );
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
  $$;
  grant usage on schema auth to anon, authenticated, service_role;
  grant execute on function auth.uid() to anon, authenticated, service_role;
`;

export async function createTestDb(): Promise<PGlite> {
  const db = new PGlite();
  await db.exec(SUPABASE_STUB);
  const dir = join(__dirname, "..", "..", "supabase", "migrations");
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
    await db.exec(readFileSync(join(dir, file), "utf8"));
  }
  return db;
}

export async function createUser(db: PGlite, email: string, fullName = "Test User"): Promise<string> {
  const id = randomUUID();
  await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`, [
    id,
    email,
    JSON.stringify({ full_name: fullName }),
  ]);
  return id;
}

/** Run `fn` as an authenticated Supabase user (RLS enforced). Rolls back on error. */
export async function asUser<T>(db: PGlite, userId: string, fn: (tx: Transaction) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [userId]);
    await tx.exec(`set local role authenticated`);
    return fn(tx);
  });
}

/** Run `fn` as the service role (used by webhook / cron code paths). */
export async function asService<T>(db: PGlite, fn: (tx: Transaction) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.exec(`set local role service_role`);
    return fn(tx);
  });
}

export async function createCompanyFor(db: PGlite, userId: string, name: string): Promise<string> {
  return asUser(db, userId, async (tx) => {
    const r = await tx.query<{ id: string }>(
      `select public.create_company($1, 'Test Owner', '+998901234567', 'wholesale', 'uz', 'Asia/Tashkent') as id`,
      [name],
    );
    return r.rows[0]!.id;
  });
}

/** Like expectDbError, but inside an open transaction: isolates the failure in a savepoint. */
export async function expectTxError(tx: Transaction, run: () => Promise<unknown>, code: string): Promise<void> {
  await tx.exec("savepoint expect_error");
  try {
    await run();
  } catch (e) {
    await tx.exec("rollback to savepoint expect_error");
    const msg = e instanceof Error ? e.message : String(e);
    if (!msg.includes(code)) throw new Error(`Expected error ${code}, got: ${msg}`);
    return;
  }
  await tx.exec("release savepoint expect_error");
  throw new Error(`Expected error ${code}, but the operation succeeded`);
}

export async function expectDbError(p: Promise<unknown>, code: string): Promise<void> {
  try {
    await p;
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (!msg.includes(code)) throw new Error(`Expected error ${code}, got: ${msg}`);
    return;
  }
  throw new Error(`Expected error ${code}, but the operation succeeded`);
}
