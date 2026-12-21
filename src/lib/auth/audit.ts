import "server-only";

import { db } from "@/db";
import { auditLogs } from "@/db/schema";
import type { Role } from "@/lib/types";

export interface AuditEntry {
  userId?: string | null;
  userName: string;
  userRole?: Role | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  description: string;
  metadata?: Record<string, unknown>;
}

/** Catat aktivitas ke audit_logs. Kegagalan logging tidak menggagalkan aksi utama. */
export async function recordAuditLog(entry: AuditEntry): Promise<void> {
  try {
    await db.insert(auditLogs).values({
      userId: entry.userId ?? null,
      userName: entry.userName,
      userRole: entry.userRole ?? null,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId ?? null,
      description: entry.description,
      metadata: entry.metadata ?? null,
    });
  } catch (error) {
    console.error("[audit] gagal mencatat audit log:", error);
  }
}
