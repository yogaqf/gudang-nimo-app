import "server-only";

import { asc, desc, eq } from "drizzle-orm";

import { db } from "@/db";
import { properties, users } from "@/db/schema";
import { requireRoles } from "@/lib/auth/dal";
import type { ManagedUser, PropertyOption } from "@/lib/users/types";

/** Daftar pengguna untuk halaman manajemen (khusus Admin). Tanpa password hash. */
export async function getManagedUsers(): Promise<ManagedUser[]> {
  await requireRoles(["admin", "finance"]);

  const rows = await db
    .select({
      id: users.id,
      username: users.username,
      name: users.name,
      email: users.email,
      role: users.role,
      department: users.department,
      departmentCode: users.departmentCode,
      propertyId: users.propertyId,
      propertyName: properties.name,
      isActive: users.isActive,
      lastLoginAt: users.lastLoginAt,
      createdAt: users.createdAt,
    })
    .from(users)
    .leftJoin(properties, eq(users.propertyId, properties.id))
    .orderBy(desc(users.isActive), asc(users.name));

  return rows.map((row) => ({
    ...row,
    lastLoginAt: row.lastLoginAt ? row.lastLoginAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  }));
}

/** Pilihan property untuk form pengguna (khusus Admin). */
export async function getPropertyOptions(): Promise<PropertyOption[]> {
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
