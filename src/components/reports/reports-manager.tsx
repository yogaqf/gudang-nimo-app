"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowDownToLine,
  ArrowLeftRight,
  ArrowUpFromLine,
  Boxes,
  CalendarRange,
  ClipboardList,
  FileDown,
  FileSpreadsheet,
  Flame,
  HandCoins,
  Landmark,
  Loader2,
  RotateCcw,
  Search,
  SlidersHorizontal,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { StatSummary } from "@/components/ui/stat-summary";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDateTimeShort, formatNumber } from "@/lib/format";
import { REPORT_CATEGORY_ORDER } from "@/lib/reports/catalog";
import { exportReportToPdf, exportReportToXlsx } from "@/lib/reports/export";
import {
  formatReportCellValue,
  formatReportFooterCell,
} from "@/lib/reports/format";
import type {
  ReportAlign,
  ReportFilterValues,
  ReportIconKey,
  ReportTable,
  ReportTone,
  ReportsPageData,
} from "@/lib/reports/types";
import { cn } from "@/lib/utils";

const ALL_VALUE = "all";

const REPORT_ICONS: Record<ReportIconKey, LucideIcon> = {
  boxes: Boxes,
  landmark: Landmark,
  inbound: ArrowDownToLine,
  outbound: ArrowUpFromLine,
  sliders: SlidersHorizontal,
  clipboard: ClipboardList,
  flame: Flame,
  calendar: CalendarRange,
  exchange: ArrowLeftRight,
  coins: HandCoins,
};

const KPI_TONE_CLASS: Record<ReportTone, string> = {
  default: "text-foreground",
  emerald: "text-emerald-600 dark:text-emerald-400",
  amber: "text-amber-600 dark:text-amber-400",
  red: "text-red-600 dark:text-red-400",
  violet: "text-violet-600 dark:text-violet-400",
  sky: "text-sky-600 dark:text-sky-400",
};

function alignClass(align?: ReportAlign): string {
  if (align === "right") return "text-right tabular-nums";
  if (align === "center") return "text-center";
  return "";
}

