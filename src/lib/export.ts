/**
 * CSV / XLSX serialization for exports.
 * CSV cells are protected against spreadsheet formula injection.
 */

export interface Column<T> {
  header: string;
  value: (row: T) => string | number | null | undefined;
  /** numeric columns are written as numbers in XLSX */
  numeric?: boolean;
  width?: number;
}

/** Neutralize values Excel/Sheets would evaluate as formulas (=, +, -, @, tab, CR). */
export function sanitizeCell(value: string): string {
  return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
}

function csvEscape(value: string): string {
  return /[",\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

export function toCsv<T>(rows: T[], columns: Column<T>[]): string {
  const lines = [columns.map((c) => csvEscape(c.header)).join(",")];
  for (const row of rows) {
    lines.push(
      columns
        .map((c) => {
          const v = c.value(row);
          if (v === null || v === undefined) return "";
          if (typeof v === "number") return String(v);
          return csvEscape(sanitizeCell(v));
        })
        .join(","),
    );
  }
  // BOM so Excel opens UTF-8 (oʻ, gʻ) correctly.
  return `﻿${lines.join("\r\n")}\r\n`;
}

export async function toXlsx<T>(rows: T[], columns: Column<T>[], sheetName: string): Promise<Buffer> {
  const { default: ExcelJS } = await import("exceljs");
  const wb = new ExcelJS.Workbook();
  wb.creator = "QARZDOR";
  const ws = wb.addWorksheet(sheetName.slice(0, 31));
  ws.columns = columns.map((c) => ({ header: c.header, width: c.width ?? 20 }));
  ws.getRow(1).font = { bold: true };
  ws.views = [{ state: "frozen", ySplit: 1 }];
  for (const row of rows) {
    ws.addRow(
      columns.map((c) => {
        const v = c.value(row);
        if (v === null || v === undefined) return null;
        if (c.numeric) return Number(v);
        return typeof v === "string" ? sanitizeCell(v) : v;
      }),
    );
  }
  columns.forEach((c, i) => {
    if (c.numeric) ws.getColumn(i + 1).numFmt = "#,##0";
  });
  const buf = await wb.xlsx.writeBuffer();
  return Buffer.from(buf as ArrayBuffer);
}

export function exportFilename(base: string, ext: "csv" | "xlsx", date: string): string {
  return `${base}-${date}.${ext}`;
}
