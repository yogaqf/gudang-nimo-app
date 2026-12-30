"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeftRight,
  Building2,
  Boxes,
  CalendarClock,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Eye,
  Loader2,
  Package,
  Receipt,
  RotateCcw,
  ScrollText,
  Search,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Truck,
  Users,
  type LucideIcon,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { StatSummary } from "@/components/ui/stat-summary";
import { ROLE_LABEL } from "@/lib/auth/roles";
import {
  AUDIT_ACTIONS,
  AUDIT_CATEGORY_OPTIONS,
  getAuditActionInfo,
  getAuditEntityLabel,
} from "@/lib/audit/catalog";
import type {
  AuditActionDefinition,
  AuditFilterValues,
  AuditIconKey,
  AuditLogItem,
  AuditTone,
  AuditTrailPageData,
} from "@/lib/audit/types";
import { formatDateTimeShort } from "@/lib/format";
import { cn } from "@/lib/utils";

const ALL_VALUE = "all";

const AUDIT_ICONS: Record<AuditIconKey, LucideIcon> = {
  shield: ShieldCheck,
  "shield-alert": ShieldAlert,
  users: Users,
  package: Package,
  boxes: Boxes,
  clipboard: ClipboardList,
  exchange: ArrowLeftRight,
  receipt: Receipt,
  building: Building2,
  truck: Truck,
  scroll: ScrollText,
  calendar: CalendarClock,
};

const TONE_BADGE_CLASS: Record<AuditTone, string> = {
  default: "border-zinc-300 bg-zinc-100 text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
  slate: "border-zinc-300 bg-zinc-100 text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
  sky: "border-sky-300 bg-sky-50 text-sky-700 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300",
  emerald: "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300",
  amber: "border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
  red: "border-red-300 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-950/60 dark:text-red-300",
  violet: "border-violet-300 bg-violet-50 text-violet-700 dark:border-violet-800 dark:bg-violet-950/60 dark:text-violet-300",
};

const TONE_TEXT_CLASS: Record<AuditTone, string> = {
  default: "text-foreground",
  slate: "text-zinc-600 dark:text-zinc-400",
  sky: "text-sky-600 dark:text-sky-400",
  emerald: "text-emerald-600 dark:text-emerald-400",
  amber: "text-amber-600 dark:text-amber-400",
  red: "text-red-600 dark:text-red-400",
  violet: "text-violet-600 dark:text-violet-400",
};

function toDateInputValue(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatFullDateTime(iso: string): string {
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "full",
    timeStyle: "medium",
  }).format(new Date(iso));
}

function shortId(value: string | null): string {
  if (!value) return "";
  return value.length > 12 ? `${value.slice(0, 8)}…` : value;
}

function hasActiveFilters(filters: AuditFilterValues): boolean {
  return Boolean(
    filters.q ||
      filters.user ||
      filters.property ||
      filters.category ||
      filters.action ||
      filters.from ||
      filters.to,
  );
}

function buildQuery(filters: AuditFilterValues): string {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.user) params.set("user", filters.user);
  if (filters.property) params.set("property", filters.property);
  if (filters.category) params.set("category", filters.category);
  if (filters.action) params.set("action", filters.action);
  if (filters.from) params.set("from", filters.from);
  if (filters.to) params.set("to", filters.to);
  if (filters.page > 1) params.set("page", String(filters.page));
  return params.toString();
}

