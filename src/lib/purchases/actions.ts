"use server";

import { revalidatePath } from "next/cache";
import { eq, like } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import {
  products,
  properties,
  purchaseItems,
  purchases,
  stockMovements,
} from "@/db/schema";
import { recordAuditLog } from "@/lib/auth/audit";
import { getCurrentUser } from "@/lib/auth/session";
import { formatIDR } from "@/lib/format";
import type {
  CreatePurchaseInput,
  PurchaseActionResult,
  PurchaseFieldErrors,
  UpdatePurchaseInput,
} from "./types";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const createPurchaseSchema = z.object({
  propertyId: z.string().regex(UUID_PATTERN, "Property wajib dipilih."),
  supplier: z
    .string({ error: "Nama supplier wajib diisi." })
    .trim()
    .min(2, "Nama supplier minimal 2 karakter.")
    .max(120, "Nama supplier maksimal 120 karakter."),
  invoiceNumber: z
    .string()
    .trim()
    .max(60, "Nomor nota/faktur maksimal 60 karakter.")
    .transform((value) => value || null),
  note: z
    .string()
    .trim()
    .max(300, "Catatan maksimal 300 karakter."),
  items: z
    .array(
      z.object({
        productId: z.string().regex(UUID_PATTERN, "Produk wajib dipilih."),
        qty: z
          .number({ error: "Jumlah wajib diisi." })
          .int("Jumlah harus bilangan bulat.")
          .min(1, "Jumlah minimal 1.")
          .max(1_000_000, "Jumlah terlalu besar."),
        unitPrice: z
          .number({ error: "Harga beli wajib diisi." })
          .int("Harga beli harus bilangan bulat.")
          .min(0, "Harga beli tidak boleh negatif.")
          .max(1_000_000_000, "Harga beli terlalu besar."),
      }),
    )
    .min(1, "Tambahkan minimal 1 produk yang dibeli."),
});

type DbTx = Parameters<Parameters<typeof db.transaction>[0]>[0];

class PurchaseRollbackError extends Error {
  constructor(
    message: string,
    readonly fieldErrors?: PurchaseFieldErrors,
  ) {
    super(message);
    this.name = "PurchaseRollbackError";
  }
}

function fieldErrorsFromZod(error: z.ZodError): PurchaseFieldErrors {
  const fieldErrors: PurchaseFieldErrors = {};
  for (const issue of error.issues) {
    const key = issue.path[0];
    if (typeof key === "string" && !fieldErrors[key]) {
      fieldErrors[key] = issue.message;
    }
  }
  return fieldErrors;
}

function buildPurchaseNumber(date: Date, code: string, sequence: number): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `BL-${code}-${year}${month}${day}-${String(sequence).padStart(3, "0")}`;
}

async function getNextPurchaseNumber(
  tx: DbTx,
  propertyCode: string,
  date: Date,
): Promise<string> {
  const datePrefix = buildPurchaseNumber(date, propertyCode, 1).slice(0, -3);
  const existing = await tx
    .select({ purchaseNumber: purchases.purchaseNumber })
    .from(purchases)
    .where(like(purchases.purchaseNumber, `${datePrefix}%`));

  let maxSequence = 0;
  for (const row of existing) {
    const suffix = row.purchaseNumber.slice(datePrefix.length);
    const seq = Number.parseInt(suffix, 10);
    if (Number.isFinite(seq) && seq > maxSequence) {
      maxSequence = seq;
    }
  }
  return buildPurchaseNumber(date, propertyCode, maxSequence + 1);
}

/** Hitung Harga Perolehan rata-rata bergerak (Moving Average / AVG). */
function computeMovingAverage(
  oldStock: number,
  oldAvg: number,
  incomingQty: number,
  incomingUnitPrice: number,
): number {
  const effectiveOldStock = Math.max(0, oldStock);
  const totalQty = effectiveOldStock + incomingQty;
  if (totalQty <= 0) return incomingUnitPrice;
  return Math.round(
    (effectiveOldStock * oldAvg + incomingQty * incomingUnitPrice) / totalQty,
  );
}

export async function createPurchaseAction(
  input: CreatePurchaseInput,
): Promise<
  PurchaseActionResult<{ purchaseId: string; purchaseNumber: string }>
