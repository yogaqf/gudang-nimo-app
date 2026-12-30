"use server";

import { revalidatePath } from "next/cache";
import { and, eq, ne, sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import {
  categories,
  products,
  properties,
  stockMovements,
} from "@/db/schema";
import { recordAuditLog } from "@/lib/auth/audit";
import { getCurrentUser } from "@/lib/auth/session";
import type { SessionUser } from "@/lib/auth/types";
import {
  CATEGORY_GRADIENTS,
  PRODUCT_UNITS,
  type CreateCategoryInput,
  type CreateProductInput,
  type ProductActionResult,
  type ProductFieldErrors,
  type SetProductActiveInput,
  type UpdateCategoryInput,
  type UpdateProductInput,
} from "./types";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SKU_PATTERN = /^[A-Z0-9][A-Z0-9_-]{1,23}$/;
const IMAGE_DATA_URL_PATTERN =
  /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;
const MAX_IMAGE_LENGTH = 900_000;

const DENIED_MESSAGE =
  "Akses ditolak. Hanya Admin/Storekeeper yang dapat mengelola katalog produk.";

const skuSchema = z
  .string()
  .trim()
  .toUpperCase()
  .min(2, "SKU minimal 2 karakter.")
  .max(24, "SKU maksimal 24 karakter.")
  .regex(
    SKU_PATTERN,
    "SKU hanya boleh huruf, angka, garis hubung, atau garis bawah.",
  );

const unitSchema = z.enum(PRODUCT_UNITS, {
  error: "Pilih salah satu satuan yang tersedia.",
});

const emojiSchema = z
  .string()
  .trim()
  .max(12, "Emoji maksimal 12 karakter.")
  .transform((value) => value || "📦");

const imageUrlSchema = z
  .string()
  .trim()
  .max(MAX_IMAGE_LENGTH, "Ukuran foto terlalu besar. Unggah foto lain yang lebih kecil.")
  .refine(
    (value) => value === "" || IMAGE_DATA_URL_PATTERN.test(value),
    "Format foto tidak didukung. Gunakan JPG, PNG, atau WebP.",
  )
  .transform((value) => (value === "" ? null : value));

const priceSchema = z
  .number({ error: "Harga perolehan wajib diisi." })
  .int("Harga perolehan harus bilangan bulat.")
  .min(0, "Harga perolehan tidak boleh negatif.")
  .max(1_000_000_000, "Harga perolehan terlalu besar.");

const costPriceSchema = priceSchema.optional();

const minStockSchema = z
  .number({ error: "Minimum stok wajib diisi." })
  .int("Minimum stok harus bilangan bulat.")
  .min(0, "Minimum stok tidak boleh negatif.")
  .max(1_000_000, "Minimum stok terlalu besar.");

const baseProductSchema = z.object({
  categoryId: z
    .string()
    .refine((value) => UUID_PATTERN.test(value), "Kategori wajib dipilih."),
  name: z
    .string()
    .trim()
    .min(2, "Nama produk minimal 2 karakter.")
    .max(100, "Nama produk maksimal 100 karakter."),
  sku: skuSchema,
  unit: unitSchema,
  price: priceSchema,
  costPrice: costPriceSchema,
  minStock: minStockSchema,
  emoji: emojiSchema,
  description: z
    .string()
    .trim()
    .max(400, "Deskripsi maksimal 400 karakter."),
  imageUrl: imageUrlSchema,
});

const createProductSchema = baseProductSchema.extend({
  propertyId: z
    .string()
    .refine((value) => UUID_PATTERN.test(value), "Property wajib dipilih."),
  initialStock: z
    .number({ error: "Stok awal wajib diisi." })
    .int("Stok awal harus bilangan bulat.")
    .min(0, "Stok awal tidak boleh negatif.")
    .max(1_000_000, "Stok awal terlalu besar."),
});

const updateProductSchema = baseProductSchema.extend({
  productId: z.string().regex(UUID_PATTERN, "ID produk tidak valid."),
  isActive: z.boolean({ error: "Status aktif tidak valid." }),
});

const setProductActiveSchema = z.object({
  productId: z.string().regex(UUID_PATTERN, "ID produk tidak valid."),
  isActive: z.boolean({ error: "Status aktif tidak valid." }),
});

const categorySchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Nama kategori minimal 2 karakter.")
    .max(40, "Nama kategori maksimal 40 karakter."),
  emoji: emojiSchema,
  gradient: z
    .string()
    .trim()
    .refine(
      (value) => CATEGORY_GRADIENTS.some((preset) => preset.value === value),
      "Pilih warna kategori yang tersedia.",
    ),
});

