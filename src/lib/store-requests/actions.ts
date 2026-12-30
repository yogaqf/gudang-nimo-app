"use server";

import { revalidatePath } from "next/cache";
import { and, eq, inArray, like } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import {
  categories,
  notifications,
  products,
  properties,
  stockMovements,
  storeRequestItems,
  storeRequests,
  users,
} from "@/db/schema";
import { recordAuditLog } from "@/lib/auth/audit";
import { getCurrentUser } from "@/lib/auth/session";
import { buildSrNumber } from "@/lib/format";
import {
  SR_CANCELLABLE_BY_FINANCE,
  SR_STOCK_DEDUCTED_STATUSES,
  SR_TERMINAL_STATUSES,
  type ApproveStoreRequestInput,
  type CancelStoreRequestInput,
  type CreateStoreRequestInput,
  type CreatedStoreRequest,
  type RejectStoreRequestInput,
  type SrStatus,
  type StoreRequestActionResult,
  type StoreRequestFieldErrors,
  type StoreRequestIdInput,
} from "@/lib/store-requests/types";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const requestIdSchema = z
  .string()
  .regex(UUID_PATTERN, "ID Store Request tidak valid.");

const createStoreRequestSchema = z.object({
  note: z
    .string({ error: "Catatan wajib diisi." })
    .trim()
    .min(1, "Catatan atau alasan permintaan wajib diisi.")
    .max(500, "Catatan maksimal 500 karakter."),
  items: z
    .array(
      z.object({
        productId: z.string().regex(UUID_PATTERN, "ID produk tidak valid."),
        qty: z
          .number({ error: "Jumlah wajib diisi." })
          .int("Jumlah harus bilangan bulat.")
          .min(1, "Jumlah minimal 1.")
          .max(1_000_000, "Jumlah terlalu besar."),
      }),
    )
    .min(1, "Keranjang kosong. Tambahkan produk ke keranjang terlebih dahulu."),
});

const approveStoreRequestSchema = z.object({
  requestId: requestIdSchema,
});

const rejectStoreRequestSchema = z.object({
  requestId: requestIdSchema,
  reason: z
    .string({ error: "Alasan penolakan wajib diisi." })
    .trim()
    .min(1, "Alasan penolakan wajib diisi.")
    .max(300, "Alasan penolakan maksimal 300 karakter."),
});

const cancelStoreRequestSchema = z.object({
  requestId: requestIdSchema,
  reason: z
    .string()
    .trim()
    .max(300, "Alasan pembatalan maksimal 300 karakter.")
    .optional(),
});

type DbTx = Parameters<Parameters<typeof db.transaction>[0]>[0];

class ActionRollbackError extends Error {
  constructor(
    message: string,
    readonly fieldErrors?: StoreRequestFieldErrors,
  ) {
    super(message);
    this.name = "ActionRollbackError";
  }
}

function fieldErrorsFromZod(error: z.ZodError): StoreRequestFieldErrors {
  const fieldErrors: StoreRequestFieldErrors = {};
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

function sanitizeDepartmentCode(code: string | null | undefined): string {
  const cleaned = (code ?? "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  return cleaned || "ST";
}

/** Mendapatkan nomor SR berikutnya yang tersedia secara global untuk departemen & tanggal tertentu. */
async function getNextSrNumber(
  tx: DbTx,
  departmentCode: string,
  date: Date,
): Promise<string> {
  const datePrefix = buildSrNumber(date, departmentCode, 1).slice(0, -3);
  const pattern = new RegExp(`^${escapeRegExp(datePrefix)}(\\d{3,})$`);

  const existing = await tx
    .select({ requestNumber: storeRequests.requestNumber })
    .from(storeRequests)
    .where(like(storeRequests.requestNumber, `${datePrefix}%`));

  let maxSequence = 0;
  for (const row of existing) {
    const match = pattern.exec(row.requestNumber);
    if (!match) continue;
    const sequence = Number.parseInt(match[1], 10);
    if (Number.isFinite(sequence) && sequence > maxSequence) {
      maxSequence = sequence;
    }
  }

  return buildSrNumber(date, departmentCode, maxSequence + 1);
}

function revalidateStoreRequestPaths(includeInventory = false) {
  revalidatePath("/staff");
  revalidatePath("/staff/requests");
  revalidatePath("/finance");
  revalidatePath("/finance/store-requests");
  revalidatePath("/admin");
  revalidatePath("/admin/store-requests");
  if (includeInventory) {
    revalidatePath("/admin/inventory");
    revalidatePath("/admin/products");
  }
}

async function notifyRoleUsers(
  tx: DbTx,
  role: "finance" | "admin",
  payload: {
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
      kind: "sr" as const,
      title: payload.title,
      description: payload.description,
      link: payload.link,
      isRead: false,
      createdAt: payload.createdAt,
    })),
  );
}