> {
  const actor = await getCurrentUser();
  if (!actor || (actor.role !== "admin" && actor.role !== "finance")) {
    return {
      ok: false,
      error: "Akses ditolak. Hanya Admin atau Finance yang dapat mencatat pembelian.",
    };
  }

  const parsed = createPurchaseSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Periksa kembali data pembelian.",
      fieldErrors: fieldErrorsFromZod(parsed.error),
    };
  }

  const data = parsed.data;
  const uniqueIds = new Set(data.items.map((item) => item.productId));
  if (uniqueIds.size !== data.items.length) {
    return {
      ok: false,
      error: "Produk yang sama tidak boleh dipilih lebih dari sekali dalam 1 pembelian.",
    };
  }

  const now = new Date();

  try {
    const outcome = await db.transaction(async (tx) => {
      const [property] = await tx
        .select({
          id: properties.id,
          name: properties.name,
          code: properties.code,
        })
        .from(properties)
        .where(eq(properties.id, data.propertyId));

      if (!property) {
        throw new PurchaseRollbackError("Property tidak ditemukan.", {
          propertyId: "Property tidak valid.",
        });
      }

      const purchaseNumber = await getNextPurchaseNumber(
        tx,
        property.code,
        now,
      );

      let totalAmount = 0;
      const itemRecords: Array<{
        productId: string;
        productName: string;
        sku: string;
        unit: string;
        emoji: string;
        qty: number;
        unitPrice: number;
        lineTotal: number;
        avgBefore: number;
        avgAfter: number;
        stockBefore: number;
        stockAfter: number;
      }> = [];

      for (const item of data.items) {
        const [product] = await tx
          .select({
            id: products.id,
            propertyId: products.propertyId,
            name: products.name,
            sku: products.sku,
            unit: products.unit,
            emoji: products.emoji,
            stock: products.stock,
            costPrice: products.costPrice,
            isActive: products.isActive,
          })
          .from(products)
          .where(eq(products.id, item.productId))
          .for("update");

        if (!product) {
          throw new PurchaseRollbackError("Salah satu produk tidak ditemukan.");
        }
        if (product.propertyId !== property.id) {
          throw new PurchaseRollbackError(
            `Produk "${product.name}" bukan milik property ${property.name}.`,
          );
        }
        if (!product.isActive) {
          throw new PurchaseRollbackError(
            `Produk "${product.name}" sedang nonaktif.`,
          );
        }

        const stockBefore = product.stock;
        const stockAfter = stockBefore + item.qty;
        const avgBefore = product.costPrice;
        const avgAfter = computeMovingAverage(
          stockBefore,
          avgBefore,
          item.qty,
          item.unitPrice,
        );
        const lineTotal = item.qty * item.unitPrice;
        totalAmount += lineTotal;

        await tx
          .update(products)
          .set({
            stock: stockAfter,
            costPrice: avgAfter,
            price: avgAfter,
          })
          .where(eq(products.id, product.id));

        itemRecords.push({
          productId: product.id,
          productName: product.name,
          sku: product.sku,
          unit: product.unit,
          emoji: product.emoji,
          qty: item.qty,
          unitPrice: item.unitPrice,
          lineTotal,
          avgBefore,
          avgAfter,
          stockBefore,
          stockAfter,
        });
      }

      const [insertedPurchase] = await tx
        .insert(purchases)
        .values({
          purchaseNumber,
          propertyId: property.id,
          supplier: data.supplier,
          invoiceNumber: data.invoiceNumber,
          note: data.note,
          totalAmount,
          createdById: actor.id,
          createdAt: now,
        })
        .returning({
          id: purchases.id,
          purchaseNumber: purchases.purchaseNumber,
        });

      await tx.insert(purchaseItems).values(
        itemRecords.map((item) => ({
          purchaseId: insertedPurchase.id,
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
          createdAt: now,
        })),
      );

      for (const item of itemRecords) {
        const noteParts = [
          `Pembelian ${purchaseNumber}`,
          `Supplier: ${data.supplier}`,
          data.invoiceNumber ? `Nota: ${data.invoiceNumber}` : null,
          `Beli: ${formatIDR(item.unitPrice)}/${item.unit} → AVG: ${formatIDR(item.avgAfter)}`,
          data.note || null,
        ].filter(Boolean);

        await tx.insert(stockMovements).values({
          propertyId: property.id,
          productId: item.productId,
          type: "Stock In",
          quantity: item.qty,
          stockBefore: item.stockBefore,
          stockAfter: item.stockAfter,
          referenceType: "purchase",
          referenceId: insertedPurchase.id,
          referenceNumber: purchaseNumber,
          note: noteParts.join(" · "),
          performedById: actor.id,
        });
      }

      return {
        purchaseId: insertedPurchase.id,
        purchaseNumber: insertedPurchase.purchaseNumber,
        propertyId: property.id,
        propertyName: property.name,
        totalAmount,
        itemCount: itemRecords.length,
        unitCount: itemRecords.reduce((sum, item) => sum + item.qty, 0),
      };
    });

    await recordAuditLog({
      userId: actor.id,
      userName: actor.name,
      userRole: actor.role,
      action: "purchase.create",
      entityType: "purchase",
      entityId: outcome.purchaseId,
      propertyId: outcome.propertyId,
      description: `Mencatat pembelian ${outcome.purchaseNumber} dari ${data.supplier} (${outcome.itemCount} produk, ${outcome.unitCount} unit, total ${formatIDR(outcome.totalAmount)}).`,
      metadata: {
        purchaseNumber: outcome.purchaseNumber,
        supplier: data.supplier,
        invoiceNumber: data.invoiceNumber,
        totalAmount: outcome.totalAmount,
        itemCount: outcome.itemCount,
        unitCount: outcome.unitCount,
      },
    });

    revalidatePath("/admin/purchases");
    revalidatePath("/admin/inventory");
    revalidatePath("/admin/products");
    revalidatePath("/admin");
    revalidatePath("/finance/purchases");
    revalidatePath("/finance/inventory");
    revalidatePath("/finance/products");
    revalidatePath("/finance");
    revalidatePath("/staff");

    return {
      ok: true,
      message: `Pembelian ${outcome.purchaseNumber} berhasil dicatat. Stok & Harga Perolehan (AVG) diperbarui.`,
      data: {
        purchaseId: outcome.purchaseId,
        purchaseNumber: outcome.purchaseNumber,
      },
    };
  } catch (error) {
    if (error instanceof PurchaseRollbackError) {
      return {
        ok: false,
        error: error.message,
        fieldErrors: error.fieldErrors,
      };
    }
    console.error("[purchases] create error:", error);
    return {
      ok: false,
      error: "Gagal mencatat pembelian. Coba lagi beberapa saat.",
    };
  }
}

