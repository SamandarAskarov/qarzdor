import { NextResponse, type NextRequest } from "next/server";
import { authorize, ForbiddenError } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { DEBT_STATUS_LABELS, PAYMENT_METHOD_LABELS, type DebtStatus, type PaymentMethod } from "@/lib/domain";
import { formatDate, formatDateTime, todayIn } from "@/lib/format";
import { rangeToTimestamps, resolveRange } from "@/lib/date-range";
import { hasFeature } from "@/lib/plans";
import { exportFilename, toCsv, toXlsx, type Column } from "@/lib/export";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { num } from "@/lib/types";

export const dynamic = "force-dynamic";

const MAX_ROWS = 50_000;

type Row = Record<string, unknown>;
const s = (v: unknown) => (v === null || v === undefined ? "" : String(v));

/**
 * Exports are generated with the caller's own Supabase session, so RLS limits
 * every row to the caller's company. Permission + plan are checked first.
 */
export async function GET(request: NextRequest, ctxParams: RouteContext<"/api/export/[entity]">) {
  const { entity } = await ctxParams.params;
  const format = request.nextUrl.searchParams.get("format") === "xlsx" ? "xlsx" : "csv";

  let ctx;
  try {
    ctx = await authorize("data.export");
    if (format === "xlsx" && !hasFeature(ctx.subscription.plan, ctx.subscription.status, "importExport")) {
      throw new ForbiddenError("Excel eksport BUSINESS va PRO tariflarida mavjud.");
    }
  } catch (e) {
    const msg = e instanceof ForbiddenError ? e.message : "Ruxsat yoʻq";
    return NextResponse.json({ error: msg }, { status: 403 });
  }

  const rl = rateLimit(`export:${ctx.userId}:${clientIp(request.headers)}`, 20, 60_000);
  if (!rl.allowed) return NextResponse.json({ error: "Juda koʻp soʻrov" }, { status: 429 });

  const tz = ctx.company.timezone;
  const today = todayIn(tz);
  const sp = request.nextUrl.searchParams;
  const supabase = await createClient();

  let rows: Row[] = [];
  let columns: Column<Row>[] = [];
  let base = entity;

  if (entity === "customers") {
    const { data, error } = await supabase
      .from("customer_balances")
      .select("full_name, phone, business_name, address, notes, total_debt, total_paid, remaining_amount, overdue_amount, archived_at, created_at")
      .order("full_name")
      .limit(MAX_ROWS);
    if (error) return NextResponse.json({ error: "Eksportda xatolik" }, { status: 500 });
    rows = data ?? [];
    base = "mijozlar";
    columns = [
      { header: "F.I.Sh.", value: (r) => s(r.full_name), width: 28 },
      { header: "Telefon", value: (r) => s(r.phone), width: 18 },
      { header: "Firma", value: (r) => s(r.business_name), width: 22 },
      { header: "Manzil", value: (r) => s(r.address), width: 28 },
      { header: "Izoh", value: (r) => s(r.notes), width: 28 },
      { header: "Jami qarz (soʻm)", value: (r) => num(r.total_debt), numeric: true },
      { header: "Toʻlangan (soʻm)", value: (r) => num(r.total_paid), numeric: true },
      { header: "Qoldiq (soʻm)", value: (r) => num(r.remaining_amount), numeric: true },
      { header: "Muddati oʻtgan (soʻm)", value: (r) => num(r.overdue_amount), numeric: true },
      { header: "Holat", value: (r) => (r.archived_at ? "Arxivda" : "Faol") },
      { header: "Qoʻshilgan sana", value: (r) => formatDate(s(r.created_at), tz) },
    ];
  } else if (entity === "debts") {
    let q = supabase
      .from("debt_balances")
      .select("customer_name, customer_phone, title, original_amount, paid_amount, remaining_amount, issued_on, due_date, status, days_overdue")
      .order("issued_on", { ascending: false })
      .limit(MAX_ROWS);
    const status = sp.get("status");
    if (status === "open") q = q.gt("remaining_amount", 0);
    else if (status && status in DEBT_STATUS_LABELS) q = q.eq("status", status);
    const customer = sp.get("customer");
    if (customer && /^[0-9a-f-]{36}$/i.test(customer)) q = q.eq("customer_id", customer);
    const from = sp.get("from");
    const to = sp.get("to");
    if (from && /^\d{4}-\d{2}-\d{2}$/.test(from)) q = q.gte("issued_on", from);
    if (to && /^\d{4}-\d{2}-\d{2}$/.test(to)) q = q.lte("issued_on", to);
    const { data, error } = await q;
    if (error) return NextResponse.json({ error: "Eksportda xatolik" }, { status: 500 });
    rows = data ?? [];
    base = "qarzlar";
    columns = [
      { header: "Mijoz", value: (r) => s(r.customer_name), width: 26 },
      { header: "Telefon", value: (r) => s(r.customer_phone), width: 18 },
      { header: "Qarz", value: (r) => s(r.title), width: 30 },
      { header: "Asl summa (soʻm)", value: (r) => num(r.original_amount), numeric: true },
      { header: "Toʻlangan (soʻm)", value: (r) => num(r.paid_amount), numeric: true },
      { header: "Qoldiq (soʻm)", value: (r) => num(r.remaining_amount), numeric: true },
      { header: "Berilgan sana", value: (r) => formatDate(s(r.issued_on)) },
      { header: "Muddat", value: (r) => (r.due_date ? formatDate(s(r.due_date)) : "") },
      { header: "Holat", value: (r) => DEBT_STATUS_LABELS[r.status as DebtStatus] ?? s(r.status) },
      { header: "Kechikish (kun)", value: (r) => num(r.days_overdue), numeric: true },
    ];
  } else if (entity === "payments") {
    const range = resolveRange(sp.get("range") ?? undefined, sp.get("from") ?? undefined, sp.get("to") ?? undefined, today, "30d");
    const { gte, lt } = rangeToTimestamps(range, tz);
    let q = supabase
      .from("payments")
      .select("paid_at, amount, payment_method, note, customers(full_name), debts(title)")
      .is("voided_at", null)
      .order("paid_at", { ascending: false })
      .limit(MAX_ROWS);
    if (gte) q = q.gte("paid_at", gte);
    if (lt) q = q.lt("paid_at", lt);
    const method = sp.get("method");
    if (method === "cash" || method === "bank_transfer" || method === "other") q = q.eq("payment_method", method);
    const { data, error } = await q;
    if (error) return NextResponse.json({ error: "Eksportda xatolik" }, { status: 500 });
    rows = (data ?? []) as Row[];
    base = "tolovlar";
    columns = [
      { header: "Sana", value: (r) => formatDateTime(s(r.paid_at), tz), width: 18 },
      { header: "Mijoz", value: (r) => s((r.customers as { full_name?: string } | null)?.full_name), width: 26 },
      { header: "Qarz", value: (r) => s((r.debts as { title?: string } | null)?.title), width: 30 },
      { header: "Summa (soʻm)", value: (r) => num(r.amount), numeric: true },
      { header: "Usul", value: (r) => PAYMENT_METHOD_LABELS[r.payment_method as PaymentMethod] ?? "" },
      { header: "Izoh", value: (r) => s(r.note), width: 28 },
    ];
  } else {
    return NextResponse.json({ error: "Notoʻgʻri eksport turi" }, { status: 404 });
  }

  const filename = exportFilename(base, format, today);
  const headers = {
    "Content-Disposition": `attachment; filename="${filename}"`,
    "Cache-Control": "no-store",
  };
  if (format === "xlsx") {
    const buf = await toXlsx(rows, columns, base);
    return new NextResponse(new Uint8Array(buf), {
      headers: { ...headers, "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" },
    });
  }
  return new NextResponse(toCsv(rows, columns), { headers: { ...headers, "Content-Type": "text/csv; charset=utf-8" } });
}
