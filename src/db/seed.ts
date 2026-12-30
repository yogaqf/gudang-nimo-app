import { loadEnvConfig } from "@next/env";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

import { hashPassword } from "../lib/auth/password";
import {
  CATEGORIES,
  FINANCE_QUEUE,
  MOCK_BORROWINGS,
  MOCK_STAFF_REQUESTS,
  NOTIFICATIONS,
  PRODUCTS,
  PROPERTIES,
  RECENT_MOVEMENTS,
} from "../lib/mock-data";
import type { DemoRequest, Role, SrStatus } from "../lib/types";
import * as schema from "./schema";

loadEnvConfig(process.cwd(), true, { info: () => {}, error: () => {} });

const MONTHS: Record<string, number> = {
  Jan: 0,
  Feb: 1,
  Mar: 2,
  Apr: 3,
  Mei: 4,
  Jun: 5,
  Jul: 6,
  Agu: 7,
  Sep: 8,
  Okt: 9,
  Nov: 10,
  Des: 11,
};

const STOCK_FACTORS: Record<string, number> = {
  ubud: 1,
  sanur: 0.6,
  jimbaran: 0.8,
};

const NOTIFICATION_OFFSET_MINUTES: Record<Role, number[]> = {
  finance: [5, 32, 60],
  admin: [10, 25, 40],
  staff: [60, 180, 1440],
};

const APPROVED_SR_STATUSES: SrStatus[] = ["Approved", "Processing", "Completed", "Rejected"];

function parseMockDate(value: string): Date {
  const [datePart, timePart] = value.split(",").map((part) => part.trim());
  const [day, monthName, year] = datePart.split(/\s+/);
  const [hour, minute] = (timePart ?? "09:00").split(":").map(Number);
  return new Date(
    Number(year),
    MONTHS[monthName] ?? 0,
    Number(day),
    Number.isFinite(hour) ? hour : 9,
    Number.isFinite(minute) ? minute : 0,
    0,
    0,
  );
}

function minutesAgo(now: Date, minutes: number): Date {
  return new Date(now.getTime() - minutes * 60 * 1000);
}

function must<T>(value: T | undefined, message: string): T {
  if (value === undefined) throw new Error(message);
  return value;
}

