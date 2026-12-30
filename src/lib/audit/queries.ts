import "server-only";

import {
  and,
  asc,
  desc,
  eq,
  gte,
  ilike,
  inArray,
  lte,
  or,
  sql,
  type SQL,
} from "drizzle-orm";

import { db } from "@/db";
import { auditLogs, properties } from "@/db/schema";
import { requireRoles } from "@/lib/auth/dal";
import { formatNumber } from "@/lib/format";
import {
  AUDIT_ACTIONS,
  getAuditActionsByCategory,
  isAuditCategoryId,
  isKnownAuditAction,
} from "./catalog";
import type {
  AuditFilterValues,
  AuditKpi,
  AuditLogItem,
  AuditPropertyOption,
  AuditTrailPageData,
  AuditUserOption,
} from "./types";

type RawSearchParams = Record<string, string | string[] | undefined>;

const PAGE_SIZE = 25;
const MAX_PAGE = 10_000;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function firstParam(raw: RawSearchParams, key: string): string {
  const value = raw[key];
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value[0] ?? "";
  return "";
}

function normalizeAll(value: string): string {
  const trimmed = value.trim();
  if (trimmed === "" || trimmed === "all" || trimmed === "__all__") return "";
  return trimmed;
}

function parseDateOnly(value: string, endOfDay: boolean): Date | null {
  if (!DATE_PATTERN.test(value)) return null;
  const [year, month, day] = value.split("-").map(Number);
  const date = endOfDay
    ? new Date(year, month - 1, day, 23, 59, 59, 999)
    : new Date(year, month - 1, day, 0, 0, 0, 0);
  if (Number.isNaN(date.getTime())) return null;
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }
  return date;
}

function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}

function parsePage(value: string): number {
  if (!/^\d+$/.test(value)) return 1;
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed < 1) return 1;
  return Math.min(parsed, MAX_PAGE);
}

interface ParsedFilters extends AuditFilterValues {
  fromDate: Date | null;
  toDate: Date | null;
}

function buildConditions(filters: ParsedFilters): SQL[] {
  const conditions: SQL[] = [];

  if (filters.q) {
    const pattern = `%${escapeLikePattern(filters.q)}%`;
    const searchCondition = or(
      ilike(auditLogs.description, pattern),
      ilike(auditLogs.userName, pattern),
      ilike(auditLogs.entityType, pattern),
      ilike(auditLogs.action, pattern),
      ilike(auditLogs.entityId, pattern),
    );
    if (searchCondition) conditions.push(searchCondition);
  }

  if (filters.user) {
    conditions.push(eq(auditLogs.userName, filters.user));
  }

  if (filters.property) {
    conditions.push(eq(auditLogs.propertyId, filters.property));
  }

  if (filters.category && isAuditCategoryId(filters.category)) {
    const actions = getAuditActionsByCategory(filters.category).map(
      (item) => item.action,
    );
    if (actions.length > 0) {
      conditions.push(inArray(auditLogs.action, actions));
    } else {
      conditions.push(sql`false`);
    }
  }

  if (filters.action) {
    conditions.push(eq(auditLogs.action, filters.action));
  }

  if (filters.fromDate) {
    conditions.push(gte(auditLogs.createdAt, filters.fromDate));
  }
  if (filters.toDate) {
    conditions.push(lte(auditLogs.createdAt, filters.toDate));
  }

  return conditions;
}

/** Normalisasi nilai filter dari URL; nilai tidak valid diabaikan dengan aman. */
function parseFilters(raw: RawSearchParams): ParsedFilters {
  let category = normalizeAll(firstParam(raw, "category"));
  let action = normalizeAll(firstParam(raw, "action"));
  let property = normalizeAll(firstParam(raw, "property"));
  let from = firstParam(raw, "from").trim();
  let to = firstParam(raw, "to").trim();
  const q = firstParam(raw, "q").trim().slice(0, 120);
  const user = normalizeAll(firstParam(raw, "user")).slice(0, 120);

  if (category && !isAuditCategoryId(category)) category = "";
  if (action && !isKnownAuditAction(action)) action = "";
  if (category && action) {
    const match = AUDIT_ACTIONS.find((item) => item.action === action);
    if (match && match.category !== category) action = "";
  }
  if (property && !UUID_PATTERN.test(property)) property = "";

  if (!parseDateOnly(from, false)) from = "";
  if (!parseDateOnly(to, true)) to = "";
  if (from && to && from > to) {
    const swap = from;
    from = to;
    to = swap;
  }

  return {
    q,
    user,
    property,
    category,
    action,
    from,
    to,
    page: parsePage(firstParam(raw, "page")),
    fromDate: from ? parseDateOnly(from, false) : null,
    toDate: to ? parseDateOnly(to, true) : null,
  };
}

