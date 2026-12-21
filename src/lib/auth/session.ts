import "server-only";

import { createHmac, randomBytes } from "node:crypto";
import { cache } from "react";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { and, eq, gt } from "drizzle-orm";

import { db } from "@/db";
import { properties, sessions, users } from "@/db/schema";
import { SESSION_COOKIE_NAME, SESSION_TTL_MS } from "@/lib/auth/constants";
import type { SessionUser } from "@/lib/auth/types";

function getAuthSecret(): string {
  const secret = (process.env.AUTH_SECRET ?? "").trim();
  if (secret.length < 32) {
    throw new Error("AUTH_SECRET belum diatur atau kurang dari 32 karakter.");
  }
  return secret;
}

/** Token acak di-hash (HMAC-SHA256 dengan AUTH_SECRET) sebelum disimpan di database. */
export function hashSessionToken(token: string): string {
  return createHmac("sha256", getAuthSecret()).update(token).digest("hex");
}

function cookieOptions(expiresAt: Date) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  };
}

export async function createSession(userId: string, userAgent?: string): Promise<void> {
  const token = randomBytes(32).toString("base64url");
  const tokenHash = hashSessionToken(token);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  await db.insert(sessions).values({
    userId,
    tokenHash,
    expiresAt,
    userAgent: userAgent ? userAgent.slice(0, 300) : null,
  });

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, cookieOptions(expiresAt));
}

/**
 * Baca sesi dari cookie lalu verifikasi ke database (token hash, kedaluwarsa,
 * dan status aktif pengguna). Di-cache per render pass dengan React `cache`.
 */
export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  // Tandai render sebagai request-time sebelum membaca waktu saat ini (new Date()),
  // agar tidak dianggap nilai tidak stabil oleh Cache Components.
  await connection();

  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;

  const tokenHash = hashSessionToken(token);
  const rows = await db
    .select({
      id: users.id,
      username: users.username,
      name: users.name,
      email: users.email,
      role: users.role,
      department: users.department,
      departmentCode: users.departmentCode,
      propertyId: users.propertyId,
      propertyName: properties.name,
      propertyCode: properties.code,
    })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .leftJoin(properties, eq(users.propertyId, properties.id))
    .where(
      and(
        eq(sessions.tokenHash, tokenHash),
        gt(sessions.expiresAt, new Date()),
        eq(users.isActive, true),
      ),
    )
    .limit(1);

  return rows[0] ?? null;
});

/** Hapus sesi saat ini dari database dan cookie browser. */
export async function deleteCurrentSession(): Promise<void> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (token) {
    await db.delete(sessions).where(eq(sessions.tokenHash, hashSessionToken(token)));
  }
  cookieStore.delete(SESSION_COOKIE_NAME);
}
