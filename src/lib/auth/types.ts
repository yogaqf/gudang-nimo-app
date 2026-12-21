import type { Role } from "@/lib/types";

/** Data pengguna yang aman dikirim ke client (tanpa password hash). */
export interface SessionUser {
  id: string;
  username: string;
  name: string;
  email: string;
  role: Role;
  department: string | null;
  departmentCode: string | null;
  propertyId: string | null;
  propertyName: string | null;
  propertyCode: string | null;
}

export type LoginResult =
  | { ok: true; redirectTo: string }
  | { ok: false; error: string };
