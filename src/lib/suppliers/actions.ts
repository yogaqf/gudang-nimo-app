"use server";

import { revalidatePath } from "next/cache";
import { and, eq, ne, or } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import { suppliers } from "@/db/schema";
import { recordAuditLog } from "@/lib/auth/audit";
import { getCurrentUser } from "@/lib/auth/session";
import type {
  CreateSupplierInput,
  SupplierActionResult,
  SupplierFieldErrors,
  UpdateSupplierInput,
} from "./types";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CODE_PATTERN = /^[A-Z0-9][A-Z0-9_-]{1,23}$/;

const supplierSchema = z.object({
  name: z
    .string({ error: "Nama supplier wajib diisi." })
    .trim()
    .min(2, "Nama supplier minimal 2 karakter.")
    .max(120, "Nama supplier maksimal 120 karakter."),
  code: z
    .string({ error: "Kode supplier wajib diisi." })
    .trim()
    .toUpperCase()
    .min(2, "Kode supplier minimal 2 karakter.")
    .max(24, "Kode supplier maksimal 24 karakter.")
    .regex(CODE_PATTERN, "Kode hanya boleh huruf kapital, angka, atau -/_"),
  contactPerson: z.string().trim().max(100, "PIC maksimal 100 karakter."),
  phone: z.string().trim().max(40, "No. telepon maksimal 40 karakter."),
  email: z
    .string()
    .trim()
    .max(120, "Email maksimal 120 karakter.")
    .refine(
      (value) => value === "" || z.email().safeParse(value).success,
      "Format email tidak valid.",
    ),
  address: z.string().trim().max(250, "Alamat maksimal 250 karakter."),
  note: z.string().trim().max(300, "Catatan maksimal 300 karakter."),
});

const updateSupplierSchema = supplierSchema.extend({
  supplierId: z.string().regex(UUID_PATTERN, "ID supplier tidak valid."),
  isActive: z.boolean(),
});

function fieldErrorsFromZod(error: z.ZodError): SupplierFieldErrors {
  const fieldErrors: SupplierFieldErrors = {};
  for (const issue of error.issues) {
    const key = issue.path[0];
    if (typeof key === "string" && !fieldErrors[key]) {
      fieldErrors[key] = issue.message;
    }
  }
  return fieldErrors;
}

function revalidateSupplierPaths() {
  revalidatePath("/admin/suppliers");
  revalidatePath("/finance/suppliers");
  revalidatePath("/admin/purchases");
  revalidatePath("/finance/purchases");
}

export async function createSupplierAction(
  input: CreateSupplierInput,
): Promise<SupplierActionResult<{ supplierId: string }>> {
  const actor = await getCurrentUser();
  if (!actor || (actor.role !== "admin" && actor.role !== "finance")) {
    return {
      ok: false,
      error: "Akses ditolak. Hanya Admin atau Finance yang dapat menambah supplier.",
    };
  }

  const parsed = supplierSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Periksa kembali data supplier.",
      fieldErrors: fieldErrorsFromZod(parsed.error),
    };
  }

  const data = parsed.data;
  const [duplicate] = await db
    .select({ id: suppliers.id, name: suppliers.name, code: suppliers.code })
    .from(suppliers)
    .where(or(eq(suppliers.name, data.name), eq(suppliers.code, data.code)))
    .limit(1);

  if (duplicate) {
    return {
      ok: false,
      error:
        duplicate.code === data.code
          ? `Kode supplier "${data.code}" sudah digunakan.`
          : `Nama supplier "${data.name}" sudah terdaftar.`,
    };
  }

  const [created] = await db
    .insert(suppliers)
    .values({
      name: data.name,
      code: data.code,
      contactPerson: data.contactPerson,
      phone: data.phone,
      email: data.email,
      address: data.address,
      note: data.note,
      isActive: true,
    })
    .returning({ id: suppliers.id });

  await recordAuditLog({
    userId: actor.id,
    userName: actor.name,
    userRole: actor.role,
    action: "supplier.create",
    entityType: "supplier",
    entityId: created.id,
    description: `Menambahkan supplier ${data.name} (${data.code}).`,
    metadata: { name: data.name, code: data.code },
  });

  revalidateSupplierPaths();
  return {
    ok: true,
    message: `Supplier "${data.name}" berhasil ditambahkan.`,
    data: { supplierId: created.id },
  };
}

export async function updateSupplierAction(
  input: UpdateSupplierInput,
): Promise<SupplierActionResult> {
  const actor = await getCurrentUser();
  if (!actor || (actor.role !== "admin" && actor.role !== "finance")) {
    return {
      ok: false,
      error: "Akses ditolak. Hanya Admin atau Finance yang dapat mengubah supplier.",
    };
  }

  const parsed = updateSupplierSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Periksa kembali data supplier.",
      fieldErrors: fieldErrorsFromZod(parsed.error),
    };
  }

  const data = parsed.data;
  const [duplicate] = await db
    .select({ id: suppliers.id, code: suppliers.code })
    .from(suppliers)
    .where(
      and(
        or(eq(suppliers.name, data.name), eq(suppliers.code, data.code)),
        ne(suppliers.id, data.supplierId),
      ),
    )
    .limit(1);

  if (duplicate) {
    return {
      ok: false,
      error:
        duplicate.code === data.code
          ? `Kode supplier "${data.code}" sudah digunakan.`
          : `Nama supplier "${data.name}" sudah terdaftar.`,
    };
  }

  const [updated] = await db
    .update(suppliers)
    .set({
      name: data.name,
      code: data.code,
      contactPerson: data.contactPerson,
      phone: data.phone,
      email: data.email,
      address: data.address,
      note: data.note,
      isActive: data.isActive,
    })
    .where(eq(suppliers.id, data.supplierId))
    .returning({ id: suppliers.id });

  if (!updated) {
    return { ok: false, error: "Supplier tidak ditemukan." };
  }

  await recordAuditLog({
    userId: actor.id,
    userName: actor.name,
    userRole: actor.role,
    action: "supplier.update",
    entityType: "supplier",
    entityId: updated.id,
    description: `Memperbarui supplier ${data.name} (${data.code}).`,
    metadata: { name: data.name, code: data.code, isActive: data.isActive },
  });

  revalidateSupplierPaths();
  return {
    ok: true,
    message: `Supplier "${data.name}" berhasil diperbarui.`,
  };
}

export async function deleteSupplierAction(input: {
  supplierId: string;
}): Promise<SupplierActionResult> {
  const actor = await getCurrentUser();
  if (!actor || (actor.role !== "admin" && actor.role !== "finance")) {
    return {
      ok: false,
      error: "Akses ditolak. Hanya Admin atau Finance yang dapat menghapus supplier.",
    };
  }

  if (!UUID_PATTERN.test(input.supplierId)) {
    return { ok: false, error: "ID supplier tidak valid." };
  }

  const [deleted] = await db
    .delete(suppliers)
    .where(eq(suppliers.id, input.supplierId))
    .returning({
      id: suppliers.id,
      name: suppliers.name,
      code: suppliers.code,
    });

  if (!deleted) {
    return { ok: false, error: "Supplier tidak ditemukan." };
  }

  await recordAuditLog({
    userId: actor.id,
    userName: actor.name,
    userRole: actor.role,
    action: "supplier.delete",
    entityType: "supplier",
    entityId: deleted.id,
    description: `Menghapus supplier ${deleted.name} (${deleted.code}).`,
    metadata: { name: deleted.name, code: deleted.code },
  });

  revalidateSupplierPaths();
  return {
    ok: true,
    message: `Supplier "${deleted.name}" berhasil dihapus.`,
  };
}
