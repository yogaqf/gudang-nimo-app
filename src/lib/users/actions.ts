"use server";

import { revalidatePath } from "next/cache";
import { and, eq, ne, or, sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import { properties, sessions, users } from "@/db/schema";
import { recordAuditLog } from "@/lib/auth/audit";
import { hashPassword } from "@/lib/auth/password";
import { ROLE_LABEL } from "@/lib/auth/roles";
import { getCurrentUser } from "@/lib/auth/session";
import type { SessionUser } from "@/lib/auth/types";
import type {
  CreateUserInput,
  ResetPasswordInput,
  SetUserActiveInput,
  UpdateUserInput,
  UserActionResult,
  UserFieldErrors,
} from "@/lib/users/types";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_PATTERN = /^[a-z0-9._-]+$/;
const DEPARTMENT_CODE_PATTERN = /^[A-Z0-9]{2,4}$/;

const roleSchema = z.enum(["staff", "finance", "admin"]);

const baseUserSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Nama minimal 2 karakter.")
    .max(80, "Nama maksimal 80 karakter."),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .min(3, "Username minimal 3 karakter.")
    .max(32, "Username maksimal 32 karakter.")
    .regex(
      USERNAME_PATTERN,
      "Username hanya boleh huruf kecil, angka, titik, garis bawah, atau tanda hubung.",
    ),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .min(5, "Email wajib diisi.")
    .max(160, "Email maksimal 160 karakter.")
    .regex(EMAIL_PATTERN, "Format email tidak valid."),
  role: roleSchema,
  department: z.string().trim().max(60, "Departemen maksimal 60 karakter."),
  departmentCode: z
    .string()
    .trim()
    .toUpperCase()
    .max(4, "Kode departemen maksimal 4 karakter."),
  propertyId: z.string().trim().max(64),
  isActive: z.boolean(),
});

const passwordSchema = z
  .string()
  .min(8, "Password minimal 8 karakter.")
  .max(128, "Password maksimal 128 karakter.")
  .regex(/[A-Za-z]/, "Password harus mengandung minimal satu huruf.")
  .regex(/[0-9]/, "Password harus mengandung minimal satu angka.");

const createUserSchema = baseUserSchema.extend({
  password: passwordSchema,
});

const updateUserSchema = baseUserSchema.extend({
  userId: z.string().regex(UUID_PATTERN, "ID pengguna tidak valid."),
});

const resetPasswordSchema = z.object({
  userId: z.string().regex(UUID_PATTERN, "ID pengguna tidak valid."),
  newPassword: passwordSchema,
});

const setUserActiveSchema = z.object({
  userId: z.string().regex(UUID_PATTERN, "ID pengguna tidak valid."),
  isActive: z.boolean(),
});

function fieldErrorsFromZod(error: z.ZodError): UserFieldErrors {
  const fieldErrors: UserFieldErrors = {};
  for (const issue of error.issues) {
    const key = issue.path[0];
    if (typeof key === "string" && !fieldErrors[key]) {
      fieldErrors[key] = issue.message;
    }
  }
  return fieldErrors;
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "23505"
  );
}

interface NormalizedUserFields {
  name: string;
  username: string;
  email: string;
  role: "staff" | "finance" | "admin";
  department: string | null;
  departmentCode: string | null;
  propertyId: string | null;
  isActive: boolean;
}

type NormalizeResult =
  | { ok: true; value: NormalizedUserFields }
  | { ok: false; fieldErrors: UserFieldErrors };

