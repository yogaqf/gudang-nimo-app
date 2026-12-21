export interface ManagedSupplier {
  id: string;
  name: string;
  code: string;
  contactPerson: string;
  phone: string;
  email: string;
  address: string;
  note: string;
  isActive: boolean;
  createdAt: string;
}

export interface CreateSupplierInput {
  name: string;
  code: string;
  contactPerson: string;
  phone: string;
  email: string;
  address: string;
  note: string;
}

export interface UpdateSupplierInput extends CreateSupplierInput {
  supplierId: string;
  isActive: boolean;
}

export type SupplierFieldErrors = Record<string, string>;

export type SupplierActionResult<T = undefined> =
  | { ok: true; message: string; data?: T }
  | { ok: false; error: string; fieldErrors?: SupplierFieldErrors };
