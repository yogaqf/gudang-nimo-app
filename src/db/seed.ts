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
      const returnedAt = borrowing.returnedQty > 0 ? approvedAt ?? createdAt : null;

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
          createdAt,
          updatedAt: returnedAt ?? approvedAt ?? createdAt,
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
        verifiedQty: borrowing.returnedQty,
        price: borrowing.price,
        lineTotal: borrowing.price * borrowing.qty,
        returnedAt,
        verifiedAt: returnedAt,
        verifiedById: returnedAt ? financeUser.id : null,
        createdAt,
      });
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
    // Audit log awal
    // ------------------------------------------------------------------
    await db.insert(schema.auditLogs).values({
      userId: null,
      userName: "Sistem",
      userRole: null,
      action: "system.seed",
      entityType: "system",
      entityId: null,
      description: "Seed data awal Gudang Nimo dijalankan.",
      metadata: {
        properties: propertyRows.length,
        users: userRows.length,
        products: productRows.length,
        storeRequests: requestContexts.length,
        borrowings: MOCK_BORROWINGS.length,
        stockMovements: movementValues.length,
      },
    });

    console.log("Seed selesai:");
    console.log(`  properties      : ${propertyRows.length}`);
    console.log(`  categories      : ${categoryRows.length}`);
    console.log(`  products        : ${productRows.length}`);
    console.log(`  users           : ${userRows.length}`);
    console.log(`  store requests  : ${requestContexts.length}`);
    console.log(`  borrowings      : ${MOCK_BORROWINGS.length}`);
    console.log(`  stock movements : ${movementValues.length}`);
    console.log(`  notifications   : ${notificationValues.length}`);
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
