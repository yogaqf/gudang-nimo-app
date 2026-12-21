import type { MovementType } from "@/lib/types";

export interface InventoryProductOption {
  id: string;
  propertyId: string;
  propertyName: string;
  propertyCode: string;
  name: string;
  sku: string;
  unit: string;
  stock: number;
  minStock: number;
  emoji: string;
  imageUrl: string | null;
}

export interface StockMovementRow {
  id: string;
  propertyId: string;
  propertyName: string;
  propertyCode: string;
  productId: string;
  productName: string;
  productSku: string;
  productUnit: string;
  productEmoji: string;
  productImageUrl: string | null;
  type: MovementType;
  quantity: number;
  stockBefore: number;
  stockAfter: number;
  referenceType: string | null;
  referenceNumber: string | null;
  note: string;
  performedByName: string;
  createdAt: string;
}

export interface InventorySummary {
  totalActiveProducts: number;
  totalStockUnits: number;
  inventoryValue: number;
  lowStockCount: number;
  outOfStockCount: number;
}

export interface PropertyStockSummary {
  propertyId: string;
  propertyName: string;
  propertyCode: string;
  productCount: number;
  lowStockCount: number;
  outOfStockCount: number;
  inventoryValue: number;
}

export interface InventoryOverview {
  summary: InventorySummary;
  products: InventoryProductOption[];
  movements: StockMovementRow[];
  propertySummaries: PropertyStockSummary[];
  generatedAt: string;
}

export type StockFieldErrors = Record<string, string>;

export type StockActionResult<T = undefined> =
  | { ok: true; message: string; data?: T }
  | { ok: false; error: string; fieldErrors?: StockFieldErrors };

export interface StockInInput {
  productId: string;
  quantity: number;
  supplier: string;
  note: string;
}

export interface StockOutInput {
  productId: string;
  quantity: number;
  note: string;
}

export interface StockAdjustmentInput {
  productId: string;
  actualStock: number;
  note: string;
}

export const MOVEMENT_TYPE_LABEL: Record<MovementType, string> = {
  "Stock In": "Stock In",
  "Stock Out": "Stock Out",
  "SR Approval": "SR Approval",
  "SR Cancel": "SR Cancel",
  Adjustment: "Adjustment",
  Transfer: "Transfer",
  Return: "Return",
};
