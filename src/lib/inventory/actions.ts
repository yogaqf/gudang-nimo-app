"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import { products, stockMovements } from "@/db/schema";
import { recordAuditLog } from "@/lib/auth/audit";
import { getCurrentUser } from "@/lib/auth/session";
import type { SessionUser } from "@/lib/auth/types";
import type {
  StockActionResult,
  StockAdjustmentInput,
  StockFieldErrors,
  StockInInput,
  StockOutInput,
} from "./types";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const DENIED_MESSAGE =
  "Akses ditolak. Hanya Admin/Storekeeper yang dapat mencatat pergerakan stok.";

const productIdSchema = z
  .string()
  .regex(UUID_PATTERN, "Produk wajib dipilih.");

const quantitySchema = z
  .number({ error: "Jumlah wajib diisi." })
  .int("Jumlah harus bilangan bulat.")
  .min(1, "Jumlah minimal 1.")
  .max(1_000_000, "Jumlah terlalu besar.");

const supplierSchema = z
  .string()
  .trim()
  .max(120, "Nama supplier maksimal 120 karakter.");

const optionalNoteSchema = z
  .string()
  .trim()
  .max(300, "Catatan maksimal 300 karakter.");

const requiredReasonSchema = z
  .string()
  .trim()
  .min(3, "Alasan wajib diisi (minimal 3 karakter).")
  .max(300, "Alasan maksimal 300 karakter.");

const stockInSchema = z.object({
  productId: productIdSchema,
  quantity: quantitySchema,
  supplier: supplierSchema,
  note: optionalNoteSchema,
});

const stockOutSchema = z.object({
  productId: productIdSchema,
  quantity: quantitySchema,
  note: requiredReasonSchema,
});

const stockAdjustmentSchema = z.object({
  productId: productIdSchema,
  actualStock: z
    .number({ error: "Stok fisik wajib diisi." })
    .int("Stok fisik harus bilangan bulat.")
    .min(0, "Stok fisik tidak boleh negatif.")
    .max(1_000_000, "Stok fisik terlalu besar."),
  note: requiredReasonSchema,
});

function fieldErrorsFromZod(error: z.ZodError): StockFieldErrors {
  const fieldErrors: StockFieldErrors = {};
  for (const issue of error.issues) {
    const key = issue.path[0];
    if (typeof key === "string" && !fieldErrors[key]) {
      fieldErrors[key] = issue.message;
    }
  }
  return fieldErrors;
}

/** Ambil aktor admin atau finance yang sedang login; null bila bukan. */
async function getAdminActor(): Promise<SessionUser | null> {
  const user = await getCurrentUser();
  if (!user || (user.role !== "admin" && user.role !== "finance")) return null;
  return user;
}

function revalidateInventoryPages() {
  revalidatePath("/admin/inventory");
  revalidatePath("/admin/products");
  revalidatePath("/admin");
  revalidatePath("/finance/inventory");
  revalidatePath("/finance/products");
  revalidatePath("/finance");
  revalidatePath("/staff");
  revalidatePath("/staff/requests");
}

const INACTIVE_PRODUCT_MESSAGE =
  "Produk sedang nonaktif. Aktifkan kembali di Katalog Produk sebelum mencatat pergerakan stok.";

function formatSigned(value: number): string {
  return `${value > 0 ? "+" : ""}${value}`;
}

// ---------------------------------------------------------------------------
// Stock In
// ---------------------------------------------------------------------------

