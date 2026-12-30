"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import { users } from "@/db/schema";
import { recordAuditLog } from "@/lib/auth/audit";
import {
  DUMMY_PASSWORD_HASH,
  verifyPassword,
} from "@/lib/auth/password";
import {
  checkLoginRateLimit,
  clearLoginAttempts,
  recordLoginFailure,
} from "@/lib/auth/rate-limit";
import { ROLE_HOME } from "@/lib/auth/roles";
import {
  createSession,
  deleteCurrentSession,
  getCurrentUser,
} from "@/lib/auth/session";
import type { LoginResult } from "@/lib/auth/types";

const loginSchema = z.object({
  username: z
    .string()
    .trim()
    .min(1, "Username wajib diisi.")
    .max(64, "Username terlalu panjang."),
  password: z
    .string()
    .min(1, "Password wajib diisi.")
    .max(128, "Password terlalu panjang."),
});

export interface LoginInput {
  username: string;
  password: string;
}

async function getClientIp(): Promise<string> {
  const headerStore = await headers();
  const forwarded = headerStore.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return headerStore.get("x-real-ip") ?? "lokal";
}

export async function loginAction(input: LoginInput): Promise<LoginResult> {
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Data login tidak valid.",
    };
  }

  const username = parsed.data.username.toLowerCase();
  const password = parsed.data.password;
  const ip = await getClientIp();
  const rateKey = `${username}|${ip}`;

  const limit = checkLoginRateLimit(rateKey);
  if (!limit.allowed) {
    return {
      ok: false,
      error: `Terlalu banyak percobaan login. Coba lagi dalam ${limit.retryAfterSeconds} detik.`,
    };
  }

  try {
    const [user] = await db
      .select({
        id: users.id,
        username: users.username,
        name: users.name,
        role: users.role,
        propertyId: users.propertyId,
        passwordHash: users.passwordHash,
        isActive: users.isActive,
      })
      .from(users)
      .where(eq(users.username, username))
      .limit(1);

    // Tetap jalankan scrypt walau username tidak ada agar waktu respons serupa.
    const passwordValid = await verifyPassword(
      password,
      user?.passwordHash ?? DUMMY_PASSWORD_HASH,
    );

    if (!user || !passwordValid) {
      recordLoginFailure(rateKey);
      await recordAuditLog({
        userId: user?.id ?? null,
        userName: user?.name ?? username,
        userRole: user?.role ?? null,
        action: "auth.login_failed",
        entityType: "session",
        propertyId: user?.propertyId ?? null,
        description: `Percobaan login gagal untuk username "${username}".`,
        metadata: { ip },
      });
      return { ok: false, error: "Username atau password salah." };
    }

    if (!user.isActive) {
      await recordAuditLog({
        userId: user.id,
        userName: user.name,
        userRole: user.role,
        action: "auth.login_blocked",
        entityType: "session",
        propertyId: user.propertyId,
        description: `Login ditolak: akun "${username}" dinonaktifkan.`,
        metadata: { ip },
      });
      return {
        ok: false,
        error: "Akun dinonaktifkan. Hubungi Admin/Storekeeper.",
      };
    }

    clearLoginAttempts(rateKey);
    const userAgent = (await headers()).get("user-agent") ?? undefined;
    await createSession(user.id, userAgent);
    await db
      .update(users)
      .set({ lastLoginAt: new Date() })
      .where(eq(users.id, user.id));
    await recordAuditLog({
      userId: user.id,
      userName: user.name,
      userRole: user.role,
      action: "auth.login",
      entityType: "session",
      entityId: user.id,
      propertyId: user.propertyId,
      description: `${user.name} masuk ke aplikasi sebagai ${user.role}.`,
      metadata: { ip },
    });

    return { ok: true, redirectTo: ROLE_HOME[user.role] };
  } catch (error) {
    console.error("[auth] login error:", error);
    return {
      ok: false,
      error: "Terjadi kendala pada server. Coba lagi beberapa saat.",
    };
  }
}

export async function logoutAction(): Promise<void> {
  let user = null;
  try {
    user = await getCurrentUser();
  } catch (error) {
    console.error("[auth] gagal membaca sesi saat logout:", error);
  }

  try {
    await deleteCurrentSession();
  } catch (error) {
    console.error("[auth] gagal menghapus sesi:", error);
  }

  if (user) {
    await recordAuditLog({
      userId: user.id,
      userName: user.name,
      userRole: user.role,
      action: "auth.logout",
      entityType: "session",
      entityId: user.id,
      propertyId: user.propertyId,
      description: `${user.name} keluar dari aplikasi.`,
    });
  }

  revalidatePath("/", "layout");
  redirect("/login");
}
