import {
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

// ---------------------------------------------------------------------------
// Enum
// ---------------------------------------------------------------------------

export const roleEnum = pgEnum("role", ["staff", "finance", "admin"]);

export const srStatusEnum = pgEnum("sr_status", [
  "Draft",
  "Waiting Approval",
  "Approved",
  "Rejected",
  "Processing",
  "Completed",
  "Cancelled",
]);

export const borrowingStatusEnum = pgEnum("borrowing_status", [
  "Waiting Approval",
  "Approved",
  "Rejected",
  "Outstanding",
  "Partially Returned",
  "Pending Return Verification",
  "Settled",
]);

export const movementTypeEnum = pgEnum("movement_type", [
  "Stock In",
  "Stock Out",
  "SR Approval",
  "SR Cancel",
  "Adjustment",
  "Transfer",
  "Return",
]);

export const notificationKindEnum = pgEnum("notification_kind", [
  "sr",
  "stock",
  "borrow",
  "return",
  "pickup",
]);

// ---------------------------------------------------------------------------
// Master data
// ---------------------------------------------------------------------------

export const properties = pgTable("properties", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  code: text("code").notNull().unique(),
  city: text("city").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull()
    .$onUpdate(() => new Date()),
});

export const categories = pgTable("categories", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull().unique(),
  emoji: text("emoji").notNull().default("📦"),
  gradient: text("gradient").notNull().default(""),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull()
    .$onUpdate(() => new Date()),
});

export const suppliers = pgTable(
  "suppliers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull().unique(),
    code: text("code").notNull().unique(),
    contactPerson: text("contact_person").notNull().default(""),
    phone: text("phone").notNull().default(""),
    email: text("email").notNull().default(""),
    address: text("address").notNull().default(""),
    note: text("note").notNull().default(""),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [index("suppliers_active_idx").on(table.isActive)],
);

// ---------------------------------------------------------------------------
// Users & sessions
// ---------------------------------------------------------------------------

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    username: text("username").notNull().unique(),
    passwordHash: text("password_hash").notNull(),
    name: text("name").notNull(),
    email: text("email").notNull().unique(),
    role: roleEnum("role").notNull().default("staff"),
    department: text("department"),
    departmentCode: text("department_code"),
    propertyId: uuid("property_id").references(() => properties.id, {
      onDelete: "set null",
    }),
    isActive: boolean("is_active").notNull().default(true),
    lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    index("users_role_idx").on(table.role),
    index("users_property_idx").on(table.propertyId),
  ],
);

export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull().unique(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("sessions_user_idx").on(table.userId),
    index("sessions_expires_idx").on(table.expiresAt),
  ],
);

// ---------------------------------------------------------------------------
// Products & inventory
// ---------------------------------------------------------------------------

export const products = pgTable(
  "products",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    propertyId: uuid("property_id")
      .notNull()
      .references(() => properties.id, { onDelete: "cascade" }),
    categoryId: uuid("category_id")
      .notNull()
      .references(() => categories.id),
    name: text("name").notNull(),
    sku: text("sku").notNull(),
    unit: text("unit").notNull(),
    price: integer("price").notNull().default(0),
    costPrice: integer("cost_price").notNull().default(0),
    stock: integer("stock").notNull().default(0),
    minStock: integer("min_stock").notNull().default(0),
    emoji: text("emoji").notNull().default("📦"),
    description: text("description").notNull().default(""),
    imageUrl: text("image_url"),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    uniqueIndex("products_property_sku_idx").on(table.propertyId, table.sku),
    index("products_category_idx").on(table.categoryId),
  ],
);

export const stockMovements = pgTable(
  "stock_movements",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    propertyId: uuid("property_id")
      .notNull()
      .references(() => properties.id),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id),
    type: movementTypeEnum("type").notNull(),
    quantity: integer("quantity").notNull(),
    stockBefore: integer("stock_before").notNull().default(0),
    stockAfter: integer("stock_after").notNull().default(0),
    referenceType: text("reference_type"),
    referenceId: uuid("reference_id"),
    referenceNumber: text("reference_number"),
    note: text("note").notNull().default(""),
    performedById: uuid("performed_by_id").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("stock_movements_property_idx").on(table.propertyId),
    index("stock_movements_product_idx").on(table.productId),
    index("stock_movements_created_idx").on(table.createdAt),
  ],
);

// ---------------------------------------------------------------------------
// Store Request (SR)
// ---------------------------------------------------------------------------

export const storeRequests = pgTable(
  "store_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    requestNumber: text("request_number").notNull().unique(),
    propertyId: uuid("property_id")
      .notNull()
      .references(() => properties.id),
    requesterId: uuid("requester_id")
      .notNull()
      .references(() => users.id),
    department: text("department").notNull().default(""),
    status: srStatusEnum("status").notNull().default("Waiting Approval"),
    note: text("note").notNull().default(""),
    total: integer("total").notNull().default(0),
    rejectionReason: text("rejection_reason"),
    cancellationReason: text("cancellation_reason"),
    approvedById: uuid("approved_by_id").references(() => users.id, {
      onDelete: "set null",
    }),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    preparedById: uuid("prepared_by_id").references(() => users.id, {
      onDelete: "set null",
    }),
    preparedAt: timestamp("prepared_at", { withTimezone: true }),
    completedById: uuid("completed_by_id").references(() => users.id, {
      onDelete: "set null",
    }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    cancelledById: uuid("cancelled_by_id").references(() => users.id, {
      onDelete: "set null",
    }),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    index("store_requests_property_idx").on(table.propertyId),
    index("store_requests_requester_idx").on(table.requesterId),
    index("store_requests_status_idx").on(table.status),
  ],
);

