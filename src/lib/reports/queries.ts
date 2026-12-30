import "server-only";

import {
  and,
  asc,
  desc,
  eq,
  gte,
  inArray,
  lte,
  or,
  sql,
  type AnyColumn,
  type SQL,
} from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

import { db } from "@/db";
import {
  borrowingItems,
  borrowings,
  categories,
  products,
  properties,
  storeRequestItems,
  storeRequests,
  stockMovements,
  users,
} from "@/db/schema";
import { requireRoles } from "@/lib/auth/dal";
import { BORROWING_ACTIVE_STATUSES } from "@/lib/borrowing/types";
import { formatDateShort, formatIDR, formatNumber } from "@/lib/format";
import type {
  BorrowingStatus,
  MovementType,
  SrStatus,
} from "@/lib/types";
import {
  COUNTED_SR_STATUSES,
  getReportDefinition,
  REPORT_CATALOG,
} from "./catalog";
import type {
  ReportColumn,
  ReportDefinition,
  ReportFilterOptions,
  ReportFilterValues,
  ReportKpi,
  ReportResult,
  ReportRow,
  ReportSecondaryTable,
  ReportTable,
  ReportsPageData,
} from "./types";

// ---------------------------------------------------------------------------
// Tipe internal
// ---------------------------------------------------------------------------

type RawSearchParams = Record<string, string | string[] | undefined>;

interface ParsedFilters extends ReportFilterValues {
  fromDate: Date | null;
  toDate: Date | null;
}

interface FilterLabels {
  propertyName: string | null;
  categoryName: string | null;
  statusLabel: string | null;
  periodLabel: string;
}

interface ReportBody {
  kpis: ReportKpi[];
  table: ReportTable;
  secondary?: ReportSecondaryTable;
  note?: string;
}

type ReportBuilder = (
  filters: ParsedFilters,
  labels: FilterLabels,
) => Promise<ReportBody>;

const MOVEMENT_LIMIT = 1000;
const SR_LIMIT = 1000;
const BORROWING_LIMIT = 500;
const TOP_PRODUCT_LIMIT = 25;

const COUNTED_SR_ACTIVE: SrStatus[] = ["Approved", "Processing", "Completed"];
const MOVEMENT_OUT_TYPES: MovementType[] = [
  "Stock Out",
  "SR Approval",
  "Transfer",
];

const MONTH_LABEL_FORMAT = new Intl.DateTimeFormat("id-ID", {
  month: "short",
  year: "numeric",
});

// ---------------------------------------------------------------------------
// Util parsing & format
// ---------------------------------------------------------------------------

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function firstParam(raw: RawSearchParams, key: string): string {
  const value = raw[key];
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value[0] ?? "";
  return "";
}

function normalizeAll(value: string): string {
  const trimmed = value.trim();
  if (trimmed === "" || trimmed === "all" || trimmed === "__all__") return "";
  return trimmed;
}

function parseDateOnly(value: string, endOfDay: boolean): Date | null {
  if (!DATE_PATTERN.test(value)) return null;
  const [year, month, day] = value.split("-").map(Number);
  const date = endOfDay
    ? new Date(year, month - 1, day, 23, 59, 59, 999)
    : new Date(year, month - 1, day, 0, 0, 0, 0);
  if (Number.isNaN(date.getTime())) return null;
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }
  return date;
}

