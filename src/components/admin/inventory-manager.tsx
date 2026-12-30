"use client";

import { useDeferredValue, useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Boxes,
  CircleCheck,
  ClipboardList,
  Info,
  Layers,
  Loader2,
  PackageMinus,
  PackagePlus,
  Scale,
  Search,
  TriangleAlert,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";

import { ProductThumb } from "@/components/product-thumb";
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
import { StatSummary } from "@/components/ui/stat-summary";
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
  formatNumber,
} from "@/lib/format";
import {
  stockAdjustmentAction,
  stockInAction,
  stockOutAction,
} from "@/lib/inventory/actions";
import {
  MOVEMENT_TYPE_CLASS,
  MOVEMENT_TYPES,
} from "@/lib/inventory/style";
import type {
  InventoryProductOption,
  InventorySummary,
  PropertyStockSummary,
  StockFieldErrors,
  StockMovementRow,
} from "@/lib/inventory/types";
import type { MovementType } from "@/lib/types";
import { cn } from "@/lib/utils";

type MovementMode = "in" | "out" | "adjust";

const MOVEMENT_MODE_COPY: Record<
  MovementMode,
  { title: string; description: string; submit: string }
> = {
  in: {
    title: "Stock In",
    description:
      "Catat barang masuk ke gudang property. Stok produk otomatis bertambah dan tersimpan di riwayat Stock Movement.",
    submit: "Catat Stock In",
  },
  out: {
    title: "Stock Out",
    description:
      "Catat pengeluaran barang manual. Jumlah tidak boleh melebihi stok tersedia dan alasan wajib diisi.",
    submit: "Catat Stock Out",
  },
  adjust: {
    title: "Penyesuaian Stok (Adjustment)",
    description:
      "Masukkan stok fisik hasil hitung. Sistem mencatat stok sebelum, sesudah, selisih, alasan, petugas, dan waktu.",
    submit: "Simpan Penyesuaian",
  },
};

const LOW_BADGE_CLASS =
  "border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300";
const OUT_BADGE_CLASS =
  "border-red-300 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-950/60 dark:text-red-300";

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return <p className="text-xs text-destructive">{message}</p>;
}

function toWholeNumber(value: string): number {
  const trimmed = value.trim();
  if (!trimmed) return 0;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? Math.trunc(parsed) : 0;
}

function formatSignedQuantity(value: number): string {
  return `${value > 0 ? "+" : ""}${formatNumber(value)}`;
}

