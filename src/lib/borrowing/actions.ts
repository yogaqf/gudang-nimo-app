"use server";

import { revalidatePath } from "next/cache";
import { and, eq, inArray, like } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import {
  borrowingItems,
  borrowings,
  notifications,
  products,
  properties,
  stockMovements,
  users,
} from "@/db/schema";
import { recordAuditLog } from "@/lib/auth/audit";
import { getCurrentUser } from "@/lib/auth/session";
import { buildBorrowingNumber } from "@/lib/format";
import {
  BORROWING_RETURNABLE_STATUSES,
  BORROWING_VERIFIABLE_STATUSES,
  type ApproveBorrowingInput,
  type BorrowingActionResult,
  type BorrowingFieldErrors,
  type BorrowingStatus,
  type CreateBorrowingInput,
  type CreatedBorrowing,
  type RecordBorrowingReturnInput,
  type RejectBorrowingInput,
  type VerifyBorrowingReturnInput,
} from "./types";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const uuidSchema = (message: string) => z.string().regex(UUID_PATTERN, message);

const createBorrowingSchema = z.object({
  fromPropertyId: uuidSchema("Property pemberi tidak valid."),
  toPropertyId: uuidSchema("Property peminjam tidak valid."),
  note: z
    .string()
    .trim()
    .max(500, "Catatan maksimal 500 karakter.")
    .optional()
    .default(""),
  items: z
    .array(
      z.object({
        productId: uuidSchema("Produk tidak valid."),
        qty: z
          .number({ error: "Jumlah wajib diisi." })
          .int("Jumlah harus bilangan bulat.")
          .min(1, "Jumlah minimal 1.")
          .max(1_000_000, "Jumlah terlalu besar."),
      }),
    )
    .min(1, "Tambahkan minimal satu barang yang akan dipinjam."),
});

const borrowingIdSchema = z.object({
  borrowingId: uuidSchema("ID peminjaman tidak valid."),
});

const rejectBorrowingSchema = z.object({
  borrowingId: uuidSchema("ID peminjaman tidak valid."),
  reason: z
    .string({ error: "Alasan penolakan wajib diisi." })
    .trim()
    .min(1, "Alasan penolakan wajib diisi.")
    .max(300, "Alasan penolakan maksimal 300 karakter."),
});

const recordReturnSchema = z.object({
  borrowingId: uuidSchema("ID peminjaman tidak valid."),
  items: z
    .array(
      z.object({
        itemId: uuidSchema("Item peminjaman tidak valid."),
        qty: z
          .number({ error: "Jumlah wajib diisi." })
          .int("Jumlah harus bilangan bulat.")
          .min(0, "Jumlah tidak boleh negatif.")
          .max(1_000_000, "Jumlah terlalu besar."),
      }),
    )
    .min(1, "Tidak ada barang yang dikembalikan."),
});

const verifyReturnSchema = z.object({
  borrowingId: uuidSchema("ID peminjaman tidak valid."),
  items: z
    .array(
      z.object({
        itemId: uuidSchema("Item peminjaman tidak valid."),
        qty: z
          .number({ error: "Jumlah wajib diisi." })
          .int("Jumlah harus bilangan bulat.")
          .min(1, "Jumlah verifikasi minimal 1.")
          .max(1_000_000, "Jumlah terlalu besar."),
      }),
    )
    .min(1, "Pilih minimal satu barang untuk diverifikasi."),
});

type DbTx = Parameters<Parameters<typeof db.transaction>[0]>[0];

class ActionRollbackError extends Error {
  constructor(
    message: string,
    readonly fieldErrors?: BorrowingFieldErrors,
  ) {
    super(message);
    this.name = "ActionRollbackError";
  }
}

function fieldErrorsFromZod(error: z.ZodError): BorrowingFieldErrors {
  const fieldErrors: BorrowingFieldErrors = {};
  for (const issue of error.issues) {
    const key = issue.path[0];
    if (typeof key === "string" && !fieldErrors[key]) {
      fieldErrors[key] = issue.message;
    }
  }
  return fieldErrors;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function revalidateBorrowingPaths(includeInventory = false) {
  revalidatePath("/admin");
  revalidatePath("/admin/borrowing");
  revalidatePath("/finance");
  revalidatePath("/finance/borrowing");
  if (includeInventory) {
    revalidatePath("/admin/inventory");
    revalidatePath("/admin/products");
  }
}

async function notifyRoleUsers(
  tx: DbTx,
  role: "finance" | "admin",
  payload: {
    kind: "borrow" | "return";
    title: string;
    description: string;
    link: string;
    createdAt: Date;
  },
) {
  const recipients = await tx
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.role, role), eq(users.isActive, true)));

  if (recipients.length === 0) return;

  await tx.insert(notifications).values(
    recipients.map((recipient) => ({
      userId: recipient.id,
      kind: payload.kind,
      title: payload.title,
      description: payload.description,
      link: payload.link,
      isRead: false,
      createdAt: payload.createdAt,
    })),
  );
}

async function notifyUser(
  tx: DbTx,
  userId: string,
  payload: {
    kind: "borrow" | "return";
    title: string;
    description: string;
    link: string;
    createdAt: Date;
  },
) {
  await tx.insert(notifications).values({
    userId,
    kind: payload.kind,
    title: payload.title,
    description: payload.description,
    link: payload.link,
    isRead: false,
    createdAt: payload.createdAt,
  });
}

