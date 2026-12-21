import type { Role } from "@/lib/types";

export interface ManagedUser {
  id: string;
  username: string;
  name: string;
  email: string;
  role: Role;
  department: string | null;
  departmentCode: string | null;
  propertyId: string | null;
  propertyName: string | null;
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface PropertyOption {
  id: string;
  name: string;
  code: string;
  city: string;
}

export type UserFieldErrors = Record<string, string>;

export type UserActionResult<T = undefined> =
  | { ok: true; message: string; data?: T }
  | { ok: false; error: string; fieldErrors?: UserFieldErrors };

export interface CreateUserInput {
  name: string;
  username: string;
  email: string;
  role: Role;
  department: string;
  departmentCode: string;
  propertyId: string;
  isActive: boolean;
  password: string;
}

export interface UpdateUserInput {
  userId: string;
  name: string;
  username: string;
  email: string;
  role: Role;
  department: string;
  departmentCode: string;
  propertyId: string;
  isActive: boolean;
}

export interface ResetPasswordInput {
  userId: string;
  newPassword: string;
}

export interface SetUserActiveInput {
  userId: string;
  isActive: boolean;
}