const createCategorySchema = categorySchema;

const updateCategorySchema = categorySchema.extend({
  categoryId: z.string().regex(UUID_PATTERN, "ID kategori tidak valid."),
});

function fieldErrorsFromZod(error: z.ZodError): ProductFieldErrors {
  const fieldErrors: ProductFieldErrors = {};
  for (const issue of error.issues) {
    const key = issue.path[0];
    if (typeof key === "string" && !fieldErrors[key]) {
      fieldErrors[key] = issue.message;
    }
  }
  return fieldErrors;
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "23505"
  );
}

/** Ambil aktor admin atau finance yang sedang login; null bila bukan. */
async function getAdminActor(): Promise<SessionUser | null> {
  const user = await getCurrentUser();
  if (!user || (user.role !== "admin" && user.role !== "finance")) return null;
  return user;
}

function revalidateCatalogPages() {
  revalidatePath("/admin/products");
  revalidatePath("/admin/inventory");
  revalidatePath("/admin");
  revalidatePath("/finance/products");
  revalidatePath("/finance/inventory");
  revalidatePath("/finance");
  revalidatePath("/staff");
  revalidatePath("/staff/requests");
}

async function propertyExists(propertyId: string): Promise<boolean> {
  const [row] = await db
    .select({ id: properties.id })
    .from(properties)
    .where(eq(properties.id, propertyId))
    .limit(1);
  return Boolean(row);
}

async function categoryExists(categoryId: string): Promise<boolean> {
  const [row] = await db
    .select({ id: categories.id })
    .from(categories)
    .where(eq(categories.id, categoryId))
    .limit(1);
  return Boolean(row);
}

async function skuAlreadyUsed(
  propertyId: string,
  sku: string,
  excludeProductId?: string,
): Promise<boolean> {
  const conditions = [
    eq(products.propertyId, propertyId),
    eq(products.sku, sku),
  ];
  if (excludeProductId) {
    conditions.push(ne(products.id, excludeProductId));
  }
  const [row] = await db
    .select({ id: products.id })
    .from(products)
    .where(and(...conditions))
    .limit(1);
  return Boolean(row);
}

async function categoryNameAlreadyUsed(
  name: string,
  excludeCategoryId?: string,
): Promise<boolean> {
  const conditions = [sql`lower(${categories.name}) = lower(${name})`];
  if (excludeCategoryId) {
    conditions.push(ne(categories.id, excludeCategoryId));
  }
  const [row] = await db
    .select({ id: categories.id })
    .from(categories)
    .where(and(...conditions))
    .limit(1);
  return Boolean(row);
}

// ---------------------------------------------------------------------------
// Produk
// ---------------------------------------------------------------------------