// ---------------------------------------------------------------------------
// Create Store Request (Staff)
// Stok TIDAK dikurangi saat pengajuan; pengurangan stok hanya dilakukan saat
// Finance menyetujui SR (lihat SR_STOCK_DEDUCTED_STATUSES).
// ---------------------------------------------------------------------------

export async function createStoreRequestAction(
  input: CreateStoreRequestInput,
): Promise<StoreRequestActionResult<CreatedStoreRequest>> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Sesi berakhir. Silakan masuk kembali." };
  if (user.role !== "staff") {
    return {
      ok: false,
      error: "Hanya Staff Departemen yang dapat membuat Store Request.",
    };
  }
  if (!user.propertyId) {
    return {
      ok: false,
      error: "Akun Anda belum terhubung dengan property mana pun.",
    };
  }

  const parsed = createStoreRequestSchema.safeParse(input);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return {
      ok: false,
      error: firstIssue?.message ?? "Data Store Request tidak valid.",
      fieldErrors: fieldErrorsFromZod(parsed.error),
    };
  }

  const { note: trimmedNote } = parsed.data;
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
  const departmentCode = sanitizeDepartmentCode(user.departmentCode);

  try {
    const created = await db.transaction(async (tx) => {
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
          categoryName: categories.name,
        })
        .from(products)
        .innerJoin(categories, eq(products.categoryId, categories.id))
        .where(
          and(
            inArray(products.id, productIds),
            eq(products.propertyId, user.propertyId!),
          ),
        );

      const productById = new Map(productRows.map((row) => [row.id, row]));

      let total = 0;
      let unitCount = 0;
      const lineValues: Array<{
        productId: string;
        name: string;
        sku: string;
        unit: string;
        categoryName: string;
        emoji: string;
        qty: number;
        price: number;
        lineTotal: number;
        createdAt: Date;
      }> = [];

      for (const item of normalizedItems) {
        const product = productById.get(item.productId);
        if (!product) {
          throw new ActionRollbackError(
            "Salah satu produk tidak ditemukan di property Anda.",
          );
        }
        if (!product.isActive) {
          throw new ActionRollbackError(
            `Produk "${product.name}" sedang nonaktif.`,
          );
        }
        if (product.stock < item.qty) {
          throw new ActionRollbackError(
            `Stok ${product.name} tidak mencukupi. Tersedia: ${product.stock}, diminta: ${item.qty}.`,
            { qty: `Maksimal ${product.stock} sesuai stok tersedia.` },
          );
        }

        const lineTotal = product.price * item.qty;
        total += lineTotal;
        unitCount += item.qty;
        lineValues.push({
          productId: product.id,
          name: product.name,
          sku: product.sku,
          unit: product.unit,
          categoryName: product.categoryName,
          emoji: product.emoji,
          qty: item.qty,
          price: product.price,
          lineTotal,
          createdAt: now,
        });
      }

      const requestNumber = await getNextSrNumber(tx, departmentCode, now);

      const [insertedRequest] = await tx
        .insert(storeRequests)
        .values({
          requestNumber,
          propertyId: user.propertyId!,
          requesterId: user.id,
          department: user.department ?? "",
          status: "Waiting Approval",
          note: trimmedNote,
          total,
          createdAt: now,
          updatedAt: now,
        })
        .returning({
          id: storeRequests.id,
          requestNumber: storeRequests.requestNumber,
          status: storeRequests.status,
          total: storeRequests.total,
          createdAt: storeRequests.createdAt,
        });

      await tx.insert(storeRequestItems).values(
        lineValues.map((line) => ({
          ...line,
          requestId: insertedRequest.id,
        })),
      );

      await notifyRoleUsers(tx, "finance", {
        title: `Store Request Baru: ${requestNumber}`,
        description: `${user.name} (${user.department ?? "Tanpa Departemen"}) dari ${user.propertyName ?? "Property"}: ${trimmedNote}`,
        link: "/finance/store-requests",
        createdAt: now,
      });

      return {
        id: insertedRequest.id,
        requestNumber: insertedRequest.requestNumber,
        status: insertedRequest.status,
        total: insertedRequest.total,
        itemCount: lineValues.length,
        unitCount,
        createdAt: insertedRequest.createdAt.toISOString(),
      } satisfies CreatedStoreRequest;
    });

    await recordAuditLog({
      userId: user.id,
      userName: user.name,
      userRole: user.role,
      action: "sr.create",
      entityType: "store_request",
      entityId: created.id,
      propertyId: user.propertyId,
      description: `Mengajukan ${created.requestNumber} (${created.itemCount} produk, ${created.unitCount} unit).`,
      metadata: {
        requestNumber: created.requestNumber,
        total: created.total,
        itemCount: created.itemCount,
        unitCount: created.unitCount,
      },
    });

    revalidateStoreRequestPaths();

    return {
      ok: true,
      message: `Store Request ${created.requestNumber} berhasil diajukan. Menunggu persetujuan Finance.`,
      data: created,
    };
  } catch (error) {
    if (error instanceof ActionRollbackError) {
      return { ok: false, error: error.message, fieldErrors: error.fieldErrors };
    }
    console.error("[store-requests] create error:", error);
    return {
      ok: false,
      error: "Gagal membuat Store Request. Coba lagi beberapa saat.",
    };
  }
}