/** Nomor peminjaman berikutnya: BRW-YYYYMMDD-NNN (urut global per tanggal). */
async function getNextBorrowingNumber(
  tx: DbTx,
  date: Date,
): Promise<string> {
  const datePrefix = buildBorrowingNumber(date, 1).slice(0, -3);
  const pattern = new RegExp(`^${escapeRegExp(datePrefix)}(\\d{3,})$`);

  const existing = await tx
    .select({ borrowingNumber: borrowings.borrowingNumber })
    .from(borrowings)
    .where(like(borrowings.borrowingNumber, `${datePrefix}%`));

  let maxSequence = 0;
  for (const row of existing) {
    const match = pattern.exec(row.borrowingNumber);
    if (!match) continue;
    const sequence = Number.parseInt(match[1], 10);
    if (Number.isFinite(sequence) && sequence > maxSequence) {
      maxSequence = sequence;
    }
  }

  return buildBorrowingNumber(date, maxSequence + 1);
}

function mergeQuantityInput(
  items: Array<{ itemId: string; qty: number }>,
): Map<string, number> {
  const merged = new Map<string, number>();
  for (const item of items) {
    merged.set(item.itemId, (merged.get(item.itemId) ?? 0) + item.qty);
  }
  return merged;
}

async function loadPropertyInfo(
  tx: DbTx,
  ids: [string, string],
): Promise<Map<string, { id: string; name: string; code: string }>> {
  const rows = await tx
    .select({ id: properties.id, name: properties.name, code: properties.code })
    .from(properties)
    .where(inArray(properties.id, ids));
  return new Map(rows.map((row) => [row.id, row]));
}

// ---------------------------------------------------------------------------
// Create Borrowing (Admin / Storekeeper)
// Stok belum berkurang di tahap ini; pengurangan stok terjadi saat Admin
// memproses pengeluaran barang setelah disetujui Finance.
// ---------------------------------------------------------------------------

export async function createBorrowingAction(
  input: CreateBorrowingInput,
): Promise<BorrowingActionResult<CreatedBorrowing>> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Sesi berakhir. Silakan masuk kembali." };
  if (user.role !== "admin") {
    return {
      ok: false,
      error: "Hanya Admin/Storekeeper yang dapat membuat peminjaman.",
    };
  }

  const parsed = createBorrowingSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Data peminjaman tidak valid.",
      fieldErrors: fieldErrorsFromZod(parsed.error),
    };
  }

  const { fromPropertyId, toPropertyId, note } = parsed.data;
  if (fromPropertyId === toPropertyId) {
    return {
      ok: false,
      error: "Property pemberi dan property peminjam harus berbeda.",
      fieldErrors: {
        toPropertyId: "Pilih property peminjam yang berbeda dari property pemberi.",
      },
    };
  }

  const qtyByProduct = new Map<string, number>();
  for (const item of parsed.data.items) {
    qtyByProduct.set(
      item.productId,
      (qtyByProduct.get(item.productId) ?? 0) + item.qty,
    );
  }
  const normalizedItems = Array.from(qtyByProduct.entries()).map(
    ([productId, qty]) => ({ productId, qty }),
  );
  const productIds = normalizedItems.map((item) => item.productId);
  const now = new Date();

  try {
    const created = await db.transaction(async (tx) => {
      const propertyById = await loadPropertyInfo(tx, [
        fromPropertyId,
        toPropertyId,
      ]);
      const fromProp = propertyById.get(fromPropertyId);
      const toProp = propertyById.get(toPropertyId);
      if (!fromProp) {
        throw new ActionRollbackError("Property pemberi tidak ditemukan.", {
          fromPropertyId: "Property pemberi tidak ditemukan.",
        });
      }
      if (!toProp) {
        throw new ActionRollbackError("Property peminjam tidak ditemukan.", {
          toPropertyId: "Property peminjam tidak ditemukan.",
        });
      }

      const productRows = await tx
        .select({
          id: products.id,
          propertyId: products.propertyId,
          name: products.name,
          sku: products.sku,
          unit: products.unit,
          price: products.price,
          stock: products.stock,
          emoji: products.emoji,
          isActive: products.isActive,
        })
        .from(products)
        .where(
          and(
            inArray(products.id, productIds),
            eq(products.propertyId, fromPropertyId),
          ),
        );

      const productById = new Map(productRows.map((row) => [row.id, row]));

      let total = 0;
      let unitCount = 0;
      const lineValues: Array<{
        productId: string;
        productName: string;
        sku: string;
        unit: string;
        emoji: string;
        qty: number;
        returnedQty: number;
        verifiedQty: number;
        price: number;
        lineTotal: number;
        createdAt: Date;
      }> = [];

      for (const item of normalizedItems) {
        const product = productById.get(item.productId);
        if (!product) {
          throw new ActionRollbackError(
            `Produk yang dipilih tidak ditemukan di gudang ${fromProp.name}.`,
            { items: `Produk tidak ditemukan di ${fromProp.code}.` },
          );
        }
        if (!product.isActive) {
          throw new ActionRollbackError(
            `Produk "${product.name}" sedang nonaktif dan tidak dapat dipinjam.`,
            { items: `Produk "${product.name}" nonaktif.` },
          );
        }
        if (product.stock < item.qty) {
          throw new ActionRollbackError(
            `Stok ${product.name} di ${fromProp.code} tidak mencukupi. Tersedia: ${product.stock}, diminta: ${item.qty}.`,
            { items: `Stok ${product.name} hanya ${product.stock}.` },
          );
        }

        const lineTotal = product.price * item.qty;
        total += lineTotal;
        unitCount += item.qty;
        lineValues.push({
          productId: product.id,
          productName: product.name,
          sku: product.sku,
          unit: product.unit,
          emoji: product.emoji,
          qty: item.qty,
          returnedQty: 0,
          verifiedQty: 0,
          price: product.price,
          lineTotal,
          createdAt: now,
        });
      }

      const borrowingNumber = await getNextBorrowingNumber(tx, now);

      const [inserted] = await tx
        .insert(borrowings)
        .values({
          borrowingNumber,
          fromPropertyId,
          toPropertyId,
          requestedById: user.id,
          status: "Waiting Approval",
          note,
          createdAt: now,
          updatedAt: now,
        })
        .returning({
          id: borrowings.id,
          borrowingNumber: borrowings.borrowingNumber,
          status: borrowings.status,
          createdAt: borrowings.createdAt,
        });

      await tx.insert(borrowingItems).values(
        lineValues.map((line) => ({
          ...line,
          borrowingId: inserted.id,
        })),
      );

      await notifyRoleUsers(tx, "finance", {
        kind: "borrow",
        title: `Peminjaman Baru: ${borrowingNumber}`,
        description: `${fromProp.code} → ${toProp.code} · ${user.name} mengajukan peminjaman ${lineValues.length} produk (${unitCount} unit).${note ? ` ${note}` : ""}`,
        link: "/finance/borrowing",
        createdAt: now,
      });

      return {
        id: inserted.id,
        borrowingNumber: inserted.borrowingNumber,
        status: inserted.status,
        total,
        itemCount: lineValues.length,
        unitCount,
        createdAt: inserted.createdAt.toISOString(),
      } satisfies CreatedBorrowing;
    });

    await recordAuditLog({
      userId: user.id,
      userName: user.name,
      userRole: user.role,
      action: "borrowing.create",
      entityType: "borrowing",
      entityId: created.id,
      propertyId: fromPropertyId,
      description: `Mengajukan peminjaman ${created.borrowingNumber} (${created.itemCount} produk, ${created.unitCount} unit).`,
      metadata: {
        borrowingNumber: created.borrowingNumber,
        total: created.total,
        itemCount: created.itemCount,
        unitCount: created.unitCount,
      },
    });

    revalidateBorrowingPaths();

    return {
      ok: true,
      message: `Peminjaman ${created.borrowingNumber} berhasil diajukan. Menunggu persetujuan Finance.`,
      data: created,
    };
  } catch (error) {
    if (error instanceof ActionRollbackError) {
      return { ok: false, error: error.message, fieldErrors: error.fieldErrors };
    }
    console.error("[borrowing] create error:", error);
    return {
      ok: false,
      error: "Gagal membuat peminjaman. Coba lagi beberapa saat.",
    };
  }
}

