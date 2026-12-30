import "server-only";

import { asc, desc, eq, inArray } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

import { db } from "@/db";
import {
  borrowingItems,
  borrowings,
  products,
  properties,
  users,
} from "@/db/schema";
import { requireRole } from "@/lib/auth/dal";
import {
  isBorrowingDebtStatus,
  type BorrowingItemView,
  type BorrowingProductOption,
  type BorrowingPropertyOption,
  type BorrowingView,
} from "./types";

const fromProperty = alias(properties, "brw_from_property");
const toProperty = alias(properties, "brw_to_property");
const requesterUsers = alias(users, "brw_requester");
const approverUsers = alias(users, "brw_approver");
const dispatcherUsers = alias(users, "brw_dispatcher");
const verifierUsers = alias(users, "brw_verifier");

function toIso(value: Date | null): string | null {
  return value ? value.toISOString() : null;
}

async function loadBorrowings(): Promise<BorrowingView[]> {
  const rows = await db
    .select({
      id: borrowings.id,
      borrowingNumber: borrowings.borrowingNumber,
      fromPropertyId: borrowings.fromPropertyId,
      fromPropertyName: fromProperty.name,
      fromPropertyCode: fromProperty.code,
      toPropertyId: borrowings.toPropertyId,
      toPropertyName: toProperty.name,
      toPropertyCode: toProperty.code,
      requestedById: borrowings.requestedById,
      requestedByName: requesterUsers.name,
      status: borrowings.status,
      note: borrowings.note,
      rejectionReason: borrowings.rejectionReason,
      approvedByName: approverUsers.name,
      approvedAt: borrowings.approvedAt,
      dispatchedByName: dispatcherUsers.name,
      dispatchedAt: borrowings.dispatchedAt,
      createdAt: borrowings.createdAt,
      updatedAt: borrowings.updatedAt,
    })
    .from(borrowings)
    .innerJoin(fromProperty, eq(borrowings.fromPropertyId, fromProperty.id))
    .innerJoin(toProperty, eq(borrowings.toPropertyId, toProperty.id))
    .innerJoin(requesterUsers, eq(borrowings.requestedById, requesterUsers.id))
    .leftJoin(approverUsers, eq(borrowings.approvedById, approverUsers.id))
    .leftJoin(dispatcherUsers, eq(borrowings.dispatchedById, dispatcherUsers.id))
    .orderBy(desc(borrowings.createdAt), desc(borrowings.id))
    .limit(300);

  if (rows.length === 0) return [];

  const borrowingIds = rows.map((row) => row.id);
  const itemRows = await db
    .select({
      id: borrowingItems.id,
      borrowingId: borrowingItems.borrowingId,
      productId: borrowingItems.productId,
      productName: borrowingItems.productName,
      sku: borrowingItems.sku,
      unit: borrowingItems.unit,
      emoji: borrowingItems.emoji,
      qty: borrowingItems.qty,
      returnedQty: borrowingItems.returnedQty,
      verifiedQty: borrowingItems.verifiedQty,
      price: borrowingItems.price,
      lineTotal: borrowingItems.lineTotal,
      returnedAt: borrowingItems.returnedAt,
      verifiedAt: borrowingItems.verifiedAt,
      verifiedByName: verifierUsers.name,
      currentStock: products.stock,
      productIsActive: products.isActive,
    })
    .from(borrowingItems)
    .leftJoin(products, eq(borrowingItems.productId, products.id))
    .leftJoin(verifierUsers, eq(borrowingItems.verifiedById, verifierUsers.id))
    .where(inArray(borrowingItems.borrowingId, borrowingIds))
    .orderBy(
      asc(borrowingItems.createdAt),
      asc(borrowingItems.productName),
      asc(borrowingItems.id),
    );

  const itemsByBorrowing = new Map<string, BorrowingItemView[]>();
  for (const item of itemRows) {
    const remainingQty = Math.max(0, item.qty - item.returnedQty);
    const pendingVerifyQty = Math.max(0, item.returnedQty - item.verifiedQty);
    const list = itemsByBorrowing.get(item.borrowingId) ?? [];
    list.push({
      id: item.id,
      productId: item.productId,
      productName: item.productName,
      sku: item.sku,
      unit: item.unit,
      emoji: item.emoji,
      qty: item.qty,
      returnedQty: item.returnedQty,
      verifiedQty: item.verifiedQty,
      remainingQty,
      pendingVerifyQty,
      price: item.price,
      lineTotal: item.lineTotal,
      outstandingValue: Math.max(0, item.qty - item.verifiedQty) * item.price,
      currentStock: item.currentStock,
      productIsActive: item.productIsActive,
      returnedAt: toIso(item.returnedAt),
      verifiedAt: toIso(item.verifiedAt),
      verifiedByName: item.verifiedByName,
    });
    itemsByBorrowing.set(item.borrowingId, list);
  }

  return rows.map((row) => {
    const items = itemsByBorrowing.get(row.id) ?? [];
    const unitCount = items.reduce((total, item) => total + item.qty, 0);
    const returnedUnitCount = items.reduce(
      (total, item) => total + item.returnedQty,
      0,
    );
    const verifiedUnitCount = items.reduce(
      (total, item) => total + item.verifiedQty,
      0,
    );
    const outstandingValue = isBorrowingDebtStatus(row.status)
      ? items.reduce((total, item) => total + item.outstandingValue, 0)
      : 0;

    return {
      id: row.id,
      borrowingNumber: row.borrowingNumber,
      fromPropertyId: row.fromPropertyId,
      fromPropertyName: row.fromPropertyName,
      fromPropertyCode: row.fromPropertyCode,
      toPropertyId: row.toPropertyId,
      toPropertyName: row.toPropertyName,
      toPropertyCode: row.toPropertyCode,
      requestedById: row.requestedById,
      requestedByName: row.requestedByName,
      status: row.status,
      note: row.note,
      rejectionReason: row.rejectionReason,
      approvedByName: row.approvedByName,
      approvedAt: toIso(row.approvedAt),
      dispatchedByName: row.dispatchedByName,
      dispatchedAt: toIso(row.dispatchedAt),
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      items,
      itemCount: items.length,
      unitCount,
      returnedUnitCount,
      verifiedUnitCount,
      remainingUnitCount: Math.max(0, unitCount - returnedUnitCount),
      pendingVerifyUnitCount: Math.max(0, returnedUnitCount - verifiedUnitCount),
      total: items.reduce((total, item) => total + item.lineTotal, 0),
      outstandingValue,
    } satisfies BorrowingView;
  });
}