export async function createProductAction(
  input: CreateProductInput,
): Promise<ProductActionResult<{ id: string }>> {
  const actor = await getAdminActor();
  if (!actor) return { ok: false, error: DENIED_MESSAGE };

  const parsed = createProductSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Periksa kembali data produk yang diisi.",
      fieldErrors: fieldErrorsFromZod(parsed.error),
    };
  }
  const data = parsed.data;

  try {
    const fieldErrors: ProductFieldErrors = {};
    if (!(await propertyExists(data.propertyId))) {
      fieldErrors.propertyId = "Property tidak ditemukan.";
    }
    if (!(await categoryExists(data.categoryId))) {
      fieldErrors.categoryId = "Kategori tidak ditemukan.";
    }
    if (await skuAlreadyUsed(data.propertyId, data.sku)) {
      fieldErrors.sku = "SKU sudah digunakan di property ini.";
    }
    if (Object.keys(fieldErrors).length > 0) {
      return {
        ok: false,
        error: "Periksa kembali data produk yang diisi.",
        fieldErrors,
      };
    }

    const created = await db.transaction(async (tx) => {
      const [product] = await tx
        .insert(products)
        .values({
          propertyId: data.propertyId,
          categoryId: data.categoryId,
          name: data.name,
          sku: data.sku,
          unit: data.unit,
          price: data.price,
          costPrice: data.price,
          stock: data.initialStock,
          minStock: data.minStock,
          emoji: data.emoji,
          description: data.description,
          imageUrl: data.imageUrl,
          isActive: true,
        })
        .returning({
          id: products.id,
          name: products.name,
          sku: products.sku,
          unit: products.unit,
        });

      if (data.initialStock > 0) {
        await tx.insert(stockMovements).values({
          propertyId: data.propertyId,
          productId: product.id,
          type: "Stock In",
          quantity: data.initialStock,
          stockBefore: 0,
          stockAfter: data.initialStock,
          referenceType: "product_create",
          referenceId: product.id,
          referenceNumber: null,
          note: "Stok awal saat produk dibuat.",
          performedById: actor.id,
        });
      }

      return product;
    });

    await recordAuditLog({
      userId: actor.id,
      userName: actor.name,
      userRole: actor.role,
      action: "product.create",
      entityType: "product",
      entityId: created.id,
      propertyId: data.propertyId,
      description: `Menambah produk ${created.name} (${created.sku}) dengan stok awal ${data.initialStock} ${created.unit}.`,
      metadata: {
        propertyId: data.propertyId,
        categoryId: data.categoryId,
        sku: data.sku,
        unit: data.unit,
        price: data.price,
        costPrice: data.price,
        minStock: data.minStock,
        initialStock: data.initialStock,
        hasPhoto: Boolean(data.imageUrl),
      },
    });

    if (data.initialStock > 0) {
      await recordAuditLog({
        userId: actor.id,
        userName: actor.name,
        userRole: actor.role,
        action: "stock.in",
        entityType: "product",
        entityId: created.id,
        propertyId: data.propertyId,
        description: `Mencatat stok awal ${data.initialStock} ${created.unit} untuk produk baru ${created.name} (${created.sku}).`,
        metadata: {
          productId: created.id,
          propertyId: data.propertyId,
          type: "Stock In",
          quantity: data.initialStock,
          stockBefore: 0,
          stockAfter: data.initialStock,
          note: "Stok awal saat produk dibuat.",
        },
      });
    }

    revalidateCatalogPages();
    return {
      ok: true,
      message:
        data.initialStock > 0
          ? `Produk ${created.name} berhasil ditambahkan dengan stok awal ${data.initialStock} ${created.unit}.`
          : `Produk ${created.name} berhasil ditambahkan.`,
      data: { id: created.id },
    };
  } catch (error) {
    console.error("[products] create error:", error);
    if (isUniqueViolation(error)) {
      return {
        ok: false,
        error: "SKU sudah digunakan di property ini.",
        fieldErrors: { sku: "SKU sudah digunakan di property ini." },
      };
    }
    return {
      ok: false,
      error: "Gagal menambahkan produk. Coba lagi beberapa saat.",
    };
  }
}