function normalizeRoleFields(data: {
  name: string;
  username: string;
  email: string;
  role: "staff" | "finance" | "admin";
  department: string;
  departmentCode: string;
  propertyId: string;
  isActive: boolean;
}): NormalizeResult {
  const base = {
    name: data.name,
    username: data.username,
    email: data.email,
    role: data.role,
    isActive: data.isActive,
  };

  // Finance & Admin memiliki akses semua property.
  if (data.role !== "staff") {
    return {
      ok: true,
      value: { ...base, department: null, departmentCode: null, propertyId: null },
    };
  }

  const fieldErrors: UserFieldErrors = {};
  if (data.department.length < 2) {
    fieldErrors.department = "Departemen wajib diisi untuk Staff Departemen.";
  }
  if (!DEPARTMENT_CODE_PATTERN.test(data.departmentCode)) {
    fieldErrors.departmentCode =
      "Kode departemen 2–4 huruf/angka, contoh: HK, FB, ENG.";
  }
  if (!UUID_PATTERN.test(data.propertyId)) {
    fieldErrors.propertyId = "Property wajib dipilih untuk Staff Departemen.";
  }
  if (Object.keys(fieldErrors).length > 0) {
    return { ok: false, fieldErrors };
  }

  return {
    ok: true,
    value: {
      ...base,
      department: data.department,
      departmentCode: data.departmentCode,
      propertyId: data.propertyId,
    },
  };
}

async function findUniquenessConflicts(
  username: string,
  email: string,
  excludeUserId?: string,
): Promise<UserFieldErrors> {
  const fieldErrors: UserFieldErrors = {};
  const conditions = [eq(users.username, username), eq(users.email, email)];
  const query = excludeUserId
    ? db
        .select({ id: users.id, username: users.username, email: users.email })
        .from(users)
        .where(and(ne(users.id, excludeUserId), or(...conditions)))
    : db
        .select({ id: users.id, username: users.username, email: users.email })
        .from(users)
        .where(or(...conditions));

  const rows = await query;
  for (const row of rows) {
    if (row.username === username) fieldErrors.username = "Username sudah digunakan.";
    if (row.email === email) fieldErrors.email = "Email sudah digunakan.";
  }
  return fieldErrors;
}

async function checkPropertyExists(propertyId: string): Promise<boolean> {
  const [property] = await db
    .select({ id: properties.id })
    .from(properties)
    .where(eq(properties.id, propertyId))
    .limit(1);
  return Boolean(property);
}

/** Ambil aktor admin atau finance yang sedang login; null bila bukan. */
async function getAdminActor(): Promise<SessionUser | null> {
  const user = await getCurrentUser();
  if (!user || (user.role !== "admin" && user.role !== "finance")) return null;
  return user;
}

const DENIED_MESSAGE = "Akses ditolak. Hanya Admin/Storekeeper yang dapat mengelola pengguna.";

async function countOtherActiveAdmins(excludeUserId: string): Promise<number> {
  const [row] = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(users)
    .where(
      and(
        eq(users.role, "admin"),
        eq(users.isActive, true),
        ne(users.id, excludeUserId),
      ),
    );
  return row?.total ?? 0;
}

function revalidateUserPages() {
  revalidatePath("/admin/users");
  revalidatePath("/finance/users");
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

export async function createUserAction(
  input: CreateUserInput,
): Promise<UserActionResult<{ id: string }>> {
  const actor = await getAdminActor();
  if (!actor) return { ok: false, error: DENIED_MESSAGE };

  const parsed = createUserSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Periksa kembali data yang diisi.",
      fieldErrors: fieldErrorsFromZod(parsed.error),
    };
  }

  const normalized = normalizeRoleFields(parsed.data);
  if (!normalized.ok) {
    return {
      ok: false,
      error: "Periksa kembali data yang diisi.",
      fieldErrors: normalized.fieldErrors,
    };
  }
  const data = normalized.value;

  try {
    const conflicts = await findUniquenessConflicts(data.username, data.email);
    if (data.propertyId && !(await checkPropertyExists(data.propertyId))) {
      conflicts.propertyId = "Property tidak ditemukan.";
    }
    if (Object.keys(conflicts).length > 0) {
      return {
        ok: false,
        error: "Periksa kembali data yang diisi.",
        fieldErrors: conflicts,
      };
    }

    const passwordHash = await hashPassword(parsed.data.password);
    const [created] = await db
      .insert(users)
      .values({ ...data, passwordHash })
      .returning({ id: users.id });

    await recordAuditLog({
      userId: actor.id,
      userName: actor.name,
      userRole: actor.role,
      action: "user.create",
      entityType: "user",
      entityId: created.id,
      propertyId: data.propertyId,
      description: `Membuat pengguna ${data.name} (@${data.username}) dengan role ${ROLE_LABEL[data.role]}.`,
      metadata: {
        username: data.username,
        role: data.role,
        propertyId: data.propertyId,
        department: data.department,
        isActive: data.isActive,
      },
    });

    revalidateUserPages();
    return {
      ok: true,
      message: `Pengguna ${data.name} berhasil dibuat.`,
      data: { id: created.id },
    };
  } catch (error) {
    console.error("[users] create error:", error);
    if (isUniqueViolation(error)) {
      return {
        ok: false,
        error: "Username atau email sudah digunakan.",
        fieldErrors: { username: "Mungkin sudah digunakan.", email: "Mungkin sudah digunakan." },
      };
    }
    return { ok: false, error: "Gagal membuat pengguna. Coba lagi beberapa saat." };
  }
}

