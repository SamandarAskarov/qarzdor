import { customerSchema } from "./validation";
import { normalizePhone } from "./domain";

/** Customer import: column mapping + validation (pure, shared by client & server). */

export const IMPORT_FIELDS = [
  { key: "fullName", label: "F.I.Sh.", required: true },
  { key: "phone", label: "Telefon", required: false },
  { key: "businessName", label: "Firma / doʻkon", required: false },
  { key: "address", label: "Manzil", required: false },
  { key: "notes", label: "Izoh", required: false },
] as const;

export type ImportField = (typeof IMPORT_FIELDS)[number]["key"];
export type ColumnMapping = Partial<Record<ImportField, number>>; // field -> column index

export const MAX_IMPORT_ROWS = 2000;

const SYNONYMS: Record<ImportField, string[]> = {
  fullName: ["fish", "f.i.sh", "ism", "ismi", "mijoz", "name", "full name", "fullname", "фио", "имя", "клиент", "full_name"],
  phone: ["telefon", "tel", "phone", "raqam", "телефон", "номер", "mobile"],
  businessName: ["firma", "dokon", "doʻkon", "do'kon", "kompaniya", "company", "business", "магазин", "фирма", "компания", "business_name"],
  address: ["manzil", "address", "адрес"],
  notes: ["izoh", "note", "notes", "comment", "примечание", "комментарий"],
};

function norm(h: string): string {
  return h.trim().toLowerCase().replace(/[ʻʼ'`’]/g, "'").replace(/\s+/g, " ");
}

/** Guesses which column holds which field from header names. */
export function guessMapping(headers: string[]): ColumnMapping {
  const mapping: ColumnMapping = {};
  const used = new Set<number>();
  for (const field of IMPORT_FIELDS) {
    const idx = headers.findIndex((h, i) => {
      if (used.has(i)) return false;
      const n = norm(h);
      return SYNONYMS[field.key].some((s) => n === s || n.includes(s));
    });
    if (idx >= 0) {
      mapping[field.key] = idx;
      used.add(idx);
    }
  }
  return mapping;
}

export interface ImportRowResult {
  rowNumber: number; // 1-based, excluding the header row
  status: "valid" | "invalid" | "duplicate_in_file";
  data?: { fullName: string; phone?: string; businessName?: string; address?: string; notes?: string };
  errors?: string[];
}

export function validateImportRows(rows: string[][], mapping: ColumnMapping): ImportRowResult[] {
  const seenPhones = new Set<string>();
  const results: ImportRowResult[] = [];
  rows.slice(0, MAX_IMPORT_ROWS).forEach((row, i) => {
    const get = (f: ImportField) => {
      const idx = mapping[f];
      return idx === undefined ? undefined : (row[idx] ?? "").toString().trim() || undefined;
    };
    const candidate = {
      fullName: get("fullName") ?? "",
      phone: get("phone"),
      businessName: get("businessName"),
      address: get("address"),
      notes: get("notes"),
    };
    // skip fully empty lines
    if (Object.values(candidate).every((v) => !v)) return;

    const parsed = customerSchema.safeParse(candidate);
    if (!parsed.success) {
      results.push({ rowNumber: i + 1, status: "invalid", errors: parsed.error.issues.map((x) => x.message) });
      return;
    }
    const phone = normalizePhone(parsed.data.phone);
    if (phone) {
      if (seenPhones.has(phone)) {
        results.push({ rowNumber: i + 1, status: "duplicate_in_file", data: parsed.data, errors: ["Faylda takrorlangan telefon"] });
        return;
      }
      seenPhones.add(phone);
    }
    results.push({ rowNumber: i + 1, status: "valid", data: parsed.data });
  });
  return results;
}
