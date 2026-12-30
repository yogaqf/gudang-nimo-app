"use server";

import { revalidatePath } from "next/cache";
import { and, eq, ne } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import {
  borrowings,
  products,
  properties,
  purchases,
  stockMovements,
  storeRequests,
  users,
} from "@/db/schema";
import { recordAuditLog } from "@/lib/auth/audit";
import { getCurrentUser } from "@/lib/auth/session";
import type {
  CreatePropertyInput,
  PropertyActionResult,
  PropertyFieldErrors,
  UpdatePropertyInput,
} from "./types";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CODE_PATTERN = /^[A-Z0-9][A-Z0-9_-]{1,15}$/;

const propertySchema = z.object({
  name: z
    .string({ error: "Nama property wajib diisi." })
    .trim()
    .min(2, "Nama property minimal 2 karakter.")
    .max(100, "Nama property maksimal 100 karakter."),
  code: z
    .string({ error: "Kode property wajib diisi." })
    .trim()
    .toUpperCase()
    .min(2, "Kode property minimal 2 karakter.")
    .max(16, "Kode property maksimal 16 karakter.")
    .regex(CODE_PATTERN, "Kode hanya boleh huruf kapital, angka, atau -/_"),
  city: z
    .string()
    .trim()
    .max(80, "Nama kota maksimal 80 karakter."),
});

const updatePropertySchema = propertySchema.extend({
  propertyId: z.string().regex(UUID_PATTERN, "ID property tidak valid."),
});

function fieldErrorsFromZod(error: z.ZodError): PropertyFieldErrors {
  const fieldErrors: PropertyFieldErrors = {};
  for (const issue of error.issues) {
    const key = issue.path[0];
    if (typeof key === "string" && !fieldErrors[key]) {
      fieldErrors[key] = issue.message;
    }
  }
  return fieldErrors;
}

function revalidatePropertyPaths() {
  revalidatePath("/admin/properties");
  revalidatePath("/finance/properties");
  revalidatePath("/admin/products");
  revalidatePath("/finance/products");
  revalidatePath("/admin/purchases");
  revalidatePath("/finance/purchases");
  revalidatePath("/admin/users");
  revalidatePath("/finance/users");
  revalidatePath("/admin");
  revalidatePath("/finance");
}

export async function createPropertyAction(
  input: CreatePropertyInput,
): Promise<PropertyActionResult<{ propertyId: string }>> {
  const actor = await getCurrentUser();
  if (!actor || (actor.role !== "admin" && actor.role !== "finance")) {
    return {
      ok: false,
      error: "Akses ditolak. Hanya Admin atau Finance yang dapat menambah property.",
    };
  }

  const parsed = propertySchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Periksa kembali data property.",
      fieldErrors: fieldErrorsFromZod(parsed.error),
    };
  }

  const data = parsed.data;
  const [duplicate] = await db
    .select({ id: properties.id })
    .from(properties)
    .where(eq(properties.code, data.code))
    .limit(1);

  if (duplicate) {
    return {
      ok: false,
      error: `Kode property "${data.code}" sudah digunakan.`,
      fieldErrors: { code: `Kode "${data.code}" sudah digunakan.` },
    };
  }

  const [created] = await db
    .insert(properties)
    .values({
      name: data.name,
      code: data.code,
      city: data.city,
    })
    .returning({ id: properties.id });

  await recordAuditLog({
    userId: actor.id,
    userName: actor.name,
    userRole: actor.role,
    action: "property.create",
    entityType: "property",
    entityId: created.id,
    propertyId: created.id,
    description: `Menambahkan property ${data.name} (${data.code}).`,
    metadata: { name: data.name, code: data.code, city: data.city },
  });

  revalidatePropertyPaths();
  return {
    ok: true,
    message: `Property "${data.name}" (${data.code}) berhasil ditambahkan.`,
    data: { propertyId: created.id },
  };
}