export async function updateProductAction(
  input: UpdateProductInput,
): Promise<ProductActionResult> {
  const actor = await getAdminActor();
  if (!actor) return { ok: false, error: DENIED_MESSAGE };

  const parsed = updateProductSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Periksa kembali data produk yang diisi.",
      fieldErrors: fieldErrorsFromZod(parsed.error),
    };
  }
  const data = parsed.data;

  try {
    const [target] = await db
      .select({
        id: products.id,
        propertyId: products.propertyId,
        name: products.name,
        sku: products.sku,
        categoryId: products.categoryId,
        unit: products.unit,
        price: products.price,
        costPrice: products.costPrice,
        minStock: products.minStock,
        emoji: products.emoji,
        description: products.description,
        imageUrl: products.imageUrl,
        isActive: products.isActive,
        stock: products.stock,
      })
      .from(products)
      .where(eq(products.id, data.productId))
      .limit(1);

    if (!target) return { ok: false, error: "Produk tidak ditemukan." };

    const fieldErrors: ProductFieldErrors = {};
    if (!(await categoryExists(data.categoryId))) {
      fieldErrors.categoryId = "Kategori tidak ditemukan.";
    }
    if (
      await skuAlreadyUsed(target.propertyId, data.sku, target.id)
    ) {
      fieldErrors.sku = "SKU sudah digunakan di property ini.";
    }
    if (Object.keys(fieldErrors).length > 0) {
      return {
        ok: false,
        error: "Periksa kembali data produk yang diisi.",
        fieldErrors,
      };
    }

    await db
      .update(products)
      .set({
        categoryId: data.categoryId,
        name: data.name,
        sku: data.sku,
        unit: data.unit,
        price: data.price,
        costPrice: data.price,
        minStock: data.minStock,
        emoji: data.emoji,
        description: data.description,
        imageUrl: data.imageUrl,
        isActive: data.isActive,
      })
      .where(eq(products.id, target.id));

    await recordAuditLog({
      userId: actor.id,
      userName: actor.name,
      userRole: actor.role,
      action: "product.update",
      entityType: "product",
      entityId: target.id,
      propertyId: target.propertyId,
      description: `Memperbarui produk ${data.name} (${data.sku}).`,
      metadata: {
        before: {
          name: target.name,
          sku: target.sku,
          categoryId: target.categoryId,
          unit: target.unit,
          price: target.price,
          costPrice: target.costPrice,
          minStock: target.minStock,
          emoji: target.emoji,
          description: target.description,
          hasPhoto: Boolean(target.imageUrl),
          isActive: target.isActive,
        },
        after: {
          name: data.name,
          sku: data.sku,
          categoryId: data.categoryId,
          unit: data.unit,
          price: data.price,
          costPrice: data.price,
          minStock: data.minStock,
          emoji: data.emoji,
          description: data.description,
          hasPhoto: Boolean(data.imageUrl),
          isActive: data.isActive,
        },
      },
    });

    revalidateCatalogPages();
    return { ok: true, message: `Produk ${data.name} berhasil diperbarui.` };
  } catch (error) {
    console.error("[products] update error:", error);
    if (isUniqueViolation(error)) {
      return {
        ok: false,
        error: "SKU sudah digunakan di property ini.",
        fieldErrors: { sku: "SKU sudah digunakan di property ini." },
      };
    }
    return {
      ok: false,
      error: "Gagal memperbarui produk. Coba lagi beberapa saat.",
    };
  }
}

export async function setProductActiveAction(
  input: SetProductActiveInput,
): Promise<ProductActionResult> {
  const actor = await getAdminActor();
  if (!actor) return { ok: false, error: DENIED_MESSAGE };

  const parsed = setProductActiveSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "Permintaan tidak valid." };
  }

  const { productId, isActive } = parsed.data;

  try {
    const [target] = await db
      .select({
        id: products.id,
        propertyId: products.propertyId,
        name: products.name,
        sku: products.sku,
        unit: products.unit,
        stock: products.stock,
        isActive: products.isActive,
      })
      .from(products)
      .where(eq(products.id, productId))
      .limit(1);

    if (!target) return { ok: false, error: "Produk tidak ditemukan." };
    if (target.isActive === isActive) {
      return {
        ok: true,
        message: isActive
          ? `${target.name} sudah aktif.`
          : `${target.name} sudah nonaktif.`,
      };
    }

    await db
      .update(products)
      .set({ isActive })
      .where(eq(products.id, target.id));

    await recordAuditLog({
      userId: actor.id,
      userName: actor.name,
      userRole: actor.role,
      action: isActive ? "product.activate" : "product.deactivate",
      entityType: "product",
      entityId: target.id,
      propertyId: target.propertyId,
      description: isActive
        ? `Mengaktifkan kembali produk ${target.name} (${target.sku}).`
        : `Menonaktifkan produk ${target.name} (${target.sku}); produk disembunyikan dari katalog staff dan form mutasi stok.`,
      metadata: {
        sku: target.sku,
        stock: target.stock,
        unit: target.unit,
        isActive,
      },
    });

    revalidateCatalogPages();
    return {
      ok: true,
      message: isActive
        ? `Produk ${target.name} berhasil diaktifkan.`
        : `Produk ${target.name} berhasil dinonaktifkan.`,
    };
  } catch (error) {
    console.error("[products] set active error:", error);
    return {
      ok: false,
      error: "Gagal mengubah status produk. Coba lagi beberapa saat.",
    };
  }
}