export async function stockInAction(
  input: StockInInput,
): Promise<StockActionResult<{ movementId: string; stockAfter: number }>> {
  const actor = await getAdminActor();
  if (!actor) return { ok: false, error: DENIED_MESSAGE };

  const parsed = stockInSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Periksa kembali data Stock In.",
      fieldErrors: fieldErrorsFromZod(parsed.error),
    };
  }
  const data = parsed.data;

  const noteParts = [
    data.supplier ? `Supplier: ${data.supplier}` : null,
    data.note || null,
  ].filter(Boolean);
  const movementNote = noteParts.join(" · ") || "Penerimaan stok barang";

  try {
    const outcome = await db.transaction(async (tx) => {
      const [product] = await tx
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
        .where(eq(products.id, data.productId))
        .for("update");

      if (!product) {
        return { ok: false as const, error: "Produk tidak ditemukan." };
      }
      if (!product.isActive) {
        return { ok: false as const, error: INACTIVE_PRODUCT_MESSAGE };
      }

      const stockBefore = product.stock;
      const stockAfter = stockBefore + data.quantity;

      await tx
        .update(products)
        .set({ stock: stockAfter })
        .where(eq(products.id, product.id));

      const [movement] = await tx
        .insert(stockMovements)
        .values({
          propertyId: product.propertyId,
          productId: product.id,
          type: "Stock In",
          quantity: data.quantity,
          stockBefore,
          stockAfter,
          referenceType: "manual",
          referenceId: null,
          referenceNumber: null,
          note: movementNote,
          performedById: actor.id,
        })
        .returning({ id: stockMovements.id });

      return {
        ok: true as const,
        product,
        stockBefore,
        stockAfter,
        movementId: movement.id,
      };
    });

    if (!outcome.ok) return outcome;

    const { product, stockBefore, stockAfter, movementId } = outcome;

    await recordAuditLog({
      userId: actor.id,
      userName: actor.name,
      userRole: actor.role,
      action: "stock.in",
      entityType: "product",
      entityId: product.id,
      propertyId: product.propertyId,
      description: `Mencatat Stock In ${data.quantity} ${product.unit} untuk ${product.name} (${product.sku}); stok ${stockBefore} → ${stockAfter}.`,
      metadata: {
        movementId,
        movementType: "Stock In",
        productId: product.id,
        propertyId: product.propertyId,
        quantity: data.quantity,
        stockBefore,
        stockAfter,
        supplier: data.supplier || null,
        note: data.note || null,
      },
    });

    revalidateInventoryPages();
    return {
      ok: true,
      message: `Stock In ${data.quantity} ${product.unit} untuk ${product.name} berhasil dicatat. Stok ${stockBefore} → ${stockAfter} ${product.unit}.`,
      data: { movementId, stockAfter },
    };
  } catch (error) {
    console.error("[inventory] stock in error:", error);
    return {
      ok: false,
      error: "Gagal mencatat Stock In. Coba lagi beberapa saat.",
    };
  }
}

// ---------------------------------------------------------------------------
// Stock Out
// ---------------------------------------------------------------------------

export async function stockOutAction(
  input: StockOutInput,
): Promise<StockActionResult<{ movementId: string; stockAfter: number }>> {
  const actor = await getAdminActor();
  if (!actor) return { ok: false, error: DENIED_MESSAGE };

  const parsed = stockOutSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Periksa kembali data Stock Out.",
      fieldErrors: fieldErrorsFromZod(parsed.error),
    };
  }
  const data = parsed.data;

  try {
    const outcome = await db.transaction(async (tx) => {
      const [product] = await tx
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
        .where(eq(products.id, data.productId))
        .for("update");

      if (!product) {
        return { ok: false as const, error: "Produk tidak ditemukan." };
      }
      if (!product.isActive) {
        return { ok: false as const, error: INACTIVE_PRODUCT_MESSAGE };
      }

      const stockBefore = product.stock;
      if (data.quantity > stockBefore) {
        return {
          ok: false as const,
          error: `Stok tidak mencukupi. Stok ${product.name} saat ini ${stockBefore} ${product.unit}, tidak bisa mengeluarkan ${data.quantity} ${product.unit}.`,
          fieldErrors: {
            quantity: `Maksimal ${stockBefore} ${product.unit} sesuai stok tersedia.`,
          },
        };
      }

      const stockAfter = stockBefore - data.quantity;

      await tx
        .update(products)
        .set({ stock: stockAfter })
        .where(eq(products.id, product.id));

      const [movement] = await tx
        .insert(stockMovements)
        .values({
          propertyId: product.propertyId,
          productId: product.id,
          type: "Stock Out",
          quantity: -data.quantity,
          stockBefore,
          stockAfter,
          referenceType: "manual",
          referenceId: null,
          referenceNumber: null,
          note: data.note,
          performedById: actor.id,
        })
        .returning({ id: stockMovements.id });

      return {
        ok: true as const,
        product,
        stockBefore,
        stockAfter,
        movementId: movement.id,
      };
    });

    if (!outcome.ok) return outcome;

    const { product, stockBefore, stockAfter, movementId } = outcome;

    await recordAuditLog({
      userId: actor.id,
      userName: actor.name,
      userRole: actor.role,
      action: "stock.out",
      entityType: "product",
      entityId: product.id,
      propertyId: product.propertyId,
      description: `Mencatat Stock Out ${data.quantity} ${product.unit} untuk ${product.name} (${product.sku}); stok ${stockBefore} → ${stockAfter}. Alasan: ${data.note}`,
      metadata: {
        movementId,
        movementType: "Stock Out",
        productId: product.id,
        propertyId: product.propertyId,
        quantity: -data.quantity,
        stockBefore,
        stockAfter,
        note: data.note,
      },
    });

    revalidateInventoryPages();
    return {
      ok: true,
      message: `Stock Out ${data.quantity} ${product.unit} untuk ${product.name} berhasil dicatat. Stok ${stockBefore} → ${stockAfter} ${product.unit}.`,
      data: { movementId, stockAfter },
    };
  } catch (error) {
    console.error("[inventory] stock out error:", error);
    return {
      ok: false,
      error: "Gagal mencatat Stock Out. Coba lagi beberapa saat.",
    };
  }
}

