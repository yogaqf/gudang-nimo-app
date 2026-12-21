import "server-only";

import { asc, desc, eq, inArray, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

import { db } from "@/db";
import {
  products,
  properties,
  storeRequestItems,
  storeRequests,
  users,
} from "@/db/schema";
import { requireRole } from "@/lib/auth/dal";
import type { SessionUser } from "@/lib/auth/types";
import type {
  StoreRequestItemView,
  StoreRequestView,
} from "./types";

const requesterUsers = alias(users, "sr_requester");
const approverUsers = alias(users, "sr_approver");
const preparerUsers = alias(users, "sr_preparer");
const completerUsers = alias(users, "sr_completer");
const cancellerUsers = alias(users, "sr_canceller");

function toIso(value: Date | null): string | null {
  return value ? value.toISOString() : null;
}

async function loadStoreRequests(
  requesterId?: string,
): Promise<StoreRequestView[]> {
  const baseQuery = db
    .select({
      id: storeRequests.id,
      requestNumber: storeRequests.requestNumber,
      propertyId: storeRequests.propertyId,
      propertyName: properties.name,
      propertyCode: properties.code,
      requesterId: storeRequests.requesterId,
      requesterName: requesterUsers.name,
      department: storeRequests.department,
      status: storeRequests.status,
      note: storeRequests.note,
      total: storeRequests.total,
      rejectionReason: storeRequests.rejectionReason,
      cancellationReason: storeRequests.cancellationReason,
      createdAt: storeRequests.createdAt,
      updatedAt: storeRequests.updatedAt,
      approvedByName: approverUsers.name,
      approvedAt: storeRequests.approvedAt,
      preparedByName: preparerUsers.name,
      preparedAt: storeRequests.preparedAt,
      completedByName: completerUsers.name,
      completedAt: storeRequests.completedAt,
      cancelledByName: cancellerUsers.name,
      cancelledAt: storeRequests.cancelledAt,
    })
    .from(storeRequests)
    .innerJoin(properties, eq(storeRequests.propertyId, properties.id))
    .innerJoin(requesterUsers, eq(storeRequests.requesterId, requesterUsers.id))
    .leftJoin(approverUsers, eq(storeRequests.approvedById, approverUsers.id))
    .leftJoin(preparerUsers, eq(storeRequests.preparedById, preparerUsers.id))
    .leftJoin(
      completerUsers,
      eq(storeRequests.completedById, completerUsers.id),
    )
    .leftJoin(
      cancellerUsers,
      eq(storeRequests.cancelledById, cancellerUsers.id),
    );

  const filter: SQL | undefined = requesterId
    ? eq(storeRequests.requesterId, requesterId)
    : undefined;
  const filteredQuery = filter ? baseQuery.where(filter) : baseQuery;
  const rows = await filteredQuery.orderBy(
    desc(storeRequests.createdAt),
    desc(storeRequests.id),
  );

  if (rows.length === 0) return [];

  const requestIds = rows.map((row) => row.id);
  const itemRows = await db
    .select({
      id: storeRequestItems.id,
      requestId: storeRequestItems.requestId,
      productId: storeRequestItems.productId,
      name: storeRequestItems.name,
      sku: storeRequestItems.sku,
      unit: storeRequestItems.unit,
      categoryName: storeRequestItems.categoryName,
      emoji: storeRequestItems.emoji,
      qty: storeRequestItems.qty,
      price: storeRequestItems.price,
      lineTotal: storeRequestItems.lineTotal,
      currentStock: products.stock,
      productIsActive: products.isActive,
    })
    .from(storeRequestItems)
    .leftJoin(products, eq(storeRequestItems.productId, products.id))
    .where(inArray(storeRequestItems.requestId, requestIds))
    .orderBy(
      asc(storeRequestItems.createdAt),
      asc(storeRequestItems.name),
      asc(storeRequestItems.id),
    );

  const itemsByRequest = new Map<string, StoreRequestItemView[]>();
  for (const item of itemRows) {
    const list = itemsByRequest.get(item.requestId) ?? [];
    list.push({
      id: item.id,
      productId: item.productId,
      name: item.name,
      sku: item.sku,
      unit: item.unit,
      categoryName: item.categoryName,
      emoji: item.emoji,
      qty: item.qty,
      price: item.price,
      lineTotal: item.lineTotal,
      currentStock: item.currentStock,
      productIsActive: item.productIsActive,
    });
    itemsByRequest.set(item.requestId, list);
  }

  return rows.map((row) => {
    const items = itemsByRequest.get(row.id) ?? [];
    return {
      id: row.id,
      requestNumber: row.requestNumber,
      propertyId: row.propertyId,
      propertyName: row.propertyName,
      propertyCode: row.propertyCode,
      requesterId: row.requesterId,
      requesterName: row.requesterName,
      department: row.department,
      status: row.status,
      note: row.note,
      total: row.total,
      rejectionReason: row.rejectionReason,
      cancellationReason: row.cancellationReason,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      approvedByName: row.approvedByName,
      approvedAt: toIso(row.approvedAt),
      preparedByName: row.preparedByName,
      preparedAt: toIso(row.preparedAt),
      completedByName: row.completedByName,
      completedAt: toIso(row.completedAt),
      cancelledByName: row.cancelledByName,
      cancelledAt: toIso(row.cancelledAt),
      items,
      itemCount: items.length,
      unitCount: items.reduce((total, item) => total + item.qty, 0),
    } satisfies StoreRequestView;
  });
}

/** Riwayat Store Request milik staff yang sedang login. */
export async function getStaffStoreRequests(
  user: SessionUser,
): Promise<StoreRequestView[]> {
  if (user.role !== "staff") return [];
  return loadStoreRequests(user.id);
}

/** Seluruh Store Request lintas property untuk Finance. */
export async function getFinanceStoreRequests(): Promise<StoreRequestView[]> {
  await requireRole("finance");
  return loadStoreRequests();
}

/** Seluruh Store Request lintas property untuk Admin/Storekeeper. */
export async function getAdminStoreRequests(): Promise<StoreRequestView[]> {
  await requireRole("admin");
  return loadStoreRequests();
}