const updatePurchaseSchema = z.object({
  purchaseId: z.string().regex(UUID_PATTERN, "ID pembelian tidak valid."),
  supplier: z
    .string({ error: "Nama supplier wajib diisi." })
    .trim()
    .min(2, "Nama supplier minimal 2 karakter.")
    .max(120, "Nama supplier maksimal 120 karakter."),
  invoiceNumber: z
    .string()
    .trim()
    .max(60, "Nomor nota/faktur maksimal 60 karakter.")
    .transform((value) => value || null),
  note: z.string().trim().max(300, "Catatan maksimal 300 karakter."),
});

export async function updatePurchaseAction(
  input: UpdatePurchaseInput,
): Promise<PurchaseActionResult> {
  const actor = await getCurrentUser();
  if (!actor || (actor.role !== "admin" && actor.role !== "finance")) {
    return {
      ok: false,
      error: "Akses ditolak. Hanya Admin atau Finance yang dapat mengubah pembelian.",
    };
  }

  const parsed = updatePurchaseSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Periksa kembali data pembelian.",
      fieldErrors: fieldErrorsFromZod(parsed.error),
    };
  }

  const data = parsed.data;
  const [updated] = await db
    .update(purchases)
    .set({
      supplier: data.supplier,
      invoiceNumber: data.invoiceNumber,
      note: data.note,
    })
    .where(eq(purchases.id, data.purchaseId))
    .returning({
      id: purchases.id,
      purchaseNumber: purchases.purchaseNumber,
      propertyId: purchases.propertyId,
    });

  if (!updated) {
    return { ok: false, error: "Transaksi pembelian tidak ditemukan." };
  }

  await recordAuditLog({
    userId: actor.id,
    userName: actor.name,
    userRole: actor.role,
    action: "purchase.update",
    entityType: "purchase",
    entityId: updated.id,
    propertyId: updated.propertyId,
    description: `Memperbarui info pembelian ${updated.purchaseNumber} (supplier: ${data.supplier}).`,
    metadata: {
      purchaseNumber: updated.purchaseNumber,
      supplier: data.supplier,
      invoiceNumber: data.invoiceNumber,
    },
  });

  revalidatePath("/admin/purchases");
  revalidatePath("/finance/purchases");
  revalidatePath("/admin/products");
  revalidatePath("/finance/products");

  return {
    ok: true,
    message: `Pembelian ${updated.purchaseNumber} berhasil diperbarui.`,
  };
}