// ---------------------------------------------------------------------------
// Approve / Reject Borrowing (Finance)
// ---------------------------------------------------------------------------

export async function approveBorrowingAction(
  input: ApproveBorrowingInput,
): Promise<BorrowingActionResult<{ borrowingId: string; newStatus: BorrowingStatus }>> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Sesi berakhir. Silakan masuk kembali." };
  if (user.role !== "finance") {
    return {
      ok: false,
      error: "Hanya Finance yang dapat menyetujui peminjaman.",
    };
  }

  const parsed = borrowingIdSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "ID peminjaman tidak valid.",
    };
  }

  const { borrowingId } = parsed.data;
  const now = new Date();

  try {
    const outcome = await db.transaction(async (tx) => {
      const [borrowing] = await tx
        .select({
          id: borrowings.id,
          borrowingNumber: borrowings.borrowingNumber,
          status: borrowings.status,
          fromPropertyId: borrowings.fromPropertyId,
          toPropertyId: borrowings.toPropertyId,
          requestedById: borrowings.requestedById,
        })
        .from(borrowings)
        .where(eq(borrowings.id, borrowingId))
        .for("update");

      if (!borrowing) {
        throw new ActionRollbackError("Peminjaman tidak ditemukan.");
      }
      if (borrowing.status !== "Waiting Approval") {
        throw new ActionRollbackError(
          `Peminjaman ${borrowing.borrowingNumber} tidak dapat disetujui karena status saat ini "${borrowing.status}".`,
        );
      }

      const newStatus: BorrowingStatus = "Approved";
      await tx
        .update(borrowings)
        .set({
          status: newStatus,
          approvedById: user.id,
          approvedAt: now,
          updatedAt: now,
        })
        .where(eq(borrowings.id, borrowingId));

      const propertyById = await loadPropertyInfo(tx, [
        borrowing.fromPropertyId,
        borrowing.toPropertyId,
      ]);
      const fromCode = propertyById.get(borrowing.fromPropertyId)?.code ?? "Property";
      const toCode = propertyById.get(borrowing.toPropertyId)?.code ?? "Property";

      await notifyRoleUsers(tx, "admin", {
        kind: "borrow",
        title: `Peminjaman ${borrowing.borrowingNumber} disetujui`,
        description: `Finance menyetujui peminjaman ${fromCode} → ${toCode}. Admin/Storekeeper perlu memproses pengeluaran barang.`,
        link: "/admin/borrowing",
        createdAt: now,
      });

      return {
        borrowingId: borrowing.id,
        borrowingNumber: borrowing.borrowingNumber,
        propertyId: borrowing.fromPropertyId,
        newStatus,
      };
    });

    await recordAuditLog({
      userId: user.id,
      userName: user.name,
      userRole: user.role,
      action: "borrowing.approve",
      entityType: "borrowing",
      entityId: outcome.borrowingId,
      propertyId: outcome.propertyId,
      description: `Menyetujui peminjaman ${outcome.borrowingNumber}.`,
      metadata: { borrowingNumber: outcome.borrowingNumber },
    });

    revalidateBorrowingPaths();

    return {
      ok: true,
      message: `Peminjaman ${outcome.borrowingNumber} berhasil disetujui.`,
      data: {
        borrowingId: outcome.borrowingId,
        newStatus: outcome.newStatus,
      },
    };
  } catch (error) {
    if (error instanceof ActionRollbackError) {
      return { ok: false, error: error.message, fieldErrors: error.fieldErrors };
    }
    console.error("[borrowing] approve error:", error);
    return {
      ok: false,
      error: "Gagal menyetujui peminjaman. Coba lagi beberapa saat.",
    };
  }
}