// ---------------------------------------------------------------------------
// Approve Store Request (Finance)
// Mengurangi stok produk dan mencatat 1 mutasi "SR Approval" per item.
// ---------------------------------------------------------------------------

export async function approveStoreRequestAction(
  input: ApproveStoreRequestInput,
): Promise<StoreRequestActionResult<{ requestId: string; newStatus: SrStatus }>> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Sesi berakhir. Silakan masuk kembali." };
  if (user.role !== "finance") {
    return {
      ok: false,
      error: "Hanya Finance yang dapat menyetujui Store Request.",
    };
  }

  const parsed = approveStoreRequestSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "ID permintaan tidak valid." };
  }

  const { requestId } = parsed.data;
  const now = new Date();

  try {
    const outcome = await db.transaction(async (tx) => {
      const [sr] = await tx
        .select({
          id: storeRequests.id,
          requestNumber: storeRequests.requestNumber,
          status: storeRequests.status,
          propertyId: storeRequests.propertyId,
          requesterId: storeRequests.requesterId,
          department: storeRequests.department,
          total: storeRequests.total,
        })
        .from(storeRequests)
        .where(eq(storeRequests.id, requestId))
        .for("update");

      if (!sr) {
        throw new ActionRollbackError("Store Request tidak ditemukan.");
      }

      if (sr.status !== "Waiting Approval") {
        throw new ActionRollbackError(
          `SR ${sr.requestNumber} tidak dapat disetujui karena status saat ini "${sr.status}".`,
        );
      }

      const items = await tx
        .select({
          id: storeRequestItems.id,
          productId: storeRequestItems.productId,
          name: storeRequestItems.name,
          qty: storeRequestItems.qty,
        })
        .from(storeRequestItems)
        .where(eq(storeRequestItems.requestId, requestId));

      if (items.length === 0) {
        throw new ActionRollbackError(
          `SR ${sr.requestNumber} tidak memiliki daftar produk.`,
        );
      }

      for (const item of items) {
        if (!item.productId) {
          throw new ActionRollbackError(
            `Produk "${item.name}" sudah tidak tersedia di katalog.`,
          );
        }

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
            `Produk "${item.name}" tidak ditemukan.`,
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
            `Stok ${product.name} tidak mencukupi untuk approval. Tersedia: ${stockBefore}, dibutuhkan: ${item.qty}.`,
          );
        }

        await tx
          .update(products)
          .set({ stock: stockAfter })
          .where(eq(products.id, product.id));

        await tx.insert(stockMovements).values({
          propertyId: product.propertyId,
          productId: product.id,
          type: "SR Approval",
          quantity: -item.qty,
          stockBefore,
          stockAfter,
          referenceType: "store_request",
          referenceId: sr.id,
          referenceNumber: sr.requestNumber,
          note: `Approval SR ${sr.requestNumber}: ${product.name} (-${item.qty})`,
          performedById: user.id,
        });
      }

      const newStatus: SrStatus = "Approved";
      await tx
        .update(storeRequests)
        .set({
          status: newStatus,
          approvedById: user.id,
          approvedAt: now,
          updatedAt: now,
        })
        .where(eq(storeRequests.id, requestId));

      const [propertyRow] = await tx
        .select({ name: properties.name, code: properties.code })
        .from(properties)
        .where(eq(properties.id, sr.propertyId));

      const [requesterUser] = await tx
        .select({ name: users.name })
        .from(users)
        .where(eq(users.id, sr.requesterId));

      await tx.insert(notifications).values({
        userId: sr.requesterId,
        kind: "sr",
        title: `Store Request ${sr.requestNumber} disetujui`,
        description: `Store Request ${sr.requestNumber} untuk departemen ${sr.department || "-"} telah disetujui Finance. Menunggu disiapkan gudang.`,
        link: "/staff/requests",
        isRead: false,
        createdAt: now,
      });

      await notifyRoleUsers(tx, "admin", {
        title: `Store Request ${sr.requestNumber} siap diproses`,
        description: `SR ${sr.requestNumber} untuk ${propertyRow?.code ?? "Property"} · ${requesterUser?.name ?? "Staff"} telah disetujui Finance. Admin/Storekeeper perlu menyiapkan barang.`,
        link: "/admin/store-requests",
        createdAt: now,
      });

      return {
        requestId: sr.id,
        requestNumber: sr.requestNumber,
        propertyId: sr.propertyId,
        newStatus,
      };
    });

    await recordAuditLog({
      userId: user.id,
      userName: user.name,
      userRole: user.role,
      action: "sr.approve",
      entityType: "store_request",
      entityId: outcome.requestId,
      propertyId: outcome.propertyId,
      description: `Menyetujui ${outcome.requestNumber} dan mengurangi stok produk terkait.`,
      metadata: { requestNumber: outcome.requestNumber },
    });

    revalidateStoreRequestPaths(true);

    return {
      ok: true,
      message: `Store Request ${outcome.requestNumber} berhasil disetujui.`,
      data: {
        requestId: outcome.requestId,
        newStatus: outcome.newStatus,
      },
    };
  } catch (error) {
    if (error instanceof ActionRollbackError) {
      return { ok: false, error: error.message, fieldErrors: error.fieldErrors };
    }
    console.error("[store-requests] approve error:", error);
    return {
      ok: false,
      error: "Gagal menyetujui Store Request. Coba lagi beberapa saat.",
    };
  }
}