// ---------------------------------------------------------------------------
// Stock Adjustment
// ---------------------------------------------------------------------------

export async function stockAdjustmentAction(
  input: StockAdjustmentInput,
): Promise<StockActionResult<{ movementId: string; stockAfter: number }>> {
  const actor = await getAdminActor();
  if (!actor) return { ok: false, error: DENIED_MESSAGE };

  const parsed = stockAdjustmentSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Periksa kembali data penyesuaian stok.",
      fieldErrors: fieldErrorsFromZod(parsed.error),
    };
  }
  const data = parsed.data;

  try {
    const outcome = await db.transaction(async (tx) => {
      const [product] = await tx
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
        .where(eq(products.id, data.productId))
        .for("update");

      if (!product) {
        return { ok: false as const, error: "Produk tidak ditemukan." };
      }
      if (!product.isActive) {
        return { ok: false as const, error: INACTIVE_PRODUCT_MESSAGE };
      }

      const stockBefore = product.stock;
      const stockAfter = data.actualStock;
      const difference = stockAfter - stockBefore;

      if (difference === 0) {
        return {
          ok: false as const,
          error: `Stok fisik sama dengan stok sistem (${stockBefore} ${product.unit}). Tidak ada selisih yang perlu disesuaikan.`,
          fieldErrors: {
            actualStock: "Stok fisik sama dengan stok sistem.",
          },
        };
      }

      await tx
        .update(products)
        .set({ stock: stockAfter })
        .where(eq(products.id, product.id));

      const [movement] = await tx
        .insert(stockMovements)
        .values({
          propertyId: product.propertyId,
          productId: product.id,
          type: "Adjustment",
          quantity: difference,
          stockBefore,
          stockAfter,
          referenceType: "manual",
          referenceId: null,
          referenceNumber: null,
          note: data.note,
          performedById: actor.id,
        })
        .returning({ id: stockMovements.id });

      return {
        ok: true as const,
        product,
        stockBefore,
        stockAfter,
        difference,
        movementId: movement.id,
      };
    });

    if (!outcome.ok) return outcome;

    const { product, stockBefore, stockAfter, difference, movementId } =
      outcome;

    await recordAuditLog({
      userId: actor.id,
      userName: actor.name,
      userRole: actor.role,
      action: "stock.adjustment",
      entityType: "product",
      entityId: product.id,
      propertyId: product.propertyId,
      description: `Menyesuaikan stok ${product.name} (${product.sku}) sebesar ${formatSigned(difference)} ${product.unit}; stok ${stockBefore} → ${stockAfter}. Alasan: ${data.note}`,
      metadata: {
        movementId,
        movementType: "Adjustment",
        productId: product.id,
        propertyId: product.propertyId,
        quantity: difference,
        stockBefore,
        stockAfter,
        note: data.note,
      },
    });

    revalidateInventoryPages();
    return {
      ok: true,
      message: `Penyesuaian stok ${product.name} berhasil dicatat: ${formatSigned(difference)} ${product.unit} (${stockBefore} → ${stockAfter}).`,
      data: { movementId, stockAfter },
    };
  } catch (error) {
    console.error("[inventory] stock adjustment error:", error);
    return {
      ok: false,
      error: "Gagal mencatat penyesuaian stok. Coba lagi beberapa saat.",
    };
  }
}
