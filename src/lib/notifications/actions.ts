"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";

import { db } from "@/db";
import { notifications } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth/session";
import { ROLE_HOME } from "@/lib/auth/roles";
import type { NotificationActionResult } from "./types";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function revalidateRoleLayout(role: "admin" | "finance" | "staff") {
  revalidatePath(ROLE_HOME[role], "layout");
}

export async function markNotificationReadAction(input: {
  notificationId: string;
}): Promise<NotificationActionResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Sesi berakhir. Silakan masuk kembali." };
  if (!UUID_PATTERN.test(input.notificationId)) {
    return { ok: false, error: "Notifikasi tidak valid." };
  }

  try {
    await db
      .update(notifications)
      .set({ isRead: true })
      .where(
        and(
          eq(notifications.id, input.notificationId),
          eq(notifications.userId, user.id),
        ),
      );
    revalidateRoleLayout(user.role);
    return { ok: true };
  } catch (error) {
    console.error("[notifications] mark read error:", error);
    return { ok: false, error: "Gagal menandai notifikasi." };
  }
}

export async function markAllNotificationsReadAction(): Promise<NotificationActionResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Sesi berakhir. Silakan masuk kembali." };

  try {
    await db
      .update(notifications)
      .set({ isRead: true })
      .where(
        and(
          eq(notifications.userId, user.id),
          eq(notifications.isRead, false),
        ),
      );
    revalidateRoleLayout(user.role);
    return { ok: true };
  } catch (error) {
    console.error("[notifications] mark all read error:", error);
    return { ok: false, error: "Gagal menandai semua notifikasi." };
  }
}
