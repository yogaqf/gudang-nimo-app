import type {
  AuditActionDefinition,
  AuditCategoryDefinition,
  AuditCategoryId,
} from "./types";

// ---------------------------------------------------------------------------
// Katalog jenis tindakan audit trail
// ---------------------------------------------------------------------------

export const AUDIT_CATEGORIES: AuditCategoryDefinition[] = [
  {
    id: "auth",
    label: "Autentikasi",
    description: "Login, logout, dan percobaan login gagal.",
    tone: "sky",
    icon: "shield",
  },
  {
    id: "user",
    label: "Pengguna",
    description: "Pembuatan, perubahan, reset password, dan status akun.",
    tone: "violet",
    icon: "users",
  },
  {
    id: "product",
    label: "Produk & Kategori",
    description: "Perubahan katalog produk dan kategori.",
    tone: "emerald",
    icon: "package",
  },
  {
    id: "inventory",
    label: "Persediaan",
    description: "Stock In, Stock Out, dan penyesuaian stok.",
    tone: "amber",
    icon: "boxes",
  },
  {
    id: "store-request",
    label: "Store Request",
    description: "Pengajuan, persetujuan, penolakan, pembatalan, dan penyelesaian SR.",
    tone: "sky",
    icon: "clipboard",
  },
  {
    id: "borrowing",
    label: "Peminjaman",
    description: "Pengajuan, persetujuan, pengeluaran, pengembalian, dan verifikasi.",
    tone: "violet",
    icon: "exchange",
  },
  {
    id: "purchase",
    label: "Pembelian",
    description: "Pencatatan, perubahan, dan penghapusan pembelian.",
    tone: "emerald",
    icon: "receipt",
  },
  {
    id: "property",
    label: "Property",
    description: "Penambahan, perubahan, dan penghapusan property.",
    tone: "amber",
    icon: "building",
  },
  {
    id: "supplier",
    label: "Supplier",
    description: "Penambahan, perubahan, dan penghapusan supplier.",
    tone: "slate",
    icon: "truck",
  },
  {
    id: "system",
    label: "Sistem",
    description: "Aktivitas sistem seperti seed data awal.",
    tone: "slate",
    icon: "scroll",
  },
];

export const AUDIT_ACTIONS: AuditActionDefinition[] = [
  { action: "auth.login", label: "Login berhasil", category: "auth" },
  { action: "auth.logout", label: "Logout", category: "auth" },
  { action: "auth.login_failed", label: "Login gagal", category: "auth" },
  { action: "auth.login_blocked", label: "Login diblokir", category: "auth" },

  { action: "user.create", label: "Tambah pengguna", category: "user" },
  { action: "user.update", label: "Ubah pengguna", category: "user" },
  { action: "user.reset_password", label: "Reset password", category: "user" },
  { action: "user.activate", label: "Aktifkan pengguna", category: "user" },
  { action: "user.deactivate", label: "Nonaktifkan pengguna", category: "user" },

  { action: "product.create", label: "Tambah produk", category: "product" },
  { action: "product.update", label: "Ubah produk", category: "product" },
  { action: "product.activate", label: "Aktifkan produk", category: "product" },
  { action: "product.deactivate", label: "Nonaktifkan produk", category: "product" },
  { action: "category.create", label: "Tambah kategori", category: "product" },
  { action: "category.update", label: "Ubah kategori", category: "product" },

  { action: "stock.in", label: "Stock In", category: "inventory" },
  { action: "stock.out", label: "Stock Out", category: "inventory" },
  { action: "stock.adjustment", label: "Penyesuaian stok", category: "inventory" },

  { action: "sr.create", label: "Ajukan Store Request", category: "store-request" },
  { action: "sr.approve", label: "Setujui Store Request", category: "store-request" },
  { action: "sr.reject", label: "Tolak Store Request", category: "store-request" },
  { action: "sr.cancel", label: "Batalkan Store Request", category: "store-request" },
  { action: "sr.process", label: "Proses Store Request", category: "store-request" },
  { action: "sr.complete", label: "Selesaikan Store Request", category: "store-request" },
  { action: "sr.delete", label: "Hapus Store Request", category: "store-request" },

  { action: "borrowing.create", label: "Ajukan peminjaman", category: "borrowing" },
  { action: "borrowing.approve", label: "Setujui peminjaman", category: "borrowing" },
  { action: "borrowing.reject", label: "Tolak peminjaman", category: "borrowing" },
  { action: "borrowing.dispatch", label: "Keluarkan barang pinjaman", category: "borrowing" },
  { action: "borrowing.return", label: "Catat pengembalian", category: "borrowing" },
  {
    action: "borrowing.verify_return",
    label: "Verifikasi pengembalian",
    category: "borrowing",
  },

  { action: "purchase.create", label: "Catat pembelian", category: "purchase" },
  { action: "purchase.update", label: "Ubah pembelian", category: "purchase" },
  { action: "purchase.delete", label: "Hapus pembelian", category: "purchase" },

  { action: "property.create", label: "Tambah property", category: "property" },
  { action: "property.update", label: "Ubah property", category: "property" },
  { action: "property.delete", label: "Hapus property", category: "property" },

  { action: "supplier.create", label: "Tambah supplier", category: "supplier" },
  { action: "supplier.update", label: "Ubah supplier", category: "supplier" },
  { action: "supplier.delete", label: "Hapus supplier", category: "supplier" },

  { action: "system.seed", label: "Seed data awal", category: "system" },
];

const CATEGORY_BY_ID = new Map(AUDIT_CATEGORIES.map((item) => [item.id, item]));
const ACTION_BY_ID = new Map(AUDIT_ACTIONS.map((item) => [item.action, item]));

export const AUDIT_CATEGORY_OPTIONS = AUDIT_CATEGORIES.map((category) => ({
  value: category.id,
  label: category.label,
}));

export function getAuditCategory(
  id: string,
): AuditCategoryDefinition | undefined {
  return CATEGORY_BY_ID.get(id as AuditCategoryId);
}

export function isAuditCategoryId(value: string): value is AuditCategoryId {
  return CATEGORY_BY_ID.has(value as AuditCategoryId);
}

export function isKnownAuditAction(value: string): boolean {
  return ACTION_BY_ID.has(value);
}

export function getAuditActionsByCategory(
  category: AuditCategoryId,
): AuditActionDefinition[] {
  return AUDIT_ACTIONS.filter((item) => item.category === category);
}

function humanizeAction(action: string): string {
  const last = action.split(".").pop() ?? action;
  const words = last.replace(/[_-]+/g, " ").trim();
  if (!words) return action;
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function getAuditActionInfo(action: string): {
  action: string;
  label: string;
  category: AuditCategoryDefinition;
} {
  const definition = ACTION_BY_ID.get(action);
  if (definition) {
    return {
      action,
      label: definition.label,
      category: CATEGORY_BY_ID.get(definition.category) ?? AUDIT_CATEGORIES[0],
    };
  }
  return {
    action,
    label: humanizeAction(action),
    category:
      CATEGORY_BY_ID.get("system") ?? AUDIT_CATEGORIES[AUDIT_CATEGORIES.length - 1],
  };
}

export const AUDIT_ENTITY_LABELS: Record<string, string> = {
  session: "Sesi",
  user: "Pengguna",
  product: "Produk",
  category: "Kategori",
  store_request: "Store Request",
  borrowing: "Peminjaman",
  purchase: "Pembelian",
  property: "Property",
  supplier: "Supplier",
  system: "Sistem",
};

export function getAuditEntityLabel(entityType: string): string {
  return AUDIT_ENTITY_LABELS[entityType] ?? entityType;
}
