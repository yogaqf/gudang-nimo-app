import "server-only";

import { desc, eq } from "drizzle-orm";

import { db } from "@/db";
import { notifications } from "@/db/schema";
import { formatDateShort } from "@/lib/format";
import type { NotificationItem } from "./types";

function formatRelativeTime(date: Date, now: Date): string {
  const diffMs = now.getTime() - date.getTime();
  if (diffMs < 60_000) return "Baru saja";
  const minutes = Math.floor(diffMs / 60_000);
  if (minutes < 60) return `${minutes} menit lalu`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} jam lalu`;
  if (hours < 48) return "Kemarin";
  return formatDateShort(date);
}

/** Notifikasi dalam aplikasi milik pengguna yang sedang login. */
export async function getNotificationsForUser(
  userId: string,
): Promise<NotificationItem[]> {
  const rows = await db
    .select({
      id: notifications.id,
      kind: notifications.kind,
      title: notifications.title,
      description: notifications.description,
      link: notifications.link,
      isRead: notifications.isRead,
      createdAt: notifications.createdAt,
    })
    .from(notifications)
    .where(eq(notifications.userId, userId))
    .orderBy(desc(notifications.createdAt), desc(notifications.id))
    .limit(20);

  const now = new Date();
  return rows.map((row) => ({
    id: row.id,
    kind: row.kind,
    title: row.title,
    description: row.description,
    link: row.link,
    isRead: row.isRead,
    time: formatRelativeTime(row.createdAt, now),
  }));
}
