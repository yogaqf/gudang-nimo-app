import type { BorrowingStatus, SrStatus } from "@/lib/types";
import type {
  ReportDefinition,
  ReportFilterValues,
  ReportId,
} from "./types";

const SR_STATUS_ORDER: SrStatus[] = [
  "Draft",
  "Waiting Approval",
  "Approved",
  "Rejected",
  "Processing",
  "Completed",
  "Cancelled",
];

const BORROWING_STATUS_ORDER: BorrowingStatus[] = [
  "Waiting Approval",
  "Approved",
  "Rejected",
  "Outstanding",
  "Partially Returned",
  "Pending Return Verification",
  "Settled",
];

/** Kategori tampilan pada daftar laporan. */
export const REPORT_CATEGORY_ORDER = [
  "Persediaan",
  "Store Request",
  "Peminjaman",
] as const;

/**
 * Status SR yang dihitung sebagai permintaan/pemakaian nyata:
 * tidak termasuk Draft, Rejected, dan Cancelled.
 */
export const COUNTED_SR_STATUSES: SrStatus[] = [
  "Waiting Approval",
  "Approved",
  "Processing",
  "Completed",
];

export const REPORT_CATALOG: ReportDefinition[] = [
  {
    id: "stock",
    title: "Laporan Stok Tersedia",
    shortTitle: "Stok Tersedia",
    description:
      "Posisi stok seluruh produk aktif per property beserta status stok, harga modal, dan nilai persediaan.",
    category: "Persediaan",
    icon: "boxes",
    filters: ["property", "category", "status"],
    statusLabel: "Status Stok",
    statusOptions: [
      { value: "safe", label: "Stok Aman" },
      { value: "low", label: "Stok Menipis" },
      { value: "out", label: "Stok Habis" },
    ],
  },
  {
    id: "valuation",
    title: "Laporan Nilai Persediaan",
    shortTitle: "Nilai Persediaan",
    description:
      "Ringkasan jumlah produk, unit, serta nilai persediaan (harga modal dan harga jual) untuk setiap property.",
    category: "Persediaan",
    icon: "landmark",
    filters: ["property"],
  },
  {
    id: "stock-in",
    title: "Laporan Stock In",
    shortTitle: "Stock In",
    description:
      "Seluruh barang masuk dari pembelian maupun stok awal, lengkap dengan referensi, petugas, dan posisi stok sebelum-sesudah.",
    category: "Persediaan",
    icon: "inbound",
    filters: ["property", "period"],
  },
  {
    id: "stock-out",
    title: "Laporan Stock Out",
    shortTitle: "Stock Out",
    description:
      "Barang keluar karena pemakaian (Stock Out), persetujuan Store Request, dan pengeluaran peminjaman (Transfer).",
    category: "Persediaan",
    icon: "outbound",
    filters: ["property", "status", "period"],
    statusLabel: "Jenis Mutasi",
    statusOptions: [
      { value: "Stock Out", label: "Stock Out" },
      { value: "SR Approval", label: "SR Approval" },
      { value: "Transfer", label: "Transfer (Peminjaman)" },
    ],
  },
  {
    id: "adjustment",
    title: "Laporan Stock Adjustment",
    shortTitle: "Adjustment",
    description:
      "Selisih hasil stock opname dan penyesuaian stok fisik beserta dampaknya terhadap stok sebelum dan sesudah.",
    category: "Persediaan",
    icon: "sliders",
    filters: ["property", "period"],
  },
  {
    id: "store-requests",
    title: "Riwayat Store Request",
    shortTitle: "Riwayat SR",
    description:
      "Daftar Store Request seluruh property per departemen beserta status dan total nilainya, dilengkapi rekap per departemen.",
    category: "Store Request",
    icon: "clipboard",
    filters: ["property", "department", "status", "period"],
    statusLabel: "Status SR",
    statusOptions: SR_STATUS_ORDER.map((status) => ({
      value: status,
      label: status,
    })),
  },
  {
    id: "top-products",
    title: "Produk Paling Banyak Diminta",
    shortTitle: "Produk Terbanyak",
    description:
      "Peringkat produk berdasarkan total unit yang diminta melalui Store Request (tidak termasuk Draft, Rejected, dan Cancelled).",
    category: "Store Request",
    icon: "flame",
    filters: ["property", "category", "period"],
  },
  {
    id: "monthly-usage",
    title: "Ringkasan Pemakaian Bulanan",
    shortTitle: "Pemakaian Bulanan",
    description:
      "Rekap jumlah Store Request, total unit, dan nilai permintaan per bulan untuk melihat tren pemakaian (tanpa Draft, Rejected, Cancelled).",
    category: "Store Request",
    icon: "calendar",
    filters: ["property", "department", "period"],
  },
  {
    id: "borrowing",
    title: "Peminjaman & Pengembalian",
    shortTitle: "Peminjaman",
    description:
      "Seluruh transaksi peminjaman antar-property beserta progres pengembalian dan verifikasi hingga lunas.",
    category: "Peminjaman",
    icon: "exchange",
    filters: ["property", "status", "period"],
    statusLabel: "Status Peminjaman",
    statusOptions: BORROWING_STATUS_ORDER.map((status) => ({
      value: status,
      label: status,
    })),
  },
  {
    id: "debt",
    title: "Utang Antar-Property",
    shortTitle: "Utang Antar-Property",
    description:
      "Sisa kewajiban antar-property dari peminjaman yang belum lunas, dikelompokkan per pasangan property pemberi dan peminjam.",
    category: "Peminjaman",
    icon: "coins",
    filters: ["property"],
  },
];

const REPORT_MAP = new Map<ReportId, ReportDefinition>(
  REPORT_CATALOG.map((definition) => [definition.id, definition]),
);

export function isReportId(value: string): value is ReportId {
  return REPORT_MAP.has(value as ReportId);
}

export function getReportDefinition(value: string): ReportDefinition {
  return REPORT_MAP.get(value as ReportId) ?? REPORT_CATALOG[0];
}

export const DEFAULT_REPORT_FILTERS: ReportFilterValues = {
  property: "",
  category: "",
  department: "",
  status: "",
  from: "",
  to: "",
};