/** Data halaman Audit Trail (khusus Admin/Storekeeper dan Finance). */
export async function getAuditTrailPageData(
  raw: RawSearchParams,
): Promise<AuditTrailPageData> {
  await requireRoles(["admin", "finance"]);

  const parsed = parseFilters(raw);

  const propertyList: AuditPropertyOption[] = await db
    .select({
      id: properties.id,
      name: properties.name,
      code: properties.code,
    })
    .from(properties)
    .orderBy(asc(properties.name));

  const property = propertyList.some((item) => item.id === parsed.property)
    ? parsed.property
    : "";
  const finalFilters: ParsedFilters = { ...parsed, property };

  const conditions = buildConditions(finalFilters);
  const where = conditions.length > 0 ? and(...conditions) : undefined;

  const now = new Date();
  const todayStart = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    0,
    0,
    0,
    0,
  );
  const todayEnd = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    23,
    59,
    59,
    999,
  );

  const [summaryRows, userRows] = await Promise.all([
    db
      .select({
        total: sql<number>`count(*)::int`,
        today: sql<number>`(count(*) filter (where ${auditLogs.createdAt} >= ${todayStart} and ${auditLogs.createdAt} <= ${todayEnd}))::int`,
        failed: sql<number>`(count(*) filter (where ${auditLogs.action} in ('auth.login_failed', 'auth.login_blocked')))::int`,
        users: sql<number>`count(distinct ${auditLogs.userName})::int`,
      })
      .from(auditLogs)
      .where(where),
    db
      .select({
        name: auditLogs.userName,
        role: auditLogs.userRole,
        count: sql<number>`count(*)::int`,
      })
      .from(auditLogs)
      .groupBy(auditLogs.userName, auditLogs.userRole)
      .orderBy(desc(sql`count(*)`), asc(auditLogs.userName)),
  ]);

  const summary = summaryRows[0] ?? { total: 0, today: 0, failed: 0, users: 0 };
  const total = summary.total;

  const userOptionMap = new Map<string, AuditUserOption>();
  for (const row of userRows) {
    if (!userOptionMap.has(row.name)) {
      userOptionMap.set(row.name, { name: row.name, role: row.role });
    }
  }
  const userList = Array.from(userOptionMap.values()).sort((a, b) =>
    a.name.localeCompare(b.name, "id-ID"),
  );

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(parsed.page, totalPages);
  finalFilters.page = page;

  const rows = await db
    .select({
      id: auditLogs.id,
      createdAt: auditLogs.createdAt,
      userName: auditLogs.userName,
      userRole: auditLogs.userRole,
      action: auditLogs.action,
      entityType: auditLogs.entityType,
      entityId: auditLogs.entityId,
      propertyId: auditLogs.propertyId,
      propertyName: properties.name,
      description: auditLogs.description,
      metadata: auditLogs.metadata,
    })
    .from(auditLogs)
    .leftJoin(properties, eq(auditLogs.propertyId, properties.id))
    .where(where)
    .orderBy(desc(auditLogs.createdAt), desc(auditLogs.id))
    .limit(PAGE_SIZE)
    .offset((page - 1) * PAGE_SIZE);

  const items: AuditLogItem[] = rows.map((row) => ({
    ...row,
    createdAt: row.createdAt.toISOString(),
  }));

  const kpis: AuditKpi[] = [
    {
      label: "Total Aktivitas",
      value: formatNumber(total),
      hint: "Sesuai filter aktif",
      tone: "sky",
      icon: "scroll",
    },
    {
      label: "Aktivitas Hari Ini",
      value: formatNumber(summary.today),
      hint: "Dalam cakupan filter",
      tone: "emerald",
      icon: "calendar",
    },
    {
      label: "Login Gagal",
      value: formatNumber(summary.failed),
      hint: "Login gagal & diblokir",
      tone: summary.failed > 0 ? "red" : "default",
      icon: "shield-alert",
    },
    {
      label: "Pengguna Terlibat",
      value: formatNumber(summary.users),
      hint: "Pengguna unik",
      tone: "violet",
      icon: "users",
    },
  ];

  const publicFilters: AuditFilterValues = {
    q: finalFilters.q,
    user: finalFilters.user,
    property: finalFilters.property,
    category: finalFilters.category,
    action: finalFilters.action,
    from: finalFilters.from,
    to: finalFilters.to,
    page,
  };

  return {
    filters: publicFilters,
    options: {
      users: userList,
      properties: propertyList,
    },
    rows: items,
    kpis,
    pagination: {
      page,
      pageSize: PAGE_SIZE,
      total,
      totalPages,
      from: total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1,
      to: Math.min(page * PAGE_SIZE, total),
    },
  };
}