// ---------------------------------------------------------------------------
// Reject Store Request (Finance)
// Hanya berlaku untuk status "Waiting Approval" (stok belum dikurangi).
// ---------------------------------------------------------------------------

export async function rejectStoreRequestAction(
  input: RejectStoreRequestInput,
): Promise<
  StoreRequestActionResult<{ requestId: string; rejectionReason: string }>
> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Sesi berakhir. Silakan masuk kembali." };
  if (user.role !== "finance") {
    return {
      ok: false,
      error: "Hanya Finance yang dapat menolak Store Request.",
    };
  }

  const parsed = rejectStoreRequestSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Data penolakan tidak valid.",
      fieldErrors: fieldErrorsFromZod(parsed.error),
    };
  }

  const { requestId, reason: rejectionReason } = parsed.data;
  const now = new Date();

  try {
    const outcome = await db.transaction(async (tx) => {
      const [sr] = await tx
        .select({
          id: storeRequests.id,
          requestNumber: storeRequests.requestNumber,
          status: storeRequests.status,
          propertyId: storeRequests.propertyId,
          requesterId: storeRequests.requesterId,
          department: storeRequests.department,
        })
        .from(storeRequests)
        .where(eq(storeRequests.id, requestId))
        .for("update");

      if (!sr) {
        throw new ActionRollbackError("Store Request tidak ditemukan.");
      }

      if (sr.status !== "Waiting Approval") {
        throw new ActionRollbackError(
          `SR ${sr.requestNumber} tidak dapat ditolak karena status saat ini "${sr.status}".`,
        );
      }

      await tx
        .update(storeRequests)
        .set({
          status: "Rejected",
          rejectionReason,
          updatedAt: now,
        })
        .where(eq(storeRequests.id, requestId));

      await tx.insert(notifications).values({
        userId: sr.requesterId,
        kind: "sr",
        title: `Store Request ${sr.requestNumber} ditolak`,
        description: `Store Request ${sr.requestNumber} untuk departemen ${sr.department || "-"} ditolak Finance. Alasan: ${rejectionReason}.`,
        link: "/staff/requests",
        isRead: false,
        createdAt: now,
      });

      return {
        requestId: sr.id,
        requestNumber: sr.requestNumber,
        propertyId: sr.propertyId,
        rejectionReason,
      };
    });

    await recordAuditLog({
      userId: user.id,
      userName: user.name,
      userRole: user.role,
      action: "sr.reject",
      entityType: "store_request",
      entityId: outcome.requestId,
      propertyId: outcome.propertyId,
      description: `Menolak ${outcome.requestNumber}. Alasan: ${outcome.rejectionReason}.`,
      metadata: {
        requestNumber: outcome.requestNumber,
        rejectionReason: outcome.rejectionReason,
      },
    });

    revalidateStoreRequestPaths();

    return {
      ok: true,
      message: `Store Request ${outcome.requestNumber} berhasil ditolak.`,
      data: {
        requestId: outcome.requestId,
        rejectionReason: outcome.rejectionReason,
      },
    };
  } catch (error) {
    if (error instanceof ActionRollbackError) {
      return { ok: false, error: error.message, fieldErrors: error.fieldErrors };
    }
    console.error("[store-requests] reject error:", error);
    return {
      ok: false,
      error: "Gagal menolak Store Request. Coba lagi beberapa saat.",
    };
  }
}