export async function rejectBorrowingAction(
  input: RejectBorrowingInput,
): Promise<
  BorrowingActionResult<{
    borrowingId: string;
    newStatus: BorrowingStatus;
    rejectionReason: string;
  }>
> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Sesi berakhir. Silakan masuk kembali." };
  if (user.role !== "finance") {
    return {
      ok: false,
      error: "Hanya Finance yang dapat menolak peminjaman.",
    };
  }

  const parsed = rejectBorrowingSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Data penolakan tidak valid.",
      fieldErrors: fieldErrorsFromZod(parsed.error),
    };
  }

  const { borrowingId, reason } = parsed.data;
  const now = new Date();

  try {
    const outcome = await db.transaction(async (tx) => {
      const [borrowing] = await tx
        .select({
          id: borrowings.id,
          borrowingNumber: borrowings.borrowingNumber,
          status: borrowings.status,
          fromPropertyId: borrowings.fromPropertyId,
          toPropertyId: borrowings.toPropertyId,
        })
        .from(borrowings)
        .where(eq(borrowings.id, borrowingId))
        .for("update");

      if (!borrowing) {
        throw new ActionRollbackError("Peminjaman tidak ditemukan.");
      }
      if (borrowing.status !== "Waiting Approval") {
        throw new ActionRollbackError(
          `Peminjaman ${borrowing.borrowingNumber} tidak dapat ditolak karena status saat ini "${borrowing.status}".`,
        );
      }

      const newStatus: BorrowingStatus = "Rejected";
      await tx
        .update(borrowings)
        .set({
          status: newStatus,
          rejectionReason: reason,
          updatedAt: now,
        })
        .where(eq(borrowings.id, borrowingId));

      const propertyById = await loadPropertyInfo(tx, [
        borrowing.fromPropertyId,
        borrowing.toPropertyId,
      ]);
      const fromCode = propertyById.get(borrowing.fromPropertyId)?.code ?? "Property";
      const toCode = propertyById.get(borrowing.toPropertyId)?.code ?? "Property";

      await notifyRoleUsers(tx, "admin", {
        kind: "borrow",
        title: `Peminjaman ${borrowing.borrowingNumber} ditolak`,
        description: `Peminjaman ${fromCode} → ${toCode} ditolak Finance. Alasan: ${reason}.`,
        link: "/admin/borrowing",
        createdAt: now,
      });

      return {
        borrowingId: borrowing.id,
        borrowingNumber: borrowing.borrowingNumber,
        propertyId: borrowing.fromPropertyId,
        newStatus,
      };
    });

    await recordAuditLog({
      userId: user.id,
      userName: user.name,
      userRole: user.role,
      action: "borrowing.reject",
      entityType: "borrowing",
      entityId: outcome.borrowingId,
      propertyId: outcome.propertyId,
      description: `Menolak peminjaman ${outcome.borrowingNumber}. Alasan: ${reason}.`,
      metadata: {
        borrowingNumber: outcome.borrowingNumber,
        rejectionReason: reason,
      },
    });

    revalidateBorrowingPaths();

    return {
      ok: true,
      message: `Peminjaman ${outcome.borrowingNumber} berhasil ditolak.`,
      data: {
        borrowingId: outcome.borrowingId,
        newStatus: outcome.newStatus,
        rejectionReason: reason,
      },
    };
  } catch (error) {
    if (error instanceof ActionRollbackError) {
      return { ok: false, error: error.message, fieldErrors: error.fieldErrors };
    }
    console.error("[borrowing] reject error:", error);
    return {
      ok: false,
      error: "Gagal menolak peminjaman. Coba lagi beberapa saat.",
    };
  }
}

