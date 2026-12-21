import "server-only";

import { and, asc, desc, eq, isNotNull, sql } from "drizzle-orm";

import { db } from "@/db";
import {
  categories,
  products,
  properties,
  purchaseItems,
  purchases,
} from "@/db/schema";
import { requireRoles } from "@/lib/auth/dal";
import type { SessionUser } from "@/lib/auth/types";
import type { PropertyOption } from "@/lib/users/types";
import type {
  CatalogCategory,
  CatalogProduct,
  ManagedCategory,
  ManagedProduct,
  ProductPurchaseHistoryItem,
} from "./types";

/**
 * Katalog aktif untuk staff: hanya produk aktif di property milik staff.
 * Dipanggil dari layout staff yang sudah memverifikasi role.
 */
export async function getStaffCatalog(user: SessionUser): Promise<{
  categories: CatalogCategory[];
  products: CatalogProduct[];
}> {
  if (!user.propertyId) return { categories: [], products: [] };

  const categoryRows = await db
    .select({
      id: categories.id,
      name: categories.name,
      emoji: categories.emoji,
      gradient: categories.gradient,
    })
    .from(categories)
    .orderBy(asc(categories.sortOrder), asc(categories.name));

  const rows = await db
    .select({
      id: products.id,
      propertyId: products.propertyId,
      name: products.name,
      sku: products.sku,
      categoryId: products.categoryId,
      categoryName: categories.name,
      categoryEmoji: categories.emoji,
      categoryGradient: categories.gradient,
      unit: products.unit,
      price: products.price,
      stock: products.stock,
      minStock: products.minStock,
      emoji: products.emoji,
      description: products.description,
      imageUrl: products.imageUrl,
    })
    .from(products)
    .innerJoin(categories, eq(products.categoryId, categories.id))
    .where(
      and(
        eq(products.propertyId, user.propertyId),
        eq(products.isActive, true),
      ),
    )
    .orderBy(asc(categories.sortOrder), asc(products.name));

  const usedCategoryIds = new Set(rows.map((row) => row.categoryId));
  return {
    categories: categoryRows.filter((category) =>
      usedCategoryIds.has(category.id),
    ),
    products: rows,
  };
}

/** Semua produk untuk halaman manajemen katalog (khusus Admin). */
export async function getManagedProducts(): Promise<ManagedProduct[]> {
  await requireRoles(["admin", "finance"]);

  const rows = await db
    .select({
      id: products.id,
      propertyId: products.propertyId,
      propertyName: properties.name,
      propertyCode: properties.code,
      categoryId: products.categoryId,
      categoryName: categories.name,
      categoryEmoji: categories.emoji,
      categoryGradient: categories.gradient,
      name: products.name,
      sku: products.sku,
      unit: products.unit,
      price: products.price,
      costPrice: products.costPrice,
      stock: products.stock,
      minStock: products.minStock,
      emoji: products.emoji,
      description: products.description,
      imageUrl: products.imageUrl,
      isActive: products.isActive,
      createdAt: products.createdAt,
      updatedAt: products.updatedAt,
    })
    .from(products)
    .innerJoin(properties, eq(products.propertyId, properties.id))
    .innerJoin(categories, eq(products.categoryId, categories.id))
    .orderBy(
      asc(properties.name),
      asc(categories.sortOrder),
      asc(products.name),
    );

  return rows.map((row) => ({
    ...row,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }));
}

/** Semua kategori beserta jumlah produk yang memakainya (khusus Admin). */
export async function getManagedCategories(): Promise<ManagedCategory[]> {
  await requireRoles(["admin", "finance"]);

  return db
    .select({
      id: categories.id,
      name: categories.name,
      emoji: categories.emoji,
      gradient: categories.gradient,
      sortOrder: categories.sortOrder,
      productCount: sql<number>`count(${products.id})::int`,
    })
    .from(categories)
    .leftJoin(products, eq(products.categoryId, categories.id))
    .groupBy(categories.id)
    .orderBy(asc(categories.sortOrder), asc(categories.name));
}

/** Pilihan property untuk form produk (khusus Admin). */
export async function getProductPropertyOptions(): Promise<PropertyOption[]> {
  await requireRoles(["admin", "finance"]);

  return db
    .select({
      id: properties.id,
      name: properties.name,
      code: properties.code,
      city: properties.city,
    })
    .from(properties)
    .orderBy(asc(properties.name));
}

/** Histori pembelian per produk untuk membandingkan harga antar-supplier (khusus Admin). */
export async function getProductPurchaseHistory(): Promise<
  Record<string, ProductPurchaseHistoryItem[]>
> {
  await requireRoles(["admin", "finance"]);

  const rows = await db
    .select({
      id: purchaseItems.id,
      productId: purchaseItems.productId,
      purchaseId: purchases.id,
      purchaseNumber: purchases.purchaseNumber,
      supplier: purchases.supplier,
      invoiceNumber: purchases.invoiceNumber,
      qty: purchaseItems.qty,
      unit: purchaseItems.unit,
      unitPrice: purchaseItems.unitPrice,
      lineTotal: purchaseItems.lineTotal,
      avgBefore: purchaseItems.avgBefore,
      avgAfter: purchaseItems.avgAfter,
      purchasedAt: purchases.createdAt,
    })
    .from(purchaseItems)
    .innerJoin(purchases, eq(purchaseItems.purchaseId, purchases.id))
    .where(isNotNull(purchaseItems.productId))
    .orderBy(desc(purchases.createdAt), asc(purchaseItems.unitPrice))
    .limit(500);

  const grouped: Record<string, ProductPurchaseHistoryItem[]> = {};
  for (const row of rows) {
    if (!row.productId) continue;
    const list = grouped[row.productId] ?? [];
    list.push({
      id: row.id,
      purchaseId: row.purchaseId,
      purchaseNumber: row.purchaseNumber,
      supplier: row.supplier,
      invoiceNumber: row.invoiceNumber,
      qty: row.qty,
      unit: row.unit,
      unitPrice: row.unitPrice,
      lineTotal: row.lineTotal,
      avgBefore: row.avgBefore,
      avgAfter: row.avgAfter,
      purchasedAt: row.purchasedAt.toISOString(),
    });
    grouped[row.productId] = list;
  }

  return grouped;
}