// ---------------------------------------------------------------------------
// Cancel Store Request (Finance / Admin)
// Stok hanya dipulihkan jika status sebelumnya sudah mengurangi stok
// (Approved / Processing).
// ---------------------------------------------------------------------------

export async function cancelStoreRequestAction(
  input: CancelStoreRequestInput,
): Promise<StoreRequestActionResult<{ requestId: string; newStatus: SrStatus }>> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Sesi berakhir. Silakan masuk kembali." };
  if (user.role !== "finance" && user.role !== "admin") {
    return {
      ok: false,
      error: "Hanya Finance atau Admin yang dapat membatalkan Store Request.",
    };
  }

  const parsed = cancelStoreRequestSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Data pembatalan tidak valid.",
      fieldErrors: fieldErrorsFromZod(parsed.error),
    };
  }

  const { requestId } = parsed.data;
  const reason = parsed.data.reason ?? "";
  const now = new Date();
  const actorRole = user.role;

  try {
    const outcome = await db.transaction(async (tx) => {
      const [sr] = await tx
        .select({
          id: storeRequests.id,
          requestNumber: storeRequests.requestNumber,
          status: storeRequests.status,
          propertyId: storeRequests.propertyId,
          requesterId: storeRequests.requesterId,
          department: storeRequests.department,
        })
        .from(storeRequests)
        .where(eq(storeRequests.id, requestId))
        .for("update");

      if (!sr) {
        throw new ActionRollbackError("Store Request tidak ditemukan.");
      }

      if (SR_TERMINAL_STATUSES.includes(sr.status)) {
        throw new ActionRollbackError(
          `SR ${sr.requestNumber} tidak dapat dibatalkan karena status "${sr.status}" sudah selesai/terminal.`,
        );
      }

      const cancellable: SrStatus[] =
        actorRole === "finance"
          ? SR_CANCELLABLE_BY_FINANCE
          : ["Waiting Approval", "Approved", "Processing"];

      if (!cancellable.includes(sr.status)) {
        throw new ActionRollbackError(
          `SR ${sr.requestNumber} dengan status "${sr.status}" tidak dapat dibatalkan oleh ${actorRole}.`,
        );
      }

      const shouldRestock = SR_STOCK_DEDUCTED_STATUSES.includes(sr.status);

      if (shouldRestock) {
        const items = await tx
          .select({
            productId: storeRequestItems.productId,
            qty: storeRequestItems.qty,
          })
          .from(storeRequestItems)
          .where(eq(storeRequestItems.requestId, requestId));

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

          const stockBefore = product.stock;
          const stockAfter = stockBefore + item.qty;

          await tx
            .update(products)
            .set({ stock: stockAfter })
            .where(eq(products.id, product.id));

          await tx.insert(stockMovements).values({
            propertyId: product.propertyId,
            productId: product.id,
            type: "SR Cancel",
            quantity: item.qty,
            stockBefore,
            stockAfter,
            referenceType: "store_request",
            referenceId: sr.id,
            referenceNumber: sr.requestNumber,
            note: `Pembatalan SR ${sr.requestNumber} oleh ${actorRole}${reason ? `: ${reason}` : ""}. Stok dikembalikan.`,
            performedById: user.id,
          });
        }
      }

      const newStatus: SrStatus = "Cancelled";
      await tx
        .update(storeRequests)
        .set({
          status: newStatus,
          cancellationReason: reason || null,
          cancelledById: user.id,
          cancelledAt: now,
          updatedAt: now,
        })
        .where(eq(storeRequests.id, requestId));

      const [propertyRow] = await tx
        .select({ code: properties.code })
        .from(properties)
        .where(eq(properties.id, sr.propertyId));

      const reasonSuffix = reason ? ` Alasan: ${reason}.` : "";

      await tx.insert(notifications).values({
        userId: sr.requesterId,
        kind: "sr",
        title: `Store Request ${sr.requestNumber} dibatalkan`,
        description: `Store Request ${sr.requestNumber} untuk departemen ${sr.department || "-"} dibatalkan oleh ${actorRole.toUpperCase()}.${reasonSuffix}`,
        link: "/staff/requests",
        isRead: false,
        createdAt: now,
      });

      const counterpartRole = actorRole === "finance" ? "admin" : "finance";
      await notifyRoleUsers(tx, counterpartRole, {
        title: `Store Request ${sr.requestNumber} dibatalkan`,
        description: `SR ${sr.requestNumber} (${propertyRow?.code ?? "Property"} · ${sr.department || "-"}) dibatalkan oleh ${actorRole.toUpperCase()}.${reasonSuffix}`,
        link:
          counterpartRole === "admin"
            ? "/admin/store-requests"
            : "/finance/store-requests",
        createdAt: now,
      });

      return {
        requestId: sr.id,
        requestNumber: sr.requestNumber,
        propertyId: sr.propertyId,
        newStatus,
        restocked: shouldRestock,
      };
    });

    await recordAuditLog({
      userId: user.id,
      userName: user.name,
      userRole: user.role,
      action: "sr.cancel",
      entityType: "store_request",
      entityId: outcome.requestId,
      propertyId: outcome.propertyId,
      description: `Membatalkan ${outcome.requestNumber}${outcome.restocked ? " dan mengembalikan stok produk" : ""}.${reason ? ` Alasan: ${reason}.` : ""}`,
      metadata: {
        requestNumber: outcome.requestNumber,
        reason: reason || null,
        restocked: outcome.restocked,
      },
    });

    revalidateStoreRequestPaths(outcome.restocked);

    return {
      ok: true,
      message: `Store Request ${outcome.requestNumber} berhasil dibatalkan.`,
      data: {
        requestId: outcome.requestId,
        newStatus: outcome.newStatus,
      },
    };
  } catch (error) {
    if (error instanceof ActionRollbackError) {
      return { ok: false, error: error.message, fieldErrors: error.fieldErrors };
    }
    console.error("[store-requests] cancel error:", error);
    return {
      ok: false,
      error: "Gagal membatalkan Store Request. Coba lagi beberapa saat.",
    };
  }
}

