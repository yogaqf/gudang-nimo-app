import "server-only";

import { asc, desc, eq, inArray } from "drizzle-orm";

import { db } from "@/db";
import {
  products,
  properties,
  purchaseItems,
  purchases,
  suppliers,
  users,
} from "@/db/schema";
import { requireRoles } from "@/lib/auth/dal";
import type { PropertyOption } from "@/lib/users/types";
import type {
  PurchaseItemView,
  PurchaseProductOption,
  PurchaseView,
} from "./types";

export async function getPurchasesPageData(): Promise<{
  purchases: PurchaseView[];
  products: PurchaseProductOption[];
  properties: PropertyOption[];
  suppliers: string[];
}> {
  await requireRoles(["admin", "finance"]);

  const [purchaseRows, productRows, propertyRows, supplierRows] =
    await Promise.all([
    db
      .select({
        id: purchases.id,
        purchaseNumber: purchases.purchaseNumber,
        propertyId: purchases.propertyId,
        propertyName: properties.name,
        propertyCode: properties.code,
        supplier: purchases.supplier,
        invoiceNumber: purchases.invoiceNumber,
        note: purchases.note,
        totalAmount: purchases.totalAmount,
        createdByName: users.name,
        createdAt: purchases.createdAt,
      })
      .from(purchases)
      .innerJoin(properties, eq(purchases.propertyId, properties.id))
      .leftJoin(users, eq(purchases.createdById, users.id))
      .orderBy(desc(purchases.createdAt), desc(purchases.id))
      .limit(200),
    db
      .select({
        id: products.id,
        propertyId: products.propertyId,
        propertyName: properties.name,
        propertyCode: properties.code,
        name: products.name,
        sku: products.sku,
        unit: products.unit,
        stock: products.stock,
        acquisitionPrice: products.costPrice,
        emoji: products.emoji,
        imageUrl: products.imageUrl,
      })
      .from(products)
      .innerJoin(properties, eq(products.propertyId, properties.id))
      .where(eq(products.isActive, true))
      .orderBy(asc(properties.name), asc(products.name)),
    db
      .select({
        id: properties.id,
        name: properties.name,
        code: properties.code,
        city: properties.city,
      })
      .from(properties)
      .orderBy(asc(properties.name)),
    db
      .select({ name: suppliers.name })
      .from(suppliers)
      .where(eq(suppliers.isActive, true))
      .orderBy(asc(suppliers.name)),
  ]);

  const itemsByPurchase = new Map<string, PurchaseItemView[]>();
  if (purchaseRows.length > 0) {
    const purchaseIds = purchaseRows.map((row) => row.id);
    const itemRows = await db
      .select({
        id: purchaseItems.id,
        purchaseId: purchaseItems.purchaseId,
        productId: purchaseItems.productId,
        productName: purchaseItems.productName,
        sku: purchaseItems.sku,
        unit: purchaseItems.unit,
        emoji: purchaseItems.emoji,
        qty: purchaseItems.qty,
        unitPrice: purchaseItems.unitPrice,
        lineTotal: purchaseItems.lineTotal,
        avgBefore: purchaseItems.avgBefore,
        avgAfter: purchaseItems.avgAfter,
      })
      .from(purchaseItems)
      .where(inArray(purchaseItems.purchaseId, purchaseIds))
      .orderBy(asc(purchaseItems.createdAt), asc(purchaseItems.productName));

    for (const item of itemRows) {
      const list = itemsByPurchase.get(item.purchaseId) ?? [];
      list.push({
        id: item.id,
        productId: item.productId,
        productName: item.productName,
        sku: item.sku,
        unit: item.unit,
        emoji: item.emoji,
        qty: item.qty,
        unitPrice: item.unitPrice,
        lineTotal: item.lineTotal,
        avgBefore: item.avgBefore,
        avgAfter: item.avgAfter,
      });
      itemsByPurchase.set(item.purchaseId, list);
    }
  }

  const purchaseViews: PurchaseView[] = purchaseRows.map((row) => {
    const items = itemsByPurchase.get(row.id) ?? [];
    return {
      id: row.id,
      purchaseNumber: row.purchaseNumber,
      propertyId: row.propertyId,
      propertyName: row.propertyName,
      propertyCode: row.propertyCode,
      supplier: row.supplier,
      invoiceNumber: row.invoiceNumber,
      note: row.note,
      totalAmount: row.totalAmount,
      itemCount: items.length,
      unitCount: items.reduce((sum, item) => sum + item.qty, 0),
      createdByName: row.createdByName ?? "Sistem",
      createdAt: row.createdAt.toISOString(),
      items,
    };
  });

  return {
    purchases: purchaseViews,
    products: productRows,
    properties: propertyRows,
    suppliers: supplierRows.map((row) => row.name),
  };
}
