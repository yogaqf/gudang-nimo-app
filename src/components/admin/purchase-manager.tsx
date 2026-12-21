"use client";

import { useDeferredValue, useMemo, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  Boxes,
  CalendarDays,
  Eye,
  Loader2,
  Pencil,
  Plus,
  Receipt,
  Search,
  ShoppingBag,
  Trash2,
  Wallet,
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
import { Separator } from "@/components/ui/separator";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import {
  formatCompactIDR,
  formatDateTimeShort,
  formatIDR,
  formatNumber,
} from "@/lib/format";
import {
  createPurchaseAction,
  deletePurchaseAction,
  updatePurchaseAction,
} from "@/lib/purchases/actions";
import type {
  PurchaseProductOption,
  PurchaseView,
} from "@/lib/purchases/types";
import type { PropertyOption } from "@/lib/users/types";

interface DraftLine {
  key: string;
  productId: string;
  qty: string;
  unitPrice: string;
}

function toWholeNumber(value: string): number {
  const parsed = Number(value.trim());
  return Number.isFinite(parsed) ? Math.trunc(parsed) : 0;
}

function previewMovingAverage(
  oldStock: number,
  oldAvg: number,
  qty: number,
  unitPrice: number,
): number {
  const baseStock = Math.max(0, oldStock);
  const total = baseStock + qty;
  if (total <= 0) return unitPrice;
  return Math.round((baseStock * oldAvg + qty * unitPrice) / total);
}

export function PurchaseManager({
  purchases,
  products,
  properties,
  suppliers = [],
}: {
  purchases: PurchaseView[];
  products: PurchaseProductOption[];
  properties: PropertyOption[];
  suppliers?: string[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [propertyFilter, setPropertyFilter] = useState("all");
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [detailPurchase, setDetailPurchase] = useState<PurchaseView | null>(
    null,
  );
  const [editTarget, setEditTarget] = useState<PurchaseView | null>(null);
  const [editSupplier, setEditSupplier] = useState("");
  const [editInvoice, setEditInvoice] = useState("");
  const [editNote, setEditNote] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<PurchaseView | null>(null);

  // Create purchase dialog state
  const [createOpen, setCreateOpen] = useState(false);
  const [formPropertyId, setFormPropertyId] = useState(
    properties[0]?.id ?? "",
  );
  const [supplier, setSupplier] = useState("");
  const [manualSupplierMode, setManualSupplierMode] = useState(false);
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [note, setNote] = useState("");
  const [lines, setLines] = useState<DraftLine[]>([
    { key: "line-1", productId: "", qty: "1", unitPrice: "" },
  ]);
  const [formError, setFormError] = useState<string | null>(null);

  const selectedProperty = useMemo(
    () =>
      propertyFilter === "all"
        ? null
        : properties.find((prop) => prop.id === propertyFilter) ?? null,
    [properties, propertyFilter],
  );

  const scopedPurchases = useMemo(
    () =>
      propertyFilter === "all"
        ? purchases
        : purchases.filter((item) => item.propertyId === propertyFilter),
    [purchases, propertyFilter],
  );

  const summary = useMemo(() => {
    let totalAmount = 0;
    let totalUnits = 0;
    const suppliers = new Set<string>();
    for (const p of scopedPurchases) {
      totalAmount += p.totalAmount;
      totalUnits += p.unitCount;
      suppliers.add(p.supplier.trim().toLowerCase());
    }
    return {
      count: scopedPurchases.length,
      totalAmount,
      totalUnits,
      supplierCount: suppliers.size,
    };
  }, [scopedPurchases]);

  const filteredPurchases = useMemo(() => {
    const query = deferredSearch.trim().toLowerCase();
    if (!query) return scopedPurchases;
    return scopedPurchases.filter(
      (item) =>
        item.purchaseNumber.toLowerCase().includes(query) ||
        item.supplier.toLowerCase().includes(query) ||
        (item.invoiceNumber ?? "").toLowerCase().includes(query) ||
        item.propertyName.toLowerCase().includes(query) ||
        item.createdByName.toLowerCase().includes(query),
    );
  }, [scopedPurchases, deferredSearch]);

  const formProducts = useMemo(
    () => products.filter((product) => product.propertyId === formPropertyId),
    [products, formPropertyId],
  );

  const formProductById = useMemo(
    () => new Map(formProducts.map((product) => [product.id, product])),
    [formProducts],
  );

  const draftGrandTotal = useMemo(
    () =>
      lines.reduce(
        (sum, line) =>
          sum + Math.max(0, toWholeNumber(line.qty)) * Math.max(0, toWholeNumber(line.unitPrice)),
        0,
      ),
    [lines],
  );

  function openCreateDialog() {
    const defaultProp =
      propertyFilter !== "all" ? propertyFilter : (properties[0]?.id ?? "");
    setFormPropertyId(defaultProp);
    setSupplier("");
    setManualSupplierMode(suppliers.length === 0);
    setInvoiceNumber("");
    setNote("");
    setLines([{ key: `line-${Date.now()}`, productId: "", qty: "1", unitPrice: "" }]);
    setFormError(null);
    setCreateOpen(true);
  }

  function handleChangeFormProperty(nextPropertyId: string) {
    setFormPropertyId(nextPropertyId);
    setLines([{ key: `line-${Date.now()}`, productId: "", qty: "1", unitPrice: "" }]);
    setFormError(null);
  }

  function addDraftLine() {
    setLines((prev) => [
      ...prev,
      { key: `line-${Date.now()}-${prev.length}`, productId: "", qty: "1", unitPrice: "" },
    ]);
  }

  function removeDraftLine(key: string) {
    setLines((prev) => (prev.length > 1 ? prev.filter((l) => l.key !== key) : prev));
  }

  function updateDraftLine(key: string, patch: Partial<DraftLine>) {
    setLines((prev) =>
      prev.map((line) => {
        if (line.key !== key) return line;
        const updated = { ...line, ...patch };
        if (patch.productId && !patch.unitPrice) {
          const prod = formProductById.get(patch.productId);
          if (prod && !line.unitPrice) {
            updated.unitPrice = String(prod.acquisitionPrice);
          }
        }
        return updated;
      }),
    );
    if (formError) setFormError(null);
  }

  function openEditDialog(purchase: PurchaseView) {
    setEditTarget(purchase);
    setEditSupplier(purchase.supplier);
    setEditInvoice(purchase.invoiceNumber ?? "");
    setEditNote(purchase.note);
  }

  function handleUpdatePurchase(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editTarget) return;
    startTransition(async () => {
      const result = await updatePurchaseAction({
        purchaseId: editTarget.id,
        supplier: editSupplier,
        invoiceNumber: editInvoice,
        note: editNote,
      });
      if (!result.ok) {
        toast.error("Gagal memperbarui pembelian", { description: result.error });
        return;
      }
      toast.success(result.message);
      setEditTarget(null);
      router.refresh();
    });
  }

  function handleDeletePurchase() {
    if (!deleteTarget) return;
    startTransition(async () => {
      const result = await deletePurchaseAction({ purchaseId: deleteTarget.id });
      if (!result.ok) {
        toast.error("Gagal menghapus pembelian", { description: result.error });
        return;
      }
      toast.success(result.message);
      setDeleteTarget(null);
      setDetailPurchase(null);
      router.refresh();
    });
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    const payloadItems = lines.map((line) => ({
      productId: line.productId,
      qty: toWholeNumber(line.qty),
      unitPrice: toWholeNumber(line.unitPrice),
    }));

    startTransition(async () => {
      const result = await createPurchaseAction({
        propertyId: formPropertyId,
        supplier,
        invoiceNumber,
        note,
        items: payloadItems,
      });

      if (!result.ok) {
        setFormError(result.error);
        toast.error("Gagal mencatat pembelian", { description: result.error });
        return;
      }

      toast.success(result.message);
      setCreateOpen(false);
      router.refresh();
    });
  }

  const scopeHint = selectedProperty
    ? selectedProperty.name
    : `${properties.length} property`;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1.5">
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            Pembelian &amp; Stock In · {scopeHint}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            Pembelian Barang
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
            Catat pembelian barang dari supplier untuk menambah stok gudang dan
            memperbarui Harga Perolehan rata-rata bergerak (AVG) secara otomatis.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select value={propertyFilter} onValueChange={setPropertyFilter}>
            <SelectTrigger className="w-full sm:w-52" aria-label="Filter property">
              <SelectValue placeholder="Semua property" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Semua Property</SelectItem>
              {properties.map((property) => (
                <SelectItem key={property.id} value={property.id}>
                  {property.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Button type="button" onClick={openCreateDialog}>
            <Plus />
            Catat Pembelian
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Card className="gap-0 py-4">
          <CardContent className="flex items-start justify-between gap-2 px-4">
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">Total transaksi</p>
              <p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums">
                {formatNumber(summary.count)}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                {scopeHint}
              </p>
            </div>
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-sky-100 text-sky-600 dark:bg-sky-950 dark:text-sky-400">
              <Receipt className="size-4" />
            </span>
          </CardContent>
        </Card>

        <Card className="gap-0 py-4">
          <CardContent className="flex items-start justify-between gap-2 px-4">
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">Total nilai beli</p>
              <p className="mt-1 truncate text-2xl font-semibold tracking-tight tabular-nums">
                {formatCompactIDR(summary.totalAmount)}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                Akumulasi pembelian · {scopeHint}
              </p>
            </div>
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400">
              <Wallet className="size-4" />
            </span>
          </CardContent>
        </Card>

        <Card className="gap-0 py-4">
          <CardContent className="flex items-start justify-between gap-2 px-4">
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">Total unit masuk</p>
              <p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums">
                {formatNumber(summary.totalUnits)}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                Dari pembelian · {scopeHint}
              </p>
            </div>
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-600 dark:bg-amber-950 dark:text-amber-400">
              <Boxes className="size-4" />
            </span>
          </CardContent>
        </Card>

        <Card className="gap-0 py-4">
          <CardContent className="flex items-start justify-between gap-2 px-4">
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">Supplier aktif</p>
              <p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums">
                {formatNumber(summary.supplierCount)}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                Pemasok tercatat · {scopeHint}
              </p>
            </div>
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-violet-100 text-violet-600 dark:bg-violet-950 dark:text-violet-400">
              <ShoppingBag className="size-4" />
            </span>
          </CardContent>
        </Card>
      </div>

      <Card className="gap-0 overflow-hidden py-0">
        <CardHeader className="gap-4 border-b px-4 py-5 sm:px-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <CardTitle className="flex items-center gap-2 text-base">
                <Receipt className="size-4" />
                Riwayat Pembelian
              </CardTitle>
              <CardDescription>
                Setiap transaksi pembelian otomatis menambah stok dan menghitung
                ulang Harga Perolehan (AVG).
              </CardDescription>
            </div>
            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Cari no. pembelian, supplier, nota…"
                className="h-9 pl-9"
              />
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {filteredPurchases.length === 0 ? (
            <div className="px-6 py-12 text-center text-sm text-muted-foreground">
              Belum ada transaksi pembelian pada filter ini.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table className="min-w-[820px]">
                <TableHeader>
                  <TableRow>
                    <TableHead>No. Pembelian</TableHead>
                    <TableHead>Property</TableHead>
                    <TableHead>Supplier &amp; Nota</TableHead>
                    <TableHead className="text-right">Jumlah</TableHead>
                    <TableHead className="text-right">Total Nilai</TableHead>
                    <TableHead>Petugas</TableHead>
                    <TableHead className="text-right">Tanggal</TableHead>
                    <TableHead className="text-right">Aksi</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredPurchases.map((purchase) => (
                    <TableRow key={purchase.id}>
                      <TableCell className="font-mono text-xs font-medium">
                        {purchase.purchaseNumber}
                      </TableCell>
                      <TableCell>
                        <Badge variant="secondary" className="text-[11px]">
                          {purchase.propertyCode}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <p className="text-sm font-medium">
                          {purchase.supplier}
                        </p>
                        {purchase.invoiceNumber && (
                          <p className="font-mono text-[11px] text-muted-foreground">
                            Nota: {purchase.invoiceNumber}
                          </p>
                        )}
                      </TableCell>
                      <TableCell className="text-right text-xs text-muted-foreground tabular-nums">
                        {purchase.itemCount} produk ·{" "}
                        {formatNumber(purchase.unitCount)} unit
                      </TableCell>
                      <TableCell className="text-right font-semibold tabular-nums">
                        {formatIDR(purchase.totalAmount)}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {purchase.createdByName}
                      </TableCell>
                      <TableCell className="text-right text-xs text-muted-foreground whitespace-nowrap">
                        <span className="inline-flex items-center gap-1">
                          <CalendarDays className="size-3.5" />
                          {formatDateTimeShort(new Date(purchase.createdAt))}
                        </span>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="inline-flex items-center justify-end gap-1">
                          <Button
                            variant="outline"
                            size="xs"
                            onClick={() => setDetailPurchase(purchase)}
                          >
                            <Eye />
                            Detail
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-xs"
                            onClick={() => openEditDialog(purchase)}
                            aria-label={`Edit ${purchase.purchaseNumber}`}
                          >
                            <Pencil className="size-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-xs"
                            className="text-muted-foreground hover:text-destructive"
                            onClick={() => setDeleteTarget(purchase)}
                            aria-label={`Hapus ${purchase.purchaseNumber}`}
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Create Purchase Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Catat Pembelian (Stock In)</DialogTitle>
            <DialogDescription>
              Stok gudang akan bertambah dan Harga Perolehan (AVG) dihitung ulang
              otomatis per produk.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="purchase-property">
                  Property tujuan <span className="text-destructive">*</span>
                </Label>
                <Select
                  value={formPropertyId}
                  onValueChange={handleChangeFormProperty}
                >
                  <SelectTrigger id="purchase-property">
                    <SelectValue placeholder="Pilih property" />
                  </SelectTrigger>
                  <SelectContent>
                    {properties.map((property) => (
                      <SelectItem key={property.id} value={property.id}>
                        {property.name} ({property.code})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="purchase-supplier">
                    Supplier <span className="text-destructive">*</span>
                  </Label>
                  {manualSupplierMode && suppliers.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setManualSupplierMode(false);
                        setSupplier("");
                      }}
                      className="text-[11px] font-medium text-primary hover:underline"
                    >
                      Pilih dari daftar
                    </button>
                  )}
                </div>

                {!manualSupplierMode && suppliers.length > 0 ? (
                  <Select
                    value={supplier}
                    onValueChange={(value) => {
                      if (value === "__manual__") {
                        setManualSupplierMode(true);
                        setSupplier("");
                      } else {
                        setSupplier(value);
                      }
                      if (formError) setFormError(null);
                    }}
                  >
                    <SelectTrigger id="purchase-supplier">
                      <SelectValue placeholder="Pilih supplier…" />
                    </SelectTrigger>
                    <SelectContent>
                      {suppliers.map((name) => (
                        <SelectItem key={name} value={name}>
                          {name}
                        </SelectItem>
                      ))}
                      <SelectItem value="__manual__">
                        + Ketik nama supplier lain…
                      </SelectItem>
                    </SelectContent>
                  </Select>
                ) : (
                  <Input
                    id="purchase-supplier"
                    value={supplier}
                    onChange={(event) => {
                      setSupplier(event.target.value);
                      if (formError) setFormError(null);
                    }}
                    placeholder={
                      suppliers.length === 0
                        ? "Belum ada di Daftar Supplier — ketik nama supplier"
                        : "Ketik nama supplier"
                    }
                  />
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="purchase-invoice">
                  No. Nota / Faktur (opsional)
                </Label>
                <Input
                  id="purchase-invoice"
                  value={invoiceNumber}
                  onChange={(event) => setInvoiceNumber(event.target.value)}
                  placeholder="Contoh: INV-2026-0091"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="purchase-note">Catatan (opsional)</Label>
                <Textarea
                  id="purchase-note"
                  rows={1}
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  placeholder="Keterangan penerimaan barang…"
                />
              </div>
            </div>

            <Separator />

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium">Daftar Barang Dibeli</p>
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  onClick={addDraftLine}
                >
                  <Plus />
                  Tambah Baris
                </Button>
              </div>

              <div className="space-y-2.5">
                {lines.map((line) => {
                  const selectedProd = formProductById.get(line.productId);
                  const qtyNum = Math.max(0, toWholeNumber(line.qty));
                  const priceNum = Math.max(0, toWholeNumber(line.unitPrice));
                  const lineTotal = qtyNum * priceNum;
                  const newAvg =
                    selectedProd && qtyNum > 0
                      ? previewMovingAverage(
                          selectedProd.stock,
                          selectedProd.acquisitionPrice,
                          qtyNum,
                          priceNum,
                        )
                      : null;

                  return (
                    <div
                      key={line.key}
                      className="space-y-2 rounded-xl border bg-muted/20 p-3"
                    >
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                        <div className="sm:col-span-6">
                          <Label className="text-[11px] text-muted-foreground">
                            Produk
                          </Label>
                          <Select
                            value={line.productId}
                            onValueChange={(value) =>
                              updateDraftLine(line.key, { productId: value })
                            }
                          >
                            <SelectTrigger className="mt-1 h-9">
                              <SelectValue placeholder="Pilih produk…" />
                            </SelectTrigger>
                            <SelectContent>
                              {formProducts.map((product) => (
                                <SelectItem key={product.id} value={product.id}>
                                  {product.emoji} {product.name} ({product.sku})
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>

                        <div className="sm:col-span-2">
                          <Label className="text-[11px] text-muted-foreground">
                            Qty
                          </Label>
                          <Input
                            type="number"
                            min={1}
                            value={line.qty}
                            onChange={(event) =>
                              updateDraftLine(line.key, {
                                qty: event.target.value,
                              })
                            }
                            className="mt-1 h-9 tabular-nums"
                          />
                        </div>

                        <div className="sm:col-span-3">
                          <Label className="text-[11px] text-muted-foreground">
                            Harga Beli / unit (Rp)
                          </Label>
                          <Input
                            type="number"
                            min={0}
                            value={line.unitPrice}
                            onChange={(event) =>
                              updateDraftLine(line.key, {
                                unitPrice: event.target.value,
                              })
                            }
                            placeholder="0"
                            className="mt-1 h-9 tabular-nums"
                          />
                        </div>

                        <div className="flex items-end justify-end sm:col-span-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            disabled={lines.length === 1}
                            onClick={() => removeDraftLine(line.key)}
                            aria-label="Hapus baris"
                            className="text-muted-foreground hover:text-destructive"
                          >
                            <Trash2 className="size-4" />
                          </Button>
                        </div>
                      </div>

                      {selectedProd && (
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                          <span>
                            Stok: {formatNumber(selectedProd.stock)}{" "}
                            {selectedProd.unit} · AVG saat ini:{" "}
                            <span className="font-medium text-foreground">
                              {formatIDR(selectedProd.acquisitionPrice)}
                            </span>
                            {newAvg !== null && (
                              <>
                                {" "}
                                → AVG baru:{" "}
                                <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                                  {formatIDR(newAvg)}
                                </span>
                              </>
                            )}
                          </span>
                          <span className="font-medium text-foreground tabular-nums">
                            Subtotal: {formatIDR(lineTotal)}
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between rounded-xl bg-muted/60 px-4 py-3 text-sm">
              <span className="font-medium">Total Pembelian</span>
              <span className="text-lg font-semibold tabular-nums">
                {formatIDR(draftGrandTotal)}
              </span>
            </div>

            {formError && (
              <p className="text-xs font-medium text-destructive">{formError}</p>
            )}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={isPending}
                onClick={() => setCreateOpen(false)}
              >
                Batal
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending && <Loader2 className="animate-spin" />}
                Simpan Pembelian
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Detail Dialog */}
      <Dialog
        open={Boolean(detailPurchase)}
        onOpenChange={(open) => {
          if (!open) setDetailPurchase(null);
        }}
      >
        <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-lg">
          {detailPurchase && (
            <>
              <DialogHeader>
                <DialogTitle className="font-mono text-base">
                  {detailPurchase.purchaseNumber}
                </DialogTitle>
                <DialogDescription>
                  {detailPurchase.propertyName} ({detailPurchase.propertyCode})
                </DialogDescription>
              </DialogHeader>

              <div className="grid grid-cols-2 gap-3 rounded-xl border bg-muted/30 p-3 text-xs">
                <div>
                  <p className="text-muted-foreground">Supplier</p>
                  <p className="mt-0.5 font-medium">
                    {detailPurchase.supplier}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground">No. Nota / Faktur</p>
                  <p className="mt-0.5 font-medium">
                    {detailPurchase.invoiceNumber || "—"}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground">Petugas</p>
                  <p className="mt-0.5 font-medium">
                    {detailPurchase.createdByName}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground">Tanggal</p>
                  <p className="mt-0.5 font-medium">
                    {formatDateTimeShort(new Date(detailPurchase.createdAt))}
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-sm font-medium">Rincian Barang</p>
                <div className="divide-y rounded-xl border">
                  {detailPurchase.items.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center gap-3 p-3 text-sm"
                    >
                      <span
                        aria-hidden
                        className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-lg"
                      >
                        {item.emoji}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium">
                          {item.productName}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {item.sku} · AVG: {formatIDR(item.avgBefore)} →{" "}
                          <span className="font-medium text-foreground">
                            {formatIDR(item.avgAfter)}
                          </span>
                        </p>
                      </div>
                      <div className="shrink-0 text-right text-xs">
                        <p className="font-medium tabular-nums">
                          {formatIDR(item.lineTotal)}
                        </p>
                        <p className="text-muted-foreground tabular-nums">
                          {item.qty} {item.unit} × {formatIDR(item.unitPrice)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex items-center justify-between rounded-xl bg-muted/60 px-3 py-2.5 text-sm">
                  <span className="font-medium">Total Pembelian</span>
                  <span className="text-base font-semibold tabular-nums">
                    {formatIDR(detailPurchase.totalAmount)}
                  </span>
                </div>
              </div>

              {detailPurchase.note && (
                <div className="space-y-1 text-xs">
                  <p className="font-medium">Catatan</p>
                  <p className="rounded-xl border bg-muted/30 p-3 text-muted-foreground">
                    {detailPurchase.note}
                  </p>
                </div>
              )}

              <DialogFooter className="gap-2">
                <Button
                  type="button"
                  variant="destructive"
                  disabled={isPending}
                  onClick={() => setDeleteTarget(detailPurchase)}
                >
                  <Trash2 />
                  Hapus
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={isPending}
                  onClick={() => {
                    const target = detailPurchase;
                    setDetailPurchase(null);
                    openEditDialog(target);
                  }}
                >
                  <Pencil />
                  Edit
                </Button>
                <Button
                  variant="outline"
                  onClick={() => setDetailPurchase(null)}
                >
                  Tutup
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Edit Purchase Dialog */}
      <Dialog
        open={Boolean(editTarget)}
        onOpenChange={(open) => {
          if (!open) setEditTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          {editTarget && (
            <>
              <DialogHeader>
                <DialogTitle>Edit {editTarget.purchaseNumber}</DialogTitle>
                <DialogDescription>
                  Perbarui informasi supplier, nomor nota/faktur, atau catatan
                  pembelian.
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleUpdatePurchase} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="edit-purchase-supplier">
                    Supplier <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="edit-purchase-supplier"
                    value={editSupplier}
                    onChange={(event) => setEditSupplier(event.target.value)}
                    disabled={isPending}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="edit-purchase-invoice">
                    No. Nota / Faktur
                  </Label>
                  <Input
                    id="edit-purchase-invoice"
                    value={editInvoice}
                    onChange={(event) => setEditInvoice(event.target.value)}
                    disabled={isPending}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="edit-purchase-note">Catatan</Label>
                  <Textarea
                    id="edit-purchase-note"
                    rows={2}
                    value={editNote}
                    onChange={(event) => setEditNote(event.target.value)}
                    disabled={isPending}
                  />
                </div>
                <DialogFooter>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={isPending}
                    onClick={() => setEditTarget(null)}
                  >
                    Batal
                  </Button>
                  <Button type="submit" disabled={isPending}>
                    {isPending && <Loader2 className="animate-spin" />}
                    Simpan Perubahan
                  </Button>
                </DialogFooter>
              </form>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Delete Purchase Confirmation */}
      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          {deleteTarget && (
            <>
              <DialogHeader>
                <DialogTitle>
                  Hapus Pembelian {deleteTarget.purchaseNumber}?
                </DialogTitle>
                <DialogDescription>
                  Stok produk dari pembelian ini akan dikurangi kembali dan Harga
                  Perolehan (AVG) dikembalikan ke nilai sebelum transaksi.
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  disabled={isPending}
                  onClick={() => setDeleteTarget(null)}
                >
                  Batal
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  disabled={isPending}
                  onClick={handleDeletePurchase}
                >
                  {isPending && <Loader2 className="animate-spin" />}
                  Ya, Hapus Pembelian
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