export const storeRequestItems = pgTable(
  "store_request_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    requestId: uuid("request_id")
      .notNull()
      .references(() => storeRequests.id, { onDelete: "cascade" }),
    productId: uuid("product_id").references(() => products.id, {
      onDelete: "set null",
    }),
    name: text("name").notNull(),
    sku: text("sku").notNull(),
    unit: text("unit").notNull(),
    categoryName: text("category_name").notNull().default(""),
    emoji: text("emoji").notNull().default("📦"),
    qty: integer("qty").notNull(),
    price: integer("price").notNull(),
    lineTotal: integer("line_total").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("store_request_items_request_idx").on(table.requestId)],
);

// ---------------------------------------------------------------------------
// Pembelian (Purchase / Stock In dengan Harga Perolehan Moving Average)
// ---------------------------------------------------------------------------

export const purchases = pgTable(
  "purchases",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    purchaseNumber: text("purchase_number").notNull().unique(),
    propertyId: uuid("property_id")
      .notNull()
      .references(() => properties.id),
    supplier: text("supplier").notNull(),
    invoiceNumber: text("invoice_number"),
    note: text("note").notNull().default(""),
    totalAmount: integer("total_amount").notNull().default(0),
    createdById: uuid("created_by_id").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("purchases_property_idx").on(table.propertyId),
    index("purchases_created_idx").on(table.createdAt),
  ],
);

export const purchaseItems = pgTable(
  "purchase_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    purchaseId: uuid("purchase_id")
      .notNull()
      .references(() => purchases.id, { onDelete: "cascade" }),
    productId: uuid("product_id").references(() => products.id, {
      onDelete: "set null",
    }),
    productName: text("product_name").notNull(),
    sku: text("sku").notNull(),
    unit: text("unit").notNull(),
    emoji: text("emoji").notNull().default("📦"),
    qty: integer("qty").notNull(),
    unitPrice: integer("unit_price").notNull(),
    lineTotal: integer("line_total").notNull(),
    avgBefore: integer("avg_before").notNull().default(0),
    avgAfter: integer("avg_after").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("purchase_items_purchase_idx").on(table.purchaseId)],
);

// ---------------------------------------------------------------------------
// Peminjaman antar-property (Borrowing)
// ---------------------------------------------------------------------------

export const borrowings = pgTable(
  "borrowings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    borrowingNumber: text("borrowing_number").notNull().unique(),
    fromPropertyId: uuid("from_property_id")
      .notNull()
      .references(() => properties.id),
    toPropertyId: uuid("to_property_id")
      .notNull()
      .references(() => properties.id),
    requestedById: uuid("requested_by_id")
      .notNull()
      .references(() => users.id),
    status: borrowingStatusEnum("status").notNull().default("Waiting Approval"),
    note: text("note").notNull().default(""),
    rejectionReason: text("rejection_reason"),
    approvedById: uuid("approved_by_id").references(() => users.id, {
      onDelete: "set null",
    }),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    dispatchedById: uuid("dispatched_by_id").references(() => users.id, {
      onDelete: "set null",
    }),
    dispatchedAt: timestamp("dispatched_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    index("borrowings_from_property_idx").on(table.fromPropertyId),
    index("borrowings_to_property_idx").on(table.toPropertyId),
    index("borrowings_status_idx").on(table.status),
  ],
);

export const borrowingItems = pgTable(
  "borrowing_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    borrowingId: uuid("borrowing_id")
      .notNull()
      .references(() => borrowings.id, { onDelete: "cascade" }),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id),
    productName: text("product_name").notNull(),
    sku: text("sku").notNull(),
    unit: text("unit").notNull(),
    emoji: text("emoji").notNull().default("📦"),
    qty: integer("qty").notNull(),
    returnedQty: integer("returned_qty").notNull().default(0),
    verifiedQty: integer("verified_qty").notNull().default(0),
    price: integer("price").notNull(),
    lineTotal: integer("line_total").notNull(),
    returnedAt: timestamp("returned_at", { withTimezone: true }),
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    verifiedById: uuid("verified_by_id").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("borrowing_items_borrowing_idx").on(table.borrowingId)],
);

// ---------------------------------------------------------------------------
// Notifikasi & audit trail
// ---------------------------------------------------------------------------

export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    kind: notificationKindEnum("kind").notNull().default("sr"),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    link: text("link"),
    isRead: boolean("is_read").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("notifications_user_idx").on(table.userId),
    index("notifications_read_idx").on(table.userId, table.isRead),
  ],
);

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    userName: text("user_name").notNull(),
    userRole: roleEnum("user_role"),
    action: text("action").notNull(),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id"),
    propertyId: uuid("property_id").references(() => properties.id, {
      onDelete: "set null",
    }),
    description: text("description").notNull(),
    metadata: jsonb("metadata").$type<Record<string, unknown>>(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("audit_logs_user_idx").on(table.userId),
    index("audit_logs_created_idx").on(table.createdAt),
    index("audit_logs_entity_idx").on(table.entityType, table.entityId),
    index("audit_logs_property_idx").on(table.propertyId),
  ],
);

// ---------------------------------------------------------------------------
// Tipe hasil inferensi
// ---------------------------------------------------------------------------

export type PropertyRow = typeof properties.$inferSelect;
export type SupplierRow = typeof suppliers.$inferSelect;
export type CategoryRow = typeof categories.$inferSelect;
export type UserRow = typeof users.$inferSelect;
export type ProductRow = typeof products.$inferSelect;
export type PurchaseRow = typeof purchases.$inferSelect;
export type StoreRequestRow = typeof storeRequests.$inferSelect;
export type BorrowingRow = typeof borrowings.$inferSelect;
export type NotificationRow = typeof notifications.$inferSelect;
export type AuditLogRow = typeof auditLogs.$inferSelect;