async function seed() {
  if (process.env.NODE_ENV === "production" && process.env.SEED_FORCE !== "1") {
    throw new Error(
      "Seed ditolak di production. Set SEED_FORCE=1 bila benar-benar ingin melanjutkan.",
    );
  }

  const connectionString = (process.env.DATABASE_URL ?? "").trim();
  if (!connectionString) {
    throw new Error("DATABASE_URL kosong. Isi connection string Neon di .env.local.");
  }

  const pool = new Pool({
    connectionString,
    max: 3,
    connectionTimeoutMillis: 15_000,
  });

  try {
    console.log("Mengosongkan tabel…");
    await pool.query(
      [
        "TRUNCATE TABLE",
        '"audit_logs", "notifications", "borrowing_items", "borrowings",',
        '"store_request_items", "store_requests", "stock_movements",',
        '"products", "categories", "sessions", "users", "properties"',
        "RESTART IDENTITY CASCADE",
      ].join(" "),
    );

    const db = drizzle(pool, { schema });
    const now = new Date();

    // ------------------------------------------------------------------
    // Properties
    // ------------------------------------------------------------------
    const propertyRows = await db
      .insert(schema.properties)
      .values(PROPERTIES.map((property) => ({
        name: property.name,
        code: property.code,
        city: property.city,
      })))
      .returning();

    const propertyByCode = new Map(propertyRows.map((row) => [row.code, row]));
    const propertyByMockId = new Map(
      PROPERTIES.map((property) => [
        property.id,
        must(propertyByCode.get(property.code), `Property ${property.code} gagal dibuat`),
      ]),
    );
    const propertyByName = new Map(propertyRows.map((row) => [row.name, row]));

    // ------------------------------------------------------------------
    // Categories
    // ------------------------------------------------------------------
    const categoryRows = await db
      .insert(schema.categories)
      .values(
        CATEGORIES.map((category, index) => ({
          name: category.name,
          emoji: category.emoji,
          gradient: category.gradient,
          sortOrder: index,
        })),
      )
      .returning();

    const categoryByName = new Map(categoryRows.map((row) => [row.name, row]));
    const categoryByMockId = new Map(
      CATEGORIES.map((category) => [
        category.id,
        must(categoryByName.get(category.name), `Kategori ${category.name} gagal dibuat`),
      ]),
    );

    // ------------------------------------------------------------------
    // Products (katalog tiap property)
    // ------------------------------------------------------------------
    const productValues = PROPERTIES.flatMap((property) => {
      const propertyRow = must(propertyByMockId.get(property.id), "Property tidak ditemukan");
      const factor = STOCK_FACTORS[property.id] ?? 1;
      return PRODUCTS.map((product) => ({
        propertyId: propertyRow.id,
        categoryId: must(
          categoryByMockId.get(product.categoryId),
          `Kategori ${product.categoryId} tidak ditemukan`,
        ).id,
        name: product.name,
        sku: product.sku,
        unit: product.unit,
        price: product.price,
        costPrice: product.costPrice,
        stock: Math.max(0, Math.round(product.stock * factor)),
        minStock: product.minStock,
        emoji: product.emoji,
        description: product.description,
      }));
    });

    const productRows = await db
      .insert(schema.products)
      .values(productValues)
      .returning({
        id: schema.products.id,
        propertyId: schema.products.propertyId,
        sku: schema.products.sku,
        name: schema.products.name,
        unit: schema.products.unit,
        price: schema.products.price,
        stock: schema.products.stock,
        emoji: schema.products.emoji,
      });

    const productByPropertySku = new Map(
      productRows.map((row) => [`${row.propertyId}:${row.sku}`, row]),
    );

    // ------------------------------------------------------------------
    // Users
    // ------------------------------------------------------------------
    const userSeeds: Array<{
      username: string;
      password: string;
      name: string;
      email: string;
      role: Role;
      department?: string;
      departmentCode?: string;
      propertyMockId?: string;
    }> = [
      {
        username: "admin",
        password: "admin123",
        name: "Rina Kartika",
        email: "rina.kartika@nimonimo.id",
        role: "admin",
      },
      {
        username: "finance",
        password: "finance123",
        name: "Budi Santoso",
        email: "budi.santoso@nimonimo.id",
        role: "finance",
      },
      {
        username: "staff",
        password: "staff123",
        name: "Dewi Lestari",
        email: "dewi.lestari@nimonimo.id",
        role: "staff",
        department: "Housekeeping",
        departmentCode: "HK",
        propertyMockId: "ubud",
      },
      {
        username: "made",
        password: "staff123",
        name: "Made Wijaya",
        email: "made.wijaya@nimonimo.id",
        role: "staff",
        department: "Food & Beverage",
        departmentCode: "FB",
        propertyMockId: "sanur",
      },
      {
        username: "agus",
        password: "staff123",
        name: "Agus Pratama",
        email: "agus.pratama@nimonimo.id",
        role: "staff",
        department: "Engineering",
        departmentCode: "ENG",
        propertyMockId: "jimbaran",
      },
      {
        username: "putu",
        password: "staff123",
        name: "Putu Ayu",
        email: "putu.ayu@nimonimo.id",
        role: "staff",
        department: "Housekeeping",
        departmentCode: "HK",
        propertyMockId: "jimbaran",
      },
      {
        username: "kadek",
        password: "staff123",
        name: "Kadek Surya",
        email: "kadek.surya@nimonimo.id",
        role: "staff",
        department: "Food & Beverage",
        departmentCode: "FB",
        propertyMockId: "ubud",
      },
    ];

    const userValues = await Promise.all(
      userSeeds.map(async (user) => ({
        username: user.username,
        passwordHash: await hashPassword(user.password),
        name: user.name,
        email: user.email,
        role: user.role,
        department: user.department ?? null,
        departmentCode: user.departmentCode ?? null,
        propertyId: user.propertyMockId
          ? must(propertyByMockId.get(user.propertyMockId), "Property user tidak ditemukan").id
          : null,
      })),
    );

    const userRows = await db
      .insert(schema.users)
      .values(userValues)
      .returning({
        id: schema.users.id,
        username: schema.users.username,
        name: schema.users.name,
        role: schema.users.role,
      });

    const userByName = new Map(userRows.map((row) => [row.name, row]));
    const userByUsername = new Map(userRows.map((row) => [row.username, row]));
    const adminUser = must(userByUsername.get("admin"), "Akun admin gagal dibuat");
    const financeUser = must(userByUsername.get("finance"), "Akun finance gagal dibuat");
    const primaryStaffUser = must(userByUsername.get("staff"), "Akun staff gagal dibuat");

    // ------------------------------------------------------------------
    // Kolektor audit trail historis (diisi dari SR, peminjaman, mutasi stok)
    // ------------------------------------------------------------------
    type AuditSeed = typeof schema.auditLogs.$inferInsert;
    const auditEntries: AuditSeed[] = [];

    function actorFor(username: string) {
      const row = must(userByUsername.get(username), `User ${username} tidak ditemukan`);
      return { userId: row.id, userName: row.name, userRole: row.role };
    }

    const adminActor = actorFor("admin");
    const financeActor = actorFor("finance");
    const staffActor = actorFor("staff");

    auditEntries.push(
      {
        ...financeActor,
        action: "auth.login",
        entityType: "session",
        entityId: financeUser.id,
        propertyId: null,
        description: `${financeActor.userName} masuk ke aplikasi sebagai finance.`,
        metadata: { ip: "10.0.0.14" },
        createdAt: minutesAgo(now, 95),
      },
      {
        ...financeActor,
        action: "auth.logout",
        entityType: "session",
        entityId: financeUser.id,
        propertyId: null,
        description: `${financeActor.userName} keluar dari aplikasi.`,
        metadata: null,
        createdAt: minutesAgo(now, 88),
      },
      {
        userId: null,
        userName: "admin",
        userRole: null,
        action: "auth.login_failed",
        entityType: "session",
        entityId: null,
        propertyId: null,
        description: 'Percobaan login gagal untuk username "admin".',
        metadata: { ip: "10.0.0.31" },
        createdAt: minutesAgo(now, 60),
      },
      {
        ...adminActor,
        action: "auth.login",
        entityType: "session",
        entityId: adminUser.id,
        propertyId: null,
        description: `${adminActor.userName} masuk ke aplikasi sebagai admin.`,
        metadata: { ip: "10.0.0.12" },
        createdAt: minutesAgo(now, 45),
      },
      {
        ...staffActor,
        action: "auth.login",
        entityType: "session",
        entityId: primaryStaffUser.id,
        propertyId: must(propertyByMockId.get("ubud"), "Property staff tidak ditemukan").id,
        description: `${staffActor.userName} masuk ke aplikasi sebagai staff.`,
        metadata: { ip: "10.0.0.27" },
        createdAt: minutesAgo(now, 120),
      },
    );

    // ------------------------------------------------------------------
    // Store Requests (gabungan riwayat staff + antrean Finance, unik per nomor)
    // ------------------------------------------------------------------
    const requestByNumber = new Map<string, DemoRequest>();
    for (const request of [...MOCK_STAFF_REQUESTS, ...FINANCE_QUEUE]) {
      if (!requestByNumber.has(request.number)) {
        requestByNumber.set(request.number, request);
      }
    }

    const requestContexts = [...requestByNumber.values()]
      .map((request) => {
        const property = must(
          propertyByName.get(request.property),
          `Property SR "${request.property}" tidak ditemukan`,
        );
        const requester = must(
          userByName.get(request.requester),
          `Requester "${request.requester}" tidak ditemukan`,
        );
        return { request, property, requester, createdAt: parseMockDate(request.date) };
      })
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());

    for (const { request, property, requester, createdAt } of requestContexts) {
      const decided = APPROVED_SR_STATUSES.includes(request.status);
      const decidedAt = decided ? new Date(createdAt.getTime() + 2 * 60 * 60 * 1000) : null;

      const [inserted] = await db
        .insert(schema.storeRequests)
        .values({
          requestNumber: request.number,
          propertyId: property.id,
          requesterId: requester.id,
          department: request.department,
          status: request.status,
          note: request.note,
          total: request.total,
          rejectionReason: request.rejectionReason ?? null,
          approvedById: decided ? financeUser.id : null,
          approvedAt: decidedAt,
          createdAt,
          updatedAt: decidedAt ?? createdAt,
        })
        .returning({ id: schema.storeRequests.id });

      await db.insert(schema.storeRequestItems).values(
        request.items.map((item) => {
          const product = must(
            productByPropertySku.get(`${property.id}:${item.sku}`),
            `Produk ${item.sku} untuk property ${property.code} tidak ditemukan`,
          );
          return {
            requestId: inserted.id,
            productId: product.id,
            name: item.name,
            sku: item.sku,
            unit: item.unit,
            categoryName: item.categoryName,
            emoji: item.emoji,
            qty: item.qty,
            price: item.price,
            lineTotal: item.qty * item.price,
            createdAt,
          };
        }),
      );

      // Jejak audit: pengajuan SR
      const itemCount = request.items.length;
      const unitCount = request.items.reduce((sum, item) => sum + item.qty, 0);
      const srMetadata = {
        requestNumber: request.number,
        propertyId: property.id,
        propertyCode: property.code,
        department: request.department,
        itemCount,
        unitCount,
        total: request.total,
      };
      auditEntries.push({
        userId: requester.id,
        userName: requester.name,
        userRole: requester.role,
        action: "sr.create",
        entityType: "store_request",
        entityId: inserted.id,
        propertyId: property.id,
        description: `Mengajukan ${request.number} (${itemCount} produk, ${unitCount} unit).`,
        metadata: { requestNumber: request.number, total: request.total, itemCount, unitCount },
        createdAt,
      });

      if (decided && decidedAt) {
        if (request.status === "Rejected") {
          auditEntries.push({
            ...financeActor,
            action: "sr.reject",
            entityType: "store_request",
            entityId: inserted.id,
            propertyId: property.id,
            description: `Menolak ${request.number}. Alasan: ${request.rejectionReason ?? "-"}`,
            metadata: {
              ...srMetadata,
              reason: request.rejectionReason ?? null,
              newStatus: "Rejected",
            },
            createdAt: decidedAt,
          });
        } else {
          auditEntries.push({
            ...financeActor,
            action: "sr.approve",
            entityType: "store_request",
            entityId: inserted.id,
            propertyId: property.id,
            description: `Menyetujui ${request.number} dan mengurangi stok produk terkait.`,
            metadata: { ...srMetadata, newStatus: "Approved" },
            createdAt: decidedAt,
          });
        }

        if (request.status === "Processing" || request.status === "Completed") {
          auditEntries.push({
            ...adminActor,
            action: "sr.process",
            entityType: "store_request",
            entityId: inserted.id,
            propertyId: property.id,
            description: `Mulai menyiapkan barang untuk ${request.number}.`,
            metadata: { requestNumber: request.number, newStatus: "Processing" },
            createdAt: new Date(decidedAt.getTime() + 60 * 60 * 1000),
          });
        }

        if (request.status === "Completed") {
          auditEntries.push({
            ...adminActor,
            action: "sr.complete",
            entityType: "store_request",
            entityId: inserted.id,
            propertyId: property.id,
            description: `Menyelesaikan ${request.number}; barang telah diserahkan ke pemohon.`,
            metadata: { requestNumber: request.number, newStatus: "Completed" },
            createdAt: new Date(decidedAt.getTime() + 4 * 60 * 60 * 1000),
          });
        }
      }
    }

    // ------------------------------------------------------------------
    // Peminjaman antar-property
    // ------------------------------------------------------------------
    for (const borrowing of MOCK_BORROWINGS) {
      const fromProperty = must(
        propertyByName.get(borrowing.fromProperty),
        `Property asal "${borrowing.fromProperty}" tidak ditemukan`,
      );
      const toProperty = must(
        propertyByName.get(borrowing.toProperty),
        `Property tujuan "${borrowing.toProperty}" tidak ditemukan`,
      );
      const product = must(
        productByPropertySku.get(`${fromProperty.id}:${borrowing.sku}`),
        `Produk pinjaman ${borrowing.sku} tidak ditemukan`,
      );
      const createdAt = parseMockDate(borrowing.date);
      const approved = !["Waiting Approval", "Rejected"].includes(borrowing.status);
      const approvedAt = approved
        ? new Date(createdAt.getTime() + 60 * 60 * 1000)
        : null;
      const dispatched = !["Waiting Approval", "Rejected", "Approved"].includes(
        borrowing.status,
      );
      const dispatchedAt = dispatched
        ? new Date((approvedAt ?? createdAt).getTime() + 60 * 60 * 1000)
        : null;
      const returnedAt = borrowing.returnedQty > 0 ? approvedAt ?? createdAt : null;
      const verifiedQty =
        borrowing.status === "Pending Return Verification"
          ? 0
          : borrowing.returnedQty;
      const verifiedAt = verifiedQty > 0 ? returnedAt : null;

      const [inserted] = await db
        .insert(schema.borrowings)
        .values({
          borrowingNumber: borrowing.number,
          fromPropertyId: fromProperty.id,
          toPropertyId: toProperty.id,
          requestedById: adminUser.id,
          status: borrowing.status,
          note: "Peminjaman barang operasional antar-property.",
          approvedById: approved ? financeUser.id : null,
          approvedAt,
          dispatchedById: dispatched ? adminUser.id : null,
          dispatchedAt,
          createdAt,
          updatedAt: returnedAt ?? dispatchedAt ?? approvedAt ?? createdAt,
        })
        .returning({ id: schema.borrowings.id });

      await db.insert(schema.borrowingItems).values({
        borrowingId: inserted.id,
        productId: product.id,
        productName: borrowing.productName,
        sku: borrowing.sku,
        unit: borrowing.unit,
        emoji: product.emoji,
        qty: borrowing.qty,
        returnedQty: borrowing.returnedQty,
        verifiedQty,
        price: borrowing.price,
        lineTotal: borrowing.price * borrowing.qty,
        returnedAt,
        verifiedAt,
        verifiedById: verifiedAt ? financeUser.id : null,
        createdAt,
      });

      // Jejak audit: peminjaman antar-property
      const borrowingMetadata = {
        borrowingNumber: borrowing.number,
        fromPropertyId: fromProperty.id,
        fromPropertyName: borrowing.fromProperty,
        toPropertyId: toProperty.id,
        toPropertyName: borrowing.toProperty,
        sku: borrowing.sku,
        productName: borrowing.productName,
        qty: borrowing.qty,
        returnedQty: borrowing.returnedQty,
        total: borrowing.total,
      };
      auditEntries.push({
        ...adminActor,
        action: "borrowing.create",
        entityType: "borrowing",
        entityId: inserted.id,
        propertyId: fromProperty.id,
        description: `Mengajukan peminjaman ${borrowing.number}: ${borrowing.qty} ${borrowing.unit} ${borrowing.productName} dari ${borrowing.fromProperty} ke ${borrowing.toProperty}.`,
        metadata: { ...borrowingMetadata, status: borrowing.status },
        createdAt,
      });

      const decisionAt = approvedAt ?? new Date(createdAt.getTime() + 60 * 60 * 1000);
      if (borrowing.status === "Rejected") {
        auditEntries.push({
          ...financeActor,
          action: "borrowing.reject",
          entityType: "borrowing",
          entityId: inserted.id,
          propertyId: fromProperty.id,
          description: `Menolak peminjaman ${borrowing.number}.`,
          metadata: { ...borrowingMetadata, reason: "Stok property pemberi sedang dibutuhkan." },
          createdAt: decisionAt,
        });
      } else if (approved && approvedAt) {
        auditEntries.push({
          ...financeActor,
          action: "borrowing.approve",
          entityType: "borrowing",
          entityId: inserted.id,
          propertyId: fromProperty.id,
          description: `Menyetujui peminjaman ${borrowing.number}.`,
          metadata: borrowingMetadata,
          createdAt: approvedAt,
        });
      }

      if (dispatched && dispatchedAt) {
        auditEntries.push({
          ...adminActor,
          action: "borrowing.dispatch",
          entityType: "borrowing",
          entityId: inserted.id,
          propertyId: fromProperty.id,
          description: `Mengeluarkan ${borrowing.qty} ${borrowing.unit} ${borrowing.productName} untuk peminjaman ${borrowing.number}.`,
          metadata: { ...borrowingMetadata, status: borrowing.status },
          createdAt: dispatchedAt,
        });
      }

      if (borrowing.returnedQty > 0 && returnedAt) {
        auditEntries.push({
          ...adminActor,
          action: "borrowing.return",
          entityType: "borrowing",
          entityId: inserted.id,
          propertyId: fromProperty.id,
          description: `Mencatat pengembalian ${borrowing.returnedQty} dari ${borrowing.qty} ${borrowing.unit} ${borrowing.productName} untuk ${borrowing.number}.`,
          metadata: borrowingMetadata,
          createdAt: returnedAt,
        });
      }

      if (verifiedQty > 0 && verifiedAt) {
        auditEntries.push({
          ...financeActor,
          action: "borrowing.verify_return",
          entityType: "borrowing",
          entityId: inserted.id,
          propertyId: fromProperty.id,
          description: `Memverifikasi pengembalian ${borrowing.number} sebanyak ${verifiedQty} ${borrowing.unit}.`,
          metadata: borrowingMetadata,
          createdAt: new Date(verifiedAt.getTime() + 30 * 60 * 1000),
        });
      }
    }

    // ------------------------------------------------------------------
    // Mutasi stok terbaru
    // ------------------------------------------------------------------
    const movementValues = RECENT_MOVEMENTS.flatMap((movement) => {
      const property = propertyByName.get(movement.property);
      if (!property) return [];
      const product = productByPropertySku.get(`${property.id}:${movement.sku}`);
      if (!product) return [];

      let stockAfter = product.stock;
      let stockBefore = stockAfter - movement.qty;
      if (stockBefore < 0) {
        stockBefore = Math.abs(movement.qty);
        stockAfter = stockBefore + movement.qty;
      }

      const referenceNumber =
        movement.note.match(/(?:SR|BRW)-[A-Z]+-\d+-\d+/)?.[0] ?? null;
      const referenceType =
        movement.type === "SR Approval"
          ? "store_request"
          : movement.type === "Transfer"
            ? "borrowing"
            : null;

      const auditAction =
        movement.type === "Stock In"
          ? "stock.in"
          : movement.type === "Stock Out"
            ? "stock.out"
            : movement.type === "Adjustment"
              ? "stock.adjustment"
              : null;
      if (auditAction) {
        const performer = userByName.get(movement.user) ?? adminUser;
        const movementAt = parseMockDate(movement.date);
        const qtyAbs = Math.abs(movement.qty);
        const description =
          auditAction === "stock.in"
            ? `Mencatat Stock In ${qtyAbs} ${product.unit} untuk ${product.name} (${product.sku}); stok ${stockBefore} → ${stockAfter}.`
            : auditAction === "stock.out"
              ? `Mencatat Stock Out ${qtyAbs} ${product.unit} untuk ${product.name} (${product.sku}); stok ${stockBefore} → ${stockAfter}.`
              : `Menyesuaikan stok ${product.name} (${product.sku}) sebesar ${movement.qty > 0 ? "+" : ""}${movement.qty} ${product.unit}; stok ${stockBefore} → ${stockAfter}.`;
        auditEntries.push({
          userId: performer.id,
          userName: performer.name,
          userRole: performer.role,
          action: auditAction,
          entityType: "product",
          entityId: product.id,
          propertyId: property.id,
          description,
          metadata: {
            movementType: movement.type,
            productId: product.id,
            propertyId: property.id,
            sku: product.sku,
            quantity: movement.qty,
            stockBefore,
            stockAfter,
            referenceNumber,
            note: movement.note,
          },
          createdAt: movementAt,
        });
      }

      return [
        {
          propertyId: property.id,
          productId: product.id,
          type: movement.type,
          quantity: movement.qty,
          stockBefore,
          stockAfter,
          referenceType,
          referenceId: null,
          referenceNumber,
          note: movement.note,
          performedById: (userByName.get(movement.user) ?? adminUser).id,
          createdAt: parseMockDate(movement.date),
        },
      ];
    });

    if (movementValues.length > 0) {
      await db.insert(schema.stockMovements).values(movementValues);
    }

    // ------------------------------------------------------------------
    // Notifikasi per pengguna
    // ------------------------------------------------------------------
    const notificationTargets: Array<{ role: Role; userId: string }> = [
      { role: "admin", userId: adminUser.id },
      { role: "finance", userId: financeUser.id },
      { role: "staff", userId: primaryStaffUser.id },
    ];

    const notificationValues = notificationTargets.flatMap(({ role, userId }) => {
      const offsets = NOTIFICATION_OFFSET_MINUTES[role];
      return NOTIFICATIONS[role].map((notification, index) => ({
        userId,
        kind: notification.kind,
        title: notification.title,
        description: notification.description,
        link: null,
        isRead: false,
        createdAt: minutesAgo(now, offsets[index] ?? 60 * (index + 1)),
      }));
    });

    await db.insert(schema.notifications).values(notificationValues);

    // ------------------------------------------------------------------
    // Audit log historis: perubahan produk & property
    // ------------------------------------------------------------------
    const primaryProperty = must(
      propertyByMockId.get("ubud"),
      "Property utama tidak ditemukan",
    );
    const sampleProduct = productByPropertySku.get(`${primaryProperty.id}:CLN-001`);
    if (sampleProduct) {
      auditEntries.push({
        ...adminActor,
        action: "product.update",
        entityType: "product",
        entityId: sampleProduct.id,
        propertyId: primaryProperty.id,
        description: `Memperbarui data produk ${sampleProduct.name} (${sampleProduct.sku}) pada ${primaryProperty.name}.`,
        metadata: {
          productId: sampleProduct.id,
          propertyId: primaryProperty.id,
          sku: sampleProduct.sku,
          changes: {
            price: { from: sampleProduct.price - 3000, to: sampleProduct.price },
          },
        },
        createdAt: parseMockDate("21 Des 2026, 10:15"),
      });
    }
    auditEntries.push({
      ...adminActor,
      action: "property.update",
      entityType: "property",
      entityId: primaryProperty.id,
      propertyId: primaryProperty.id,
      description: `Memperbarui data property ${primaryProperty.name} (${primaryProperty.code}).`,
      metadata: {
        propertyId: primaryProperty.id,
        code: primaryProperty.code,
        changes: {
          operationalNote: {
            from: "-",
            to: "Shift operasional 07.00–22.00 WITA.",
          },
        },
      },
      createdAt: parseMockDate("20 Des 2026, 09:10"),
    });

    // ------------------------------------------------------------------
    // Audit log awal & seluruh jejak historis
    // ------------------------------------------------------------------
    auditEntries.push({
      userId: null,
      userName: "Sistem",
      userRole: null,
      action: "system.seed",
      entityType: "system",
      entityId: null,
      propertyId: null,
      description: "Seed data awal Gudang Nimo dijalankan.",
      metadata: {
        properties: propertyRows.length,
        users: userRows.length,
        products: productRows.length,
        storeRequests: requestContexts.length,
        borrowings: MOCK_BORROWINGS.length,
        stockMovements: movementValues.length,
      },
      createdAt: now,
    });
    auditEntries.sort((a, b) => {
      const timeA = a.createdAt instanceof Date ? a.createdAt.getTime() : 0;
      const timeB = b.createdAt instanceof Date ? b.createdAt.getTime() : 0;
      return timeA - timeB;
    });
    await db.insert(schema.auditLogs).values(auditEntries);

    console.log("Seed selesai:");
    console.log(`  properties      : ${propertyRows.length}`);
    console.log(`  categories      : ${categoryRows.length}`);
    console.log(`  products        : ${productRows.length}`);
    console.log(`  users           : ${userRows.length}`);
    console.log(`  store requests  : ${requestContexts.length}`);
    console.log(`  borrowings      : ${MOCK_BORROWINGS.length}`);
    console.log(`  stock movements : ${movementValues.length}`);
    console.log(`  notifications   : ${notificationValues.length}`);
    console.log(`  audit logs      : ${auditEntries.length}`);
    console.log("");
    console.log("Akun utama (password di-hash scrypt di database):");
    console.log("  admin / admin123     → Admin / Storekeeper");
    console.log("  finance / finance123 → Finance");
    console.log("  staff / staff123     → Staff (Housekeeping, Nimo Resort Ubud)");
    console.log("  made, agus, putu, kadek / staff123 → Staff property lain");
  } finally {
    await pool.end();
  }
}

seed().catch((error) => {
  console.error("Seed gagal:", error);
  process.exitCode = 1;
});