export async function updatePropertyAction(
  input: UpdatePropertyInput,
): Promise<PropertyActionResult> {
  const actor = await getCurrentUser();
  if (!actor || (actor.role !== "admin" && actor.role !== "finance")) {
    return {
      ok: false,
      error: "Akses ditolak. Hanya Admin atau Finance yang dapat mengubah property.",
    };
  }

  const parsed = updatePropertySchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Periksa kembali data property.",
      fieldErrors: fieldErrorsFromZod(parsed.error),
    };
  }

  const data = parsed.data;
  const [duplicate] = await db
    .select({ id: properties.id })
    .from(properties)
    .where(
      and(eq(properties.code, data.code), ne(properties.id, data.propertyId)),
    )
    .limit(1);

  if (duplicate) {
    return {
      ok: false,
      error: `Kode property "${data.code}" sudah digunakan property lain.`,
      fieldErrors: { code: `Kode "${data.code}" sudah digunakan.` },
    };
  }

  const [updated] = await db
    .update(properties)
    .set({
      name: data.name,
      code: data.code,
      city: data.city,
    })
    .where(eq(properties.id, data.propertyId))
    .returning({ id: properties.id });

  if (!updated) {
    return { ok: false, error: "Property tidak ditemukan." };
  }

  await recordAuditLog({
    userId: actor.id,
    userName: actor.name,
    userRole: actor.role,
    action: "property.update",
    entityType: "property",
    entityId: updated.id,
    propertyId: updated.id,
    description: `Memperbarui property ${data.name} (${data.code}).`,
    metadata: { name: data.name, code: data.code, city: data.city },
  });

  revalidatePropertyPaths();
  return {
    ok: true,
    message: `Property "${data.name}" berhasil diperbarui.`,
  };
}

export async function deletePropertyAction(input: {
  propertyId: string;
}): Promise<PropertyActionResult> {
  const actor = await getCurrentUser();
  if (!actor || (actor.role !== "admin" && actor.role !== "finance")) {
    return {
      ok: false,
      error: "Akses ditolak. Hanya Admin atau Finance yang dapat menghapus property.",
    };
  }

  if (!UUID_PATTERN.test(input.propertyId)) {
    return { ok: false, error: "ID property tidak valid." };
  }

  const [target] = await db
    .select({ id: properties.id, name: properties.name, code: properties.code })
    .from(properties)
    .where(eq(properties.id, input.propertyId))
    .limit(1);

  if (!target) {
    return { ok: false, error: "Property tidak ditemukan." };
  }

  const [hasProduct, hasUser, hasSr, hasPurchase, hasMovement, hasBorrowing] =
    await Promise.all([
      db
        .select({ id: products.id })
        .from(products)
        .where(eq(products.propertyId, target.id))
        .limit(1),
      db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.propertyId, target.id))
        .limit(1),
      db
        .select({ id: storeRequests.id })
        .from(storeRequests)
        .where(eq(storeRequests.propertyId, target.id))
        .limit(1),
      db
        .select({ id: purchases.id })
        .from(purchases)
        .where(eq(purchases.propertyId, target.id))
        .limit(1),
      db
        .select({ id: stockMovements.id })
        .from(stockMovements)
        .where(eq(stockMovements.propertyId, target.id))
        .limit(1),
      db
        .select({ id: borrowings.id })
        .from(borrowings)
        .where(eq(borrowings.fromPropertyId, target.id))
        .limit(1),
    ]);

  if (
    hasProduct.length > 0 ||
    hasUser.length > 0 ||
    hasSr.length > 0 ||
    hasPurchase.length > 0 ||
    hasMovement.length > 0 ||
    hasBorrowing.length > 0
  ) {
    return {
      ok: false,
      error: `Property "${target.name}" masih memiliki produk, pengguna, atau riwayat transaksi sehingga tidak dapat dihapus.`,
    };
  }

  await db.delete(properties).where(eq(properties.id, target.id));

  await recordAuditLog({
    userId: actor.id,
    userName: actor.name,
    userRole: actor.role,
    action: "property.delete",
    entityType: "property",
    entityId: target.id,
    propertyId: null,
    description: `Menghapus property ${target.name} (${target.code}).`,
    metadata: { name: target.name, code: target.code },
  });

  revalidatePropertyPaths();
  return {
    ok: true,
    message: `Property "${target.name}" berhasil dihapus.`,
  };
}
