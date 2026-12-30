// ---------------------------------------------------------------------------
// Tipe bersama untuk modul Laporan & Export (aman dipakai server & client)
// ---------------------------------------------------------------------------

export type ReportId =
  | "stock"
  | "valuation"
  | "stock-in"
  | "stock-out"
  | "adjustment"
  | "store-requests"
  | "top-products"
  | "monthly-usage"
  | "borrowing"
  | "debt";

export type ReportCategory =
  | "Persediaan"
  | "Store Request"
  | "Peminjaman";

export type ReportIconKey =
  | "boxes"
  | "landmark"
  | "inbound"
  | "outbound"
  | "sliders"
  | "clipboard"
  | "flame"
  | "calendar"
  | "exchange"
  | "coins";

export type ReportFilterKey =
  | "property"
  | "category"
  | "department"
  | "status"
  | "period";

export interface ReportStatusOption {
  value: string;
  label: string;
}

export interface ReportDefinition {
  id: ReportId;
  title: string;
  shortTitle: string;
  description: string;
  category: ReportCategory;
  icon: ReportIconKey;
  /** Filter yang relevan untuk laporan ini (urutan tampilan). */
  filters: ReportFilterKey[];
  /** Label untuk filter status (bila laporan memiliki filter status). */
  statusLabel?: string;
  /** Pilihan filter status; nilai kosong berarti semua. */
  statusOptions?: ReportStatusOption[];
}

/** Nilai filter yang dipilih pengguna ("" berarti semua). */
export interface ReportFilterValues {
  property: string;
  category: string;
  department: string;
  status: string;
  from: string;
  to: string;
}

export type ReportCellFormat =
  | "text"
  | "number"
  | "idr"
  | "date"
  | "datetime";

export type ReportAlign = "left" | "right" | "center";

export interface ReportColumn {
  key: string;
  label: string;
  align?: ReportAlign;
  format?: ReportCellFormat;
}

export type ReportCellValue = string | number | null;
export type ReportRow = Record<string, ReportCellValue>;

export interface ReportTable {
  columns: ReportColumn[];
  rows: ReportRow[];
  /** Baris total opsional; hanya berisi kolom numerik yang dijumlahkan. */
  footer?: ReportRow;
  /** Label kolom pertama pada baris total (default "TOTAL"). */
  footerLabel?: string;
}

export type ReportTone =
  | "default"
  | "emerald"
  | "amber"
  | "red"
  | "violet"
  | "sky";

export interface ReportKpi {
  label: string;
  value: string;
  hint?: string;
  tone?: ReportTone;
}

export interface ReportSecondaryTable {
  title: string;
  description?: string;
  table: ReportTable;
}

export interface ReportResult {
  id: ReportId;
  title: string;
  description: string;
  category: ReportCategory;
  filters: ReportFilterValues;
  filterSummary: string[];
  periodLabel: string;
  generatedAt: string;
  kpis: ReportKpi[];
  table: ReportTable;
  secondary?: ReportSecondaryTable;
  note?: string;
}

export interface ReportPropertyOption {
  id: string;
  code: string;
  name: string;
}

export interface ReportCategoryOption {
  id: string;
  name: string;
}

export interface ReportFilterOptions {
  properties: ReportPropertyOption[];
  categories: ReportCategoryOption[];
  departments: string[];
}

export interface ReportsPageData {
  definition: ReportDefinition;
  result: ReportResult;
  filters: ReportFilterValues;
  filterOptions: ReportFilterOptions;
  catalog: ReportDefinition[];
}
