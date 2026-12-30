"use client";

import { memo, useCallback, useDeferredValue, useMemo, useState } from "react";
import {
  Package,
  PackageSearch,
  Plus,
  Search,
  ShoppingCart,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { useCart } from "@/components/staff/cart-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { formatIDR, formatNumber } from "@/lib/format";
import type { CatalogProduct } from "@/lib/products/types";
import { cn } from "@/lib/utils";

function stockBadge(product: CatalogProduct) {
  if (product.stock <= 0) {
    return (
      <Badge variant="destructive" className="shadow-sm">
        Stok habis
      </Badge>
    );
  }
  if (product.stock <= product.minStock) {
    return (
      <Badge
        variant="outline"
        className="border-amber-300 bg-amber-50 text-amber-700 shadow-sm dark:border-amber-800 dark:bg-amber-950/70 dark:text-amber-300"
      >
        Stok menipis
      </Badge>
    );
  }
  return null;
}

export function Catalog() {
  const {
    staff,
    products,
    categories,
    lines,
    totalItems,
    subtotal,
    addItem,
    openCart,
  } = useCart();
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [activeCategory, setActiveCategory] = useState<string>("all");

  const qtyByProduct = useMemo(() => {
    const map = new Map<string, number>();
    lines.forEach((line) => map.set(line.product.id, line.qty));
    return map;
  }, [lines]);

  const productsByCategory = useMemo(() => {
    const map = new Map<string, CatalogProduct[]>();
    for (const product of products) {
      const list = map.get(product.categoryId) ?? [];
      list.push(product);
      map.set(product.categoryId, list);
    }
    return map;
  }, [products]);

  const query = deferredSearch.trim().toLowerCase();
  const filtered = useMemo(
    () =>
      products.filter((product) => {
        const matchCategory =
          activeCategory === "all" || product.categoryId === activeCategory;
        const matchQuery =
          !query ||
          product.name.toLowerCase().includes(query) ||
          product.sku.toLowerCase().includes(query);
        return matchCategory && matchQuery;
      }),
    [products, activeCategory, query],
  );

  const isBrowsingAll = activeCategory === "all" && !query;
  const totalUnits = useMemo(
    () => products.reduce((total, product) => total + product.stock, 0),
    [products],
  );

  const handleAdd = useCallback(
    (product: CatalogProduct) => {
      if (product.stock <= 0) return;
      const inCart = qtyByProduct.get(product.id) ?? 0;
      if (inCart >= product.stock) {
        toast.warning("Mencapai batas stok", {
          id: "cart-add",
          description: `Stok ${product.name} tersisa ${formatNumber(product.stock)} ${product.unit}.`,
          duration: 6000,
        });
        return;
      }
      addItem(product);
      // Satu toast yang sama diperbarui saat menambah produk beruntun,
      // dengan durasi lebih lama agar sempat dibaca.
      toast.success(`${product.name} ditambahkan`, {
        id: "cart-add",
        description: `${formatIDR(product.price)} / ${product.unit} · ${inCart + 1} di keranjang`,
        duration: 6000,
      });
    },
    [qtyByProduct, addItem],
  );

  function resetFilters() {
    setSearch("");
    setActiveCategory("all");
  }

  return (
    <div className="flex flex-col gap-4 pb-20 sm:gap-6 md:pb-0">
      <section className="relative overflow-hidden rounded-2xl border bg-linear-to-br from-primary/[0.04] via-background to-emerald-500/[0.06] p-4 sm:p-6">
        <div
          aria-hidden
          className="pointer-events-none absolute -top-20 -right-16 size-56 rounded-full bg-primary/5 blur-2xl"
        />
        <div className="relative flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between sm:gap-4">
          <div className="max-w-2xl space-y-1 sm:space-y-1.5">
            <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase sm:text-xs">
              {staff.propertyName} · {staff.department}
            </p>
            <h1 className="text-xl font-semibold tracking-tight sm:text-3xl">
              Selamat pagi, {staff.name.split(" ")[0]} 👋
            </h1>
            <p className="hidden text-sm leading-relaxed text-muted-foreground sm:block">
              Pilih barang kebutuhan departemenmu, lalu checkout dari keranjang
              untuk membuat Store Request.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <Badge variant="secondary" className="h-6 px-2 text-[11px] sm:h-7 sm:px-2.5 sm:text-xs">
              {products.length} produk
            </Badge>
            <Badge variant="secondary" className="h-6 px-2 text-[11px] sm:h-7 sm:px-2.5 sm:text-xs">
              {categories.length} kategori
            </Badge>
            <Badge
              variant="outline"
              className="h-6 bg-background/60 px-2 text-[11px] sm:h-7 sm:px-2.5 sm:text-xs"
            >
              {formatNumber(totalUnits)} unit tersedia
            </Badge>
          </div>
        </div>
      </section>

      {products.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed px-6 py-16 text-center">
          <div className="flex size-14 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
            <PackageSearch className="size-6" />
          </div>
          <div className="space-y-1">
            <p className="font-medium">Katalog produk belum tersedia</p>
            <p className="max-w-md text-sm text-muted-foreground">
              Belum ada produk aktif untuk {staff.propertyName}. Hubungi Admin
              atau Storekeeper agar katalog property diisi terlebih dahulu.
            </p>
          </div>
        </div>
      ) : (
        <>
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="relative w-full lg:max-w-md">
                <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Cari nama produk atau SKU (contoh: CLN-001)"
                  className="h-10 pr-9 pl-9"
                  aria-label="Cari produk"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch("")}
                    className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-md p-1 text-muted-foreground transition-colors hover:text-foreground"
                    aria-label="Hapus pencarian"
                  >
                    <X className="size-4" />
                  </button>
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                Menampilkan{" "}
                <span className="font-medium text-foreground">
                  {filtered.length}
                </span>{" "}
                produk
                {query ? (
                  <>
                    {" "}
                    untuk{" "}
                    <span className="font-medium text-foreground">
                      “{search.trim()}”
                    </span>
                  </>
                ) : null}
              </p>
            </div>

            <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
              <button
                type="button"
                onClick={() => setActiveCategory("all")}
                className={cn(
                  "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium transition-colors",
                  activeCategory === "all"
                    ? "border-primary bg-primary text-primary-foreground"
                    : "bg-background hover:bg-muted",
                )}
              >
                Semua
                <span
                  className={cn(
                    "rounded-full px-1.5 text-[11px] leading-5",
                    activeCategory === "all"
                      ? "bg-primary-foreground/20"
                      : "bg-muted text-muted-foreground",
                  )}
                >
                  {products.length}
                </span>
              </button>
              {categories.map((category) => {
                const count = productsByCategory.get(category.id)?.length ?? 0;
                const active = activeCategory === category.id;
                return (
                  <button
                    key={category.id}
                    type="button"
                    onClick={() => setActiveCategory(category.id)}
                    className={cn(
                      "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium transition-colors",
                      active
                        ? "border-primary bg-primary text-primary-foreground"
                        : "bg-background hover:bg-muted",
                    )}
                  >
                    <span aria-hidden>{category.emoji}</span>
                    {category.name}
                    <span
                      className={cn(
                        "rounded-full px-1.5 text-[11px] leading-5",
                        active
                          ? "bg-primary-foreground/20"
                          : "bg-muted text-muted-foreground",
                      )}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed px-6 py-16 text-center">
              <div className="flex size-14 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
                <PackageSearch className="size-6" />
              </div>
              <div className="space-y-1">
                <p className="font-medium">Produk tidak ditemukan</p>
                <p className="text-sm text-muted-foreground">
                  Coba kata kunci lain atau pilih kategori yang berbeda.
                </p>
              </div>
              <Button variant="outline" size="sm" onClick={resetFilters}>
                Reset filter
              </Button>
            </div>
          ) : isBrowsingAll ? (
            <div className="flex flex-col gap-6 sm:gap-8">
              {categories.map((category) => {
                const categoryProducts =
                  productsByCategory.get(category.id) ?? [];
                if (categoryProducts.length === 0) return null;
                return (
                  <section key={category.id} className="space-y-3">
                    <div className="flex items-center gap-2.5">
                      <span
                        className={cn(
                          "flex size-8 items-center justify-center rounded-lg bg-linear-to-br text-base sm:size-9 sm:rounded-xl sm:text-lg",
                          category.gradient,
                        )}
                        aria-hidden
                      >
                        {category.emoji}
                      </span>
                      <div>
                        <h2 className="text-base font-semibold tracking-tight">
                          {category.name}
                        </h2>
                        <p className="text-xs text-muted-foreground">
                          {categoryProducts.length} produk
                        </p>
                      </div>
                    </div>
                    <ProductGrid
                      products={categoryProducts}
                      qtyByProduct={qtyByProduct}
                      onAdd={handleAdd}
                      hideCategory
                    />
                  </section>
                );
              })}
            </div>
          ) : (
            <ProductGrid
              products={filtered}
              qtyByProduct={qtyByProduct}
              onAdd={handleAdd}
            />
          )}
        </>
      )}

      {totalItems > 0 && (
        <div className="fixed inset-x-4 bottom-4 z-40 md:hidden">
          <div className="flex items-center justify-between gap-3 rounded-xl bg-primary p-2.5 pl-4 text-primary-foreground shadow-lg">
            <div className="flex min-w-0 items-center gap-2.5">
              <ShoppingCart className="size-4 shrink-0" />
              <div className="min-w-0 leading-tight">
                <p className="truncate text-sm font-medium">
                  {totalItems} item · {formatIDR(subtotal)}
                </p>
                <p className="text-[11px] text-primary-foreground/70">
                  Keranjang Store Request
                </p>
              </div>
            </div>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={openCart}
            >
              Lihat Keranjang
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

const ProductGrid = memo(function ProductGrid({
  products,
  qtyByProduct,
  onAdd,
  hideCategory = false,
}: {
  products: CatalogProduct[];
  qtyByProduct: Map<string, number>;
  onAdd: (product: CatalogProduct) => void;
  hideCategory?: boolean;
}) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4">
      {products.map((product) => {
        const inCart = qtyByProduct.get(product.id) ?? 0;
        const out = product.stock <= 0;
        return (
          <Card
            key={product.id}
            className={cn(
              "group relative gap-0 overflow-hidden py-0 transition-shadow duration-150 [content-visibility:auto] [contain-intrinsic-size:260px]",
              out
                ? "opacity-80"
                : "hover:border-primary/30 hover:shadow-md",
            )}
          >
            <div
              className={cn(
                "relative flex h-28 items-center justify-center overflow-hidden bg-linear-to-br sm:h-36",
                product.categoryGradient,
              )}
            >
              {product.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- foto produk disimpan sebagai data URL di database
                <img
                  src={product.imageUrl}
                  alt={product.name}
                  loading="lazy"
                  decoding="async"
                  className={cn(
                    "size-full object-cover transition-transform duration-300",
                    !out && "group-hover:scale-105",
                    out && "opacity-60 grayscale",
                  )}
                />
              ) : (
                <span
                  aria-hidden
                  className={cn(
                    "text-6xl drop-shadow-sm transition-transform duration-300",
                    !out && "group-hover:scale-110",
                    out && "grayscale",
                  )}
                >
                  {product.emoji}
                </span>
              )}
              <div className="absolute top-2.5 left-2.5">
                <Badge
                  variant="outline"
                  className={cn(
                    "text-[10px] font-medium",
                    product.imageUrl
                      ? "border-white/20 bg-black/45 text-white backdrop-blur-sm"
                      : "border-black/5 bg-white/70 text-zinc-700 backdrop-blur-sm dark:border-white/10 dark:bg-black/40 dark:text-zinc-200",
                  )}
                >
                  {product.unit}
                </Badge>
              </div>
              <div className="absolute top-2.5 right-2.5">
                {stockBadge(product)}
              </div>
              {inCart > 0 && (
                <div className="absolute right-2.5 bottom-2.5">
                  <Badge className="shadow-sm">
                    <ShoppingCart className="size-3" />
                    {inCart} di keranjang
                  </Badge>
                </div>
              )}
            </div>

            <div className="flex flex-1 flex-col gap-2 p-3 sm:gap-2.5 sm:p-4">
              <div className="space-y-1">
                {!hideCategory && (
                  <p className="flex items-center gap-1 truncate text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
                    <span aria-hidden>{product.categoryEmoji}</span>
                    <span className="truncate">{product.categoryName}</span>
                  </p>
                )}
                <h3 className="line-clamp-2 text-xs leading-snug font-semibold sm:line-clamp-1 sm:text-sm">
                  {product.name}
                </h3>
                <p className="truncate font-mono text-[10px] text-muted-foreground sm:text-[11px]">
                  {product.sku}
                </p>
              </div>

              <p className="hidden line-clamp-2 min-h-8 text-xs leading-relaxed text-muted-foreground sm:block">
                {product.description || "—"}
              </p>

              <div className="mt-auto space-y-2 pt-1 sm:space-y-2.5">
                <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                  <p className="text-sm font-semibold tracking-tight tabular-nums sm:text-base">
                    {formatIDR(product.price)}
                  </p>
                  <p className="text-[10px] text-muted-foreground sm:text-[11px]">
                    / {product.unit}
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-1.5 sm:gap-2">
                  <span
                    className={cn(
                      "inline-flex items-center gap-1 text-[11px] sm:text-xs",
                      out
                        ? "font-medium text-destructive"
                        : product.stock <= product.minStock
                          ? "font-medium text-amber-600 dark:text-amber-400"
                          : "text-muted-foreground",
                    )}
                  >
                    <Package className="size-3 sm:size-3.5" />
                    {out
                      ? "Habis"
                      : `${formatNumber(product.stock)} ${product.unit}`}
                  </span>
                  <Button
                    type="button"
                    size="xs"
                    variant={inCart > 0 ? "default" : "secondary"}
                    disabled={out}
                    onClick={() => onAdd(product)}
                    aria-label={
                      out
                        ? `${product.name} stok habis`
                        : `Tambah ${product.name} ke keranjang`
                    }
                    className="h-7 px-2 text-[11px] sm:h-8 sm:px-2.5 sm:text-xs"
                  >
                    <Plus className="size-3 sm:size-3.5" />
                    {inCart > 0 ? `(${inCart})` : "Tambah"}
                  </Button>
                </div>
              </div>
            </div>
          </Card>
        );
      })}
    </div>
  );
});
