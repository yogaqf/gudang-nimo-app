export interface PurchaseProductOption {
  id: string;
  propertyId: string;
  propertyName: string;
  propertyCode: string;
  name: string;
  sku: string;
  unit: string;
  stock: number;
  acquisitionPrice: number;
  emoji: string;
  imageUrl: string | null;
}

export interface PurchaseItemView {
  id: string;
  productId: string | null;
  productName: string;
  sku: string;
  unit: string;
  emoji: string;
  qty: number;
  unitPrice: number;
  lineTotal: number;
  avgBefore: number;
  avgAfter: number;
}

export interface PurchaseView {
  id: string;
  purchaseNumber: string;
  propertyId: string;
  propertyName: string;
  propertyCode: string;
  supplier: string;
  invoiceNumber: string | null;
  note: string;
  totalAmount: number;
  itemCount: number;
  unitCount: number;
  createdByName: string;
  createdAt: string;
  items: PurchaseItemView[];
}

export interface CreatePurchaseItemInput {
  productId: string;
  qty: number;
  unitPrice: number;
}

export interface CreatePurchaseInput {
  propertyId: string;
  supplier: string;
  invoiceNumber: string;
  note: string;
  items: CreatePurchaseItemInput[];
}

export interface UpdatePurchaseInput {
  purchaseId: string;
  supplier: string;
  invoiceNumber: string;
  note: string;
}

export type PurchaseFieldErrors = Record<string, string>;

export type PurchaseActionResult<T = undefined> =
  | { ok: true; message: string; data?: T }
  | { ok: false; error: string; fieldErrors?: PurchaseFieldErrors };
