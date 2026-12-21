export interface ManagedProperty {
  id: string;
  name: string;
  code: string;
  city: string;
  productCount: number;
  userCount: number;
  createdAt: string;
}

export interface CreatePropertyInput {
  name: string;
  code: string;
  city: string;
}

export interface UpdatePropertyInput extends CreatePropertyInput {
  propertyId: string;
}

export type PropertyFieldErrors = Record<string, string>;

export type PropertyActionResult<T = undefined> =
  | { ok: true; message: string; data?: T }
  | { ok: false; error: string; fieldErrors?: PropertyFieldErrors };
