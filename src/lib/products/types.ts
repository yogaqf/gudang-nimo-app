export const PRODUCT_UNITS = [
  "Pcs",
  "Pack",
  "Bottle",
  "Liter",
  "Jerigen",
  "Rim",
  "Box",
] as const;

export type ProductUnit = (typeof PRODUCT_UNITS)[number];

export const CATEGORY_GRADIENTS = [
  {
    id: "sky",
    label: "Biru langit",
    value:
      "from-sky-100 via-sky-50 to-white dark:from-sky-950/70 dark:via-sky-950/30 dark:to-card",
  },
  {
    id: "amber",
    label: "Kuning hangat",
    value:
      "from-amber-100 via-amber-50 to-white dark:from-amber-950/60 dark:via-amber-950/25 dark:to-card",
  },
  {
    id: "violet",
    label: "Ungu lavender",
    value:
      "from-violet-100 via-violet-50 to-white dark:from-violet-950/60 dark:via-violet-950/25 dark:to-card",
  },
  {
    id: "slate",
    label: "Abu netral",
    value:
      "from-slate-200 via-slate-100 to-white dark:from-slate-800 dark:via-slate-800/40 dark:to-card",
  },
  {
    id: "emerald",
    label: "Hijau mint",
    value:
      "from-emerald-100 via-emerald-50 to-white dark:from-emerald-950/60 dark:via-emerald-950/25 dark:to-card",
  },
  {
    id: "rose",
    label: "Merah muda",
    value:
      "from-rose-100 via-rose-50 to-white dark:from-rose-950/60 dark:via-rose-950/25 dark:to-card",
  },
  {
    id: "cyan",
    label: "Toska",
    value:
      "from-cyan-100 via-cyan-50 to-white dark:from-cyan-950/60 dark:via-cyan-950/25 dark:to-card",
  },
  {
    id: "orange",
    label: "Oranye",
    value:
      "from-orange-100 via-orange-50 to-white dark:from-orange-950/60 dark:via-orange-950/25 dark:to-card",
  },
] as const;

export const DEFAULT_CATEGORY_GRADIENT = CATEGORY_GRADIENTS[0].value;

/** Produk katalog yang bisa dibaca staff untuk property-nya. */
export interface CatalogProduct {
  id: string;
  propertyId: string;
  name: string;
  sku: string;
  categoryId: string;
  categoryName: string;
  categoryEmoji: string;
  categoryGradient: string;
  unit: string;
  price: number;
  stock: number;
  minStock: number;
  emoji: string;
  description: string;
  imageUrl: string | null;
}

export interface CatalogCategory {
  id: string;
  name: string;
  emoji: string;
  gradient: string;
}

export interface ManagedProduct {
  id: string;
  propertyId: string;
  propertyName: string;
  propertyCode: string;
  categoryId: string;
  categoryName: string;
  categoryEmoji: string;
  categoryGradient: string;
  name: string;
  sku: string;
  unit: string;
  price: number;
  costPrice: number;
  stock: number;
  minStock: number;
  emoji: string;
  description: string;
  imageUrl: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ManagedCategory {
  id: string;
  name: string;
  emoji: string;
  gradient: string;
  sortOrder: number;
  productCount: number;
}

export interface ProductSummary {
  total: number;
  active: number;
  inactive: number;
  lowStock: number;
  outOfStock: number;
  inventoryValue: number;
}

export type ProductFieldErrors = Record<string, string>;

export type ProductActionResult<T = undefined> =
  | { ok: true; message: string; data?: T }
  | { ok: false; error: string; fieldErrors?: ProductFieldErrors };

export interface CreateProductInput {
  propertyId: string;
  categoryId: string;
  name: string;
  sku: string;
  unit: string;
  price: number;
  costPrice: number;
  minStock: number;
  initialStock: number;
  emoji: string;
  description: string;
  imageUrl: string;
}

export interface UpdateProductInput {
  productId: string;
  categoryId: string;
  name: string;
  sku: string;
  unit: string;
  price: number;
  costPrice: number;
  minStock: number;
  emoji: string;
  description: string;
  imageUrl: string;
  isActive: boolean;
}

export interface SetProductActiveInput {
  productId: string;
  isActive: boolean;
}

export interface CreateCategoryInput {
  name: string;
  emoji: string;
  gradient: string;
}

export interface UpdateCategoryInput extends CreateCategoryInput {
  categoryId: string;
}

export interface ProductPurchaseHistoryItem {
  id: string;
  purchaseId: string;
  purchaseNumber: string;
  supplier: string;
  invoiceNumber: string | null;
  qty: number;
  unit: string;
  unitPrice: number;
  lineTotal: number;
  avgBefore: number;
  avgAfter: number;
  purchasedAt: string;
}