// ---------------------------------------------------------------------------
// Dispatch Borrowing (Admin / Storekeeper)
// Barang dikeluarkan dari gudang property pemberi: stok berkurang dan
// tercatat mutasi "Transfer" per item. Status menjadi "Outstanding".
// ---------------------------------------------------------------------------

export async function dispatchBorrowingAction(
  input: ApproveBorrowingInput,
): Promise<BorrowingActionResult<{ borrowingId: string; newStatus: BorrowingStatus }>> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Sesi berakhir. Silakan masuk kembali." };
  if (user.role !== "admin") {
    return {
      ok: false,
      error: "Hanya Admin/Storekeeper yang dapat mengeluarkan barang peminjaman.",
    };
  }

  const parsed = borrowingIdSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "ID peminjaman tidak valid.",
    };
  }

  const { borrowingId } = parsed.data;
  const now = new Date();

  try {
    const outcome = await db.transaction(async (tx) => {
      const [borrowing] = await tx
        .select({
          id: borrowings.id,
          borrowingNumber: borrowings.borrowingNumber,
          status: borrowings.status,
          fromPropertyId: borrowings.fromPropertyId,
          toPropertyId: borrowings.toPropertyId,
          requestedById: borrowings.requestedById,
        })
        .from(borrowings)
        .where(eq(borrowings.id, borrowingId))
        .for("update");

      if (!borrowing) {
        throw new ActionRollbackError("Peminjaman tidak ditemukan.");
      }
      if (borrowing.status !== "Approved") {
        throw new ActionRollbackError(
          `Peminjaman ${borrowing.borrowingNumber} hanya bisa dikeluarkan dari status "Approved" (status saat ini: "${borrowing.status}").`,
        );
      }

      const items = await tx
        .select({
          id: borrowingItems.id,
          productId: borrowingItems.productId,
          productName: borrowingItems.productName,
          qty: borrowingItems.qty,
        })
        .from(borrowingItems)
        .where(eq(borrowingItems.borrowingId, borrowingId))
        .orderBy(borrowingItems.productId);

      if (items.length === 0) {
        throw new ActionRollbackError(
          `Peminjaman ${borrowing.borrowingNumber} tidak memiliki daftar barang.`,
        );
      }

      const propertyById = await loadPropertyInfo(tx, [
        borrowing.fromPropertyId,
        borrowing.toPropertyId,
      ]);
      const fromCode = propertyById.get(borrowing.fromPropertyId)?.code ?? "Property";
      const toCode = propertyById.get(borrowing.toPropertyId)?.code ?? "Property";

      for (const item of items) {
        const [product] = await tx
          .select({
            id: products.id,
            propertyId: products.propertyId,
            name: products.name,
            stock: products.stock,
            isActive: products.isActive,
          })
          .from(products)
          .where(eq(products.id, item.productId))
          .for("update");

        if (!product) {
          throw new ActionRollbackError(
            `Produk "${item.productName}" tidak ditemukan.`,
          );
        }
        if (product.propertyId !== borrowing.fromPropertyId) {
          throw new ActionRollbackError(
            `Produk "${item.productName}" bukan milik gudang property pemberi.`,
          );
        }
        if (!product.isActive) {
          throw new ActionRollbackError(
            `Produk "${product.name}" sedang nonaktif.`,
          );
        }

        const stockBefore = product.stock;
        const stockAfter = stockBefore - item.qty;
        if (stockAfter < 0) {
          throw new ActionRollbackError(
            `Stok ${product.name} di ${fromCode} tidak mencukupi untuk pengeluaran. Tersedia: ${stockBefore}, dibutuhkan: ${item.qty}.`,
          );
        }

        await tx
          .update(products)
          .set({ stock: stockAfter })
          .where(eq(products.id, product.id));

        await tx.insert(stockMovements).values({
          propertyId: product.propertyId,
          productId: product.id,
          type: "Transfer",
          quantity: -item.qty,
          stockBefore,
          stockAfter,
          referenceType: "borrowing",
          referenceId: borrowing.id,
          referenceNumber: borrowing.borrowingNumber,
          note: `Pengeluaran peminjaman ${borrowing.borrowingNumber}: ${product.name} dikirim ke ${toCode} (-${item.qty}).`,
          performedById: user.id,
          createdAt: now,
        });
      }

      const newStatus: BorrowingStatus = "Outstanding";
      await tx
        .update(borrowings)
        .set({
          status: newStatus,
          dispatchedById: user.id,
          dispatchedAt: now,
          updatedAt: now,
        })
        .where(eq(borrowings.id, borrowingId));

      await notifyRoleUsers(tx, "finance", {
        kind: "borrow",
        title: `Peminjaman ${borrowing.borrowingNumber} dikeluarkan`,
        description: `Barang peminjaman ${fromCode} → ${toCode} telah dikeluarkan dari gudang dan berstatus Outstanding.`,
        link: "/finance/borrowing",
        createdAt: now,
      });

      if (borrowing.requestedById !== user.id) {
        await notifyUser(tx, borrowing.requestedById, {
          kind: "borrow",
          title: `Peminjaman ${borrowing.borrowingNumber} dikeluarkan`,
          description: `${user.name} telah mengeluarkan barang peminjaman ${fromCode} → ${toCode} dari gudang.`,
          link: "/admin/borrowing",
          createdAt: now,
        });
      }

      return {
        borrowingId: borrowing.id,
        borrowingNumber: borrowing.borrowingNumber,
        propertyId: borrowing.fromPropertyId,
        newStatus,
      };
    });

    await recordAuditLog({
      userId: user.id,
      userName: user.name,
      userRole: user.role,
      action: "borrowing.dispatch",
      entityType: "borrowing",
      entityId: outcome.borrowingId,
      propertyId: outcome.propertyId,
      description: `Mengeluarkan barang peminjaman ${outcome.borrowingNumber} dan mengurangi stok property pemberi.`,
      metadata: { borrowingNumber: outcome.borrowingNumber },
    });

    revalidateBorrowingPaths(true);

    return {
      ok: true,
      message: `Barang peminjaman ${outcome.borrowingNumber} berhasil dikeluarkan.`,
      data: {
        borrowingId: outcome.borrowingId,
        newStatus: outcome.newStatus,
      },
    };
  } catch (error) {
    if (error instanceof ActionRollbackError) {
      return { ok: false, error: error.message, fieldErrors: error.fieldErrors };
    }
    console.error("[borrowing] dispatch error:", error);
    return {
      ok: false,
      error: "Gagal memproses pengeluaran barang. Coba lagi beberapa saat.",
    };
  }
}

