import type { NotificationKind } from "@/lib/types";

export interface NotificationItem {
  id: string;
  kind: NotificationKind;
  title: string;
  description: string;
  link: string | null;
  isRead: boolean;
  time: string;
}

export type NotificationActionResult =
  | { ok: true }
  | { ok: false; error: string };