export async function deletePurchaseAction(input: {
  purchaseId: string;
}): Promise<PurchaseActionResult> {
  const actor = await getCurrentUser();
  if (!actor || (actor.role !== "admin" && actor.role !== "finance")) {
    return {
      ok: false,
      error: "Akses ditolak. Hanya Admin atau Finance yang dapat menghapus pembelian.",
    };
  }

  if (!UUID_PATTERN.test(input.purchaseId)) {
    return { ok: false, error: "ID pembelian tidak valid." };
  }

  try {
    const outcome = await db.transaction(async (tx) => {
      const [purchase] = await tx
        .select({
          id: purchases.id,
          purchaseNumber: purchases.purchaseNumber,
          propertyId: purchases.propertyId,
          supplier: purchases.supplier,
          totalAmount: purchases.totalAmount,
        })
        .from(purchases)
        .where(eq(purchases.id, input.purchaseId))
        .for("update");

      if (!purchase) {
        throw new PurchaseRollbackError("Transaksi pembelian tidak ditemukan.");
      }

      const items = await tx
        .select({
          productId: purchaseItems.productId,
          productName: purchaseItems.productName,
          qty: purchaseItems.qty,
          avgBefore: purchaseItems.avgBefore,
        })
        .from(purchaseItems)
        .where(eq(purchaseItems.purchaseId, purchase.id));

      for (const item of items) {
        if (!item.productId) continue;

        const [product] = await tx
          .select({
            id: products.id,
            propertyId: products.propertyId,
            name: products.name,
            stock: products.stock,
          })
          .from(products)
          .where(eq(products.id, item.productId))
          .for("update");

        if (!product) continue;

        if (product.stock < item.qty) {
          throw new PurchaseRollbackError(
            `Stok ${product.name} saat ini (${product.stock}) lebih kecil dari jumlah pembelian (${item.qty}) sehingga tidak dapat dibatalkan/dihapus.`,
          );
        }

        const stockBefore = product.stock;
        const stockAfter = stockBefore - item.qty;

        await tx
          .update(products)
          .set({
            stock: stockAfter,
            costPrice: item.avgBefore,
            price: item.avgBefore,
          })
          .where(eq(products.id, product.id));

        await tx.insert(stockMovements).values({
          propertyId: product.propertyId,
          productId: product.id,
          type: "Stock Out",
          quantity: -item.qty,
          stockBefore,
          stockAfter,
          referenceType: "purchase_delete",
          referenceId: purchase.id,
          referenceNumber: purchase.purchaseNumber,
          note: `Hapus pembelian ${purchase.purchaseNumber} (${purchase.supplier}) · Stok & AVG dikembalikan`,
          performedById: actor.id,
        });
      }

      await tx.delete(purchases).where(eq(purchases.id, purchase.id));

      return purchase;
    });

    await recordAuditLog({
      userId: actor.id,
      userName: actor.name,
      userRole: actor.role,
      action: "purchase.delete",
      entityType: "purchase",
      entityId: outcome.id,
      propertyId: outcome.propertyId,
      description: `Menghapus pembelian ${outcome.purchaseNumber} (${outcome.supplier}) dan memulihkan stok produk.`,
      metadata: {
        purchaseNumber: outcome.purchaseNumber,
        supplier: outcome.supplier,
        totalAmount: outcome.totalAmount,
      },
    });

    revalidatePath("/admin/purchases");
    revalidatePath("/finance/purchases");
    revalidatePath("/admin/inventory");
    revalidatePath("/finance/inventory");
    revalidatePath("/admin/products");
    revalidatePath("/finance/products");
    revalidatePath("/admin");
    revalidatePath("/finance");
    revalidatePath("/staff");

    return {
      ok: true,
      message: `Pembelian ${outcome.purchaseNumber} berhasil dihapus dan stok dipulihkan.`,
    };
  } catch (error) {
    if (error instanceof PurchaseRollbackError) {
      return { ok: false, error: error.message };
    }
    console.error("[purchases] delete error:", error);
    return {
      ok: false,
      error: "Gagal menghapus pembelian. Coba lagi beberapa saat.",
    };
  }
}
