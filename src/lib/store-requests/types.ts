import { SrStatus } from "@/lib/types";
export type { SrStatus };

export interface StoreRequestItemView {
  id: string;
  productId: string | null;
  name: string;
  sku: string;
  unit: string;
  categoryName: string;
  emoji: string;
  qty: number;
  price: number;
  lineTotal: number;
  /** Stok produk saat ini (null bila produk sudah dihapus). */
  currentStock: number | null;
  productIsActive: boolean | null;
}

export interface StoreRequestView {
  id: string;
  requestNumber: string;
  propertyId: string;
  propertyName: string;
  propertyCode: string;
  requesterId: string;
  requesterName: string;
  department: string;
  status: SrStatus;
  note: string;
  total: number;
  rejectionReason: string | null;
  cancellationReason: string | null;
  createdAt: string;
  updatedAt: string;
  approvedByName: string | null;
  approvedAt: string | null;
  preparedByName: string | null;
  preparedAt: string | null;
  completedByName: string | null;
  completedAt: string | null;
  cancelledByName: string | null;
  cancelledAt: string | null;
  items: StoreRequestItemView[];
  itemCount: number;
  unitCount: number;
}

export interface CreateStoreRequestItemInput {
  productId: string;
  qty: number;
}

export interface CreateStoreRequestInput {
  note: string;
  items: CreateStoreRequestItemInput[];
}

export interface CreatedStoreRequest {
  id: string;
  requestNumber: string;
  status: SrStatus;
  total: number;
  itemCount: number;
  unitCount: number;
  createdAt: string;
}

export interface ApproveStoreRequestInput {
  requestId: string;
}

export interface RejectStoreRequestInput {
  requestId: string;
  reason: string;
}

export interface StoreRequestIdInput {
  requestId: string;
}

export interface CancelStoreRequestInput {
  requestId: string;
  reason?: string;
}

export type StoreRequestFieldErrors = Record<string, string>;

export type StoreRequestActionResult<T = undefined> =
  | { ok: true; message: string; data?: T }
  | { ok: false; error: string; fieldErrors?: StoreRequestFieldErrors };

export const SR_TERMINAL_STATUSES: SrStatus[] = [
  "Completed",
  "Rejected",
  "Cancelled",
];

export const SR_CANCELLABLE_BY_FINANCE: SrStatus[] = [
  "Waiting Approval",
  "Approved",
  "Processing",
];

/** Status yang sudah mengurangi stok (perlu dipulihkan saat dibatalkan). */
export const SR_STOCK_DEDUCTED_STATUSES: SrStatus[] = ["Approved", "Processing"];
