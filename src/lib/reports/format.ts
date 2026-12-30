import {
  formatDateShort,
  formatDateTimeShort,
  formatIDR,
  formatNumber,
} from "@/lib/format";
import type {
  ReportCellValue,
  ReportColumn,
  ReportResult,
  ReportTable,
} from "./types";

/** Format nilai sel laporan menjadi teks tampilan Indonesia. */
export function formatReportCellValue(
  column: ReportColumn,
  value: ReportCellValue | undefined,
): string {
  if (value === null || value === undefined || value === "") return "-";

  if (column.format === "idr") {
    const numeric = typeof value === "number" ? value : Number(value);
    return Number.isFinite(numeric) ? formatIDR(numeric) : String(value);
  }

  if (column.format === "number") {
    const numeric = typeof value === "number" ? value : Number(value);
    return Number.isFinite(numeric) ? formatNumber(numeric) : String(value);
  }

  if (column.format === "date" || column.format === "datetime") {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return String(value);
    return column.format === "date"
      ? formatDateShort(date)
      : formatDateTimeShort(date);
  }

  if (typeof value === "number") return formatNumber(value);
  return String(value);
}

/** Nilai sel baris total; kolom pertama memakai label total. */
export function formatReportFooterCell(
  table: ReportTable,
  column: ReportColumn,
  columnIndex: number,
): string {
  if (!table.footer) return "";
  if (columnIndex === 0) return table.footerLabel ?? "TOTAL";
  return formatReportCellValue(column, table.footer[column.key] ?? null);
}

/** Nama file export, mis. Laporan-stok-tersedia_2026-12-23.xlsx */
export function reportFileName(
  result: ReportResult,
  extension: "xlsx" | "pdf",
): string {
  const slug = result.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  const now = new Date();
  const stamp = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("-");
  return `Laporan-${slug || result.id}_${stamp}.${extension}`;
}

/** Normalisasi teks agar aman dirender font standar jsPDF (WinAnsi). */
export function pdfSafeText(value: string): string {
  return value
    .replace(/\u00a0/g, " ")
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u2192/g, "->")
    .replace(/\u00b7/g, "|")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/\u2026/g, "...");
}