function toDateInputValue(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function buildQueryString(
  reportId: string,
  filters: ReportFilterValues,
): string {
  const params = new URLSearchParams();
  params.set("report", reportId);
  if (filters.property) params.set("property", filters.property);
  if (filters.category) params.set("category", filters.category);
  if (filters.department) params.set("department", filters.department);
  if (filters.status) params.set("status", filters.status);
  if (filters.from) params.set("from", filters.from);
  if (filters.to) params.set("to", filters.to);
  return params.toString();
}

function hasActiveFilters(filters: ReportFilterValues): boolean {
  return Boolean(
    filters.property ||
      filters.category ||
      filters.department ||
      filters.status ||
      filters.from ||
      filters.to,
  );
}

function ReportTableView({
  table,
  emptyLabel,
}: {
  table: ReportTable;
  emptyLabel?: string;
}) {
  if (table.rows.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 px-4 py-14 text-center">
        <div className="flex size-10 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <Search className="size-4" />
        </div>
        <p className="text-sm font-medium">Tidak ada data</p>
        <p className="max-w-sm text-xs leading-relaxed text-muted-foreground">
          {emptyLabel ??
            "Belum ada data yang cocok dengan filter yang dipilih. Coba ubah atau reset filter."}
        </p>
      </div>
    );
  }

  const [firstColumn, ...restColumns] = table.columns;

  return (
    <>
      {/* Tampilan mobile: daftar kartu ringkas tanpa scroll horizontal */}
      <div className="divide-y md:hidden">
        {table.rows.map((row, rowIndex) => (
          <div key={rowIndex} className="space-y-2 px-4 py-3">
            <p className="text-sm font-medium">
              {formatReportCellValue(firstColumn, row[firstColumn.key] ?? null)}
            </p>
            {restColumns.length > 0 && (
              <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
                {restColumns.map((column) => (
                  <div key={column.key} className="min-w-0">
                    <dt className="text-[10px] tracking-wide text-muted-foreground uppercase">
                      {column.label}
                    </dt>
                    <dd
                      className={cn(
                        "font-medium break-words",
                        column.align === "right" && "tabular-nums",
                      )}
                    >
                      {formatReportCellValue(column, row[column.key] ?? null)}
                    </dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
        ))}
        {table.footer && restColumns.length > 0 && (
          <div className="space-y-2 bg-muted/40 px-4 py-3">
            <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              {table.footerLabel ?? "Total"}
            </p>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
              {restColumns.map((column, index) => (
                <div key={column.key} className="min-w-0">
                  <dt className="text-[10px] tracking-wide text-muted-foreground uppercase">
                    {column.label}
                  </dt>
                  <dd className="font-semibold tabular-nums break-words">
                    {formatReportFooterCell(table, column, index + 1)}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        )}
      </div>

      <div className="hidden overflow-x-auto md:block">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              {table.columns.map((column) => (
                <TableHead
                  key={column.key}
                  className={cn(
                    "h-10 text-xs font-medium tracking-wide text-muted-foreground uppercase",
                    alignClass(column.align),
                  )}
                >
                  {column.label}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {table.rows.map((row, rowIndex) => (
              <TableRow key={rowIndex}>
                {table.columns.map((column, columnIndex) => (
                  <TableCell
                    key={column.key}
                    className={cn(
                      "py-2.5 text-sm",
                      columnIndex === 0 && "font-medium",
                      alignClass(column.align),
                    )}
                  >
                    {formatReportCellValue(column, row[column.key] ?? null)}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
          {table.footer && (
            <TableFooter>
              <TableRow className="hover:bg-transparent">
                {table.columns.map((column, columnIndex) => (
                  <TableCell
                    key={column.key}
                    className={cn(
                      "py-2.5 text-sm font-semibold",
                      alignClass(column.align),
                    )}
                  >
                    {formatReportFooterCell(table, column, columnIndex)}
                  </TableCell>
                ))}
              </TableRow>
            </TableFooter>
          )}
        </Table>
      </div>
    </>
  );
}

function ReportTableCard({
  title,
  description,
  table,
  generatedAt,
  emptyLabel,
}: {
  title: string;
  description?: string;
  table: ReportTable;
  generatedAt?: string;
  emptyLabel?: string;
}) {
  return (
    <Card className="gap-0 overflow-hidden py-0">
      <CardHeader className="border-b px-4 py-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <CardTitle className="text-base">{title}</CardTitle>
            {description && (
              <CardDescription className="text-xs leading-relaxed">
                {description}
              </CardDescription>
            )}
          </div>
          <Badge variant="outline" className="shrink-0 tabular-nums">
            {formatNumber(table.rows.length)} baris
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        <ReportTableView table={table} emptyLabel={emptyLabel} />
      </CardContent>
      {generatedAt && (
        <div className="border-t px-4 py-2.5 text-[11px] text-muted-foreground">
          Dibuat {formatDateTimeShort(new Date(generatedAt))} · data langsung
          dari database
        </div>
      )}
    </Card>
  );
}

export function ReportsManager({
  data,
  mode,
}: {
  data: ReportsPageData;
  mode: "admin" | "finance";
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [exporting, setExporting] = useState<"xlsx" | "pdf" | null>(null);

  const { definition, result, filters, filterOptions } = data;
  const basePath = mode === "admin" ? "/admin/reports" : "/finance/reports";

  const presets = useMemo(() => {
    const today = new Date();
    const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
    const thirtyDaysAgo = new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate() - 29,
    );
    return [
      {
        key: "month",
        label: "Bulan ini",
        from: toDateInputValue(monthStart),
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

  const filtersActive = hasActiveFilters(filters);

  function navigate(nextReportId: string, nextFilters: ReportFilterValues) {
    const query = buildQueryString(nextReportId, nextFilters);
    startTransition(() => {
      router.push(`${basePath}?${query}`, { scroll: false });
    });
  }

  function updateFilters(overrides: Partial<ReportFilterValues>) {
    navigate(definition.id, { ...filters, ...overrides });
  }

  function resetFilters() {
    navigate(definition.id, {
      property: "",
      category: "",
      department: "",
      status: "",
      from: "",
      to: "",
    });
  }

  function selectReport(reportId: string) {
    if (reportId === definition.id) return;
    navigate(reportId, {
      property: "",
      category: "",
      department: "",
      status: "",
      from: "",
      to: "",
    });
  }

  async function handleExport(kind: "xlsx" | "pdf") {
    setExporting(kind);
    try {
      if (kind === "xlsx") {
        await exportReportToXlsx(result);
      } else {
        await exportReportToPdf(result);
      }
      toast.success(
        `Laporan ${kind === "xlsx" ? "Excel" : "PDF"} berhasil diunduh.`,
      );
    } catch (error) {
      console.error("[reports] gagal export:", error);
      toast.error("Gagal membuat file export. Coba beberapa saat lagi.");
    } finally {
      setExporting(null);
    }
  }

  const filtersDisabled = isPending;
  const statusLabelText = definition.statusLabel ?? "Status";
  const statusLabelLower =
    statusLabelText.charAt(0).toLowerCase() + statusLabelText.slice(1);

  return (
    <div className="flex flex-col gap-4 sm:gap-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1 sm:space-y-1.5">
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            Laporan &amp; Export
          </p>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            {mode === "admin"
              ? "Laporan Operasional & Keuangan"
              : "Laporan Keuangan & Operasional"}
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
            Sepuluh laporan operasional dan keuangan lintas property dengan
            filter dinamis, siap diunduh sebagai Excel atau PDF.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="gap-1.5"
            disabled={exporting !== null || isPending}
            onClick={() => handleExport("xlsx")}
          >
            {exporting === "xlsx" ? (
              <Loader2 className="animate-spin" />
            ) : (
              <FileSpreadsheet />
            )}
            {exporting === "xlsx" ? "Menyiapkan…" : "Export Excel"}
          </Button>
          <Button
            type="button"
            size="sm"
            className="gap-1.5"
            disabled={exporting !== null || isPending}
            onClick={() => handleExport("pdf")}
          >
            {exporting === "pdf" ? (
              <Loader2 className="animate-spin" />
            ) : (
              <FileDown />
            )}
            {exporting === "pdf" ? "Menyiapkan…" : "Export PDF"}
          </Button>
        </div>
      </div>

      <div className="grid gap-4 sm:gap-6 lg:grid-cols-[250px_minmax(0,1fr)]">
        <aside className="hidden lg:sticky lg:top-20 lg:block lg:self-start">
          <Card className="gap-0 py-0">
            <CardHeader className="border-b px-4 py-3">
              <CardTitle className="text-sm">Jenis Laporan</CardTitle>
              <CardDescription className="text-xs">
                Pilih laporan untuk ditampilkan dan diekspor.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-3 p-2.5">
              {REPORT_CATEGORY_ORDER.map((category) => {
                const reports = data.catalog.filter(
                  (item) => item.category === category,
                );
                if (reports.length === 0) return null;
                return (
                  <div key={category} className="flex flex-col gap-0.5">
                    <p className="px-2 py-1 text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
                      {category}
                    </p>
                    {reports.map((report) => {
                      const Icon = REPORT_ICONS[report.icon];
                      const active = report.id === definition.id;
                      return (
                        <button
                          key={report.id}
                          type="button"
                          disabled={isPending}
                          onClick={() => selectReport(report.id)}
                          aria-current={active ? "page" : undefined}
                          className={cn(
                            "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm transition-colors",
                            active
                              ? "bg-primary font-medium text-primary-foreground"
                              : "text-muted-foreground hover:bg-muted hover:text-foreground",
                          )}
                        >
                          <Icon className="size-4 shrink-0" />
                          <span className="truncate">{report.shortTitle}</span>
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </aside>

        <section
          className={cn(
            "flex min-w-0 flex-col gap-4 transition-opacity sm:gap-5",
            isPending && "pointer-events-none opacity-60",
          )}
        >
          <div className="flex flex-col gap-1.5 lg:hidden">
            <Label
              htmlFor="report-mobile-select"
              className="text-xs text-muted-foreground"
            >
              Jenis Laporan
            </Label>
            <Select
              value={definition.id}
              disabled={isPending}
              onValueChange={selectReport}
            >
              <SelectTrigger id="report-mobile-select" className="h-10 w-full">
                <SelectValue placeholder="Pilih laporan" />
              </SelectTrigger>
              <SelectContent>
                {data.catalog.map((report) => (
                  <SelectItem key={report.id} value={report.id}>
                    {report.category} · {report.shortTitle}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="secondary">{result.category}</Badge>
              <span className="text-xs text-muted-foreground">
                Periode: {result.periodLabel}
              </span>
              {isPending && (
                <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                  <Loader2 className="size-3 animate-spin" />
                  Memuat…
                </span>
              )}
            </div>
            <h2 className="text-xl font-semibold tracking-tight">
              {result.title}
            </h2>
            <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">
              {result.description}
            </p>
          </div>

          <Card className="gap-0 py-0">
            <CardContent className="flex flex-col gap-3 p-4">
              <div className="flex flex-wrap items-end gap-3">
                {definition.filters.includes("property") && (
                  <div className="flex min-w-[170px] flex-1 flex-col gap-1.5">
                    <Label
                      htmlFor="report-property"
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
                      <SelectTrigger id="report-property" className="h-9 w-full">
                        <SelectValue placeholder="Semua property" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={ALL_VALUE}>
                          Semua property
                        </SelectItem>
                        {filterOptions.properties.map((property) => (
                          <SelectItem key={property.id} value={property.id}>
                            {property.code} — {property.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}

                {definition.filters.includes("category") && (
                  <div className="flex min-w-[160px] flex-1 flex-col gap-1.5">
                    <Label
                      htmlFor="report-category"
                      className="text-xs text-muted-foreground"
                    >
                      Kategori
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
                      <SelectTrigger id="report-category" className="h-9 w-full">
                        <SelectValue placeholder="Semua kategori" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={ALL_VALUE}>
                          Semua kategori
                        </SelectItem>
                        {filterOptions.categories.map((category) => (
                          <SelectItem key={category.id} value={category.id}>
                            {category.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}

                {definition.filters.includes("department") && (
                  <div className="flex min-w-[160px] flex-1 flex-col gap-1.5">
                    <Label
                      htmlFor="report-department"
                      className="text-xs text-muted-foreground"
                    >
                      Departemen
                    </Label>
                    <Select
                      value={filters.department || ALL_VALUE}
                      disabled={filtersDisabled}
                      onValueChange={(value) =>
                        updateFilters({
                          department: value === ALL_VALUE ? "" : value,
                        })
                      }
                    >
                      <SelectTrigger
                        id="report-department"
                        className="h-9 w-full"
                      >
                        <SelectValue placeholder="Semua departemen" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={ALL_VALUE}>
                          Semua departemen
                        </SelectItem>
                        {filterOptions.departments.map((department) => (
                          <SelectItem key={department} value={department}>
                            {department}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}

                {definition.filters.includes("status") &&
                  definition.statusOptions && (
                    <div className="flex min-w-[160px] flex-1 flex-col gap-1.5">
                      <Label
                        htmlFor="report-status"
                        className="text-xs text-muted-foreground"
                      >
                        {definition.statusLabel ?? "Status"}
                      </Label>
                      <Select
                        value={filters.status || ALL_VALUE}
                        disabled={filtersDisabled}
                        onValueChange={(value) =>
                          updateFilters({
                            status: value === ALL_VALUE ? "" : value,
                          })
                        }
                      >
                        <SelectTrigger id="report-status" className="h-9 w-full">
                          <SelectValue
                            placeholder={`Semua ${statusLabelLower}`}
                          />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value={ALL_VALUE}>
                            Semua {statusLabelLower}
                          </SelectItem>
                          {definition.statusOptions.map((option) => (
                            <SelectItem key={option.value} value={option.value}>
                              {option.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )}

                {definition.filters.includes("period") && (
                  <div className="flex min-w-[260px] flex-[1.5] flex-col gap-1.5">
                    <Label className="text-xs text-muted-foreground">
                      Periode
                    </Label>
                    <div className="flex items-center gap-2">
                      <Input
                        id="report-from"
                        type="date"
                        aria-label="Tanggal mulai"
                        value={filters.from}
                        disabled={filtersDisabled}
                        onChange={(event) =>
                          updateFilters({ from: event.target.value })
                        }
                        className="h-9"
                      />
                      <span className="text-xs text-muted-foreground">s/d</span>
                      <Input
                        id="report-to"
                        type="date"
                        aria-label="Tanggal akhir"
                        value={filters.to}
                        disabled={filtersDisabled}
                        onChange={(event) =>
                          updateFilters({ to: event.target.value })
                        }
                        className="h-9"
                      />
                    </div>
                  </div>
                )}

                {filtersActive && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-9 gap-1.5 text-muted-foreground"
                    disabled={filtersDisabled}
                    onClick={resetFilters}
                  >
                    <RotateCcw className="size-3.5" />
                    Reset filter
                  </Button>
                )}
              </div>

              {definition.filters.includes("period") && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-muted-foreground">
                    Cepat:
                  </span>
                  {presets.map((preset) => {
                    const active =
                      filters.from === preset.from && filters.to === preset.to;
                    return (
                      <button
                        key={preset.key}
                        type="button"
                        disabled={filtersDisabled}
                        onClick={() =>
                          updateFilters({
                            from: preset.from,
                            to: preset.to,
                          })
                        }
                        className={cn(
                          "rounded-full border px-2.5 py-1 text-[11px] transition-colors disabled:opacity-50",
                          active
                            ? "border-primary bg-primary text-primary-foreground"
                            : "bg-background text-muted-foreground hover:bg-muted hover:text-foreground",
                        )}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          <StatSummary
            stats={result.kpis.map((kpi) => ({
              label: kpi.label,
              value: kpi.value,
              hint: kpi.hint,
              valueClass: KPI_TONE_CLASS[kpi.tone ?? "default"],
            }))}
          />

          <ReportTableCard
            title="Tabel Laporan"
            description={result.filterSummary.join(" · ")}
            table={result.table}
            generatedAt={result.generatedAt}
          />

          {result.secondary && (
            <ReportTableCard
              title={result.secondary.title}
              description={result.secondary.description}
              table={result.secondary.table}
            />
          )}

          {result.note && (
            <p className="text-xs leading-relaxed text-muted-foreground">
              Catatan: {result.note}
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