function toNumber(value: string | number | null | undefined): number {
  if (typeof value === "number") return value;
  if (typeof value === "string") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

function dateRangeConditions(
  column: AnyColumn,
  filters: ParsedFilters,
): SQL[] {
  const conditions: Array<SQL | undefined> = [];
  if (filters.fromDate) conditions.push(gte(column, filters.fromDate));
  if (filters.toDate) conditions.push(lte(column, filters.toDate));
  return conditions.filter((condition): condition is SQL => condition !== undefined);
}

// ---------------------------------------------------------------------------
// Laporan 1 — Stok Tersedia
// ---------------------------------------------------------------------------

async function buildStockReport(filters: ParsedFilters): Promise<ReportBody> {
  const conditions: Array<SQL | undefined> = [eq(products.isActive, true)];
  if (filters.property) {
    conditions.push(eq(products.propertyId, filters.property));
  }
  if (filters.category) {
    conditions.push(eq(products.categoryId, filters.category));
  }
  if (filters.status === "safe") {
    conditions.push(sql`${products.stock} > ${products.minStock}`);
  } else if (filters.status === "low") {
    conditions.push(
      sql`${products.stock} > 0 and ${products.stock} <= ${products.minStock}`,
    );
  } else if (filters.status === "out") {
    conditions.push(sql`${products.stock} <= 0`);
  }

  const rows = await db
    .select({
      propertyId: properties.id,
      propertyName: properties.name,
      propertyCode: properties.code,
      productName: products.name,
      sku: products.sku,
      unit: products.unit,
      categoryName: categories.name,
      stock: products.stock,
      minStock: products.minStock,
      costPrice: products.costPrice,
    })
    .from(products)
    .innerJoin(properties, eq(products.propertyId, properties.id))
    .innerJoin(categories, eq(products.categoryId, categories.id))
    .where(and(...conditions))
    .orderBy(asc(properties.name), asc(products.name), asc(products.sku));

  let totalUnits = 0;
  let totalValue = 0;
  let lowCount = 0;
  let outCount = 0;
  const tableRows: ReportRow[] = [];
  const byProperty = new Map<
    string,
    {
      propertyName: string;
      productCount: number;
      units: number;
      low: number;
      out: number;
      value: number;
    }
  >();

  for (const row of rows) {
    const value = row.stock * row.costPrice;
    const isOut = row.stock <= 0;
    const isLow = !isOut && row.stock <= row.minStock;
    const statusLabel = isOut ? "Habis" : isLow ? "Menipis" : "Aman";

    totalUnits += row.stock;
    totalValue += value;
    if (isLow) lowCount += 1;
    if (isOut) outCount += 1;

    tableRows.push({
      property: `${row.propertyCode} — ${row.propertyName}`,
      sku: row.sku,
      product: row.productName,
      category: row.categoryName,
      unit: row.unit,
      stock: row.stock,
      minStock: row.minStock,
      status: statusLabel,
      costPrice: row.costPrice,
      value,
    });

    const group = byProperty.get(row.propertyId) ?? {
      propertyName: `${row.propertyCode} — ${row.propertyName}`,
      productCount: 0,
      units: 0,
      low: 0,
      out: 0,
      value: 0,
    };
    group.productCount += 1;
    group.units += row.stock;
    if (isLow) group.low += 1;
    if (isOut) group.out += 1;
    group.value += value;
    byProperty.set(row.propertyId, group);
  }

  const columns: ReportColumn[] = [
    { key: "property", label: "Property" },
    { key: "sku", label: "SKU" },
    { key: "product", label: "Produk" },
    { key: "category", label: "Kategori" },
    { key: "unit", label: "Satuan" },
    { key: "stock", label: "Stok", align: "right", format: "number" },
    { key: "minStock", label: "Min. Stok", align: "right", format: "number" },
    { key: "status", label: "Status", align: "center" },
    { key: "costPrice", label: "Harga Modal", align: "right", format: "idr" },
    { key: "value", label: "Nilai Persediaan", align: "right", format: "idr" },
  ];

  const secondaryRows: ReportRow[] = Array.from(byProperty.values())
    .sort((a, b) => a.propertyName.localeCompare(b.propertyName, "id-ID"))
    .map((group) => ({
      property: group.propertyName,
      productCount: group.productCount,
      units: group.units,
      low: group.low,
      out: group.out,
      value: group.value,
    }));

  let secondaryUnits = 0;
  let secondaryValue = 0;
  for (const group of byProperty.values()) {
    secondaryUnits += group.units;
    secondaryValue += group.value;
  }

  const secondary: ReportSecondaryTable = {
    title: "Ringkasan per Property",
    description: "Total produk aktif, unit, dan nilai persediaan sesuai filter.",
    table: {
      columns: [
        { key: "property", label: "Property" },
        {
          key: "productCount",
          label: "Produk",
          align: "right",
          format: "number",
        },
        {
          key: "units",
          label: "Total Unit",
          align: "right",
          format: "number",
        },
        { key: "low", label: "Menipis", align: "right", format: "number" },
        { key: "out", label: "Habis", align: "right", format: "number" },
        {
          key: "value",
          label: "Nilai Persediaan",
          align: "right",
          format: "idr",
        },
      ],
      rows: secondaryRows,
      footer: { units: secondaryUnits, value: secondaryValue },
    },
  };

  return {
    kpis: [
      { label: "Total Produk", value: formatNumber(rows.length) },
      { label: "Total Unit", value: formatNumber(totalUnits) },
      {
        label: "Stok Menipis",
        value: formatNumber(lowCount),
        hint: `${formatNumber(outCount)} produk stok habis`,
        tone: lowCount > 0 ? "amber" : "default",
      },
      {
        label: "Nilai Persediaan",
        value: formatIDR(totalValue),
        hint: "Stok × harga modal",
        tone: "emerald",
      },
    ],
    table: {
      columns,
      rows: tableRows,
      footer: { stock: totalUnits, value: totalValue },
    },
    secondary,
    note: "Nilai persediaan dihitung dari stok × harga modal (cost price). Hanya produk aktif yang ditampilkan.",
  };
}

// ---------------------------------------------------------------------------
// Laporan 2 — Nilai Persediaan per Property
// ---------------------------------------------------------------------------

async function buildValuationReport(
  filters: ParsedFilters,
): Promise<ReportBody> {
  const rows = await db
    .select({
      propertyId: properties.id,
      propertyName: properties.name,
      propertyCode: properties.code,
      productCount: sql<number>`count(${products.id})::int`,
      unitCount: sql<number>`coalesce(sum(${products.stock}), 0)::int`,
      lowStockCount: sql<number>`count(*) filter (where ${products.stock} > 0 and ${products.stock} <= ${products.minStock})::int`,
      outOfStockCount: sql<number>`count(*) filter (where ${products.id} is not null and ${products.stock} <= 0)::int`,
      costValue: sql<string>`coalesce(sum(${products.stock} * ${products.costPrice}), 0)::bigint`,
      saleValue: sql<string>`coalesce(sum(${products.stock} * ${products.price}), 0)::bigint`,
    })
    .from(properties)
    .leftJoin(
      products,
      and(eq(products.propertyId, properties.id), eq(products.isActive, true)),
    )
    .where(filters.property ? eq(properties.id, filters.property) : undefined)
    .groupBy(properties.id)
    .orderBy(asc(properties.name));

  let totalUnits = 0;
  let totalCost = 0;
  let totalSale = 0;
  const tableRows: ReportRow[] = rows.map((row) => {
    const units = toNumber(row.unitCount);
    const cost = toNumber(row.costValue);
    const sale = toNumber(row.saleValue);
    totalUnits += units;
    totalCost += cost;
    totalSale += sale;
    return {
      property: row.propertyName,
      code: row.propertyCode,
      productCount: toNumber(row.productCount),
      unitCount: units,
      lowStockCount: toNumber(row.lowStockCount),
      outOfStockCount: toNumber(row.outOfStockCount),
      costValue: cost,
      saleValue: sale,
    };
  });

  const margin = totalSale - totalCost;

  return {
    kpis: [
      {
        label: "Nilai Persediaan (Modal)",
        value: formatIDR(totalCost),
        tone: "emerald",
      },
      { label: "Nilai Jual Persediaan", value: formatIDR(totalSale) },
      {
        label: "Potensi Margin",
        value: formatIDR(margin),
        hint: "Nilai jual − nilai modal",
        tone: margin >= 0 ? "sky" : "red",
      },
      {
        label: "Total Unit",
        value: formatNumber(totalUnits),
        hint: `${formatNumber(rows.length)} property`,
      },
    ],
    table: {
      columns: [
        { key: "property", label: "Property" },
        { key: "code", label: "Kode" },
        {
          key: "productCount",
          label: "Produk",
          align: "right",
          format: "number",
        },
        {
          key: "unitCount",
          label: "Total Unit",
          align: "right",
          format: "number",
        },
        {
          key: "lowStockCount",
          label: "Menipis",
          align: "right",
          format: "number",
        },
        {
          key: "outOfStockCount",
          label: "Habis",
          align: "right",
          format: "number",
        },
        {
          key: "costValue",
          label: "Nilai Modal",
          align: "right",
          format: "idr",
        },
        {
          key: "saleValue",
          label: "Nilai Jual",
          align: "right",
          format: "idr",
        },
      ],
      rows: tableRows,
      footer: {
        productCount: rows.reduce(
          (total, row) => total + toNumber(row.productCount),
          0,
        ),
        unitCount: totalUnits,
        costValue: totalCost,
        saleValue: totalSale,
      },
    },
    note: "Nilai modal memakai harga perolehan (cost price) masing-masing produk aktif; nilai jual memakai harga jual katalog.",
  };
}

// ---------------------------------------------------------------------------
// Laporan 3–5 — Mutasi stok (Stock In, Stock Out, Adjustment)
// ---------------------------------------------------------------------------

interface MovementQueryRow {
  id: string;
  propertyName: string;
  propertyCode: string;
  productName: string;
  sku: string;
  unit: string;
  type: MovementType;
  quantity: number;
  stockBefore: number;
  stockAfter: number;
  referenceNumber: string | null;
  note: string;
  performedByName: string | null;
  createdAt: Date;
}

async function fetchMovements(
  filters: ParsedFilters,
  types: MovementType[],
): Promise<MovementQueryRow[]> {
  const conditions: Array<SQL | undefined> = [inArray(stockMovements.type, types)];
  if (filters.property) {
    conditions.push(eq(stockMovements.propertyId, filters.property));
  }
  conditions.push(...dateRangeConditions(stockMovements.createdAt, filters));

  return db
    .select({
      id: stockMovements.id,
      propertyName: properties.name,
      propertyCode: properties.code,
      productName: products.name,
      sku: products.sku,
      unit: products.unit,
      type: stockMovements.type,
      quantity: stockMovements.quantity,
      stockBefore: stockMovements.stockBefore,
      stockAfter: stockMovements.stockAfter,
      referenceNumber: stockMovements.referenceNumber,
      note: stockMovements.note,
      performedByName: users.name,
      createdAt: stockMovements.createdAt,
    })
    .from(stockMovements)
    .innerJoin(properties, eq(stockMovements.propertyId, properties.id))
    .innerJoin(products, eq(stockMovements.productId, products.id))
    .leftJoin(users, eq(stockMovements.performedById, users.id))
    .where(and(...conditions))
    .orderBy(desc(stockMovements.createdAt), desc(stockMovements.id))
    .limit(MOVEMENT_LIMIT);
}

async function buildStockInReport(filters: ParsedFilters): Promise<ReportBody> {
  const rows = await fetchMovements(filters, ["Stock In"]);

  let totalQty = 0;
  const uniqueProducts = new Set<string>();
  const tableRows: ReportRow[] = rows.map((row) => {
    totalQty += row.quantity;
    uniqueProducts.add(`${row.propertyCode}:${row.sku}`);
    return {
      date: row.createdAt.toISOString(),
      property: row.propertyName,
      product: row.productName,
      sku: row.sku,
      reference: row.referenceNumber ?? "-",
      qty: row.quantity,
      stockBefore: row.stockBefore,
      stockAfter: row.stockAfter,
      user: row.performedByName ?? "Sistem",
      note: row.note || "-",
    };
  });

  return {
    kpis: [
      { label: "Transaksi", value: formatNumber(rows.length) },
      {
        label: "Total Unit Masuk",
        value: formatNumber(totalQty),
        tone: "emerald",
      },
      { label: "Produk Unik", value: formatNumber(uniqueProducts.size) },
      {
        label: "Rata-rata / Transaksi",
        value: formatNumber(rows.length > 0 ? Math.round(totalQty / rows.length) : 0),
        hint: "Unit per mutasi",
      },
    ],
    table: {
      columns: [
        { key: "date", label: "Tanggal", format: "datetime" },
        { key: "property", label: "Property" },
        { key: "product", label: "Produk" },
        { key: "sku", label: "SKU" },
        { key: "reference", label: "Referensi" },
        { key: "qty", label: "Masuk", align: "right", format: "number" },
        {
          key: "stockBefore",
          label: "Stok Sebelum",
          align: "right",
          format: "number",
        },
        {
          key: "stockAfter",
          label: "Stok Sesudah",
          align: "right",
          format: "number",
        },
        { key: "user", label: "Petugas" },
        { key: "note", label: "Catatan" },
      ],
      rows: tableRows,
      footer: { qty: totalQty },
    },
    note: "Stock In mencakup pembelian barang, stok awal produk baru, dan penambahan stok lain melalui Persediaan.",
  };
}

async function buildStockOutReport(filters: ParsedFilters): Promise<ReportBody> {
  const selectedType = MOVEMENT_OUT_TYPES.find(
    (type) => type === filters.status,
  );
  const types = selectedType ? [selectedType] : MOVEMENT_OUT_TYPES;
  const rows = await fetchMovements(filters, types);

  let totalQty = 0;
  const typeCounts = new Map<MovementType, number>();
  const tableRows: ReportRow[] = rows.map((row) => {
    const qty = Math.abs(row.quantity);
    totalQty += qty;
    typeCounts.set(row.type, (typeCounts.get(row.type) ?? 0) + 1);
    return {
      date: row.createdAt.toISOString(),
      property: row.propertyName,
      product: row.productName,
      sku: row.sku,
      type: row.type,
      reference: row.referenceNumber ?? "-",
      qty,
      stockBefore: row.stockBefore,
      stockAfter: row.stockAfter,
      user: row.performedByName ?? "Sistem",
      note: row.note || "-",
    };
  });

  const activeTypes = Array.from(typeCounts.keys());
  const activeTypeLabels: Record<MovementType, string> = {
    "Stock In": "Stock In",
    "Stock Out": "Stock Out",
    "SR Approval": "SR Approval",
    "SR Cancel": "SR Cancel",
    Adjustment: "Adjustment",
    Transfer: "Transfer",
    Return: "Return",
  };

  return {
    kpis: [
      { label: "Transaksi", value: formatNumber(rows.length) },
      {
        label: "Total Unit Keluar",
        value: formatNumber(totalQty),
        tone: "red",
      },
      {
        label: "Jenis Mutasi",
        value: formatNumber(activeTypes.length),
        hint:
          activeTypes.length > 0
            ? activeTypes.map((type) => activeTypeLabels[type]).join(", ")
            : "Tidak ada mutasi",
      },
      {
        label: "Rata-rata / Transaksi",
        value: formatNumber(rows.length > 0 ? Math.round(totalQty / rows.length) : 0),
        hint: "Unit per mutasi",
      },
    ],
    table: {
      columns: [
        { key: "date", label: "Tanggal", format: "datetime" },
        { key: "property", label: "Property" },
        { key: "product", label: "Produk" },
        { key: "sku", label: "SKU" },
        { key: "type", label: "Jenis" },
        { key: "reference", label: "Referensi" },
        { key: "qty", label: "Keluar", align: "right", format: "number" },
        {
          key: "stockBefore",
          label: "Stok Sebelum",
          align: "right",
          format: "number",
        },
        {
          key: "stockAfter",
          label: "Stok Sesudah",
          align: "right",
          format: "number",
        },
        { key: "user", label: "Petugas" },
        { key: "note", label: "Catatan" },
      ],
      rows: tableRows,
      footer: { qty: totalQty },
    },
    note: "Jumlah keluar ditampilkan sebagai nilai absolut. Transfer adalah pengeluaran barang peminjaman antar-property, SR Approval adalah pengurangan stok saat Store Request disetujui.",
  };
}

async function buildAdjustmentReport(
  filters: ParsedFilters,
): Promise<ReportBody> {
  const rows = await fetchMovements(filters, ["Adjustment"]);

  let additions = 0;
  let deductions = 0;
  let net = 0;
  const tableRows: ReportRow[] = rows.map((row) => {
    if (row.quantity > 0) additions += row.quantity;
    if (row.quantity < 0) deductions += Math.abs(row.quantity);
    net += row.quantity;
    return {
      date: row.createdAt.toISOString(),
      property: row.propertyName,
      product: row.productName,
      sku: row.sku,
      qty: row.quantity,
      stockBefore: row.stockBefore,
      stockAfter: row.stockAfter,
      user: row.performedByName ?? "Sistem",
      note: row.note || "-",
    };
  });

  return {
    kpis: [
      { label: "Transaksi", value: formatNumber(rows.length) },
      {
        label: "Penambahan",
        value: `+${formatNumber(additions)}`,
        tone: "emerald",
      },
      {
        label: "Pengurangan",
        value: `-${formatNumber(deductions)}`,
        tone: "red",
      },
      {
        label: "Selisih Bersih",
        value: `${net > 0 ? "+" : ""}${formatNumber(net)}`,
        tone: net < 0 ? "amber" : "default",
      },
    ],
    table: {
      columns: [
        { key: "date", label: "Tanggal", format: "datetime" },
        { key: "property", label: "Property" },
        { key: "product", label: "Produk" },
        { key: "sku", label: "SKU" },
        { key: "qty", label: "Selisih", align: "right", format: "number" },
        {
          key: "stockBefore",
          label: "Stok Sebelum",
          align: "right",
          format: "number",
        },
        {
          key: "stockAfter",
          label: "Stok Sesudah",
          align: "right",
          format: "number",
        },
        { key: "user", label: "Petugas" },
        { key: "note", label: "Catatan" },
      ],
      rows: tableRows,
      footer: { qty: net },
    },
    note: "Selisih positif menambah stok (stok fisik lebih banyak dari sistem); selisih negatif mengurangi stok.",
  };
}

// ---------------------------------------------------------------------------
// Laporan 6 — Riwayat Store Request
// ---------------------------------------------------------------------------

async function buildStoreRequestsReport(
  filters: ParsedFilters,
): Promise<ReportBody> {
  const conditions: Array<SQL | undefined> = [];
  if (filters.property) {
    conditions.push(eq(storeRequests.propertyId, filters.property));
  }
  if (filters.department) {
    conditions.push(eq(storeRequests.department, filters.department));
  }
  if (filters.status) {
    conditions.push(eq(storeRequests.status, filters.status as SrStatus));
  }
  conditions.push(...dateRangeConditions(storeRequests.createdAt, filters));

  const rows = await db
    .select({
      id: storeRequests.id,
      requestNumber: storeRequests.requestNumber,
      propertyName: properties.name,
      propertyCode: properties.code,
      department: storeRequests.department,
      requesterName: users.name,
      status: storeRequests.status,
      total: storeRequests.total,
      createdAt: storeRequests.createdAt,
      itemCount: sql<number>`(select count(*)::int from ${storeRequestItems} where ${storeRequestItems.requestId} = ${storeRequests.id})`,
      unitCount: sql<number>`(select coalesce(sum(${storeRequestItems.qty}), 0)::int from ${storeRequestItems} where ${storeRequestItems.requestId} = ${storeRequests.id})`,
    })
    .from(storeRequests)
    .innerJoin(properties, eq(storeRequests.propertyId, properties.id))
    .innerJoin(users, eq(storeRequests.requesterId, users.id))
    .where(and(...conditions))
    .orderBy(desc(storeRequests.createdAt), desc(storeRequests.id))
    .limit(SR_LIMIT);

  let totalUnits = 0;
  let totalValue = 0;
  let approvedValue = 0;
  let approvedCount = 0;
  let waitingCount = 0;

  const byDepartment = new Map<
    string,
    {
      department: string;
      srCount: number;
      unitCount: number;
      total: number;
      approvedCount: number;
      closedCount: number;
    }
  >();

  const tableRows: ReportRow[] = rows.map((row) => {
    const unitCount = toNumber(row.unitCount);
    const itemCount = toNumber(row.itemCount);
    const department = row.department || "-";
    totalUnits += unitCount;
    totalValue += row.total;

    const isApproved = COUNTED_SR_ACTIVE.includes(row.status);
    const isWaiting = row.status === "Waiting Approval";
    const isClosed = row.status === "Rejected" || row.status === "Cancelled";
    if (isApproved) {
      approvedValue += row.total;
      approvedCount += 1;
    }
    if (isWaiting) waitingCount += 1;

    const group = byDepartment.get(department) ?? {
      department,
      srCount: 0,
      unitCount: 0,
      total: 0,
      approvedCount: 0,
      closedCount: 0,
    };
    group.srCount += 1;
    group.unitCount += unitCount;
    group.total += row.total;
    if (isApproved) group.approvedCount += 1;
    if (isClosed) group.closedCount += 1;
    byDepartment.set(department, group);

    return {
      date: row.createdAt.toISOString(),
      requestNumber: row.requestNumber,
      property: `${row.propertyCode} — ${row.propertyName}`,
      department,
      requester: row.requesterName,
      status: row.status,
      itemCount,
      unitCount,
      total: row.total,
    };
  });

  const departmentRows: ReportRow[] = Array.from(byDepartment.values())
    .sort((a, b) => b.total - a.total || a.department.localeCompare(b.department, "id-ID"))
    .map((group) => ({
      department: group.department,
      srCount: group.srCount,
      unitCount: group.unitCount,
      total: group.total,
      approvedCount: group.approvedCount,
      closedCount: group.closedCount,
    }));

  const departmentSummary = Array.from(byDepartment.values());

  return {
    kpis: [
      { label: "Jumlah SR", value: formatNumber(rows.length) },
      {
        label: "Total Nilai SR",
        value: formatIDR(totalValue),
        hint: `${formatNumber(totalUnits)} unit diminta`,
      },
      {
        label: "Disetujui / Selesai",
        value: formatNumber(approvedCount),
        hint: formatIDR(approvedValue),
        tone: "emerald",
      },
      {
        label: "Menunggu Approval",
        value: formatNumber(waitingCount),
        tone: waitingCount > 0 ? "amber" : "default",
      },
    ],
    table: {
      columns: [
        { key: "date", label: "Tanggal", format: "date" },
        { key: "requestNumber", label: "No. SR" },
        { key: "property", label: "Property" },
        { key: "department", label: "Departemen" },
        { key: "requester", label: "Pemohon" },
        { key: "status", label: "Status" },
        { key: "itemCount", label: "Item", align: "right", format: "number" },
        { key: "unitCount", label: "Unit", align: "right", format: "number" },
        { key: "total", label: "Total Nilai", align: "right", format: "idr" },
      ],
      rows: tableRows,
      footer: { unitCount: totalUnits, total: totalValue },
    },
    secondary: {
      title: "Rekap per Departemen",
      description:
        "Jumlah SR, total unit, dan total nilai per departemen sesuai filter.",
      table: {
        columns: [
          { key: "department", label: "Departemen" },
          {
            key: "srCount",
            label: "Jumlah SR",
            align: "right",
            format: "number",
          },
          {
            key: "unitCount",
            label: "Total Unit",
            align: "right",
            format: "number",
          },
          {
            key: "total",
            label: "Total Nilai",
            align: "right",
            format: "idr",
          },
          {
            key: "approvedCount",
            label: "Disetujui / Selesai",
            align: "right",
            format: "number",
          },
          {
            key: "closedCount",
            label: "Ditolak / Dibatalkan",
            align: "right",
            format: "number",
          },
        ],
        rows: departmentRows,
        footer: {
          srCount: departmentSummary.reduce((sum, g) => sum + g.srCount, 0),
          unitCount: totalUnits,
          total: totalValue,
        },
      },
    },
    note: "Kolom Disetujui / Selesai mencakup status Approved, Processing, dan Completed. Ditolak / Dibatalkan mencakup status Rejected dan Cancelled.",
  };
}

// ---------------------------------------------------------------------------
// Laporan 7 — Produk Paling Banyak Diminta
// ---------------------------------------------------------------------------

async function buildTopProductsReport(
  filters: ParsedFilters,
  labels: FilterLabels,
): Promise<ReportBody> {
  const conditions: Array<SQL | undefined> = [
    inArray(storeRequests.status, COUNTED_SR_STATUSES),
  ];
  if (filters.property) {
    conditions.push(eq(storeRequests.propertyId, filters.property));
  }
  if (labels.categoryName) {
    conditions.push(eq(storeRequestItems.categoryName, labels.categoryName));
  }
  conditions.push(...dateRangeConditions(storeRequests.createdAt, filters));

  const rows = await db
    .select({
      sku: storeRequestItems.sku,
      productName: storeRequestItems.name,
      unit: storeRequestItems.unit,
      totalQty: sql<number>`sum(${storeRequestItems.qty})::int`,
      totalValue: sql<string>`coalesce(sum(${storeRequestItems.lineTotal}), 0)::bigint`,
      requestCount: sql<number>`count(distinct ${storeRequests.id})::int`,
      propertyCount: sql<number>`count(distinct ${storeRequests.propertyId})::int`,
    })
    .from(storeRequestItems)
    .innerJoin(storeRequests, eq(storeRequestItems.requestId, storeRequests.id))
    .where(and(...conditions))
    .groupBy(
      storeRequestItems.sku,
      storeRequestItems.name,
      storeRequestItems.unit,
    )
    .orderBy(
      desc(sql`sum(${storeRequestItems.qty})`),
      asc(storeRequestItems.name),
      asc(storeRequestItems.sku),
    )
    .limit(TOP_PRODUCT_LIMIT);

  let totalQty = 0;
  let totalValue = 0;
  const tableRows: ReportRow[] = rows.map((row, index) => {
    const qty = toNumber(row.totalQty);
    const value = toNumber(row.totalValue);
    totalQty += qty;
    totalValue += value;
    return {
      rank: index + 1,
      product: row.productName,
      sku: row.sku,
      unit: row.unit,
      totalQty: qty,
      totalValue: value,
      requestCount: toNumber(row.requestCount),
      propertyCount: toNumber(row.propertyCount),
    };
  });

  const top = rows[0];

  return {
    kpis: [
      {
        label: "Produk Terdaftar",
        value: formatNumber(rows.length),
        hint: `Maksimal ${TOP_PRODUCT_LIMIT} produk teratas`,
      },
      {
        label: "Total Unit Diminta",
        value: formatNumber(totalQty),
        tone: "emerald",
      },
      { label: "Total Nilai", value: formatIDR(totalValue) },
      {
        label: "Produk Teratas",
        value: top ? top.productName : "-",
        hint: top
          ? `${formatNumber(toNumber(top.totalQty))} ${top.unit} diminta`
          : "Belum ada permintaan",
        tone: "violet",
      },
    ],
    table: {
      columns: [
        { key: "rank", label: "#", align: "right", format: "number" },
        { key: "product", label: "Produk" },
        { key: "sku", label: "SKU" },
        { key: "unit", label: "Satuan" },
        {
          key: "totalQty",
          label: "Total Diminta",
          align: "right",
          format: "number",
        },
        {
          key: "totalValue",
          label: "Total Nilai",
          align: "right",
          format: "idr",
        },
        {
          key: "requestCount",
          label: "Jumlah SR",
          align: "right",
          format: "number",
        },
        {
          key: "propertyCount",
          label: "Property",
          align: "right",
          format: "number",
        },
      ],
      rows: tableRows,
      footer: { totalQty, totalValue },
    },
    note: "Tidak termasuk SR berstatus Draft, Rejected, dan Cancelled. Produk diagregasi berdasarkan SKU lintas property.",
  };
}

// ---------------------------------------------------------------------------
// Laporan 8 — Ringkasan Pemakaian Bulanan
// ---------------------------------------------------------------------------

async function buildMonthlyUsageReport(
  filters: ParsedFilters,
): Promise<ReportBody> {
  const conditions: Array<SQL | undefined> = [
    inArray(storeRequests.status, COUNTED_SR_STATUSES),
  ];
  if (filters.property) {
    conditions.push(eq(storeRequests.propertyId, filters.property));
  }
  if (filters.department) {
    conditions.push(eq(storeRequests.department, filters.department));
  }
  conditions.push(...dateRangeConditions(storeRequests.createdAt, filters));

  const rows = await db
    .select({
      id: storeRequests.id,
      status: storeRequests.status,
      total: storeRequests.total,
      createdAt: storeRequests.createdAt,
      itemCount: sql<number>`(select count(*)::int from ${storeRequestItems} where ${storeRequestItems.requestId} = ${storeRequests.id})`,
      unitCount: sql<number>`(select coalesce(sum(${storeRequestItems.qty}), 0)::int from ${storeRequestItems} where ${storeRequestItems.requestId} = ${storeRequests.id})`,
    })
    .from(storeRequests)
    .where(and(...conditions))
    .orderBy(desc(storeRequests.createdAt));

  const buckets = new Map<
    string,
    {
      key: string;
      label: string;
      srCount: number;
      unitCount: number;
      itemCount: number;
      total: number;
      completedCount: number;
    }
  >();

  for (const row of rows) {
    const year = row.createdAt.getFullYear();
    const month = row.createdAt.getMonth();
    const key = `${year}-${String(month + 1).padStart(2, "0")}`;
    const bucket = buckets.get(key) ?? {
      key,
      label: MONTH_LABEL_FORMAT.format(new Date(year, month, 1)),
      srCount: 0,
      unitCount: 0,
      itemCount: 0,
      total: 0,
      completedCount: 0,
    };
    bucket.srCount += 1;
    bucket.unitCount += toNumber(row.unitCount);
    bucket.itemCount += toNumber(row.itemCount);
    bucket.total += row.total;
    if (row.status === "Completed") bucket.completedCount += 1;
    buckets.set(key, bucket);
  }

  const sorted = Array.from(buckets.values()).sort((a, b) =>
    b.key.localeCompare(a.key),
  );

  let totalSr = 0;
  let totalUnits = 0;
  let totalItems = 0;
  let totalValue = 0;
  const tableRows: ReportRow[] = sorted.map((bucket) => {
    totalSr += bucket.srCount;
    totalUnits += bucket.unitCount;
    totalItems += bucket.itemCount;
    totalValue += bucket.total;
    return {
      month: bucket.label,
      srCount: bucket.srCount,
      itemCount: bucket.itemCount,
      unitCount: bucket.unitCount,
      total: bucket.total,
      average: Math.round(bucket.total / bucket.srCount),
      completedCount: bucket.completedCount,
    };
  });

  return {
    kpis: [
      {
        label: "Bulan Tercatat",
        value: formatNumber(sorted.length),
        hint: sorted[0] ? `Terbaru: ${sorted[0].label}` : "Belum ada data",
      },
      { label: "Jumlah SR", value: formatNumber(totalSr) },
      {
        label: "Total Unit Diminta",
        value: formatNumber(totalUnits),
        tone: "emerald",
      },
      { label: "Total Nilai SR", value: formatIDR(totalValue) },
    ],
    table: {
      columns: [
        { key: "month", label: "Bulan" },
        { key: "srCount", label: "Jumlah SR", align: "right", format: "number" },
        { key: "itemCount", label: "Total Item", align: "right", format: "number" },
        { key: "unitCount", label: "Total Unit", align: "right", format: "number" },
        { key: "total", label: "Total Nilai", align: "right", format: "idr" },
        {
          key: "average",
          label: "Rata-rata / SR",
          align: "right",
          format: "idr",
        },
        {
          key: "completedCount",
          label: "SR Selesai",
          align: "right",
          format: "number",
        },
      ],
      rows: tableRows,
      footer: {
        srCount: totalSr,
        itemCount: totalItems,
        unitCount: totalUnits,
        total: totalValue,
      },
    },
    note: "Tidak termasuk SR berstatus Draft, Rejected, dan Cancelled. Bulan mengikuti tanggal pembuatan SR.",
  };
}

// ---------------------------------------------------------------------------
// Laporan 9 — Peminjaman & Pengembalian
// ---------------------------------------------------------------------------

async function buildBorrowingReport(
  filters: ParsedFilters,
): Promise<ReportBody> {
  const fromProperty = alias(properties, "rpt_brw_from_property");
  const toProperty = alias(properties, "rpt_brw_to_property");

  const conditions: Array<SQL | undefined> = [];
  if (filters.property) {
    conditions.push(
      or(
        eq(borrowings.fromPropertyId, filters.property),
        eq(borrowings.toPropertyId, filters.property),
      ),
    );
  }
  if (filters.status) {
    conditions.push(eq(borrowings.status, filters.status as BorrowingStatus));
  }
  conditions.push(...dateRangeConditions(borrowings.createdAt, filters));

  const rows = await db
    .select({
      id: borrowings.id,
      borrowingNumber: borrowings.borrowingNumber,
      status: borrowings.status,
      createdAt: borrowings.createdAt,
      fromPropertyName: fromProperty.name,
      fromPropertyCode: fromProperty.code,
      toPropertyName: toProperty.name,
      toPropertyCode: toProperty.code,
      unitCount: sql<number>`(select coalesce(sum(${borrowingItems.qty}), 0)::int from ${borrowingItems} where ${borrowingItems.borrowingId} = ${borrowings.id})`,
      returnedCount: sql<number>`(select coalesce(sum(${borrowingItems.returnedQty}), 0)::int from ${borrowingItems} where ${borrowingItems.borrowingId} = ${borrowings.id})`,
      verifiedCount: sql<number>`(select coalesce(sum(${borrowingItems.verifiedQty}), 0)::int from ${borrowingItems} where ${borrowingItems.borrowingId} = ${borrowings.id})`,
      totalValue: sql<string>`(select coalesce(sum(${borrowingItems.lineTotal}), 0)::bigint from ${borrowingItems} where ${borrowingItems.borrowingId} = ${borrowings.id})`,
      unsettledValue: sql<string>`(select coalesce(sum(greatest(${borrowingItems.qty} - ${borrowingItems.verifiedQty}, 0) * ${borrowingItems.price}), 0)::bigint from ${borrowingItems} where ${borrowingItems.borrowingId} = ${borrowings.id})`,
    })
    .from(borrowings)
    .innerJoin(fromProperty, eq(borrowings.fromPropertyId, fromProperty.id))
    .innerJoin(toProperty, eq(borrowings.toPropertyId, toProperty.id))
    .where(and(...conditions))
    .orderBy(desc(borrowings.createdAt), desc(borrowings.id))
    .limit(BORROWING_LIMIT);

  let totalUnits = 0;
  let totalReturned = 0;
  let totalVerified = 0;
  let totalRemaining = 0;
  let totalValue = 0;
  let totalOutstanding = 0;
  let activeCount = 0;
  let pendingVerifyUnits = 0;
  let settledCount = 0;

  const tableRows: ReportRow[] = rows.map((row) => {
    const unitCount = toNumber(row.unitCount);
    const returnedCount = toNumber(row.returnedCount);
    const verifiedCount = toNumber(row.verifiedCount);
    const remainingUnit = Math.max(0, unitCount - returnedCount);
    const pendingVerify = Math.max(0, returnedCount - verifiedCount);
    const value = toNumber(row.totalValue);
    const isActive = BORROWING_ACTIVE_STATUSES.includes(row.status);
    const outstandingValue = isActive ? toNumber(row.unsettledValue) : 0;

    totalUnits += unitCount;
    totalReturned += returnedCount;
    totalVerified += verifiedCount;
    totalRemaining += remainingUnit;
    totalValue += value;
    totalOutstanding += outstandingValue;
    if (isActive) activeCount += 1;
    if (isActive) pendingVerifyUnits += pendingVerify;
    if (row.status === "Settled") settledCount += 1;

    return {
      date: row.createdAt.toISOString(),
      borrowingNumber: row.borrowingNumber,
      fromProperty: `${row.fromPropertyCode} — ${row.fromPropertyName}`,
      toProperty: `${row.toPropertyCode} — ${row.toPropertyName}`,
      status: row.status,
      unitCount,
      returnedCount,
      verifiedCount,
      remainingUnit,
      totalValue: value,
      outstandingValue,
    };
  });

  let secondary: ReportSecondaryTable | undefined;
  if (rows.length > 0) {
    const itemRows = await db
      .select({
        borrowingNumber: borrowings.borrowingNumber,
        status: borrowings.status,
        productName: borrowingItems.productName,
        sku: borrowingItems.sku,
        unit: borrowingItems.unit,
        qty: borrowingItems.qty,
        returnedQty: borrowingItems.returnedQty,
        verifiedQty: borrowingItems.verifiedQty,
        price: borrowingItems.price,
      })
      .from(borrowingItems)
      .innerJoin(borrowings, eq(borrowingItems.borrowingId, borrowings.id))
      .where(
        inArray(
          borrowingItems.borrowingId,
          rows.map((row) => row.id),
        ),
      )
      .orderBy(
        desc(borrowings.createdAt),
        desc(borrowings.id),
        asc(borrowingItems.productName),
      );

    let itemQty = 0;
    let itemReturned = 0;
    let itemPendingVerify = 0;
    let itemVerified = 0;
    let itemRemaining = 0;
    let itemOutstanding = 0;
    const itemTableRows: ReportRow[] = itemRows.map((item) => {
      const remaining = Math.max(0, item.qty - item.returnedQty);
      const pendingVerify = Math.max(0, item.returnedQty - item.verifiedQty);
      const isActive = BORROWING_ACTIVE_STATUSES.includes(item.status);
      const outstandingValue = isActive
        ? Math.max(0, item.qty - item.verifiedQty) * item.price
        : 0;
      itemQty += item.qty;
      itemReturned += item.returnedQty;
      itemPendingVerify += pendingVerify;
      itemVerified += item.verifiedQty;
      itemRemaining += remaining;
      itemOutstanding += outstandingValue;
      return {
        borrowingNumber: item.borrowingNumber,
        product: item.productName,
        sku: item.sku,
        unit: item.unit,
        qty: item.qty,
        returnedQty: item.returnedQty,
        pendingVerify,
        verifiedQty: item.verifiedQty,
        remainingQty: remaining,
        outstandingValue,
        status: item.status,
      };
    });

    secondary = {
      title: "Detail Barang & Pengembalian",
      description:
        "Progres pengembalian fisik dan verifikasi Finance untuk setiap barang yang dipinjam.",
      table: {
        columns: [
          { key: "borrowingNumber", label: "No. Peminjaman" },
          { key: "product", label: "Produk" },
          { key: "sku", label: "SKU" },
          { key: "unit", label: "Satuan" },
          { key: "qty", label: "Jumlah", align: "right", format: "number" },
          {
            key: "returnedQty",
            label: "Kembali",
            align: "right",
            format: "number",
          },
          {
            key: "pendingVerify",
            label: "Menunggu Verifikasi",
            align: "right",
            format: "number",
          },
          {
            key: "verifiedQty",
            label: "Diverifikasi",
            align: "right",
            format: "number",
          },
          {
            key: "remainingQty",
            label: "Sisa Belum Kembali",
            align: "right",
            format: "number",
          },
          {
            key: "outstandingValue",
            label: "Nilai Sisa",
            align: "right",
            format: "idr",
          },
          { key: "status", label: "Status Transaksi" },
        ],
        rows: itemTableRows,
        footer: {
          qty: itemQty,
          returnedQty: itemReturned,
          pendingVerify: itemPendingVerify,
          verifiedQty: itemVerified,
          remainingQty: itemRemaining,
          outstandingValue: itemOutstanding,
        },
      },
    };
  }

  return {
    kpis: [
      { label: "Total Transaksi", value: formatNumber(rows.length) },
      {
        label: "Sedang Dipinjam",
        value: formatNumber(activeCount),
        hint: "Outstanding / Partially Returned / Pending Return Verification",
        tone: activeCount > 0 ? "violet" : "default",
      },
      {
        label: "Menunggu Verifikasi",
        value: `${formatNumber(pendingVerifyUnits)} unit`,
        hint: "Sudah diterima Admin, belum diverifikasi Finance",
        tone: pendingVerifyUnits > 0 ? "amber" : "default",
      },
      {
        label: "Sisa Kewajiban",
        value: formatIDR(totalOutstanding),
        hint: `${formatNumber(totalRemaining)} unit belum kembali`,
        tone: totalOutstanding > 0 ? "amber" : "emerald",
      },
      {
        label: "Lunas (Settled)",
        value: formatNumber(settledCount),
        tone: "emerald",
      },
    ],
    table: {
      columns: [
        { key: "date", label: "Tanggal", format: "date" },
        { key: "borrowingNumber", label: "No. Peminjaman" },
        { key: "fromProperty", label: "Pemberi" },
        { key: "toProperty", label: "Peminjam" },
        { key: "status", label: "Status" },
        {
          key: "unitCount",
          label: "Total Unit",
          align: "right",
          format: "number",
        },
        {
          key: "returnedCount",
          label: "Kembali",
          align: "right",
          format: "number",
        },
        {
          key: "verifiedCount",
          label: "Terverifikasi",
          align: "right",
          format: "number",
        },
        {
          key: "remainingUnit",
          label: "Sisa Unit",
          align: "right",
          format: "number",
        },
        { key: "totalValue", label: "Nilai", align: "right", format: "idr" },
        {
          key: "outstandingValue",
          label: "Sisa Kewajiban",
          align: "right",
          format: "idr",
        },
      ],
      rows: tableRows,
      footer: {
        unitCount: totalUnits,
        returnedCount: totalReturned,
        verifiedCount: totalVerified,
        remainingUnit: totalRemaining,
        totalValue,
        outstandingValue: totalOutstanding,
      },
    },
    secondary,
    note: "Sisa kewajiban dihitung dari (jumlah dipinjam − jumlah terverifikasi Finance) × harga barang untuk transaksi berstatus Outstanding, Partially Returned, dan Pending Return Verification.",
  };
}

// ---------------------------------------------------------------------------
// Laporan 10 — Utang Antar-Property
// ---------------------------------------------------------------------------

async function buildDebtReport(filters: ParsedFilters): Promise<ReportBody> {
  const fromProperty = alias(properties, "rpt_debt_from_property");
  const toProperty = alias(properties, "rpt_debt_to_property");

  const conditions: Array<SQL | undefined> = [
    inArray(borrowings.status, BORROWING_ACTIVE_STATUSES),
  ];
  if (filters.property) {
    conditions.push(
      or(
        eq(borrowings.fromPropertyId, filters.property),
        eq(borrowings.toPropertyId, filters.property),
      ),
    );
  }

  const rows = await db
    .select({
      id: borrowings.id,
      borrowingNumber: borrowings.borrowingNumber,
      status: borrowings.status,
      createdAt: borrowings.createdAt,
      fromPropertyId: borrowings.fromPropertyId,
      fromPropertyName: fromProperty.name,
      fromPropertyCode: fromProperty.code,
      toPropertyId: borrowings.toPropertyId,
      toPropertyName: toProperty.name,
      toPropertyCode: toProperty.code,
      unitCount: sql<number>`(select coalesce(sum(${borrowingItems.qty}), 0)::int from ${borrowingItems} where ${borrowingItems.borrowingId} = ${borrowings.id})`,
      returnedCount: sql<number>`(select coalesce(sum(${borrowingItems.returnedQty}), 0)::int from ${borrowingItems} where ${borrowingItems.borrowingId} = ${borrowings.id})`,
      verifiedCount: sql<number>`(select coalesce(sum(${borrowingItems.verifiedQty}), 0)::int from ${borrowingItems} where ${borrowingItems.borrowingId} = ${borrowings.id})`,
      unsettledValue: sql<string>`(select coalesce(sum(greatest(${borrowingItems.qty} - ${borrowingItems.verifiedQty}, 0) * ${borrowingItems.price}), 0)::bigint from ${borrowingItems} where ${borrowingItems.borrowingId} = ${borrowings.id})`,
    })
    .from(borrowings)
    .innerJoin(fromProperty, eq(borrowings.fromPropertyId, fromProperty.id))
    .innerJoin(toProperty, eq(borrowings.toPropertyId, toProperty.id))
    .where(and(...conditions))
    .orderBy(desc(borrowings.createdAt), desc(borrowings.id));

  interface PairGroup {
    key: string;
    fromLabel: string;
    toLabel: string;
    txCount: number;
    remainingUnit: number;
    pendingVerify: number;
    outstandingValue: number;
  }

  const pairs = new Map<string, PairGroup>();
  let totalRemaining = 0;
  let pendingVerifyUnits = 0;
  let totalOutstanding = 0;

  const detailRows: ReportRow[] = rows.map((row) => {
    const unitCount = toNumber(row.unitCount);
    const returnedCount = toNumber(row.returnedCount);
    const verifiedCount = toNumber(row.verifiedCount);
    const remainingUnit = Math.max(0, unitCount - returnedCount);
    const pendingVerify = Math.max(0, returnedCount - verifiedCount);
    const outstandingValue = toNumber(row.unsettledValue);
    const fromLabel = `${row.fromPropertyCode} — ${row.fromPropertyName}`;
    const toLabel = `${row.toPropertyCode} — ${row.toPropertyName}`;

    totalRemaining += remainingUnit;
    pendingVerifyUnits += pendingVerify;
    totalOutstanding += outstandingValue;

    const key = `${row.fromPropertyId}:${row.toPropertyId}`;
    const pair = pairs.get(key) ?? {
      key,
      fromLabel,
      toLabel,
      txCount: 0,
      remainingUnit: 0,
      pendingVerify: 0,
      outstandingValue: 0,
    };
    pair.txCount += 1;
    pair.remainingUnit += remainingUnit;
    pair.pendingVerify += pendingVerify;
    pair.outstandingValue += outstandingValue;
    pairs.set(key, pair);

    return {
      borrowingNumber: row.borrowingNumber,
      date: row.createdAt.toISOString(),
      fromProperty: fromLabel,
      toProperty: toLabel,
      status: row.status,
      remainingUnit,
      pendingVerify,
      outstandingValue,
    };
  });

  const pairGroups = Array.from(pairs.values()).sort(
    (a, b) =>
      b.outstandingValue - a.outstandingValue ||
      a.fromLabel.localeCompare(b.fromLabel, "id-ID") ||
      a.toLabel.localeCompare(b.toLabel, "id-ID"),
  );

  const tableRows: ReportRow[] = pairGroups.map((group) => ({
    fromProperty: group.fromLabel,
    toProperty: group.toLabel,
    txCount: group.txCount,
    remainingUnit: group.remainingUnit,
    pendingVerify: group.pendingVerify,
    outstandingValue: group.outstandingValue,
  }));

  return {
    kpis: [
      {
        label: "Total Kewajiban",
        value: formatIDR(totalOutstanding),
        tone: totalOutstanding > 0 ? "amber" : "emerald",
      },
      {
        label: "Transaksi Aktif",
        value: formatNumber(rows.length),
        hint: `${formatNumber(pairs.size)} pasangan property`,
      },
      {
        label: "Sisa Unit Belum Kembali",
        value: `${formatNumber(totalRemaining)} unit`,
        tone: totalRemaining > 0 ? "red" : "emerald",
      },
      {
        label: "Menunggu Verifikasi",
        value: `${formatNumber(pendingVerifyUnits)} unit`,
        hint: "Sudah diterima Admin, belum diverifikasi Finance",
        tone: pendingVerifyUnits > 0 ? "violet" : "default",
      },
    ],
    table: {
      columns: [
        { key: "fromProperty", label: "Property Pemberi" },
        { key: "toProperty", label: "Property Peminjam" },
        {
          key: "txCount",
          label: "Transaksi Aktif",
          align: "right",
          format: "number",
        },
        {
          key: "remainingUnit",
          label: "Sisa Unit Belum Kembali",
          align: "right",
          format: "number",
        },
        {
          key: "pendingVerify",
          label: "Menunggu Verifikasi",
          align: "right",
          format: "number",
        },
        {
          key: "outstandingValue",
          label: "Nilai Kewajiban",
          align: "right",
          format: "idr",
        },
      ],
      rows: tableRows,
      footer: {
        txCount: rows.length,
        remainingUnit: totalRemaining,
        pendingVerify: pendingVerifyUnits,
        outstandingValue: totalOutstanding,
      },
    },
    secondary: {
      title: "Rincian Transaksi Aktif",
      description:
        "Transaksi peminjaman yang belum lunas beserta sisa kewajibannya.",
      table: {
        columns: [
          { key: "borrowingNumber", label: "No. Peminjaman" },
          { key: "date", label: "Tanggal", format: "date" },
          { key: "fromProperty", label: "Property Pemberi" },
          { key: "toProperty", label: "Property Peminjam" },
          { key: "status", label: "Status" },
          {
            key: "remainingUnit",
            label: "Sisa Kembali",
            align: "right",
            format: "number",
          },
          {
            key: "pendingVerify",
            label: "Menunggu Verifikasi",
            align: "right",
            format: "number",
          },
          {
            key: "outstandingValue",
            label: "Nilai Kewajiban",
            align: "right",
            format: "idr",
          },
        ],
        rows: detailRows,
        footer: {
          remainingUnit: totalRemaining,
          pendingVerify: pendingVerifyUnits,
          outstandingValue: totalOutstanding,
        },
      },
    },
    note: "Status aktif yang dihitung: Outstanding, Partially Returned, dan Pending Return Verification. Nilai kewajiban = (jumlah dipinjam − jumlah terverifikasi Finance) × harga barang.",
  };
}

const BUILDERS: Record<ReportDefinition["id"], ReportBuilder> = {
  stock: buildStockReport,
  valuation: buildValuationReport,
  "stock-in": buildStockInReport,
  "stock-out": buildStockOutReport,
  adjustment: buildAdjustmentReport,
  "store-requests": buildStoreRequestsReport,
  "top-products": buildTopProductsReport,
  "monthly-usage": buildMonthlyUsageReport,
  borrowing: buildBorrowingReport,
  debt: buildDebtReport,
};

// ---------------------------------------------------------------------------
// Opsi filter & orkestrasi halaman
// ---------------------------------------------------------------------------

async function loadFilterOptions(): Promise<ReportFilterOptions> {
  const [propertyRows, categoryRows, departmentRows] = await Promise.all([
    db
      .select({ id: properties.id, code: properties.code, name: properties.name })
      .from(properties)
      .orderBy(asc(properties.name)),
    db
      .select({ id: categories.id, name: categories.name })
      .from(categories)
      .orderBy(asc(categories.sortOrder), asc(categories.name)),
    db
      .selectDistinct({ department: storeRequests.department })
      .from(storeRequests)
      .orderBy(asc(storeRequests.department)),
  ]);

  return {
    properties: propertyRows,
    categories: categoryRows,
    departments: departmentRows
      .map((row) => row.department)
      .filter((department): department is string => Boolean(department)),
  };
}

function buildPeriodLabel(filters: ParsedFilters): string {
  if (filters.fromDate && filters.toDate) {
    return `${formatDateShort(filters.fromDate)} – ${formatDateShort(filters.toDate)}`;
  }
  if (filters.fromDate) return `Sejak ${formatDateShort(filters.fromDate)}`;
  if (filters.toDate) return `Hingga ${formatDateShort(filters.toDate)}`;
  return "Semua periode";
}

/** Data lengkap halaman Laporan (Admin & Finance). */
export async function getReportsPageData(
  raw: RawSearchParams,
): Promise<ReportsPageData> {
  await requireRoles(["admin", "finance"]);

  const reportParam = normalizeAll(firstParam(raw, "report"));
  const definition = getReportDefinition(reportParam);

  const options = await loadFilterOptions();

  const rawProperty = normalizeAll(firstParam(raw, "property"));
  const rawCategory = normalizeAll(firstParam(raw, "category"));
  const rawDepartment = normalizeAll(firstParam(raw, "department"));
  const rawStatus = normalizeAll(firstParam(raw, "status"));

  let from = firstParam(raw, "from").trim();
  let to = firstParam(raw, "to").trim();

  const property = options.properties.some((p) => p.id === rawProperty)
    ? rawProperty
    : "";
  const category = options.categories.some((c) => c.id === rawCategory)
    ? rawCategory
    : "";
  const department = options.departments.includes(rawDepartment)
    ? rawDepartment
    : "";
  const status = definition.statusOptions?.some(
    (option) => option.value === rawStatus,
  )
    ? rawStatus
    : "";

  if (!parseDateOnly(from, false)) from = "";
  if (!parseDateOnly(to, true)) to = "";
  if (from && to && from > to) {
    const swap = from;
    from = to;
    to = swap;
  }

  const parsed: ParsedFilters = {
    property,
    category,
    department,
    status,
    from,
    to,
    fromDate: from ? parseDateOnly(from, false) : null,
    toDate: to ? parseDateOnly(to, true) : null,
  };

  const publicFilters: ReportFilterValues = {
    property,
    category,
    department,
    status,
    from,
    to,
  };

  const propertyName =
    options.properties.find((item) => item.id === property)?.name ?? null;
  const categoryName =
    options.categories.find((item) => item.id === category)?.name ?? null;
  const statusLabel =
    definition.statusOptions?.find((option) => option.value === status)?.label ??
    null;
  const periodLabel = buildPeriodLabel(parsed);

  const labels: FilterLabels = {
    propertyName,
    categoryName,
    statusLabel,
    periodLabel,
  };

  const filterSummary: string[] = [];
  if (definition.filters.includes("property")) {
    filterSummary.push(
      propertyName ? `Property: ${propertyName}` : "Semua property",
    );
  }
  if (definition.filters.includes("category")) {
    filterSummary.push(
      categoryName ? `Kategori: ${categoryName}` : "Semua kategori",
    );
  }
  if (definition.filters.includes("department")) {
    filterSummary.push(
      department ? `Departemen: ${department}` : "Semua departemen",
    );
  }
  if (definition.filters.includes("status")) {
    filterSummary.push(
      `${definition.statusLabel ?? "Status"}: ${statusLabel ?? "Semua"}`,
    );
  }
  if (definition.filters.includes("period")) {
    filterSummary.push(periodLabel);
  }

  const body = await BUILDERS[definition.id](parsed, labels);

  const result: ReportResult = {
    id: definition.id,
    title: definition.title,
    description: definition.description,
    category: definition.category,
    filters: publicFilters,
    filterSummary,
    periodLabel,
    generatedAt: new Date().toISOString(),
    ...body,
  };

  return {
    definition,
    result,
    filters: publicFilters,
    filterOptions: options,
    catalog: REPORT_CATALOG,
  };
}