// ---------------------------------------------------------------------------
// Record Return (Admin / Storekeeper)
// Mencatat barang yang diterima kembali dari property peminjam. Stok property
// pemberi bertambah dan tercatat mutasi "Return". Status menjadi
// "Pending Return Verification" sampai Finance memverifikasi.
// ---------------------------------------------------------------------------

export async function recordBorrowingReturnAction(
  input: RecordBorrowingReturnInput,
): Promise<BorrowingActionResult<{ borrowingId: string; newStatus: BorrowingStatus }>> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Sesi berakhir. Silakan masuk kembali." };
  if (user.role !== "admin") {
    return {
      ok: false,
      error: "Hanya Admin/Storekeeper yang dapat mencatat pengembalian barang.",
    };
  }

  const parsed = recordReturnSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Data pengembalian tidak valid.",
      fieldErrors: fieldErrorsFromZod(parsed.error),
    };
  }

  const { borrowingId } = parsed.data;
  const qtyByItem = mergeQuantityInput(parsed.data.items);
  const positiveItems = Array.from(qtyByItem.entries())
    .filter(([, qty]) => qty > 0)
    .map(([itemId, qty]) => ({ itemId, qty }));

  if (positiveItems.length === 0) {
    return {
      ok: false,
      error: "Isi jumlah barang yang dikembalikan minimal 1.",
      fieldErrors: { items: "Isi minimal satu jumlah pengembalian." },
    };
  }

  const now = new Date();

  try {
    const outcome = await db.transaction(async (tx) => {
      const [borrowing] = await tx
        .select({
          id: borrowings.id,
          borrowingNumber: borrowings.borrowingNumber,
          status: borrowings.status,
          fromPropertyId: borrowings.fromPropertyId,
          toPropertyId: borrowings.toPropertyId,
        })
        .from(borrowings)
        .where(eq(borrowings.id, borrowingId))
        .for("update");

      if (!borrowing) {
        throw new ActionRollbackError("Peminjaman tidak ditemukan.");
      }
      if (!BORROWING_RETURNABLE_STATUSES.includes(borrowing.status)) {
        throw new ActionRollbackError(
          `Peminjaman ${borrowing.borrowingNumber} tidak dapat dicatat pengembaliannya karena status saat ini "${borrowing.status}".`,
        );
      }

      const itemRows = await tx
        .select({
          id: borrowingItems.id,
          productId: borrowingItems.productId,
          productName: borrowingItems.productName,
          unit: borrowingItems.unit,
          qty: borrowingItems.qty,
          returnedQty: borrowingItems.returnedQty,
        })
        .from(borrowingItems)
        .where(eq(borrowingItems.borrowingId, borrowingId))
        .for("update");

      const itemById = new Map(itemRows.map((row) => [row.id, row]));

      // Kunci produk dalam urutan tetap agar terhindar dari deadlock.
      const orderedEntries = [...positiveItems].sort((a, b) => {
        const productA = itemById.get(a.itemId)?.productId ?? "";
        const productB = itemById.get(b.itemId)?.productId ?? "";
        return productA.localeCompare(productB);
      });

      const propertyById = await loadPropertyInfo(tx, [
        borrowing.fromPropertyId,
        borrowing.toPropertyId,
      ]);
      const fromCode = propertyById.get(borrowing.fromPropertyId)?.code ?? "Property";
      const toCode = propertyById.get(borrowing.toPropertyId)?.code ?? "Property";

      let totalReturnedNow = 0;

      for (const entry of orderedEntries) {
        const item = itemById.get(entry.itemId);
        if (!item) {
          throw new ActionRollbackError(
            "Item peminjaman tidak ditemukan pada transaksi ini.",
          );
        }

        const remaining = item.qty - item.returnedQty;
        if (entry.qty > remaining) {
          throw new ActionRollbackError(
            `Jumlah pengembalian ${item.productName} melebihi sisa kewajiban. Sisa: ${remaining} ${item.unit}, diisi: ${entry.qty}.`,
            { items: `${item.productName}: maksimal ${remaining} ${item.unit}.` },
          );
        }

        await tx
          .update(borrowingItems)
          .set({
            returnedQty: item.returnedQty + entry.qty,
            returnedAt: now,
          })
          .where(eq(borrowingItems.id, item.id));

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

        if (!product) {
          throw new ActionRollbackError(
            `Produk "${item.productName}" sudah tidak tersedia di katalog.`,
          );
        }

        const stockBefore = product.stock;
        const stockAfter = stockBefore + entry.qty;

        await tx
          .update(products)
          .set({ stock: stockAfter })
          .where(eq(products.id, product.id));

        await tx.insert(stockMovements).values({
          propertyId: product.propertyId,
          productId: product.id,
          type: "Return",
          quantity: entry.qty,
          stockBefore,
          stockAfter,
          referenceType: "borrowing",
          referenceId: borrowing.id,
          referenceNumber: borrowing.borrowingNumber,
          note: `Pengembalian peminjaman ${borrowing.borrowingNumber}: ${item.productName} dari ${toCode} ke ${fromCode} (+${entry.qty}).`,
          performedById: user.id,
          createdAt: now,
        });

        totalReturnedNow += entry.qty;
      }

      const newStatus: BorrowingStatus = "Pending Return Verification";
      await tx
        .update(borrowings)
        .set({ status: newStatus, updatedAt: now })
        .where(eq(borrowings.id, borrowingId));

      await notifyRoleUsers(tx, "finance", {
        kind: "return",
        title: `Pengembalian ${borrowing.borrowingNumber} menunggu verifikasi`,
        description: `${user.name} mencatat penerimaan ${totalReturnedNow} unit dari ${toCode} ke ${fromCode}. Menunggu verifikasi Finance.`,
        link: "/finance/borrowing",
        createdAt: now,
      });

      return {
        borrowingId: borrowing.id,
        borrowingNumber: borrowing.borrowingNumber,
        propertyId: borrowing.fromPropertyId,
        newStatus,
        totalReturnedNow,
      };
    });

    await recordAuditLog({
      userId: user.id,
      userName: user.name,
      userRole: user.role,
      action: "borrowing.return",
      entityType: "borrowing",
      entityId: outcome.borrowingId,
      propertyId: outcome.propertyId,
      description: `Mencatat penerimaan pengembalian ${outcome.borrowingNumber} sebanyak ${outcome.totalReturnedNow} unit dan menambah stok property pemberi.`,
      metadata: {
        borrowingNumber: outcome.borrowingNumber,
        totalReturnedNow: outcome.totalReturnedNow,
      },
    });

    revalidateBorrowingPaths(true);

    return {
      ok: true,
      message: `Pengembalian ${outcome.borrowingNumber} (${outcome.totalReturnedNow} unit) dicatat. Menunggu verifikasi Finance.`,
      data: {
        borrowingId: outcome.borrowingId,
        newStatus: outcome.newStatus,
      },
    };
  } catch (error) {
    if (error instanceof ActionRollbackError) {
      return { ok: false, error: error.message, fieldErrors: error.fieldErrors };
    }
    console.error("[borrowing] record return error:", error);
    return {
      ok: false,
      error: "Gagal mencatat pengembalian. Coba lagi beberapa saat.",
    };
  }
}