// ---------------------------------------------------------------------------
// Process & Complete Store Request (Admin / Storekeeper)
// ---------------------------------------------------------------------------

export async function processStoreRequestAction(
  input: StoreRequestIdInput,
): Promise<StoreRequestActionResult<{ requestId: string; newStatus: SrStatus }>> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Sesi berakhir. Silakan masuk kembali." };
  if (user.role !== "admin") {
    return {
      ok: false,
      error: "Hanya Admin/Storekeeper yang dapat memproses Store Request.",
    };
  }

  const parsed = approveStoreRequestSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "ID permintaan tidak valid.",
    };
  }

  const { requestId } = parsed.data;
  const now = new Date();

  try {
    const outcome = await db.transaction(async (tx) => {
      const [sr] = await tx
        .select({
          id: storeRequests.id,
          requestNumber: storeRequests.requestNumber,
          status: storeRequests.status,
          propertyId: storeRequests.propertyId,
          requesterId: storeRequests.requesterId,
          department: storeRequests.department,
        })
        .from(storeRequests)
        .where(eq(storeRequests.id, requestId))
        .for("update");

      if (!sr) {
        throw new ActionRollbackError("Store Request tidak ditemukan.");
      }
      if (sr.status !== "Approved") {
        throw new ActionRollbackError(
          `SR ${sr.requestNumber} hanya bisa diproses dari status "Approved" (status saat ini: "${sr.status}").`,
        );
      }

      const newStatus: SrStatus = "Processing";
      await tx
        .update(storeRequests)
        .set({
          status: newStatus,
          preparedById: user.id,
          preparedAt: now,
          updatedAt: now,
        })
        .where(eq(storeRequests.id, requestId));

      await tx.insert(notifications).values({
        userId: sr.requesterId,
        kind: "pickup",
        title: `Store Request ${sr.requestNumber} sedang disiapkan`,
        description: `Admin/Storekeeper sedang menyiapkan barang untuk SR ${sr.requestNumber} (${sr.department || "-"}).`,
        link: "/staff/requests",
        isRead: false,
        createdAt: now,
      });

      return {
        requestId: sr.id,
        requestNumber: sr.requestNumber,
        propertyId: sr.propertyId,
        newStatus,
      };
    });

    await recordAuditLog({
      userId: user.id,
      userName: user.name,
      userRole: user.role,
      action: "sr.process",
      entityType: "store_request",
      entityId: outcome.requestId,
      propertyId: outcome.propertyId,
      description: `Memulai penyiapan barang untuk ${outcome.requestNumber}.`,
      metadata: { requestNumber: outcome.requestNumber },
    });

    revalidateStoreRequestPaths();

    return {
      ok: true,
      message: `Store Request ${outcome.requestNumber} sedang diproses.`,
      data: {
        requestId: outcome.requestId,
        newStatus: outcome.newStatus,
      },
    };
  } catch (error) {
    if (error instanceof ActionRollbackError) {
      return { ok: false, error: error.message, fieldErrors: error.fieldErrors };
    }
    console.error("[store-requests] process error:", error);
    return {
      ok: false,
      error: "Gagal memproses Store Request. Coba lagi beberapa saat.",
    };
  }
}

