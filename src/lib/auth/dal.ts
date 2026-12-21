import "server-only";

import { redirect } from "next/navigation";

import { ROLE_HOME } from "@/lib/auth/roles";
import { getCurrentUser } from "@/lib/auth/session";
import type { SessionUser } from "@/lib/auth/types";
import type { Role } from "@/lib/types";

/** Wajib login. Redirect ke /login bila sesi tidak valid. */
export async function requireUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

/**
 * Wajib login dengan role tertentu. Role lain diarahkan ke halaman utamanya.
 * Pemeriksaan ini harus dipanggil di server (layout, page, server action).
 */
export async function requireRole(role: Role): Promise<SessionUser> {
  const user = await requireUser();
  if (user.role !== role) redirect(ROLE_HOME[user.role]);
  return user;
}

/** Wajib login dengan salah satu role yang diizinkan. */
export async function requireRoles(roles: Role[]): Promise<SessionUser> {
  const user = await requireUser();
  if (!roles.includes(user.role)) redirect(ROLE_HOME[user.role]);
  return user;
}