// ---------------------------------------------------------------------------
// Kategori
// ---------------------------------------------------------------------------

export async function createCategoryAction(
  input: CreateCategoryInput,
): Promise<ProductActionResult<{ id: string }>> {
  const actor = await getAdminActor();
  if (!actor) return { ok: false, error: DENIED_MESSAGE };

  const parsed = createCategorySchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Periksa kembali data kategori.",
      fieldErrors: fieldErrorsFromZod(parsed.error),
    };
  }
  const data = parsed.data;

  try {
    if (await categoryNameAlreadyUsed(data.name)) {
      return {
        ok: false,
        error: "Periksa kembali data kategori.",
        fieldErrors: { name: "Nama kategori sudah digunakan." },
      };
    }

    const [maxRow] = await db
      .select({
        maxSortOrder: sql<number>`coalesce(max(${categories.sortOrder}), 0)::int`,
      })
      .from(categories);

    const [created] = await db
      .insert(categories)
      .values({
        name: data.name,
        emoji: data.emoji,
        gradient: data.gradient,
        sortOrder: (maxRow?.maxSortOrder ?? 0) + 1,
      })
      .returning({ id: categories.id });

    await recordAuditLog({
      userId: actor.id,
      userName: actor.name,
      userRole: actor.role,
      action: "category.create",
      entityType: "category",
      entityId: created.id,
      description: `Menambah kategori produk ${data.name}.`,
      metadata: { name: data.name, emoji: data.emoji },
    });

    revalidateCatalogPages();
    return {
      ok: true,
      message: `Kategori ${data.name} berhasil ditambahkan.`,
      data: { id: created.id },
    };
  } catch (error) {
    console.error("[products] create category error:", error);
    if (isUniqueViolation(error)) {
      return {
        ok: false,
        error: "Nama kategori sudah digunakan.",
        fieldErrors: { name: "Nama kategori sudah digunakan." },
      };
    }
    return {
      ok: false,
      error: "Gagal menambahkan kategori. Coba lagi beberapa saat.",
    };
  }
}

export async function updateCategoryAction(
  input: UpdateCategoryInput,
): Promise<ProductActionResult> {
  const actor = await getAdminActor();
  if (!actor) return { ok: false, error: DENIED_MESSAGE };

  const parsed = updateCategorySchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Periksa kembali data kategori.",
      fieldErrors: fieldErrorsFromZod(parsed.error),
    };
  }
  const data = parsed.data;

  try {
    const [target] = await db
      .select({
        id: categories.id,
        name: categories.name,
        emoji: categories.emoji,
        gradient: categories.gradient,
      })
      .from(categories)
      .where(eq(categories.id, data.categoryId))
      .limit(1);

    if (!target) return { ok: false, error: "Kategori tidak ditemukan." };

    if (await categoryNameAlreadyUsed(data.name, target.id)) {
      return {
        ok: false,
        error: "Periksa kembali data kategori.",
        fieldErrors: { name: "Nama kategori sudah digunakan." },
      };
    }

    await db
      .update(categories)
      .set({
        name: data.name,
        emoji: data.emoji,
        gradient: data.gradient,
      })
      .where(eq(categories.id, target.id));

    await recordAuditLog({
      userId: actor.id,
      userName: actor.name,
      userRole: actor.role,
      action: "category.update",
      entityType: "category",
      entityId: target.id,
      description: `Memperbarui kategori produk ${target.name} menjadi ${data.name}.`,
      metadata: {
        before: {
          name: target.name,
          emoji: target.emoji,
          gradient: target.gradient,
        },
        after: {
          name: data.name,
          emoji: data.emoji,
          gradient: data.gradient,
        },
      },
    });

    revalidateCatalogPages();
    return {
      ok: true,
      message: `Kategori ${data.name} berhasil diperbarui.`,
    };
  } catch (error) {
    console.error("[products] update category error:", error);
    if (isUniqueViolation(error)) {
      return {
        ok: false,
        error: "Nama kategori sudah digunakan.",
        fieldErrors: { name: "Nama kategori sudah digunakan." },
      };
    }
    return {
      ok: false,
      error: "Gagal memperbarui kategori. Coba lagi beberapa saat.",
    };
  }
}