export async function updateUserAction(
  input: UpdateUserInput,
): Promise<UserActionResult> {
  const actor = await getAdminActor();
  if (!actor) return { ok: false, error: DENIED_MESSAGE };

  const parsed = updateUserSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Periksa kembali data yang diisi.",
      fieldErrors: fieldErrorsFromZod(parsed.error),
    };
  }

  const normalized = normalizeRoleFields(parsed.data);
  if (!normalized.ok) {
    return {
      ok: false,
      error: "Periksa kembali data yang diisi.",
      fieldErrors: normalized.fieldErrors,
    };
  }
  const data = normalized.value;
  const targetId = parsed.data.userId;

  try {
    const [target] = await db
      .select({
        id: users.id,
        name: users.name,
        username: users.username,
        role: users.role,
        isActive: users.isActive,
      })
      .from(users)
      .where(eq(users.id, targetId))
      .limit(1);

    if (!target) {
      return { ok: false, error: "Pengguna tidak ditemukan." };
    }

    if (target.id === actor.id) {
      if (data.role !== "admin") {
        return {
          ok: false,
          error: "Tidak dapat mengubah role akun sendiri.",
          fieldErrors: { role: "Role akun sendiri tidak dapat diubah." },
        };
      }
      if (!data.isActive) {
        return {
          ok: false,
          error: "Tidak dapat menonaktifkan akun sendiri.",
          fieldErrors: { isActive: "Akun sendiri tidak dapat dinonaktifkan." },
        };
      }
    }

    if (
      target.role === "admin" &&
      target.isActive &&
      (data.role !== "admin" || !data.isActive)
    ) {
      const others = await countOtherActiveAdmins(target.id);
      if (others === 0) {
        return {
          ok: false,
          error: "Minimal harus ada satu Admin/Storekeeper yang aktif.",
        };
      }
    }

    const conflicts = await findUniquenessConflicts(
      data.username,
      data.email,
      target.id,
    );
    if (data.propertyId && !(await checkPropertyExists(data.propertyId))) {
      conflicts.propertyId = "Property tidak ditemukan.";
    }
    if (Object.keys(conflicts).length > 0) {
      return {
        ok: false,
        error: "Periksa kembali data yang diisi.",
        fieldErrors: conflicts,
      };
    }

    await db.update(users).set(data).where(eq(users.id, target.id));

    if (!data.isActive) {
      await db.delete(sessions).where(eq(sessions.userId, target.id));
    }

    await recordAuditLog({
      userId: actor.id,
      userName: actor.name,
      userRole: actor.role,
      action: "user.update",
      entityType: "user",
      entityId: target.id,
      propertyId: data.propertyId,
      description: `Memperbarui pengguna ${data.name} (@${data.username}).`,
      metadata: {
        before: {
          name: target.name,
          username: target.username,
          role: target.role,
          isActive: target.isActive,
        },
        after: {
          name: data.name,
          username: data.username,
          role: data.role,
          isActive: data.isActive,
          propertyId: data.propertyId,
          department: data.department,
        },
      },
    });

    revalidateUserPages();
    return { ok: true, message: `Data ${data.name} berhasil diperbarui.` };
  } catch (error) {
    console.error("[users] update error:", error);
    if (isUniqueViolation(error)) {
      return {
        ok: false,
        error: "Username atau email sudah digunakan.",
        fieldErrors: { username: "Mungkin sudah digunakan.", email: "Mungkin sudah digunakan." },
      };
    }
    return { ok: false, error: "Gagal memperbarui pengguna. Coba lagi beberapa saat." };
  }
}