// ---------------------------------------------------------------------------
// Verify Return (Finance)
// Memverifikasi jumlah barang yang sudah diterima Admin. Tidak mengubah stok
// (stok sudah dikembalikan saat penerimaan dicatat). Status menjadi "Settled"
// bila seluruh kewajiban sudah terverifikasi.
// ---------------------------------------------------------------------------

export async function verifyBorrowingReturnAction(
  input: VerifyBorrowingReturnInput,
): Promise<BorrowingActionResult<{ borrowingId: string; newStatus: BorrowingStatus }>> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Sesi berakhir. Silakan masuk kembali." };
  if (user.role !== "finance") {
    return {
      ok: false,
      error: "Hanya Finance yang dapat memverifikasi pengembalian barang.",
    };
  }

  const parsed = verifyReturnSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error:
        parsed.error.issues[0]?.message ?? "Data verifikasi pengembalian tidak valid.",
      fieldErrors: fieldErrorsFromZod(parsed.error),
    };
  }

  const { borrowingId } = parsed.data;
  const qtyByItem = mergeQuantityInput(parsed.data.items);
  const positiveItems = Array.from(qtyByItem.entries())
    .filter(([, qty]) => qty > 0)
    .map(([itemId, qty]) => ({ itemId, qty }));

  if (positiveItems.length === 0) {
    return {
      ok: false,
      error: "Isi jumlah verifikasi minimal 1.",
      fieldErrors: { items: "Isi minimal satu jumlah verifikasi." },
    };
  }

  const now = new Date();

  try {
    const outcome = await db.transaction(async (tx) => {
      const [borrowing] = await tx
        .select({
          id: borrowings.id,
          borrowingNumber: borrowings.borrowingNumber,
          status: borrowings.status,
          fromPropertyId: borrowings.fromPropertyId,
          toPropertyId: borrowings.toPropertyId,
        })
        .from(borrowings)
        .where(eq(borrowings.id, borrowingId))
        .for("update");

      if (!borrowing) {
        throw new ActionRollbackError("Peminjaman tidak ditemukan.");
      }
      if (!BORROWING_VERIFIABLE_STATUSES.includes(borrowing.status)) {
        throw new ActionRollbackError(
          `Pengembalian peminjaman ${borrowing.borrowingNumber} tidak dapat diverifikasi karena status saat ini "${borrowing.status}".`,
        );
      }

      const itemRows = await tx
        .select({
          id: borrowingItems.id,
          productName: borrowingItems.productName,
          unit: borrowingItems.unit,
          qty: borrowingItems.qty,
          returnedQty: borrowingItems.returnedQty,
          verifiedQty: borrowingItems.verifiedQty,
        })
        .from(borrowingItems)
        .where(eq(borrowingItems.borrowingId, borrowingId))
        .for("update");

      const itemById = new Map(itemRows.map((row) => [row.id, row]));
      const nextVerified = new Map<string, number>(
        itemRows.map((row) => [row.id, row.verifiedQty]),
      );

      let totalVerifiedNow = 0;

      for (const entry of positiveItems) {
        const item = itemById.get(entry.itemId);
        if (!item) {
          throw new ActionRollbackError(
            "Item peminjaman tidak ditemukan pada transaksi ini.",
          );
        }

        const pendingVerify = item.returnedQty - item.verifiedQty;
        if (entry.qty > pendingVerify) {
          throw new ActionRollbackError(
            `Jumlah verifikasi ${item.productName} melebihi pengembalian yang menunggu verifikasi. Tersedia: ${pendingVerify} ${item.unit}, diisi: ${entry.qty}.`,
            {
              items: `${item.productName}: maksimal ${pendingVerify} ${item.unit}.`,
            },
          );
        }

        const verifiedAfter = item.verifiedQty + entry.qty;
        nextVerified.set(item.id, verifiedAfter);

        await tx
          .update(borrowingItems)
          .set({
            verifiedQty: verifiedAfter,
            verifiedAt: now,
            verifiedById: user.id,
          })
          .where(eq(borrowingItems.id, item.id));

        totalVerifiedNow += entry.qty;
      }

      const allVerified = itemRows.every(
        (item) => (nextVerified.get(item.id) ?? 0) >= item.qty,
      );
      const anyPendingVerify = itemRows.some(
        (item) => item.returnedQty > (nextVerified.get(item.id) ?? 0),
      );

      const newStatus: BorrowingStatus = allVerified
        ? "Settled"
        : anyPendingVerify
          ? "Pending Return Verification"
          : "Partially Returned";

      await tx
        .update(borrowings)
        .set({ status: newStatus, updatedAt: now })
        .where(eq(borrowings.id, borrowingId));

      const propertyById = await loadPropertyInfo(tx, [
        borrowing.fromPropertyId,
        borrowing.toPropertyId,
      ]);
      const fromCode = propertyById.get(borrowing.fromPropertyId)?.code ?? "Property";
      const toCode = propertyById.get(borrowing.toPropertyId)?.code ?? "Property";

      await notifyRoleUsers(tx, "admin", {
        kind: "return",
        title:
          newStatus === "Settled"
            ? `Peminjaman ${borrowing.borrowingNumber} lunas`
            : `Pengembalian ${borrowing.borrowingNumber} diverifikasi`,
        description:
          newStatus === "Settled"
            ? `Finance memverifikasi seluruh pengembalian ${toCode} → ${fromCode}. Kewajiban peminjaman telah lunas.`
            : `Finance memverifikasi ${totalVerifiedNow} unit pengembalian ${toCode} → ${fromCode}. Status: ${newStatus}.`,
        link: "/admin/borrowing",
        createdAt: now,
      });

      return {
        borrowingId: borrowing.id,
        borrowingNumber: borrowing.borrowingNumber,
        propertyId: borrowing.fromPropertyId,
        newStatus,
        totalVerifiedNow,
      };
    });

    await recordAuditLog({
      userId: user.id,
      userName: user.name,
      userRole: user.role,
      action: "borrowing.verify_return",
      entityType: "borrowing",
      entityId: outcome.borrowingId,
      propertyId: outcome.propertyId,
      description: `Memverifikasi ${outcome.totalVerifiedNow} unit pengembalian ${outcome.borrowingNumber}. Status menjadi ${outcome.newStatus}.`,
      metadata: {
        borrowingNumber: outcome.borrowingNumber,
        totalVerifiedNow: outcome.totalVerifiedNow,
        newStatus: outcome.newStatus,
      },
    });

    revalidateBorrowingPaths();

    return {
      ok: true,
      message:
        outcome.newStatus === "Settled"
          ? `Peminjaman ${outcome.borrowingNumber} telah lunas dan selesai.`
          : `Verifikasi ${outcome.totalVerifiedNow} unit pengembalian ${outcome.borrowingNumber} berhasil.`,
      data: {
        borrowingId: outcome.borrowingId,
        newStatus: outcome.newStatus,
      },
    };
  } catch (error) {
    if (error instanceof ActionRollbackError) {
      return { ok: false, error: error.message, fieldErrors: error.fieldErrors };
    }
    console.error("[borrowing] verify return error:", error);
    return {
      ok: false,
      error: "Gagal memverifikasi pengembalian. Coba lagi beberapa saat.",
    };
  }
}
