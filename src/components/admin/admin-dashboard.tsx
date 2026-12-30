"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeftRight,
  ArrowUpRight,
  Boxes,
  CheckCircle2,
  ClipboardCheck,
  FileBarChart,
  Loader2,
  PackageCheck,
  PackageX,
  Plus,
  ScrollText,
  TriangleAlert,
} from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
import {
  formatCompactIDR,
  formatDateTimeShort,
  formatIDR,
  formatNumber,
} from "@/lib/format";
import {
  BORROWING_ACTIVE_STATUSES,
  type BorrowingView,
} from "@/lib/borrowing/types";
import { MOVEMENT_TYPE_CLASS } from "@/lib/inventory/style";
import type { InventoryOverview } from "@/lib/inventory/types";
import { BORROWING_STATUS_CLASS, SR_STATUS_CLASS } from "@/lib/status";
import {
  completeStoreRequestAction,
  processStoreRequestAction,
} from "@/lib/store-requests/actions";
import type { StoreRequestView } from "@/lib/store-requests/types";
import { cn } from "@/lib/utils";

export function AdminDashboard({
  inventory,
  requests,
  borrowings,
}: {
  inventory: InventoryOverview;
  requests: StoreRequestView[];
  borrowings: BorrowingView[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [propertyScope, setPropertyScope] = useState("all");

  const scopedProducts = useMemo(
    () =>
      propertyScope === "all"
        ? inventory.products
        : inventory.products.filter(
            (product) => product.propertyId === propertyScope,
          ),
    [inventory.products, propertyScope],
  );

  const scopedRequests = useMemo(
    () =>
      propertyScope === "all"
        ? requests
        : requests.filter((request) => request.propertyId === propertyScope),
    [requests, propertyScope],
  );

  const scopedMovements = useMemo(
    () =>
      propertyScope === "all"
        ? inventory.movements
        : inventory.movements.filter(
            (movement) => movement.propertyId === propertyScope,
          ),
    [inventory.movements, propertyScope],
  );

  const scopedPropertySummaries = useMemo(
    () =>
      propertyScope === "all"
        ? inventory.propertySummaries
        : inventory.propertySummaries.filter(
            (summary) => summary.propertyId === propertyScope,
          ),
    [inventory.propertySummaries, propertyScope],
  );

  const lowStockCount = useMemo(
    () =>
      scopedProducts.filter(
        (product) => product.stock > 0 && product.stock <= product.minStock,
      ).length,
    [scopedProducts],
  );

  const outOfStockCount = useMemo(
    () => scopedProducts.filter((product) => product.stock <= 0).length,
    [scopedProducts],
  );

  const alertProducts = useMemo(
    () =>
      scopedProducts
        .filter((product) => product.stock <= product.minStock)
        .sort((a, b) => a.stock - b.stock)
        .slice(0, 6),
    [scopedProducts],
  );

  const prepareQueue = useMemo(
    () =>
      scopedRequests.filter(
        (request) =>
          request.status === "Approved" || request.status === "Processing",
      ),
    [scopedRequests],
  );

  const selectedProperty = useMemo(
    () =>
      propertyScope === "all"
        ? null
        : inventory.propertySummaries.find(
            (prop) => prop.propertyId === propertyScope,
          ) ?? null,
    [inventory.propertySummaries, propertyScope],
  );

  const scopeLabel = selectedProperty?.propertyName ?? "Semua Property";

  const scopedBorrowings = useMemo(
    () =>
      selectedProperty
        ? borrowings.filter(
            (borrowing) =>
              borrowing.fromPropertyId === selectedProperty.propertyId ||
              borrowing.toPropertyId === selectedProperty.propertyId,
          )
        : borrowings,
    [borrowings, selectedProperty],
  );

  const activeBorrowings = scopedBorrowings.filter(
    (borrowing) =>
      borrowing.status !== "Settled" && borrowing.status !== "Rejected",
  );

  function handleProcess(sr: StoreRequestView) {
    startTransition(async () => {
      const result = await processStoreRequestAction({ requestId: sr.id });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(result.message);
      router.refresh();
    });
  }

  function handleComplete(sr: StoreRequestView) {
    startTransition(async () => {
      const result = await completeStoreRequestAction({ requestId: sr.id });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(result.message);
      router.refresh();
    });
  }

  const stats = [
    {
      label: "Stok menipis",
      value: lowStockCount,
      hint: `Mencapai batas minimum · ${scopeLabel}`,
      icon: TriangleAlert,
      iconClass:
        "bg-amber-100 text-amber-600 dark:bg-amber-950 dark:text-amber-400",
    },
    {
      label: "Stok habis",
      value: outOfStockCount,
      hint: `Perlu restock segera · ${scopeLabel}`,
      icon: PackageX,
      iconClass: "bg-red-100 text-red-600 dark:bg-red-950 dark:text-red-400",
    },
    {
      label: "SR perlu disiapkan",
      value: prepareQueue.length,
      hint: `Sudah disetujui Finance · ${scopeLabel}`,
      icon: PackageCheck,
      iconClass: "bg-sky-100 text-sky-600 dark:bg-sky-950 dark:text-sky-400",
    },
    {
      label: "Peminjaman aktif",
      value: activeBorrowings.length,
      hint: `Belum lunas / belum kembali · ${scopeLabel}`,
      icon: ArrowLeftRight,
      iconClass:
        "bg-violet-100 text-violet-600 dark:bg-violet-950 dark:text-violet-400",
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1.5">
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            Admin / Storekeeper · {scopeLabel}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            Dashboard Operasional
          </h1>
          <p className="text-sm text-muted-foreground">
            Ringkasan stok, Store Request yang perlu disiapkan, dan aktivitas
            gudang seluruh property.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select value={propertyScope} onValueChange={setPropertyScope}>
            <SelectTrigger className="w-48" aria-label="Filter property">
              <SelectValue placeholder="Semua property" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Semua Property</SelectItem>
              {inventory.propertySummaries.map((prop) => (
                <SelectItem key={prop.propertyId} value={prop.propertyId}>
                  {prop.propertyName}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button variant="outline" asChild>
            <Link href="/admin/inventory">
              <Boxes />
              Persediaan
            </Link>
          </Button>
          <Button variant="outline" asChild>
            <Link href="/admin/reports">
              <FileBarChart />
              Lihat Laporan
            </Link>
          </Button>
          <Button variant="outline" asChild>
            <Link href="/admin/audit-trail">
              <ScrollText />
              Audit Trail
            </Link>
          </Button>
          <Button asChild>
            <Link href="/admin/products">
              <Plus />
              Kelola Produk
            </Link>
          </Button>
        </div>
      </div>

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((stat) => (
          <Card key={stat.label} className="gap-4">
            <CardHeader>
              <CardDescription>{stat.label}</CardDescription>
              <CardTitle className="text-3xl tabular-nums">
                {stat.value}
              </CardTitle>
              <CardAction>
                <div
                  className={cn(
                    "flex size-9 items-center justify-center rounded-xl",
                    stat.iconClass,
                  )}
                >
                  <stat.icon className="size-4" />
                </div>
              </CardAction>
            </CardHeader>
            <CardContent>
              <p className="text-xs text-muted-foreground">{stat.hint}</p>
            </CardContent>
          </Card>
        ))}
      </section>

      <section className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Card className="min-w-0 gap-4 xl:col-span-2">
          <CardHeader>
            <CardTitle>Stok Menipis &amp; Habis</CardTitle>
            <CardDescription>
              Produk aktif yang mencapai atau di bawah minimum stok seluruh
              property.
            </CardDescription>
            <CardAction>
              <Button variant="ghost" size="sm" asChild>
                <Link href="/admin/inventory">
                  Lihat semua
                  <ArrowUpRight />
                </Link>
              </Button>
            </CardAction>
          </CardHeader>
          <CardContent>
            {alertProducts.length === 0 ? (
              <div className="rounded-xl border border-dashed px-6 py-10 text-center text-sm text-muted-foreground">
                Semua produk berada di atas batas stok minimum.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Produk</TableHead>
                      <TableHead className="text-right">Stok</TableHead>
                      <TableHead className="text-right">Min.</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Aksi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {alertProducts.map((product) => {
                      const out = product.stock <= 0;
                      return (
                        <TableRow key={product.id}>
                          <TableCell>
                            <div className="flex items-center gap-2.5">
                              <span
                                aria-hidden
                                className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-lg"
                              >
                                {product.emoji}
                              </span>
                              <div className="min-w-0">
                                <p className="truncate text-sm font-medium">
                                  {product.name}
                                </p>
                                <p className="font-mono text-[11px] text-muted-foreground">
                                  {product.sku} · {product.propertyCode}
                                </p>
                              </div>
                            </div>
                          </TableCell>
                          <TableCell
                            className={cn(
                              "text-right font-medium tabular-nums",
                              out && "text-destructive",
                            )}
                          >
                            {formatNumber(product.stock)} {product.unit}
                          </TableCell>
                          <TableCell className="text-right text-muted-foreground tabular-nums">
                            {formatNumber(product.minStock)}
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant="outline"
                              className={
                                out
                                  ? "border-red-300 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-950/60 dark:text-red-300"
                                  : "border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                              }
                            >
                              {out ? "Stok habis" : "Stok menipis"}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right">
                            <Button variant="outline" size="xs" asChild>
                              <Link href="/admin/inventory">Restock</Link>
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="gap-4">
          <CardHeader>
            <CardTitle>SR Siap Disiapkan</CardTitle>
            <CardDescription>
              Sudah disetujui Finance. Proses lalu selesaikan saat diserahkan.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {prepareQueue.length === 0 ? (
              <div className="rounded-xl border border-dashed px-4 py-8 text-center text-xs text-muted-foreground">
                Tidak ada Store Request yang perlu disiapkan saat ini.
              </div>
            ) : (
              prepareQueue.slice(0, 4).map((request) => (
                <div
                  key={request.id}
                  className="flex flex-col gap-3 rounded-xl border p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-mono text-xs font-medium">
                        {request.requestNumber}
                      </p>
                      <p className="mt-0.5 truncate text-sm font-medium">
                        {request.department || "—"} · {request.requesterName}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {request.propertyCode} · {request.itemCount} produk ·{" "}
                        {request.unitCount} unit · {formatIDR(request.total)}
                      </p>
                    </div>
                    <Badge
                      variant="outline"
                      className={SR_STATUS_CLASS[request.status]}
                    >
                      {request.status}
                    </Badge>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex -space-x-1.5">
                      {request.items.slice(0, 5).map((item) => (
                        <span
                          key={item.id}
                          title={item.name}
                          className="flex size-7 items-center justify-center rounded-full border bg-background text-sm"
                        >
                          {item.emoji}
                        </span>
                      ))}
                    </div>
                    {request.status === "Approved" ? (
                      <Button
                        type="button"
                        size="xs"
                        disabled={isPending}
                        onClick={() => handleProcess(request)}
                      >
                        {isPending ? (
                          <Loader2 className="animate-spin" />
                        ) : (
                          <PackageCheck />
                        )}
                        Mulai Proses
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        size="xs"
                        disabled={isPending}
                        onClick={() => handleComplete(request)}
                      >
                        {isPending ? (
                          <Loader2 className="animate-spin" />
                        ) : (
                          <CheckCircle2 />
                        )}
                        Selesai
                      </Button>
                    )}
                  </div>
                </div>
              ))
            )}
            <Button variant="ghost" size="sm" className="w-full" asChild>
              <Link href="/admin/store-requests">
                <ClipboardCheck />
                Kelola semua Store Request
              </Link>
            </Button>
          </CardContent>
        </Card>
      </section>

      <section className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Card className="gap-4 xl:col-span-2">
          <CardHeader>
            <CardTitle>Pergerakan Stok Terbaru</CardTitle>
            <CardDescription>
              Semua transaksi tercatat sebagai riwayat yang tidak dihapus.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {scopedMovements.length === 0 ? (
              <div className="rounded-xl border border-dashed px-6 py-10 text-center text-sm text-muted-foreground">
                Belum ada riwayat pergerakan stok.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Produk</TableHead>
                      <TableHead>Tipe</TableHead>
                      <TableHead className="text-right">Qty</TableHead>
                      <TableHead>Property</TableHead>
                      <TableHead className="text-right">Waktu</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {scopedMovements.map((movement) => (
                      <TableRow key={movement.id}>
                        <TableCell>
                          <p className="text-sm font-medium">
                            {movement.productName}
                          </p>
                          <p className="font-mono text-[11px] text-muted-foreground">
                            {movement.productSku} · {movement.performedByName}
                          </p>
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={MOVEMENT_TYPE_CLASS[movement.type]}
                          >
                            {movement.type}
                          </Badge>
                        </TableCell>
                        <TableCell
                          className={cn(
                            "text-right font-medium tabular-nums",
                            movement.quantity > 0
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-red-600 dark:text-red-400",
                          )}
                        >
                          {movement.quantity > 0 ? "+" : ""}
                          {formatNumber(movement.quantity)}
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {movement.propertyName}
                        </TableCell>
                        <TableCell className="text-right text-xs text-muted-foreground whitespace-nowrap">
                          {formatDateTimeShort(new Date(movement.createdAt))}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="gap-4">
          <CardHeader>
            <CardTitle>Ringkasan per Property</CardTitle>
            <CardDescription>Kondisi stok dan nilai persediaan.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {scopedPropertySummaries.map((summary) => {
              const pendingSr = scopedRequests.filter(
                (req) =>
                  req.propertyId === summary.propertyId &&
                  (req.status === "Waiting Approval" ||
                    req.status === "Approved" ||
                    req.status === "Processing"),
              ).length;
              return (
                <div key={summary.propertyId} className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">
                        {summary.propertyName}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {summary.propertyCode} ·{" "}
                        {formatCompactIDR(summary.inventoryValue)}
                      </p>
                    </div>
                    <Badge variant="outline" className="shrink-0">
                      {pendingSr} SR aktif
                    </Badge>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="flex items-center justify-between rounded-lg bg-amber-50 px-2.5 py-1.5 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300">
                      <span>Menipis</span>
                      <span className="font-semibold tabular-nums">
                        {summary.lowStockCount}
                      </span>
                    </div>
                    <div className="flex items-center justify-between rounded-lg bg-red-50 px-2.5 py-1.5 text-red-700 dark:bg-red-950/50 dark:text-red-300">
                      <span>Habis</span>
                      <span className="font-semibold tabular-nums">
                        {summary.outOfStockCount}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      </section>

      <section>
        <Card className="gap-4">
          <CardHeader>
            <CardTitle>Peminjaman Antar-Property</CardTitle>
            <CardDescription>
              Peminjaman barang antar-property terbaru dan sisa kewajiban yang
              harus dikembalikan dengan jenis dan jumlah yang sama.
            </CardDescription>
            <CardAction>
              <Button variant="ghost" size="sm" asChild>
                <Link href="/admin/borrowing">
                  Kelola peminjaman
                  <ArrowUpRight />
                </Link>
              </Button>
            </CardAction>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>No. Transaksi</TableHead>
                    <TableHead>Pemberi → Peminjam</TableHead>
                    <TableHead>Produk</TableHead>
                    <TableHead className="text-right">Sisa Kewajiban</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Nilai</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {scopedBorrowings.length === 0 && (
                    <TableRow>
                      <TableCell
                        colSpan={6}
                        className="py-8 text-center text-sm text-muted-foreground"
                      >
                        Belum ada transaksi peminjaman.
                      </TableCell>
                    </TableRow>
                  )}
                  {scopedBorrowings.map((borrowing) => {
                    const dispatched =
                      BORROWING_ACTIVE_STATUSES.includes(borrowing.status) ||
                      borrowing.status === "Settled";
                    const remaining = borrowing.remainingUnitCount;
                    const pendingVerify = borrowing.pendingVerifyUnitCount;
                    const firstItem = borrowing.items[0];
                    return (
                      <TableRow key={borrowing.id}>
                        <TableCell className="font-mono text-xs font-medium whitespace-nowrap">
                          {borrowing.borrowingNumber}
                        </TableCell>
                        <TableCell className="text-sm">
                          <span className="font-medium">
                            {borrowing.fromPropertyName}
                          </span>
                          <span className="mx-1.5 text-muted-foreground">→</span>
                          <span className="text-muted-foreground">
                            {borrowing.toPropertyName}
                          </span>
                        </TableCell>
                        <TableCell>
                          <p className="text-sm">
                            {firstItem?.productName ?? "—"}
                            {borrowing.itemCount > 1 && (
                              <span className="text-xs text-muted-foreground">
                                {" "}
                                +{borrowing.itemCount - 1} produk
                              </span>
                            )}
                          </p>
                          <p className="font-mono text-[11px] text-muted-foreground">
                            {firstItem?.sku ?? "-"} · {borrowing.unitCount} unit
                          </p>
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {dispatched ? (
                            <span
                              className={cn(
                                "font-medium",
                                remaining > 0
                                  ? "text-orange-600 dark:text-orange-400"
                                  : pendingVerify > 0
                                    ? "text-violet-600 dark:text-violet-400"
                                    : "text-emerald-600 dark:text-emerald-400",
                              )}
                            >
                              {remaining > 0
                                ? `${formatNumber(remaining)} unit`
                                : pendingVerify > 0
                                  ? `${formatNumber(pendingVerify)} unit menunggu verifikasi`
                                  : "Lunas"}
                            </span>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={BORROWING_STATUS_CLASS[borrowing.status]}
                          >
                            {borrowing.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatIDR(borrowing.total)}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