export async function resetUserPasswordAction(
  input: ResetPasswordInput,
): Promise<UserActionResult> {
  const actor = await getAdminActor();
  if (!actor) return { ok: false, error: DENIED_MESSAGE };

  const parsed = resetPasswordSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Periksa kembali password baru.",
      fieldErrors: fieldErrorsFromZod(parsed.error),
    };
  }

  try {
    const [target] = await db
      .select({
        id: users.id,
        name: users.name,
        username: users.username,
        propertyId: users.propertyId,
      })
      .from(users)
      .where(eq(users.id, parsed.data.userId))
      .limit(1);

    if (!target) return { ok: false, error: "Pengguna tidak ditemukan." };
    if (target.id === actor.id) {
      return {
        ok: false,
        error: "Reset password akun sendiri tidak tersedia di sini.",
      };
    }

    const passwordHash = await hashPassword(parsed.data.newPassword);
    await db
      .update(users)
      .set({ passwordHash })
      .where(eq(users.id, target.id));
    await db.delete(sessions).where(eq(sessions.userId, target.id));

    await recordAuditLog({
      userId: actor.id,
      userName: actor.name,
      userRole: actor.role,
      action: "user.reset_password",
      entityType: "user",
      entityId: target.id,
      propertyId: target.propertyId,
      description: `Mereset password ${target.name} (@${target.username}) dan mencabut semua sesinya.`,
    });

    revalidateUserPages();
    return {
      ok: true,
      message: `Password ${target.name} berhasil direset. Semua sesinya telah dicabut.`,
    };
  } catch (error) {
    console.error("[users] reset password error:", error);
    return { ok: false, error: "Gagal mereset password. Coba lagi beberapa saat." };
  }
}

export async function setUserActiveAction(
  input: SetUserActiveInput,
): Promise<UserActionResult> {
  const actor = await getAdminActor();
  if (!actor) return { ok: false, error: DENIED_MESSAGE };

  const parsed = setUserActiveSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "Permintaan tidak valid." };
  }

  const { userId, isActive } = parsed.data;

  try {
    const [target] = await db
      .select({
        id: users.id,
        name: users.name,
        username: users.username,
        role: users.role,
        isActive: users.isActive,
        propertyId: users.propertyId,
      })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    if (!target) return { ok: false, error: "Pengguna tidak ditemukan." };
    if (target.id === actor.id) {
      return { ok: false, error: "Tidak dapat mengubah status aktif akun sendiri." };
    }
    if (target.isActive === isActive) {
      return {
        ok: true,
        message: isActive
          ? `${target.name} sudah aktif.`
          : `${target.name} sudah nonaktif.`,
      };
    }

    if (!isActive && target.role === "admin" && target.isActive) {
      const others = await countOtherActiveAdmins(target.id);
      if (others === 0) {
        return { ok: false, error: "Minimal harus ada satu Admin/Storekeeper yang aktif." };
      }
    }

    await db.update(users).set({ isActive }).where(eq(users.id, target.id));
    if (!isActive) {
      await db.delete(sessions).where(eq(sessions.userId, target.id));
    }

    await recordAuditLog({
      userId: actor.id,
      userName: actor.name,
      userRole: actor.role,
      action: isActive ? "user.activate" : "user.deactivate",
      entityType: "user",
      entityId: target.id,
      propertyId: target.propertyId,
      description: isActive
        ? `Mengaktifkan kembali akun ${target.name} (@${target.username}).`
        : `Menonaktifkan akun ${target.name} (@${target.username}) dan mencabut semua sesinya.`,
    });

    revalidateUserPages();
    return {
      ok: true,
      message: isActive
        ? `Akun ${target.name} berhasil diaktifkan.`
        : `Akun ${target.name} berhasil dinonaktifkan.`,
    };
  } catch (error) {
    console.error("[users] set active error:", error);
    return { ok: false, error: "Gagal mengubah status akun. Coba lagi beberapa saat." };
  }
}
