import "server-only";

import { and, asc, desc, eq, sql } from "drizzle-orm";

import { db } from "@/db";
import {
  products,
  properties,
  stockMovements,
  users,
} from "@/db/schema";
import { requireRole, requireRoles } from "@/lib/auth/dal";
import type {
  InventoryOverview,
  InventoryProductOption,
  InventorySummary,
  PropertyStockSummary,
  StockMovementRow,
} from "./types";

async function fetchInventoryProducts(): Promise<InventoryProductOption[]> {
  return db
    .select({
      id: products.id,
      propertyId: products.propertyId,
      propertyName: properties.name,
      propertyCode: properties.code,
      name: products.name,
      sku: products.sku,
      unit: products.unit,
      stock: products.stock,
      minStock: products.minStock,
      emoji: products.emoji,
      imageUrl: products.imageUrl,
    })
    .from(products)
    .innerJoin(properties, eq(products.propertyId, properties.id))
    .where(eq(products.isActive, true))
    .orderBy(asc(properties.name), asc(products.name));
}

async function fetchStockMovements(limit: number): Promise<StockMovementRow[]> {
  const rows = await db
    .select({
      id: stockMovements.id,
      propertyId: stockMovements.propertyId,
      propertyName: properties.name,
      propertyCode: properties.code,
      productId: stockMovements.productId,
      productName: products.name,
      productSku: products.sku,
      productUnit: products.unit,
      productEmoji: products.emoji,
      productImageUrl: products.imageUrl,
      type: stockMovements.type,
      quantity: stockMovements.quantity,
      stockBefore: stockMovements.stockBefore,
      stockAfter: stockMovements.stockAfter,
      referenceType: stockMovements.referenceType,
      referenceNumber: stockMovements.referenceNumber,
      note: stockMovements.note,
      performedByName: users.name,
      createdAt: stockMovements.createdAt,
    })
    .from(stockMovements)
    .innerJoin(properties, eq(stockMovements.propertyId, properties.id))
    .innerJoin(products, eq(stockMovements.productId, products.id))
    .leftJoin(users, eq(stockMovements.performedById, users.id))
    .orderBy(desc(stockMovements.createdAt), desc(stockMovements.id))
    .limit(limit);

  return rows.map((row) => ({
    ...row,
    performedByName: row.performedByName ?? "Sistem",
    createdAt: row.createdAt.toISOString(),
  }));
}

async function fetchInventorySummary(): Promise<InventorySummary> {
  const [row] = await db
    .select({
      totalActiveProducts: sql<number>`count(*)::int`,
      totalStockUnits: sql<string>`coalesce(sum(${products.stock}), 0)::bigint`,
      inventoryValue: sql<string>`coalesce(sum(${products.stock} * ${products.costPrice}), 0)::bigint`,
      lowStockCount: sql<number>`count(*) filter (where ${products.stock} > 0 and ${products.stock} <= ${products.minStock})::int`,
      outOfStockCount: sql<number>`count(*) filter (where ${products.stock} <= 0)::int`,
    })
    .from(products)
    .where(eq(products.isActive, true));

  return {
    totalActiveProducts: Number(row?.totalActiveProducts ?? 0),
    totalStockUnits: Number(row?.totalStockUnits ?? 0),
    inventoryValue: Number(row?.inventoryValue ?? 0),
    lowStockCount: Number(row?.lowStockCount ?? 0),
    outOfStockCount: Number(row?.outOfStockCount ?? 0),
  };
}

async function fetchPropertyStockSummaries(): Promise<PropertyStockSummary[]> {
  const rows = await db
    .select({
      propertyId: properties.id,
      propertyName: properties.name,
      propertyCode: properties.code,
      productCount: sql<number>`count(${products.id})::int`,
      lowStockCount: sql<number>`count(*) filter (where ${products.stock} > 0 and ${products.stock} <= ${products.minStock})::int`,
      outOfStockCount: sql<number>`count(*) filter (where ${products.stock} <= 0)::int`,
      inventoryValue: sql<string>`coalesce(sum(${products.stock} * ${products.costPrice}), 0)::bigint`,
    })
    .from(properties)
    .leftJoin(
      products,
      and(
        eq(products.propertyId, properties.id),
        eq(products.isActive, true),
      ),
    )
    .groupBy(properties.id)
    .orderBy(asc(properties.name));

  return rows.map((row) => ({
    propertyId: row.propertyId,
    propertyName: row.propertyName,
    propertyCode: row.propertyCode,
    productCount: Number(row.productCount ?? 0),
    lowStockCount: Number(row.lowStockCount ?? 0),
    outOfStockCount: Number(row.outOfStockCount ?? 0),
    inventoryValue: Number(row.inventoryValue ?? 0),
  }));
}

async function loadInventoryOverview(
  movementLimit: number,
): Promise<InventoryOverview> {
  const [summary, productOptions, movements, propertySummaries] =
    await Promise.all([
      fetchInventorySummary(),
      fetchInventoryProducts(),
      fetchStockMovements(movementLimit),
      fetchPropertyStockSummaries(),
    ]);

  return {
    summary,
    products: productOptions,
    movements,
    propertySummaries,
    generatedAt: new Date().toISOString(),
  };
}

/** Data lengkap halaman Persediaan (Admin & Finance). */
export async function getInventoryPageData(): Promise<InventoryOverview> {
  await requireRoles(["admin", "finance"]);
  return loadInventoryOverview(200);
}

/** Ringkasan persediaan untuk dashboard Admin (khusus Admin). */
export async function getAdminInventoryOverview(): Promise<InventoryOverview> {
  await requireRole("admin");
  return loadInventoryOverview(6);
}

/** Ringkasan nilai persediaan per property untuk dashboard Finance. */
export async function getFinancePropertySummaries(): Promise<
  PropertyStockSummary[]
> {
  await requireRole("finance");
  return fetchPropertyStockSummaries();
}