export function AuditTrailManager({
  data,
  mode,
}: {
  data: AuditTrailPageData;
  mode: "admin" | "finance";
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [selectedRow, setSelectedRow] = useState<AuditLogItem | null>(null);
  const [showAdvanced, setShowAdvanced] = useState(false);

  const { filters, options, rows, kpis, pagination } = data;
  const basePath =
    mode === "admin" ? "/admin/audit-trail" : "/finance/audit-trail";
  const filtersDisabled = isPending;

  const presets = useMemo(() => {
    const today = new Date();
    const sevenDaysAgo = new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate() - 6,
    );
    const thirtyDaysAgo = new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate() - 29,
    );
    return [
      {
        key: "today",
        label: "Hari ini",
        from: toDateInputValue(today),
        to: toDateInputValue(today),
      },
      {
        key: "7d",
        label: "7 hari terakhir",
        from: toDateInputValue(sevenDaysAgo),
        to: toDateInputValue(today),
      },
      {
        key: "30d",
        label: "30 hari terakhir",
        from: toDateInputValue(thirtyDaysAgo),
        to: toDateInputValue(today),
      },
      { key: "all", label: "Semua waktu", from: "", to: "" },
    ];
  }, []);

  const actionOptions = useMemo<AuditActionDefinition[]>(() => {
    if (!filters.category) return AUDIT_ACTIONS;
    return AUDIT_ACTIONS.filter((item) => item.category === filters.category);
  }, [filters.category]);

  const selectedActionInfo = selectedRow
    ? getAuditActionInfo(selectedRow.action)
    : null;
  const activeFilterCount = hasActiveFilters(filters);
  const activeAdvancedCount = [
    filters.user,
    filters.property,
    filters.category,
    filters.action,
    filters.from,
    filters.to,
  ].filter(Boolean).length;

  function navigate(next: AuditFilterValues) {
    const query = buildQuery(next);
    startTransition(() => {
      router.push(query ? `${basePath}?${query}` : basePath, { scroll: false });
    });
  }

  function updateFilters(overrides: Partial<AuditFilterValues>) {
    let nextAction = overrides.action ?? filters.action;
    if (overrides.category !== undefined) {
      if (nextAction) {
        const match = AUDIT_ACTIONS.find((item) => item.action === nextAction);
        if (
          !overrides.category ||
          !match ||
          match.category !== overrides.category
        ) {
          nextAction = "";
        }
      }
    }
    navigate({ ...filters, ...overrides, action: nextAction, page: 1 });
  }

  function resetFilters() {
    navigate({
      q: "",
      user: "",
      property: "",
      category: "",
      action: "",
      from: "",
      to: "",
      page: 1,
    });
  }

  function goToPage(page: number) {
    const safePage = Math.min(Math.max(1, page), pagination.totalPages);
    if (safePage === pagination.page) return;
    navigate({ ...filters, page: safePage });
  }

  return (
    <div className="flex flex-col gap-4 sm:gap-6">
      <Card className="gap-0 py-0">
        <CardHeader className="border-b px-4 py-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <CardTitle className="text-base">Filter Aktivitas</CardTitle>
              <CardDescription className="hidden text-xs leading-relaxed sm:block">
                Saring berdasarkan pengguna, property, jenis tindakan, aksi
                spesifik, kata kunci, dan rentang tanggal.
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              {activeFilterCount && (
                <Badge
                  variant="secondary"
                  className="hidden tabular-nums sm:inline-flex"
                >
                  {[
                    filters.q,
                    filters.user,
                    filters.property,
                    filters.category,
                    filters.action,
                    filters.from,
                    filters.to,
                  ].filter(Boolean).length}{" "}
                  filter aktif
                </Badge>
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={resetFilters}
                disabled={filtersDisabled || !activeFilterCount}
              >
                <RotateCcw />
                Reset
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="flex flex-col gap-4 p-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <form
              className="flex min-w-0 flex-col gap-1.5 sm:col-span-2"
              onSubmit={(event) => {
                event.preventDefault();
                const formData = new FormData(event.currentTarget);
                const q = String(formData.get("q") ?? "")
                  .trim()
                  .slice(0, 120);
                updateFilters({ q });
              }}
            >
              <Label
                htmlFor="audit-search"
                className="text-xs text-muted-foreground"
              >
                Cari
              </Label>
              <div className="flex gap-2">
                <Input
                  key={`search-${filters.q}`}
                  id="audit-search"
                  name="q"
                  defaultValue={filters.q}
                  placeholder="Cari deskripsi, pengguna, aksi, atau ID entitas…"
                  maxLength={120}
                  className="h-9"
                />
                <Button
                  type="submit"
                  size="sm"
                  variant="secondary"
                  className="h-9 shrink-0"
                  disabled={filtersDisabled}
                >
                  <Search />
                  Cari
                </Button>
              </div>
            </form>

            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9 justify-between sm:col-span-2 lg:hidden"
              aria-expanded={showAdvanced}
              onClick={() => setShowAdvanced((open) => !open)}
            >
              <span className="inline-flex items-center gap-2">
                <SlidersHorizontal className="size-4" />
                Filter lainnya
              </span>
              <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                {activeAdvancedCount > 0
                  ? `${activeAdvancedCount} aktif`
                  : "Pengguna, tanggal, dll."}
                <ChevronDown
                  className={cn(
                    "size-4 transition-transform",
                    showAdvanced && "rotate-180",
                  )}
                />
              </span>
            </Button>

            <div
              className={cn(
                "grid grid-cols-1 gap-3 sm:col-span-2 sm:grid-cols-2 xl:col-span-4 xl:grid-cols-4",
                !showAdvanced && "hidden lg:grid",
              )}
            >
            <div className="flex min-w-0 flex-col gap-1.5">
              <Label
                htmlFor="audit-user"
                className="text-xs text-muted-foreground"
              >
                Pengguna
              </Label>
              <Select
                value={filters.user || ALL_VALUE}
                disabled={filtersDisabled}
                onValueChange={(value) =>
                  updateFilters({ user: value === ALL_VALUE ? "" : value })
                }
              >
                <SelectTrigger id="audit-user" className="h-9 w-full">
                  <SelectValue placeholder="Semua pengguna" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL_VALUE}>Semua pengguna</SelectItem>
                  {options.users.map((user) => (
                    <SelectItem key={user.name} value={user.name}>
                      {user.name}
                      {user.role ? ` · ${ROLE_LABEL[user.role]}` : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex min-w-0 flex-col gap-1.5">
              <Label
                htmlFor="audit-property"
                className="text-xs text-muted-foreground"
              >
                Property
              </Label>
              <Select
                value={filters.property || ALL_VALUE}
                disabled={filtersDisabled}
                onValueChange={(value) =>
                  updateFilters({
                    property: value === ALL_VALUE ? "" : value,
                  })
                }
              >
                <SelectTrigger id="audit-property" className="h-9 w-full">
                  <SelectValue placeholder="Semua property" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL_VALUE}>Semua property</SelectItem>
                  {options.properties.map((property) => (
                    <SelectItem key={property.id} value={property.id}>
                      {property.code} — {property.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex min-w-0 flex-col gap-1.5">
              <Label
                htmlFor="audit-category"
                className="text-xs text-muted-foreground"
              >
                Jenis Tindakan
              </Label>
              <Select
                value={filters.category || ALL_VALUE}
                disabled={filtersDisabled}
                onValueChange={(value) =>
                  updateFilters({
                    category: value === ALL_VALUE ? "" : value,
                  })
                }
              >
                <SelectTrigger id="audit-category" className="h-9 w-full">
                  <SelectValue placeholder="Semua jenis tindakan" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL_VALUE}>
                    Semua jenis tindakan
                  </SelectItem>
                  {AUDIT_CATEGORY_OPTIONS.map((category) => (
                    <SelectItem key={category.value} value={category.value}>
                      {category.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex min-w-0 flex-col gap-1.5">
              <Label
                htmlFor="audit-action"
                className="text-xs text-muted-foreground"
              >
                Aksi
              </Label>
              <Select
                value={filters.action || ALL_VALUE}
                disabled={filtersDisabled || actionOptions.length === 0}
                onValueChange={(value) =>
                  updateFilters({ action: value === ALL_VALUE ? "" : value })
                }
              >
                <SelectTrigger id="audit-action" className="h-9 w-full">
                  <SelectValue placeholder="Semua aksi" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL_VALUE}>Semua aksi</SelectItem>
                  {actionOptions.map((item) => (
                    <SelectItem key={item.action} value={item.action}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex min-w-0 flex-col gap-1.5">
              <Label
                htmlFor="audit-from"
                className="text-xs text-muted-foreground"
              >
                Dari Tanggal
              </Label>
              <Input
                id="audit-from"
                type="date"
                value={filters.from}
                max={filters.to || undefined}
                disabled={filtersDisabled}
                onChange={(event) =>
                  updateFilters({ from: event.target.value })
                }
                className="h-9"
              />
            </div>

            <div className="flex min-w-0 flex-col gap-1.5">
              <Label
                htmlFor="audit-to"
                className="text-xs text-muted-foreground"
              >
                Sampai Tanggal
              </Label>
              <Input
                id="audit-to"
                type="date"
                value={filters.to}
                min={filters.from || undefined}
                disabled={filtersDisabled}
                onChange={(event) => updateFilters({ to: event.target.value })}
                className="h-9"
              />
            </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-muted-foreground">Periode cepat:</span>
            {presets.map((preset) => {
              const active =
                filters.from === preset.from && filters.to === preset.to;
              return (
                <Button
                  key={preset.key}
                  type="button"
                  size="sm"
                  variant={active ? "default" : "outline"}
                  className="h-7 px-2.5 text-xs"
                  disabled={filtersDisabled}
                  onClick={() =>
                    updateFilters({ from: preset.from, to: preset.to })
                  }
                >
                  {preset.label}
                </Button>
              );
            })}
            {isPending && (
              <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                <Loader2 className="size-3 animate-spin" />
                Memuat…
              </span>
            )}
          </div>
        </CardContent>
      </Card>

      <StatSummary
        stats={kpis.map((kpi) => ({
          label: kpi.label,
          value: kpi.value,
          hint: kpi.hint,
          icon: AUDIT_ICONS[kpi.icon],
          iconClass: cn("bg-muted", TONE_TEXT_CLASS[kpi.tone]),
          valueClass: TONE_TEXT_CLASS[kpi.tone],
        }))}
      />

      <Card className="gap-0 overflow-hidden py-0">
        <CardHeader className="border-b px-4 py-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <CardTitle className="text-base">Riwayat Aktivitas</CardTitle>
              <CardDescription className="text-xs leading-relaxed">
                {pagination.total === 0
                  ? "Tidak ada aktivitas yang cocok dengan filter."
                  : `Menampilkan ${pagination.from}–${pagination.to} dari ${pagination.total} aktivitas, diurutkan dari yang terbaru.`}
              </CardDescription>
            </div>
            <Badge variant="outline" className="shrink-0 tabular-nums">
              Halaman {pagination.page} / {pagination.totalPages}
            </Badge>
          </div>
        </CardHeader>
        <CardContent
          className={cn("p-0", isPending && "pointer-events-none opacity-60")}
        >
          {rows.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 px-6 py-16 text-center">
              <div className="flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
                <ScrollText className="size-5" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-medium">
                  Tidak ada aktivitas ditemukan
                </p>
                <p className="mx-auto max-w-md text-xs leading-relaxed text-muted-foreground">
                  {activeFilterCount
                    ? "Coba longgarkan filter, ubah periode, atau reset semua filter untuk melihat seluruh jejak audit."
                    : "Belum ada aktivitas yang tercatat di audit trail."}
                </p>
              </div>
              {activeFilterCount && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={resetFilters}
                >
                  <RotateCcw />
                  Reset filter
                </Button>
              )}
            </div>
          ) : (
            <>
            <div className="divide-y md:hidden">
              {rows.map((row) => {
                const info = getAuditActionInfo(row.action);
                const ActionIcon = AUDIT_ICONS[info.category.icon];
                return (
                  <button
                    key={row.id}
                    type="button"
                    onClick={() => setSelectedRow(row)}
                    className="flex w-full flex-col gap-1.5 px-4 py-3 text-left transition-colors hover:bg-muted/40"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Badge
                        variant="outline"
                        className={cn(
                          "gap-1",
                          TONE_BADGE_CLASS[info.category.tone],
                        )}
                      >
                        <ActionIcon className="size-3" />
                        {info.label}
                      </Badge>
                      <span className="shrink-0 text-[11px] text-muted-foreground tabular-nums">
                        {formatDateTimeShort(new Date(row.createdAt))}
                      </span>
                    </div>
                    <p className="line-clamp-2 text-sm leading-relaxed">
                      {row.description}
                    </p>
                    <p className="truncate text-[11px] text-muted-foreground">
                      {row.userName} ·{" "}
                      {row.userRole ? ROLE_LABEL[row.userRole] : "Sistem"}
                      {row.propertyName ? ` · ${row.propertyName}` : ""}
                    </p>
                  </button>
                );
              })}
            </div>

            <div className="hidden overflow-x-auto md:block">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="h-10 text-xs font-medium tracking-wide text-muted-foreground uppercase">
                      Waktu
                    </TableHead>
                    <TableHead className="h-10 text-xs font-medium tracking-wide text-muted-foreground uppercase">
                      Pengguna
                    </TableHead>
                    <TableHead className="h-10 text-xs font-medium tracking-wide text-muted-foreground uppercase">
                      Tindakan
                    </TableHead>
                    <TableHead className="h-10 text-xs font-medium tracking-wide text-muted-foreground uppercase">
                      Entitas
                    </TableHead>
                    <TableHead className="h-10 text-xs font-medium tracking-wide text-muted-foreground uppercase">
                      Property
                    </TableHead>
                    <TableHead className="h-10 text-xs font-medium tracking-wide text-muted-foreground uppercase">
                      Deskripsi
                    </TableHead>
                    <TableHead className="h-10 text-right text-xs font-medium tracking-wide text-muted-foreground uppercase">
                      Aksi
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((row) => {
                    const info = getAuditActionInfo(row.action);
                    const ActionIcon = AUDIT_ICONS[info.category.icon];
                    return (
                      <TableRow key={row.id} className="align-top">
                        <TableCell className="py-3 text-xs whitespace-nowrap text-muted-foreground">
                          {formatDateTimeShort(new Date(row.createdAt))}
                        </TableCell>
                        <TableCell className="py-3">
                          <div className="min-w-[140px]">
                            <p className="text-sm font-medium">
                              {row.userName}
                            </p>
                            <p className="text-[11px] text-muted-foreground">
                              {row.userRole
                                ? ROLE_LABEL[row.userRole]
                                : "Sistem"}
                            </p>
                          </div>
                        </TableCell>
                        <TableCell className="py-3">
                          <div className="flex min-w-[170px] flex-col gap-1">
                            <Badge
                              variant="outline"
                              className={cn(
                                "gap-1",
                                TONE_BADGE_CLASS[info.category.tone],
                              )}
                            >
                              <ActionIcon className="size-3" />
                              {info.label}
                            </Badge>
                            <span className="font-mono text-[10px] text-muted-foreground">
                              {row.action}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell className="py-3">
                          <div className="min-w-[110px]">
                            <p className="text-sm">
                              {getAuditEntityLabel(row.entityType)}
                            </p>
                            {row.entityId && (
                              <p
                                className="font-mono text-[10px] text-muted-foreground"
                                title={row.entityId}
                              >
                                {shortId(row.entityId)}
                              </p>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="py-3">
                          {row.propertyName ? (
                            <span className="text-sm">
                              {row.propertyName}
                            </span>
                          ) : (
                            <span className="text-sm text-muted-foreground">
                              —
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="max-w-[340px] py-3">
                          <p
                            className="line-clamp-2 text-sm leading-relaxed"
                            title={row.description}
                          >
                            {row.description}
                          </p>
                        </TableCell>
                        <TableCell className="py-3 text-right">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-8"
                            onClick={() => setSelectedRow(row)}
                          >
                            <Eye />
                            Detail
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
            </>
          )}
        </CardContent>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3">
          <p className="text-xs text-muted-foreground tabular-nums">
            {pagination.total === 0
              ? "Tidak ada aktivitas untuk ditampilkan."
              : `Menampilkan ${pagination.from}–${pagination.to} dari ${pagination.total} aktivitas`}
          </p>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => goToPage(pagination.page - 1)}
              disabled={
                filtersDisabled ||
                pagination.page <= 1 ||
                pagination.total === 0
              }
            >
              <ChevronLeft />
              Sebelumnya
            </Button>
            <span className="px-1 text-xs text-muted-foreground tabular-nums">
              {pagination.page} / {pagination.totalPages}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => goToPage(pagination.page + 1)}
              disabled={
                filtersDisabled ||
                pagination.page >= pagination.totalPages ||
                pagination.total === 0
              }
            >
              Berikutnya
              <ChevronRight />
            </Button>
          </div>
        </div>
      </Card>

      <Dialog
        open={selectedRow !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedRow(null);
        }}
      >
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
          {selectedRow && selectedActionInfo && (
            <>
              <DialogHeader>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge
                    variant="outline"
                    className={TONE_BADGE_CLASS[selectedActionInfo.category.tone]}
                  >
                    {selectedActionInfo.label}
                  </Badge>
                  <Badge variant="secondary">
                    {selectedActionInfo.category.label}
                  </Badge>
                </div>
                <DialogTitle>Detail Aktivitas</DialogTitle>
                <DialogDescription>
                  {formatFullDateTime(selectedRow.createdAt)}
                </DialogDescription>
              </DialogHeader>

              <div className="flex flex-col gap-4">
                <div className="rounded-lg border bg-muted/30 p-3 text-sm leading-relaxed">
                  {selectedRow.description}
                </div>

                <dl className="grid grid-cols-1 gap-x-4 gap-y-3 text-sm sm:grid-cols-2">
                  <div className="space-y-0.5">
                    <dt className="text-xs text-muted-foreground">Pengguna</dt>
                    <dd className="font-medium">
                      {selectedRow.userName}
                      <span className="ml-1.5 text-xs font-normal text-muted-foreground">
                        {selectedRow.userRole
                          ? ROLE_LABEL[selectedRow.userRole]
                          : "Sistem"}
                      </span>
                    </dd>
                  </div>
                  <div className="space-y-0.5">
                    <dt className="text-xs text-muted-foreground">
                      Kode Aksi
                    </dt>
                    <dd className="font-mono text-xs">{selectedRow.action}</dd>
                  </div>
                  <div className="space-y-0.5">
                    <dt className="text-xs text-muted-foreground">Entitas</dt>
                    <dd className="font-medium">
                      {getAuditEntityLabel(selectedRow.entityType)}
                      {selectedRow.entityId && (
                        <span className="block font-mono text-xs font-normal break-all text-muted-foreground">
                          {selectedRow.entityId}
                        </span>
                      )}
                    </dd>
                  </div>
                  <div className="space-y-0.5">
                    <dt className="text-xs text-muted-foreground">Property</dt>
                    <dd className="font-medium">
                      {selectedRow.propertyName ?? "—"}
                    </dd>
                  </div>
                  <div className="space-y-0.5 sm:col-span-2">
                    <dt className="text-xs text-muted-foreground">
                      Waktu (lengkap)
                    </dt>
                    <dd className="text-xs">{selectedRow.createdAt}</dd>
                  </div>
                  <div className="space-y-0.5 sm:col-span-2">
                    <dt className="text-xs text-muted-foreground">ID Log</dt>
                    <dd className="font-mono text-xs break-all text-muted-foreground">
                      {selectedRow.id}
                    </dd>
                  </div>
                </dl>

                <div className="space-y-1.5">
                  <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                    Metadata
                  </p>
                  {selectedRow.metadata &&
                  Object.keys(selectedRow.metadata).length > 0 ? (
                    <pre className="max-h-72 overflow-auto rounded-lg border bg-muted/40 p-3 font-mono text-xs leading-relaxed break-words whitespace-pre-wrap">
                      {JSON.stringify(selectedRow.metadata, null, 2)}
                    </pre>
                  ) : (
                    <p className="rounded-lg border border-dashed px-3 py-4 text-xs text-muted-foreground">
                      Tidak ada metadata tambahan untuk aktivitas ini.
                    </p>
                  )}
                </div>
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setSelectedRow(null)}
                >
                  Tutup
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
