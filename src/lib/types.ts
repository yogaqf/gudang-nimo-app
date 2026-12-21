export type Role = "staff" | "finance" | "admin";

export type SrStatus =
  | "Draft"
  | "Waiting Approval"
  | "Approved"
  | "Rejected"
  | "Processing"
  | "Completed"
  | "Cancelled";

export type BorrowingStatus =
  | "Waiting Approval"
  | "Approved"
  | "Rejected"
  | "Outstanding"
  | "Partially Returned"
  | "Pending Return Verification"
  | "Settled";

export interface Property {
  id: string;
  name: string;
  code: string;
  city: string;
}

export interface ProductCategory {
  id: string;
  name: string;
  emoji: string;
  gradient: string;
}

export interface DemoProduct {
  id: string;
  propertyId: string;
  name: string;
  sku: string;
  categoryId: string;
  unit: string;
  price: number;
  costPrice: number;
  stock: number;
  minStock: number;
  emoji: string;
  description: string;
}

export interface RequestLine {
  productId: string;
  name: string;
  sku: string;
  unit: string;
  categoryId: string;
  categoryName: string;
  emoji: string;
  qty: number;
  price: number;
}

export interface DemoRequest {
  id: string;
  number: string;
  property: string;
  department: string;
  requester: string;
  date: string;
  status: SrStatus;
  note: string;
  total: number;
  items: RequestLine[];
  rejectionReason?: string;
}

export interface DemoBorrowing {
  id: string;
  number: string;
  fromProperty: string;
  toProperty: string;
  productName: string;
  sku: string;
  unit: string;
  qty: number;
  returnedQty: number;
  price: number;
  total: number;
  date: string;
  status: BorrowingStatus;
  createdBy: string;
}

export type NotificationKind =
  | "sr"
  | "stock"
  | "borrow"
  | "return"
  | "pickup";

export interface AppNotification {
  id: string;
  kind: NotificationKind;
  title: string;
  description: string;
  time: string;
}

export type MovementType =
  | "Stock In"
  | "Stock Out"
  | "SR Approval"
  | "SR Cancel"
  | "Adjustment"
  | "Transfer"
  | "Return";

export interface StockMovement {
  id: string;
  date: string;
  productName: string;
  sku: string;
  type: MovementType;
  qty: number;
  property: string;
  user: string;
  note: string;
}