export async function completeStoreRequestAction(
  input: StoreRequestIdInput,
): Promise<StoreRequestActionResult<{ requestId: string; newStatus: SrStatus }>> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Sesi berakhir. Silakan masuk kembali." };
  if (user.role !== "admin") {
    return {
      ok: false,
      error: "Hanya Admin/Storekeeper yang dapat menyelesaikan Store Request.",
    };
  }

  const parsed = approveStoreRequestSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "ID permintaan tidak valid.",
    };
  }

  const { requestId } = parsed.data;
  const now = new Date();

  try {
    const outcome = await db.transaction(async (tx) => {
      const [sr] = await tx
        .select({
          id: storeRequests.id,
          requestNumber: storeRequests.requestNumber,
          status: storeRequests.status,
          propertyId: storeRequests.propertyId,
          requesterId: storeRequests.requesterId,
          department: storeRequests.department,
          preparedById: storeRequests.preparedById,
          preparedAt: storeRequests.preparedAt,
        })
        .from(storeRequests)
        .where(eq(storeRequests.id, requestId))
        .for("update");

      if (!sr) {
        throw new ActionRollbackError("Store Request tidak ditemukan.");
      }
      if (sr.status !== "Processing" && sr.status !== "Approved") {
        throw new ActionRollbackError(
          `SR ${sr.requestNumber} tidak dapat diselesaikan dari status "${sr.status}".`,
        );
      }

      const newStatus: SrStatus = "Completed";
      await tx
        .update(storeRequests)
        .set({
          status: newStatus,
          preparedById: sr.preparedById ?? user.id,
          preparedAt: sr.preparedAt ?? now,
          completedById: user.id,
          completedAt: now,
          updatedAt: now,
        })
        .where(eq(storeRequests.id, requestId));

      await tx.insert(notifications).values({
        userId: sr.requesterId,
        kind: "sr",
        title: `Store Request ${sr.requestNumber} selesai`,
        description: `Barang untuk SR ${sr.requestNumber} (${sr.department || "-"}) telah diserahkan dan selesai.`,
        link: "/staff/requests",
        isRead: false,
        createdAt: now,
      });

      return {
        requestId: sr.id,
        requestNumber: sr.requestNumber,
        propertyId: sr.propertyId,
        newStatus,
      };
    });

    await recordAuditLog({
      userId: user.id,
      userName: user.name,
      userRole: user.role,
      action: "sr.complete",
      entityType: "store_request",
      entityId: outcome.requestId,
      propertyId: outcome.propertyId,
      description: `Menyelesaikan penyerahan barang untuk ${outcome.requestNumber}.`,
      metadata: { requestNumber: outcome.requestNumber },
    });

    revalidateStoreRequestPaths();

    return {
      ok: true,
      message: `Store Request ${outcome.requestNumber} telah diselesaikan.`,
      data: {
        requestId: outcome.requestId,
        newStatus: outcome.newStatus,
      },
    };
  } catch (error) {
    if (error instanceof ActionRollbackError) {
      return { ok: false, error: error.message, fieldErrors: error.fieldErrors };
    }
    console.error("[store-requests] complete error:", error);
    return {
      ok: false,
      error: "Gagal menyelesaikan Store Request. Coba lagi beberapa saat.",
    };
  }
}

