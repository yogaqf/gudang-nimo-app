import "server-only";

import { asc, sql } from "drizzle-orm";

import { db } from "@/db";
import { products, properties, users } from "@/db/schema";
import { requireRoles } from "@/lib/auth/dal";
import type { ManagedProperty } from "./types";

export async function getManagedProperties(): Promise<ManagedProperty[]> {
  await requireRoles(["admin", "finance"]);

  const [propRows, productCounts, userCounts] = await Promise.all([
    db
      .select({
        id: properties.id,
        name: properties.name,
        code: properties.code,
        city: properties.city,
        createdAt: properties.createdAt,
      })
      .from(properties)
      .orderBy(asc(properties.name)),
    db
      .select({
        propertyId: products.propertyId,
        count: sql<number>`count(*)::int`,
      })
      .from(products)
      .groupBy(products.propertyId),
    db
      .select({
        propertyId: users.propertyId,
        count: sql<number>`count(*)::int`,
      })
      .from(users)
      .groupBy(users.propertyId),
  ]);

  const prodMap = new Map(productCounts.map((r) => [r.propertyId, r.count]));
  const userMap = new Map(
    userCounts
      .filter((r): r is { propertyId: string; count: number } => r.propertyId !== null)
      .map((r) => [r.propertyId, r.count]),
  );

  return propRows.map((row) => ({
    id: row.id,
    name: row.name,
    code: row.code,
    city: row.city,
    productCount: prodMap.get(row.id) ?? 0,
    userCount: userMap.get(row.id) ?? 0,
    createdAt: row.createdAt.toISOString(),
  }));
}
