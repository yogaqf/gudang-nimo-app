import "server-only";

import { asc, eq } from "drizzle-orm";

import { db } from "@/db";
import { suppliers } from "@/db/schema";
import { requireRoles } from "@/lib/auth/dal";
import type { ManagedSupplier } from "./types";

export async function getManagedSuppliers(): Promise<ManagedSupplier[]> {
  await requireRoles(["admin", "finance"]);

  const rows = await db
    .select({
      id: suppliers.id,
      name: suppliers.name,
      code: suppliers.code,
      contactPerson: suppliers.contactPerson,
      phone: suppliers.phone,
      email: suppliers.email,
      address: suppliers.address,
      note: suppliers.note,
      isActive: suppliers.isActive,
      createdAt: suppliers.createdAt,
    })
    .from(suppliers)
    .orderBy(asc(suppliers.name));

  return rows.map((row) => ({
    ...row,
    createdAt: row.createdAt.toISOString(),
  }));
}

export async function getActiveSupplierNames(): Promise<string[]> {
  await requireRoles(["admin", "finance"]);
  const rows = await db
    .select({ name: suppliers.name })
    .from(suppliers)
    .where(eq(suppliers.isActive, true))
    .orderBy(asc(suppliers.name));
  return rows.map((row) => row.name);
}