// ---------------------------------------------------------------------------
// Delete Store Request (Admin / Finance)
// Jika status masih Approved / Processing, stok otomatis dikembalikan.
// ---------------------------------------------------------------------------

export async function deleteStoreRequestAction(
  input: StoreRequestIdInput,
): Promise<StoreRequestActionResult<{ requestId: string }>> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Sesi berakhir. Silakan masuk kembali." };
  if (user.role !== "admin" && user.role !== "finance") {
    return {
      ok: false,
      error: "Hanya Admin atau Finance yang dapat menghapus Store Request.",
    };
  }

  const parsed = approveStoreRequestSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "ID permintaan tidak valid.",
    };
  }

  const { requestId } = parsed.data;

  try {
    const outcome = await db.transaction(async (tx) => {
      const [sr] = await tx
        .select({
          id: storeRequests.id,
          requestNumber: storeRequests.requestNumber,
          status: storeRequests.status,
          propertyId: storeRequests.propertyId,
          total: storeRequests.total,
        })
        .from(storeRequests)
        .where(eq(storeRequests.id, requestId))
        .for("update");

      if (!sr) {
        throw new ActionRollbackError("Store Request tidak ditemukan.");
      }

      const shouldRestock = SR_STOCK_DEDUCTED_STATUSES.includes(sr.status);
      if (shouldRestock) {
        const items = await tx
          .select({
            productId: storeRequestItems.productId,
            qty: storeRequestItems.qty,
          })
          .from(storeRequestItems)
          .where(eq(storeRequestItems.requestId, sr.id));

        for (const item of items) {
          if (!item.productId) continue;

          const [product] = await tx
            .select({
              id: products.id,
              propertyId: products.propertyId,
              stock: products.stock,
            })
            .from(products)
            .where(eq(products.id, item.productId))
            .for("update");

          if (!product) continue;

          const stockBefore = product.stock;
          const stockAfter = stockBefore + item.qty;

          await tx
            .update(products)
            .set({ stock: stockAfter })
            .where(eq(products.id, product.id));

          await tx.insert(stockMovements).values({
            propertyId: product.propertyId,
            productId: product.id,
            type: "SR Cancel",
            quantity: item.qty,
            stockBefore,
            stockAfter,
            referenceType: "store_request_delete",
            referenceId: sr.id,
            referenceNumber: sr.requestNumber,
            note: `Hapus SR ${sr.requestNumber} oleh ${user.role}. Stok dikembalikan.`,
            performedById: user.id,
          });
        }
      }

      await tx.delete(storeRequests).where(eq(storeRequests.id, sr.id));

      return {
        requestId: sr.id,
        requestNumber: sr.requestNumber,
        propertyId: sr.propertyId,
        status: sr.status,
        restocked: shouldRestock,
      };
    });

    await recordAuditLog({
      userId: user.id,
      userName: user.name,
      userRole: user.role,
      action: "sr.delete",
      entityType: "store_request",
      entityId: outcome.requestId,
      propertyId: outcome.propertyId,
      description: `Menghapus Store Request ${outcome.requestNumber} (status: ${outcome.status})${outcome.restocked ? " dan mengembalikan stok" : ""}.`,
      metadata: {
        requestNumber: outcome.requestNumber,
        status: outcome.status,
        restocked: outcome.restocked,
      },
    });

    revalidateStoreRequestPaths(outcome.restocked);

    return {
      ok: true,
      message: `Store Request ${outcome.requestNumber} berhasil dihapus${outcome.restocked ? " dan stok dipulihkan" : ""}.`,
      data: { requestId: outcome.requestId },
    };
  } catch (error) {
    if (error instanceof ActionRollbackError) {
      return { ok: false, error: error.message };
    }
    console.error("[store-requests] delete error:", error);
    return {
      ok: false,
      error: "Gagal menghapus Store Request. Coba lagi beberapa saat.",
    };
  }
}
