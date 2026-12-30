import type { BorrowingStatus } from "@/lib/types";

export type { BorrowingStatus };

export interface BorrowingItemView {
  id: string;
  productId: string;
  productName: string;
  sku: string;
  unit: string;
  emoji: string;
  qty: number;
  returnedQty: number;
  verifiedQty: number;
  /** Jumlah yang belum dikembalikan ke property pemberi (qty - returnedQty). */
  remainingQty: number;
  /** Jumlah yang sudah diterima tapi belum diverifikasi Finance (returnedQty - verifiedQty). */
  pendingVerifyQty: number;
  price: number;
  lineTotal: number;
  /** Nilai kewajiban yang belum lunas: (qty - verifiedQty) × price. */
  outstandingValue: number;
  currentStock: number | null;
  productIsActive: boolean | null;
  returnedAt: string | null;
  verifiedAt: string | null;
  verifiedByName: string | null;
}

export interface BorrowingView {
  id: string;
  borrowingNumber: string;
  fromPropertyId: string;
  fromPropertyName: string;
  fromPropertyCode: string;
  toPropertyId: string;
  toPropertyName: string;
  toPropertyCode: string;
  requestedById: string;
  requestedByName: string;
  status: BorrowingStatus;
  note: string;
  rejectionReason: string | null;
  approvedByName: string | null;
  approvedAt: string | null;
  dispatchedByName: string | null;
  dispatchedAt: string | null;
  createdAt: string;
  updatedAt: string;
  items: BorrowingItemView[];
  itemCount: number;
  unitCount: number;
  returnedUnitCount: number;
  verifiedUnitCount: number;
  /** Total unit yang belum dikembalikan ke property pemberi. */
  remainingUnitCount: number;
  /** Total unit yang sudah diterima tapi belum diverifikasi Finance. */
  pendingVerifyUnitCount: number;
  total: number;
  /** Nilai kewajiban belum lunas (0 untuk transaksi yang belum dikeluarkan / ditolak / lunas). */
  outstandingValue: number;
}

export interface BorrowingProductOption {
  id: string;
  propertyId: string;
  name: string;
  sku: string;
  unit: string;
  stock: number;
  price: number;
  emoji: string;
}

export interface BorrowingPropertyOption {
  id: string;
  name: string;
  code: string;
  city: string;
}

export interface CreateBorrowingItemInput {
  productId: string;
  qty: number;
}

export interface CreateBorrowingInput {
  fromPropertyId: string;
  toPropertyId: string;
  note: string;
  items: CreateBorrowingItemInput[];
}

export interface CreatedBorrowing {
  id: string;
  borrowingNumber: string;
  status: BorrowingStatus;
  total: number;
  itemCount: number;
  unitCount: number;
  createdAt: string;
}

export interface BorrowingIdInput {
  borrowingId: string;
}

export type ApproveBorrowingInput = BorrowingIdInput;

export interface RejectBorrowingInput {
  borrowingId: string;
  reason: string;
}

export interface BorrowingQuantityInput {
  itemId: string;
  qty: number;
}

export interface RecordBorrowingReturnInput {
  borrowingId: string;
  items: BorrowingQuantityInput[];
}

export interface VerifyBorrowingReturnInput {
  borrowingId: string;
  items: BorrowingQuantityInput[];
}

export type BorrowingFieldErrors = Record<string, string>;

export type BorrowingActionResult<T = undefined> =
  | { ok: true; message: string; data?: T }
  | { ok: false; error: string; fieldErrors?: BorrowingFieldErrors };

export const BORROWING_TERMINAL_STATUSES: BorrowingStatus[] = [
  "Settled",
  "Rejected",
];

/** Status yang barangnya sudah dikeluarkan (stok property pemberi sudah berkurang). */
export const BORROWING_ACTIVE_STATUSES: BorrowingStatus[] = [
  "Outstanding",
  "Partially Returned",
  "Pending Return Verification",
];

/** Status yang masih boleh dicatat pengembalian fisiknya oleh Admin/Storekeeper. */
export const BORROWING_RETURNABLE_STATUSES: BorrowingStatus[] =
  BORROWING_ACTIVE_STATUSES;

/** Status yang bisa diverifikasi pengembaliannya oleh Finance. */
export const BORROWING_VERIFIABLE_STATUSES: BorrowingStatus[] = [
  "Partially Returned",
  "Pending Return Verification",
];

export function isBorrowingDebtStatus(status: BorrowingStatus): boolean {
  return BORROWING_ACTIVE_STATUSES.includes(status);
}
