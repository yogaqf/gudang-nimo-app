// ---------------------------------------------------------------------------
// Tipe bersama untuk modul Audit Trail (aman dipakai server & client)
// ---------------------------------------------------------------------------

import type { Role } from "@/lib/types";

export type AuditCategoryId =
  | "auth"
  | "user"
  | "product"
  | "inventory"
  | "store-request"
  | "borrowing"
  | "purchase"
  | "property"
  | "supplier"
  | "system";

export type AuditTone =
  | "default"
  | "sky"
  | "emerald"
  | "amber"
  | "red"
  | "violet"
  | "slate";

export type AuditIconKey =
  | "shield"
  | "shield-alert"
  | "users"
  | "package"
  | "boxes"
  | "clipboard"
  | "exchange"
  | "receipt"
  | "building"
  | "truck"
  | "scroll"
  | "calendar";

export interface AuditCategoryDefinition {
  id: AuditCategoryId;
  label: string;
  description: string;
  tone: AuditTone;
  icon: AuditIconKey;
}

export interface AuditActionDefinition {
  action: string;
  label: string;
  category: AuditCategoryId;
}

/** Nilai filter audit trail ("" berarti semua). */
export interface AuditFilterValues {
  q: string;
  user: string;
  property: string;
  category: string;
  action: string;
  from: string;
  to: string;
  page: number;
}

export interface AuditUserOption {
  name: string;
  role: Role | null;
}

export interface AuditPropertyOption {
  id: string;
  name: string;
  code: string;
}

export interface AuditFilterOptions {
  users: AuditUserOption[];
  properties: AuditPropertyOption[];
}

export interface AuditLogItem {
  id: string;
  createdAt: string;
  userName: string;
  userRole: Role | null;
  action: string;
  entityType: string;
  entityId: string | null;
  propertyId: string | null;
  propertyName: string | null;
  description: string;
  metadata: Record<string, unknown> | null;
}

export interface AuditKpi {
  label: string;
  value: string;
  hint?: string;
  tone: AuditTone;
  icon: AuditIconKey;
}

export interface AuditPagination {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  from: number;
  to: number;
}

export interface AuditTrailPageData {
  filters: AuditFilterValues;
  options: AuditFilterOptions;
  rows: AuditLogItem[];
  kpis: AuditKpi[];
  pagination: AuditPagination;
}