export function InventoryManager({
  summary,
  products,
  movements,
  propertySummaries = [],
  initialRestockProductId,
}: {
  summary: InventorySummary;
  products: InventoryProductOption[];
  movements: StockMovementRow[];
  propertySummaries?: PropertyStockSummary[];
  initialRestockProductId?: string | null;
}) {
  const router = useRouter();

  const initialRestockProduct = initialRestockProductId
    ? products.find((product) => product.id === initialRestockProductId)
    : undefined;

  // Filter riwayat pergerakan stok
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [typeFilter, setTypeFilter] = useState<"all" | MovementType>("all");
  const [propertyFilter, setPropertyFilter] = useState<string>("all");

  // Dialog Stock In / Stock Out / Adjustment
  const [mode, setMode] = useState<MovementMode | null>(
    initialRestockProduct ? "in" : null,
  );
  const [dialogPropertyId, setDialogPropertyId] = useState(
    initialRestockProduct?.propertyId ?? "",
  );
  const [productId, setProductId] = useState(initialRestockProduct?.id ?? "");
  const [quantity, setQuantity] = useState("");
  const [actualStock, setActualStock] = useState("");
  const [supplier, setSupplier] = useState("");
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<StockFieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const productProperties = useMemo(() => {
    const map = new Map<string, { id: string; name: string; code: string }>();
    for (const product of products) {
      if (!map.has(product.propertyId)) {
        map.set(product.propertyId, {
          id: product.propertyId,
          name: product.propertyName,
          code: product.propertyCode,
        });
      }
    }
    return [...map.values()];
  }, [products]);

  const scopedProducts = useMemo(
    () =>
      propertyFilter === "all"
        ? products
        : products.filter((product) => product.propertyId === propertyFilter),
    [products, propertyFilter],
  );

  const selectedProperty = useMemo(
    () =>
      propertyFilter === "all"
        ? null
        : productProperties.find((prop) => prop.id === propertyFilter) ?? null,
    [productProperties, propertyFilter],
  );

  const scopedSummary = useMemo(() => {
    if (propertyFilter === "all") return summary;
    const propSummary = propertySummaries.find(
      (item) => item.propertyId === propertyFilter,
    );
    let totalStockUnits = 0;
    let lowStockCount = 0;
    let outOfStockCount = 0;
    for (const product of scopedProducts) {
      totalStockUnits += product.stock;
      if (product.stock <= 0) outOfStockCount += 1;
      else if (product.stock <= product.minStock) lowStockCount += 1;
    }
    return {
      totalActiveProducts: scopedProducts.length,
      totalStockUnits,
      inventoryValue: propSummary?.inventoryValue ?? 0,
      lowStockCount,
      outOfStockCount,
    };
  }, [propertyFilter, summary, propertySummaries, scopedProducts]);

  const lowStockProducts = useMemo(
    () =>
      scopedProducts
        .filter((product) => product.stock <= product.minStock)
        .sort(
          (a, b) =>
            a.stock - b.stock ||
            a.propertyName.localeCompare(b.propertyName) ||
            a.name.localeCompare(b.name),
        ),
    [scopedProducts],
  );

  const filteredMovements = useMemo(() => {
    const query = deferredSearch.trim().toLowerCase();
    return movements.filter((movement) => {
      if (typeFilter !== "all" && movement.type !== typeFilter) return false;
      if (
        propertyFilter !== "all" &&
        movement.propertyId !== propertyFilter
      ) {
        return false;
      }
      if (!query) return true;
      return [
        movement.productName,
        movement.productSku,
        movement.propertyName,
        movement.propertyCode,
        movement.type,
        movement.note,
        movement.performedByName,
        movement.referenceNumber ?? "",
      ].some((value) => value.toLowerCase().includes(query));
    });
  }, [movements, deferredSearch, typeFilter, propertyFilter]);

  const hasMovementFilters =
    search.trim() !== "" || typeFilter !== "all" || propertyFilter !== "all";

  const dialogProducts = useMemo(
    () =>
      products.filter((product) => product.propertyId === dialogPropertyId),
    [products, dialogPropertyId],
  );

  const selectedProduct =
    products.find((product) => product.id === productId) ?? null;

  function resetDialogFields() {
    setQuantity("");
    setActualStock("");
    setSupplier("");
    setNote("");
    setErrors({});
    setFormError(null);
  }

  function openDialog(nextMode: MovementMode, presetProductId?: string) {
    const preset = presetProductId
      ? products.find((product) => product.id === presetProductId)
      : undefined;
    setMode(nextMode);
    setDialogPropertyId(
      preset?.propertyId ??
        (productProperties.length === 1 ? productProperties[0].id : ""),
    );
    setProductId(preset?.id ?? "");
    resetDialogFields();
  }

  function handleDialogOpenChange(open: boolean) {
    if (submitting) return;
    if (!open) {
      setMode(null);
      resetDialogFields();
    }
  }

  function clearFieldError(key: string) {
    setErrors((previous) => {
      if (!previous[key]) return previous;
      const next = { ...previous };
      delete next[key];
      return next;
    });
    if (formError) setFormError(null);
  }

  function changeDialogProperty(value: string) {
    setDialogPropertyId(value);
    setProductId("");
    clearFieldError("productId");
  }

  const parsedQuantity = Number(quantity);
  const validQuantity =
    quantity.trim() !== "" &&
    Number.isFinite(parsedQuantity) &&
    parsedQuantity >= 1
      ? Math.trunc(parsedQuantity)
      : null;
  const parsedActual = Number(actualStock);
  const actualProvided =
    actualStock.trim() !== "" &&
    Number.isFinite(parsedActual) &&
    parsedActual >= 0
      ? Math.trunc(parsedActual)
      : null;
  const adjustmentDiff =
    actualProvided !== null && selectedProduct
      ? actualProvided - selectedProduct.stock
      : null;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!mode || submitting) return;

    setErrors({});
    setFormError(null);

    if (mode === "adjust" && actualStock.trim() === "") {
      setErrors({ actualStock: "Stok fisik wajib diisi." });
      setFormError("Periksa kembali data penyesuaian stok.");
      return;
    }

    setSubmitting(true);
    try {
      let result;
      if (mode === "in") {
        result = await stockInAction({
          productId,
          quantity: toWholeNumber(quantity),
          supplier,
          note,
        });
      } else if (mode === "out") {
        result = await stockOutAction({
          productId,
          quantity: toWholeNumber(quantity),
          note,
        });
      } else {
        result = await stockAdjustmentAction({
          productId,
          actualStock: toWholeNumber(actualStock),
          note,
        });
      }

      if (!result.ok) {
        setErrors(result.fieldErrors ?? {});
        setFormError(result.error);
        toast.error("Gagal mencatat pergerakan stok", {
          description: result.error,
        });
        return;
      }

      setMode(null);
      resetDialogFields();
      toast.success(result.message);
      if (initialRestockProductId) {
        router.replace("/admin/inventory");
      }
      router.refresh();
    } catch (error) {
      console.error("[inventory] submit error:", error);
      setFormError("Terjadi kendala jaringan atau server. Coba lagi.");
      toast.error("Terjadi kendala", {
        description: "Permintaan gagal diproses. Coba lagi beberapa saat.",
      });
    } finally {
      setSubmitting(false);
    }
  }

  const statCards = [
    {
      label: "Produk aktif",
      value: formatNumber(scopedSummary.totalActiveProducts),
      hint: `${formatNumber(scopedSummary.totalStockUnits)} unit stok · ${selectedProperty ? selectedProperty.name : `${productProperties.length} property`}`,
      icon: Boxes,
      iconClass:
        "bg-sky-100 text-sky-600 dark:bg-sky-950 dark:text-sky-400",
    },
    {
      label: "Nilai persediaan (AVG)",
      value: formatCompactIDR(scopedSummary.inventoryValue),
      hint: "Stok produk aktif × harga perolehan (AVG)",
      icon: Wallet,
      iconClass:
        "bg-emerald-100 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400",
    },
    {
      label: "Stok menipis",
      value: formatNumber(scopedSummary.lowStockCount),
      hint: "Mencapai batas minimum stok",
      icon: TriangleAlert,
      iconClass:
        "bg-amber-100 text-amber-600 dark:bg-amber-950 dark:text-amber-400",
    },
    {
      label: "Stok habis",
      value: formatNumber(scopedSummary.outOfStockCount),
      hint: "Perlu restock segera",
      icon: Layers,
      iconClass: "bg-red-100 text-red-600 dark:bg-red-950 dark:text-red-400",
    },
  ];

  return (
    <>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
        <p className="hidden text-xs text-muted-foreground sm:block">
          Filter riwayat mutasi stok berdasarkan property:
        </p>
        <Select value={propertyFilter} onValueChange={setPropertyFilter}>
          <SelectTrigger
            className="h-10 w-full text-xs sm:h-9 sm:w-[220px]"
            aria-label="Filter property"
          >
            <SelectValue placeholder="Semua property" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Semua Property</SelectItem>
            {productProperties.map((property) => (
              <SelectItem key={property.id} value={property.id}>
                {property.name} ({property.code})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <StatSummary stats={statCards} />

      {/* Peringatan stok minimum */}
      {lowStockProducts.length === 0 ? (
        <Card className="gap-0 border-emerald-200 bg-emerald-50/50 py-4 dark:border-emerald-900 dark:bg-emerald-950/20">
          <CardContent className="flex items-center gap-3 px-4 sm:px-6">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400">
              <CircleCheck className="size-4" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-medium">
                Semua stok produk aktif di atas minimum
              </p>
              <p className="text-xs text-muted-foreground">
                Tidak ada produk yang mencapai batas minimum atau habis saat
                ini.
              </p>
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card className="gap-0 overflow-hidden border-amber-200 py-0 dark:border-amber-900/70">
          <CardHeader className="border-b bg-amber-50/60 px-4 py-4 sm:px-6 dark:bg-amber-950/20">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <CardTitle className="flex items-center gap-2 text-base">
                  <TriangleAlert className="size-4 text-amber-600 dark:text-amber-400" />
                  Peringatan Stok Minimum
                  <Badge
                    variant="outline"
                    className={cn("h-5 px-1.5", LOW_BADGE_CLASS)}
                  >
                    {lowStockProducts.length} produk
                  </Badge>
                </CardTitle>
                <CardDescription>
                  Produk aktif yang stoknya mencapai atau di bawah minimum.
                  Lakukan Stock In untuk restock.
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="max-h-80 divide-y overflow-y-auto p-0">
            {lowStockProducts.map((product) => {
              const out = product.stock <= 0;
              return (
                <div
                  key={product.id}
                  className="flex flex-wrap items-center gap-3 px-4 py-3 sm:flex-nowrap sm:px-6"
                >
                  <ProductThumb
                    imageUrl={product.imageUrl}
                    emoji={product.emoji}
                    gradient="from-muted via-muted to-background"
                    alt={product.name}
                    className="size-9"
                    emojiClassName="text-base"
                  />
                  <div className="min-w-0 flex-1 basis-40">
                    <p className="truncate text-sm font-medium">
                      {product.name}
                    </p>
                    <p className="truncate text-[11px] text-muted-foreground">
                      <span className="font-mono">{product.sku}</span> ·{" "}
                      {product.propertyName} ({product.propertyCode})
                    </p>
                  </div>
                  <div className="w-28 shrink-0 text-right">
                    <p
                      className={cn(
                        "text-sm font-semibold tabular-nums",
                        out && "text-destructive",
                      )}
                    >
                      {formatNumber(product.stock)} {product.unit}
                    </p>
                    <p className="text-[11px] text-muted-foreground tabular-nums">
                      Min. {formatNumber(product.minStock)}
                    </p>
                  </div>
                  <Badge
                    variant="outline"
                    className={cn(
                      "h-5 shrink-0 px-1.5 text-[10px]",
                      out ? OUT_BADGE_CLASS : LOW_BADGE_CLASS,
                    )}
                  >
                    {out ? "Stok habis" : "Stok menipis"}
                  </Badge>
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    className="shrink-0"
                    onClick={() => openDialog("in", product.id)}
                  >
                    <PackagePlus />
                    Restock
                  </Button>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      {/* Riwayat pergerakan stok */}
      <Card className="gap-0 overflow-hidden py-0">
        <CardHeader className="gap-4 border-b px-4 py-5 sm:px-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="space-y-1">
              <CardTitle className="flex items-center gap-2 text-base">
                <ClipboardList className="size-4" />
                Riwayat Stock Movement
              </CardTitle>
              <CardDescription>
                Seluruh transaksi stok tercatat permanen: produk, property,
                tipe, jumlah, stok sebelum → sesudah, petugas, dan catatan.
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                className="h-9 shrink-0"
                onClick={() => openDialog("in")}
                disabled={products.length === 0}
              >
                <PackagePlus />
                Stock In
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-9 shrink-0"
                onClick={() => openDialog("out")}
                disabled={products.length === 0}
              >
                <PackageMinus />
                Stock Out
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-9 shrink-0"
                onClick={() => openDialog("adjust")}
                disabled={products.length === 0}
              >
                <Scale />
                Penyesuaian
              </Button>
            </div>
          </div>

          <div className="flex flex-col gap-2 lg:flex-row">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Cari produk, SKU, catatan, petugas, referensi…"
                className="h-9 pl-9"
                aria-label="Cari pergerakan stok"
              />
            </div>
            <Select
              value={typeFilter}
              onValueChange={(value) =>
                setTypeFilter(value as "all" | MovementType)
              }
            >
              <SelectTrigger
                className="h-9 w-full text-xs lg:w-[180px]"
                aria-label="Filter tipe pergerakan"
              >
                <SelectValue placeholder="Semua tipe" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua tipe</SelectItem>
                {MOVEMENT_TYPES.map((type) => (
                  <SelectItem key={type} value={type}>
                    {type}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {hasMovementFilters && (
            <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
              <span>
                Menampilkan{" "}
                <span className="font-medium text-foreground">
                  {filteredMovements.length}
                </span>{" "}
                dari {movements.length} pergerakan.
              </span>
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setTypeFilter("all");
                  setPropertyFilter("all");
                }}
                className="font-medium text-primary transition-colors hover:underline"
              >
                Reset filter
              </button>
            </div>
          )}
        </CardHeader>

        <CardContent className="p-0">
          {filteredMovements.length === 0 ? (
            <div className="px-4 py-10 text-center text-sm text-muted-foreground md:hidden">
              {movements.length === 0
                ? "Belum ada pergerakan stok. Catat Stock In pertama untuk mulai mengisi riwayat."
                : "Tidak ada pergerakan stok yang cocok dengan pencarian atau filter."}
            </div>
          ) : (
            <div className="divide-y md:hidden">
              {filteredMovements.map((movement) => (
                <div key={movement.id} className="space-y-2 px-4 py-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <ProductThumb
                        imageUrl={movement.productImageUrl}
                        emoji={movement.productEmoji}
                        gradient="from-muted via-muted to-background"
                        alt={movement.productName}
                        className="size-9"
                        emojiClassName="text-base"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">
                          {movement.productName}
                        </p>
                        <p className="truncate font-mono text-[11px] text-muted-foreground">
                          {movement.productSku} · {movement.propertyCode}
                        </p>
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <p
                        className={cn(
                          "text-sm font-semibold tabular-nums",
                          movement.quantity > 0
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-red-600 dark:text-red-400",
                        )}
                      >
                        {formatSignedQuantity(movement.quantity)}{" "}
                        <span className="text-[11px] font-normal text-muted-foreground">
                          {movement.productUnit}
                        </span>
                      </p>
                      <p className="text-[11px] text-muted-foreground tabular-nums">
                        {formatNumber(movement.stockBefore)}
                        <ArrowRight className="mx-0.5 inline size-3" />
                        {formatNumber(movement.stockAfter)}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted-foreground">
                    <Badge
                      variant="outline"
                      className={cn(
                        "h-5 px-1.5 text-[10px]",
                        MOVEMENT_TYPE_CLASS[movement.type],
                      )}
                    >
                      {movement.type}
                    </Badge>
                    <span>
                      {formatDateTimeShort(new Date(movement.createdAt))}
                    </span>
                    <span>· {movement.performedByName}</span>
                  </div>
                  {(movement.note || movement.referenceNumber) && (
                    <p className="line-clamp-2 text-xs text-muted-foreground">
                      {movement.note}
                      {movement.referenceNumber ? (
                        <span className="ml-1 font-mono text-[10px]">
                          {movement.referenceNumber}
                        </span>
                      ) : null}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}

          <div className="hidden overflow-x-auto md:block">
            <Table className="min-w-[1160px]">
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="pl-4 sm:pl-6">Waktu</TableHead>
                  <TableHead>Produk</TableHead>
                  <TableHead>Property</TableHead>
                  <TableHead>Tipe</TableHead>
                  <TableHead className="text-right">Qty</TableHead>
                  <TableHead className="text-right">Stok</TableHead>
                  <TableHead>Petugas</TableHead>
                  <TableHead className="pr-4 sm:pr-6">Catatan</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredMovements.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={8}
                      className="h-32 text-center text-sm text-muted-foreground"
                    >
                      {movements.length === 0
                        ? "Belum ada pergerakan stok. Catat Stock In pertama untuk mulai mengisi riwayat."
                        : "Tidak ada pergerakan stok yang cocok dengan pencarian atau filter."}
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredMovements.map((movement) => (
                    <TableRow key={movement.id}>
                      <TableCell className="pl-4 text-xs whitespace-nowrap text-muted-foreground sm:pl-6">
                        {formatDateTimeShort(new Date(movement.createdAt))}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2.5">
                          <ProductThumb
                            imageUrl={movement.productImageUrl}
                            emoji={movement.productEmoji}
                            gradient="from-muted via-muted to-background"
                            alt={movement.productName}
                            className="size-8"
                            emojiClassName="text-base"
                          />
                          <div className="min-w-0">
                            <p className="max-w-[190px] truncate text-sm font-medium">
                              {movement.productName}
                            </p>
                            <p className="font-mono text-[11px] text-muted-foreground">
                              {movement.productSku}
                            </p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        <p className="max-w-[130px] truncate text-xs font-medium">
                          {movement.propertyName}
                        </p>
                        <p className="font-mono text-[11px] text-muted-foreground">
                          {movement.propertyCode}
                        </p>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={cn(
                            "whitespace-nowrap",
                            MOVEMENT_TYPE_CLASS[movement.type],
                          )}
                        >
                          {movement.type}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <span
                          className={cn(
                            "text-sm font-semibold tabular-nums",
                            movement.quantity > 0
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-red-600 dark:text-red-400",
                          )}
                        >
                          {formatSignedQuantity(movement.quantity)}
                        </span>
                        <span className="ml-1 text-[11px] text-muted-foreground">
                          {movement.productUnit}
                        </span>
                      </TableCell>
                      <TableCell className="text-right text-xs whitespace-nowrap tabular-nums">
                        <span className="text-muted-foreground">
                          {formatNumber(movement.stockBefore)}
                        </span>
                        <ArrowRight className="mx-1 inline size-3 text-muted-foreground" />
                        <span className="font-medium">
                          {formatNumber(movement.stockAfter)}
                        </span>
                      </TableCell>
                      <TableCell className="max-w-[130px] truncate text-xs">
                        {movement.performedByName}
                      </TableCell>
                      <TableCell className="pr-4 sm:pr-6">
                        <p
                          className="max-w-[250px] truncate text-xs text-muted-foreground"
                          title={movement.note}
                        >
                          {movement.note}
                        </p>
                        {movement.referenceNumber && (
                          <p className="font-mono text-[10px] text-muted-foreground/80">
                            {movement.referenceNumber}
                          </p>
                        )}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Dialog Stock In / Stock Out / Adjustment */}
      <Dialog
        open={mode !== null}
        onOpenChange={handleDialogOpenChange}
      >
        <DialogContent className="max-h-[92svh] gap-0 overflow-y-auto p-0 sm:max-w-lg">
          {mode && (
            <form onSubmit={handleSubmit} noValidate>
              <DialogHeader className="border-b px-5 py-4">
                <DialogTitle className="flex items-center gap-2">
                  {mode === "in" ? (
                    <PackagePlus className="size-4 text-emerald-600 dark:text-emerald-400" />
                  ) : mode === "out" ? (
                    <PackageMinus className="size-4 text-red-600 dark:text-red-400" />
                  ) : (
                    <Scale className="size-4 text-amber-600 dark:text-amber-400" />
                  )}
                  {MOVEMENT_MODE_COPY[mode].title}
                </DialogTitle>
                <DialogDescription>
                  {MOVEMENT_MODE_COPY[mode].description}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4 px-5 py-5">
                {formError && (
                  <div
                    role="alert"
                    className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs leading-relaxed text-destructive"
                  >
                    {formError}
                  </div>
                )}

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="stock-property">Property</Label>
                    <Select
                      value={dialogPropertyId || undefined}
                      onValueChange={changeDialogProperty}
                      disabled={submitting}
                    >
                      <SelectTrigger
                        id="stock-property"
                        className="h-10 w-full"
                        aria-invalid={Boolean(errors.productId)}
                      >
                        <SelectValue placeholder="Pilih property" />
                      </SelectTrigger>
                      <SelectContent>
                        {productProperties.map((property) => (
                          <SelectItem key={property.id} value={property.id}>
                            {property.name} ({property.code})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="stock-product">Produk</Label>
                    <Select
                      value={productId || undefined}
                      onValueChange={(value) => {
                        setProductId(value);
                        clearFieldError("productId");
                        clearFieldError("quantity");
                        clearFieldError("actualStock");
                      }}
                      disabled={submitting || !dialogPropertyId}
                    >
                      <SelectTrigger
                        id="stock-product"
                        className="h-10 w-full"
                        aria-invalid={Boolean(errors.productId)}
                      >
                        <SelectValue
                          placeholder={
                            dialogPropertyId
                              ? "Pilih produk"
                              : "Pilih property dulu"
                          }
                        />
                      </SelectTrigger>
                      <SelectContent>
                        {dialogProducts.map((product) => (
                          <SelectItem key={product.id} value={product.id}>
                            {product.name} ({product.sku})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <FieldError message={errors.productId} />

                {selectedProduct && (
                  <div className="flex items-center gap-3 rounded-xl border bg-muted/30 p-3">
                    <ProductThumb
                      imageUrl={selectedProduct.imageUrl}
                      emoji={selectedProduct.emoji}
                      gradient="from-muted via-muted to-background"
                      alt={selectedProduct.name}
                      className="size-11"
                      emojiClassName="text-xl"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">
                        {selectedProduct.name}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        <span className="font-mono">{selectedProduct.sku}</span>{" "}
                        · {selectedProduct.propertyName} (
                        {selectedProduct.propertyCode})
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-[11px] text-muted-foreground">
                        Stok sistem
                      </p>
                      <p
                        className={cn(
                          "text-sm font-semibold tabular-nums",
                          selectedProduct.stock <= 0
                            ? "text-destructive"
                            : selectedProduct.stock <= selectedProduct.minStock
                              ? "text-amber-600 dark:text-amber-400"
                              : "",
                        )}
                      >
                        {formatNumber(selectedProduct.stock)}{" "}
                        {selectedProduct.unit}
                      </p>
                    </div>
                  </div>
                )}

                {mode === "adjust" ? (
                  <>
                    <div className="space-y-1.5">
                      <Label htmlFor="stock-actual">
                        Stok fisik hasil hitung ({selectedProduct?.unit ?? "unit"})
                      </Label>
                      <Input
                        id="stock-actual"
                        type="number"
                        min={0}
                        step={1}
                        inputMode="numeric"
                        value={actualStock}
                        onChange={(event) => {
                          setActualStock(event.target.value);
                          clearFieldError("actualStock");
                        }}
                        placeholder="Masukkan jumlah fisik yang dihitung"
                        className="h-10 tabular-nums"
                        aria-invalid={Boolean(errors.actualStock)}
                        disabled={submitting}
                      />
                      <FieldError message={errors.actualStock} />
                      <p className="text-[11px] leading-relaxed text-muted-foreground">
                        Stok sistem saat ini{" "}
                        {selectedProduct
                          ? `${formatNumber(selectedProduct.stock)} ${selectedProduct.unit}`
                          : "—"}
                        . Selisih dihitung otomatis (stok fisik − stok sistem).
                      </p>
                    </div>

                    {selectedProduct && actualProvided !== null && (
                      <div
                        className={cn(
                          "rounded-lg border px-3 py-2.5 text-xs leading-relaxed",
                          adjustmentDiff === 0
                            ? "border-zinc-200 bg-zinc-50 text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900/60 dark:text-zinc-300"
                            : adjustmentDiff && adjustmentDiff > 0
                              ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300"
                              : "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300",
                        )}
                      >
                        {adjustmentDiff === 0 ? (
                          <span className="inline-flex items-center gap-1.5">
                            <Info className="size-3.5 shrink-0" />
                            Stok fisik sama dengan stok sistem; tidak ada selisih
                            yang dicatat.
                          </span>
                        ) : (
                          <>
                            Selisih:{" "}
                            <span className="font-semibold tabular-nums">
                              {formatSignedQuantity(adjustmentDiff ?? 0)}{" "}
                              {selectedProduct.unit}
                            </span>{" "}
                            · Stok{" "}
                            <span className="font-medium tabular-nums">
                              {formatNumber(selectedProduct.stock)} →{" "}
                              {formatNumber(actualProvided)}
                            </span>{" "}
                            {selectedProduct.unit}
                          </>
                        )}
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    <div className="space-y-1.5">
                      <Label htmlFor="stock-quantity">
                        Jumlah ({selectedProduct?.unit ?? "unit"})
                      </Label>
                      <Input
                        id="stock-quantity"
                        type="number"
                        min={1}
                        step={1}
                        inputMode="numeric"
                        value={quantity}
                        onChange={(event) => {
                          setQuantity(event.target.value);
                          clearFieldError("quantity");
                        }}
                        placeholder="cth. 12"
                        className="h-10 tabular-nums"
                        aria-invalid={Boolean(errors.quantity)}
                        disabled={submitting}
                      />
                      <FieldError message={errors.quantity} />
                    </div>

                    {selectedProduct && validQuantity !== null && (
                      <div
                        className={cn(
                          "rounded-lg border px-3 py-2.5 text-xs leading-relaxed",
                          mode === "out" &&
                            validQuantity > selectedProduct.stock
                            ? "border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
                            : "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300",
                        )}
                      >
                        {mode === "out" &&
                        validQuantity > selectedProduct.stock ? (
                          <>
                            Jumlah melebihi stok tersedia (
                            {formatNumber(selectedProduct.stock)}{" "}
                            {selectedProduct.unit}). Kurangi jumlah Stock Out.
                          </>
                        ) : (
                          <>
                            Stok{" "}
                            <span className="font-medium tabular-nums">
                              {formatNumber(selectedProduct.stock)} →{" "}
                              {formatNumber(
                                mode === "in"
                                  ? selectedProduct.stock + validQuantity
                                  : selectedProduct.stock - validQuantity,
                              )}
                            </span>{" "}
                            {selectedProduct.unit}
                            {mode === "in"
                              ? ` setelah Stock In +${formatNumber(validQuantity)}.`
                              : ` setelah Stock Out −${formatNumber(validQuantity)}.`}
                          </>
                        )}
                      </div>
                    )}

                    {mode === "in" && (
                      <div className="space-y-1.5">
                        <Label htmlFor="stock-supplier">
                          Supplier{" "}
                          <span className="font-normal text-muted-foreground">
                            (opsional)
                          </span>
                        </Label>
                        <Input
                          id="stock-supplier"
                          value={supplier}
                          onChange={(event) => {
                            setSupplier(event.target.value);
                            clearFieldError("supplier");
                          }}
                          placeholder="cth. PT Bali Clean"
                          autoComplete="off"
                          maxLength={120}
                          className="h-10"
                          aria-invalid={Boolean(errors.supplier)}
                          disabled={submitting}
                        />
                        <FieldError message={errors.supplier} />
                      </div>
                    )}
                  </>
                )}

                <div className="space-y-1.5">
                  <Label htmlFor="stock-note">
                    {mode === "in" ? "Catatan" : "Alasan"}{" "}
                    {mode === "in" ? (
                      <span className="font-normal text-muted-foreground">
                        (opsional)
                      </span>
                    ) : (
                      <span className="text-destructive">*</span>
                    )}
                  </Label>
                  <Textarea
                    id="stock-note"
                    value={note}
                    onChange={(event) => {
                      setNote(event.target.value);
                      clearFieldError("note");
                    }}
                    placeholder={
                      mode === "in"
                        ? "cth. Pembelian rutin bulanan"
                        : mode === "out"
                          ? "cth. Pemakaian operasional housekeeping"
                          : "cth. Selisih stock opname; barang rusak"
                    }
                    rows={3}
                    maxLength={300}
                    aria-invalid={Boolean(errors.note)}
                    disabled={submitting}
                  />
                  <FieldError message={errors.note} />
                  <p className="text-[11px] leading-relaxed text-muted-foreground">
                    {mode === "in"
                      ? "Nama supplier dan catatan disimpan pada riwayat Stock Movement."
                      : "Alasan wajib diisi dan tersimpan di riwayat Stock Movement serta audit trail."}
                  </p>
                </div>
              </div>

              <DialogFooter className="border-t px-5 py-4">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => handleDialogOpenChange(false)}
                  disabled={submitting}
                >
                  Batal
                </Button>
                <Button type="submit" disabled={submitting}>
                  {submitting ? (
                    <>
                      <Loader2 className="animate-spin" />
                      Menyimpan…
                    </>
                  ) : (
                    MOVEMENT_MODE_COPY[mode].submit
                  )}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
