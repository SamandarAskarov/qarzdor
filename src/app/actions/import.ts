"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import Papa from "papaparse";
import { authorize } from "@/lib/auth";
import { safeAction } from "@/lib/action";
import { createClient } from "@/lib/supabase/server";
import { dbErrorMessage, type ActionResult } from "@/lib/errors";
import { normalizePhone } from "@/lib/domain";
import { PLANS } from "@/lib/plans";
import { MAX_IMPORT_ROWS } from "@/lib/import";
import { customerSchema } from "@/lib/validation";

const MAX_FILE_BYTES = 2 * 1024 * 1024;

export interface ParsedFile {
  headers: string[];
  rows: string[][];
  truncated: boolean;
}

/** Step 1: parse an uploaded CSV/XLSX into a header row + string cells. Nothing is saved. */
export async function parseImportFileAction(formData: FormData): Promise<ActionResult<ParsedFile>> {
  return safeAction(async () => {
    await authorize("data.import", { write: true, feature: "importExport" });
    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0) return { ok: false, error: "Fayl tanlang." };
    if (file.size > MAX_FILE_BYTES) return { ok: false, error: "Fayl hajmi 2 MB dan oshmasin." };
    const name = file.name.toLowerCase();

    let table: string[][] = [];
    if (name.endsWith(".csv")) {
      const text = (await file.text()).replace(/^﻿/, "");
      const parsed = Papa.parse<string[]>(text, { skipEmptyLines: "greedy" });
      table = parsed.data.map((r) => r.map((c) => String(c ?? "")));
    } else if (name.endsWith(".xlsx")) {
      const { default: ExcelJS } = await import("exceljs");
      const wb = new ExcelJS.Workbook();
      try {
        await wb.xlsx.load(await file.arrayBuffer());
      } catch {
        return { ok: false, error: "Excel faylni oʻqib boʻlmadi." };
      }
      const ws = wb.worksheets[0];
      if (!ws) return { ok: false, error: "Faylda varaq topilmadi." };
      ws.eachRow({ includeEmpty: false }, (row) => {
        const cells: string[] = [];
        const count = row.cellCount;
        for (let i = 1; i <= count; i++) cells.push(row.getCell(i).text ?? "");
        table.push(cells);
      });
    } else {
      return { ok: false, error: "Faqat .csv yoki .xlsx fayllar qabul qilinadi." };
    }

    if (table.length < 2) return { ok: false, error: "Faylda sarlavha va kamida bitta qator boʻlishi kerak." };
    const [headers, ...rows] = table as [string[], ...string[][]];
    return {
      ok: true,
      data: {
        headers: headers.map((h, i) => h.trim() || `Ustun ${i + 1}`),
        rows: rows.slice(0, MAX_IMPORT_ROWS),
        truncated: rows.length > MAX_IMPORT_ROWS,
      },
    };
  });
}

const importSchema = z.array(customerSchema).min(1).max(MAX_IMPORT_ROWS);

/**
 * Step 2: save validated rows. Re-validates everything, skips phones that already
 * exist in the company, and refuses to exceed the plan's customer limit.
 */
export async function importCustomersAction(
  rows: unknown,
): Promise<ActionResult<{ created: number; skippedExisting: number }>> {
  return safeAction(async () => {
    const ctx = await authorize("data.import", { write: true, feature: "importExport" });
    const parsed = importSchema.safeParse(rows);
    if (!parsed.success) return { ok: false, error: "Maʼlumotlarda xatolik bor. Qayta tekshiring." };

    const supabase = await createClient();
    const { data: existing, error: exErr } = await supabase
      .from("customers")
      .select("phone_normalized")
      .is("archived_at", null)
      .neq("phone_normalized", "")
      .limit(100_000);
    if (exErr) return { ok: false, error: dbErrorMessage(exErr) };
    const existingPhones = new Set((existing ?? []).map((r) => r.phone_normalized as string));

    const seen = new Set<string>();
    const toInsert = [];
    let skippedExisting = 0;
    for (const c of parsed.data) {
      const p = normalizePhone(c.phone);
      if (p && (existingPhones.has(p) || seen.has(p))) {
        skippedExisting++;
        continue;
      }
      if (p) seen.add(p);
      toInsert.push({
        company_id: ctx.company.id,
        created_by: ctx.userId,
        full_name: c.fullName,
        phone: c.phone ?? null,
        business_name: c.businessName ?? null,
        address: c.address ?? null,
        notes: c.notes ?? null,
      });
    }
    if (toInsert.length === 0) return { ok: true, data: { created: 0, skippedExisting }, message: "Yangi mijoz topilmadi." };

    const limit = PLANS[ctx.subscription.plan].limits.maxCustomers;
    if (limit !== null) {
      const { count } = await supabase.from("customers").select("id", { count: "exact", head: true }).is("archived_at", null);
      if ((count ?? 0) + toInsert.length > limit) {
        return {
          ok: false,
          error: `Tarif chegarasi: ${limit} ta mijoz. Hozir ${count ?? 0} ta bor, ${toInsert.length} ta qoʻshib boʻlmaydi.`,
        };
      }
    }

    let created = 0;
    for (let i = 0; i < toInsert.length; i += 500) {
      const batch = toInsert.slice(i, i + 500);
      const { error } = await supabase.from("customers").insert(batch);
      if (error) {
        return {
          ok: false,
          error: `${created} ta mijoz saqlandi, keyingi qismda xato: ${dbErrorMessage(error)}`,
        };
      }
      created += batch.length;
    }

    revalidatePath("/dashboard", "layout");
    return {
      ok: true,
      data: { created, skippedExisting },
      message: `${created} ta mijoz import qilindi${skippedExisting ? `, ${skippedExisting} ta takroriy oʻtkazib yuborildi` : ""}.`,
    };
  });
}