/** Seluruh peminjaman lintas property untuk Admin/Storekeeper. */
export async function getAdminBorrowings(): Promise<BorrowingView[]> {
  await requireRole("admin");
  return loadBorrowings();
}

/** Seluruh peminjaman lintas property untuk Finance. */
export async function getFinanceBorrowings(): Promise<BorrowingView[]> {
  await requireRole("finance");
  return loadBorrowings();
}

export interface BorrowingFormData {
  properties: BorrowingPropertyOption[];
  products: BorrowingProductOption[];
}

/** Data form pembuatan peminjaman (property + produk aktif seluruh property). */
export async function getBorrowingFormData(): Promise<BorrowingFormData> {
  await requireRole("admin");

  const [propertyRows, productRows] = await Promise.all([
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
      .select({
        id: products.id,
        propertyId: products.propertyId,
        name: products.name,
        sku: products.sku,
        unit: products.unit,
        stock: products.stock,
        price: products.price,
        emoji: products.emoji,
      })
      .from(products)
      .where(eq(products.isActive, true))
      .orderBy(asc(products.name), asc(products.sku)),
  ]);

  return {
    properties: propertyRows,
    products: productRows,
  };
}

/** Data lengkap halaman Peminjaman Admin. */
export async function getAdminBorrowingPageData(): Promise<{
  borrowings: BorrowingView[];
} & BorrowingFormData> {
  await requireRole("admin");
  const [borrowings, formData] = await Promise.all([
    loadBorrowings(),
    getBorrowingFormData(),
  ]);
  return { borrowings, ...formData };
}

/** Data lengkap halaman Peminjaman Finance. */
export async function getFinanceBorrowingPageData(): Promise<{
  borrowings: BorrowingView[];
}> {
  await requireRole("finance");
  const borrowings = await loadBorrowings();
  return { borrowings };
}
