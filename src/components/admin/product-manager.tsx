"use client";

import Link from "next/link";
import { useDeferredValue, useMemo, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  FolderCog,
  History,
  Layers,
  Loader2,
  MoreHorizontal,
  Package,
  PackageCheck,
  PackagePlus,
  PackageX,
  Palette,
  Pencil,
  Plus,
  Search,
  Tag,
  Trash2,
  TriangleAlert,
  Upload,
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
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
  createCategoryAction,
  createProductAction,
  setProductActiveAction,
  updateCategoryAction,
  updateProductAction,
} from "@/lib/products/actions";
import {
  CATEGORY_GRADIENTS,
  DEFAULT_CATEGORY_GRADIENT,
  PRODUCT_UNITS,
  type ManagedCategory,
  type ManagedProduct,
  type ProductFieldErrors,
  type ProductPurchaseHistoryItem,
} from "@/lib/products/types";
import type { PropertyOption } from "@/lib/users/types";
import { cn } from "@/lib/utils";

type ProductStatusFilter = "all" | "active" | "inactive" | "low" | "out";

interface ProductFormState {
  propertyId: string;
  categoryId: string;
  name: string;
  sku: string;
  unit: string;
  price: string;
  minStock: string;
  initialStock: string;
  emoji: string;
  description: string;
  imageUrl: string;
  isActive: boolean;
}

const EMPTY_PRODUCT_FORM: ProductFormState = {
  propertyId: "",
  categoryId: "",
  name: "",
  sku: "",
  unit: "Pcs",
  price: "",
  minStock: "0",
  initialStock: "0",
  emoji: "📦",
  description: "",
  imageUrl: "",
  isActive: true,
};

interface CategoryFormState {
  name: string;
  emoji: string;
  gradient: string;
}

const EMPTY_CATEGORY_FORM: CategoryFormState = {
  name: "",
  emoji: "📦",
  gradient: DEFAULT_CATEGORY_GRADIENT,
};

const LOW_STOCK_BADGE_CLASS =
  "border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300";
const OUT_OF_STOCK_BADGE_CLASS =
  "border-red-300 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-950/60 dark:text-red-300";
const ACTIVE_BADGE_CLASS =
  "gap-1.5 border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300";
const INACTIVE_BADGE_CLASS =
  "gap-1.5 border-zinc-200 bg-zinc-50 text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400";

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

async function compressImageFile(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  try {
    const maxDimension = 640;
    const scale = Math.min(
      1,
      maxDimension / Math.max(bitmap.width, bitmap.height),
    );
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas tidak tersedia di browser ini.");

    context.drawImage(bitmap, 0, 0, width, height);
    const webp = canvas.toDataURL("image/webp", 0.82);
    let dataUrl = webp.startsWith("data:image/webp")
      ? webp
      : canvas.toDataURL("image/jpeg", 0.85);
    if (dataUrl.length > 850_000) {
      dataUrl = canvas.toDataURL("image/jpeg", 0.65);
    }
    if (dataUrl.length > 900_000) {
      throw new Error("Foto terlalu besar setelah dikompresi. Gunakan foto lain.");
    }
    return dataUrl;
  } finally {
    bitmap.close();
  }
}

export function ProductManager({
  products,
  categories,
  properties,
  purchaseHistoryByProduct = {},
}: {
  products: ManagedProduct[];
  categories: ManagedCategory[];
  properties: PropertyOption[];
  purchaseHistoryByProduct?: Record<string, ProductPurchaseHistoryItem[]>;
}) {
  const router = useRouter();
  const [historyTarget, setHistoryTarget] = useState<ManagedProduct | null>(
    null,
  );
  const [historySort, setHistorySort] = useState<"cheapest" | "latest">(
    "cheapest",
  );

  // Filter daftar produk
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [propertyFilter, setPropertyFilter] = useState<string>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<ProductStatusFilter>("all");

  // Dialog tambah / edit produk
  const [formOpen, setFormOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<ManagedProduct | null>(
    null,
  );
  const [form, setForm] = useState<ProductFormState>(EMPTY_PRODUCT_FORM);
  const [formErrors, setFormErrors] = useState<ProductFieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Dialog konfirmasi aktif / nonaktif produk
  const [toggleTarget, setToggleTarget] = useState<ManagedProduct | null>(null);
  const [toggling, setToggling] = useState(false);

  // Dialog kelola kategori
  const [categoryOpen, setCategoryOpen] = useState(false);
  const [editingCategory, setEditingCategory] =
    useState<ManagedCategory | null>(null);
  const [categoryForm, setCategoryForm] =
    useState<CategoryFormState>(EMPTY_CATEGORY_FORM);
  const [categoryErrors, setCategoryErrors] = useState<ProductFieldErrors>({});
  const [categoryError, setCategoryError] = useState<string | null>(null);
  const [categorySaving, setCategorySaving] = useState(false);

  const selectedProperty = useMemo(
    () =>
      propertyFilter === "all"
        ? null
        : properties.find((property) => property.id === propertyFilter) ?? null,
    [properties, propertyFilter],
  );

  const summary = useMemo(() => {
    const scoped =
      propertyFilter === "all"
        ? products
        : products.filter((product) => product.propertyId === propertyFilter);
    let active = 0;
    let inactive = 0;
    let low = 0;
    let out = 0;
    let value = 0;
    const categoryIds = new Set<string>();
    for (const product of scoped) {
      categoryIds.add(product.categoryId);
      if (!product.isActive) {
        inactive += 1;
        continue;
      }
      active += 1;
      if (product.stock <= 0) {
        out += 1;
      } else if (product.stock <= product.minStock) {
        low += 1;
      }
      value += product.stock * product.costPrice;
    }
    return {
      total: scoped.length,
      active,
      inactive,
      low,
      out,
      value,
      categoryCount:
        propertyFilter === "all" ? categories.length : categoryIds.size,
    };
  }, [products, categories.length, propertyFilter]);

  const filteredProducts = useMemo(() => {
    const query = deferredSearch.trim().toLowerCase();
    return products.filter((product) => {
      if (propertyFilter !== "all" && product.propertyId !== propertyFilter) {
        return false;
      }
      if (categoryFilter !== "all" && product.categoryId !== categoryFilter) {
        return false;
      }
      if (statusFilter === "active" && !product.isActive) return false;
      if (statusFilter === "inactive" && product.isActive) return false;
      if (
        statusFilter === "low" &&
        !(
          product.isActive &&
          product.stock > 0 &&
          product.stock <= product.minStock
        )
      ) {
        return false;
      }
      if (
        statusFilter === "out" &&
        !(product.isActive && product.stock <= 0)
      ) {
        return false;
      }
      if (!query) return true;
      return [
        product.name,
        product.sku,
        product.categoryName,
        product.propertyName,
        product.propertyCode,
        product.unit,
        product.emoji,
        product.description,
      ].some((value) => value.toLowerCase().includes(query));
    });
  }, [products, deferredSearch, propertyFilter, categoryFilter, statusFilter]);

  const hasActiveFilters =
    search.trim() !== "" ||
    propertyFilter !== "all" ||
    categoryFilter !== "all" ||
    statusFilter !== "all";

  const previewGradient =
    categories.find((category) => category.id === form.categoryId)?.gradient ??
    DEFAULT_CATEGORY_GRADIENT;

  function resetFilters() {
    setSearch("");
    setPropertyFilter("all");
    setCategoryFilter("all");
    setStatusFilter("all");
  }

  // -------------------------------------------------------------------------
  // Form produk
  // -------------------------------------------------------------------------

  function updateForm(patch: Partial<ProductFormState>) {
    setForm((previous) => ({ ...previous, ...patch }));
    setFormErrors((previous) => {
      const next = { ...previous };
      for (const key of Object.keys(patch)) delete next[key];
      return next;
    });
    if (formError) setFormError(null);
  }

  function openCreate() {
    setEditingProduct(null);
    setForm({ ...EMPTY_PRODUCT_FORM });
    setFormErrors({});
    setFormError(null);
    setImageError(null);
    setFormOpen(true);
  }

  function openEdit(product: ManagedProduct) {
    setEditingProduct(product);
    setForm({
      propertyId: product.propertyId,
      categoryId: product.categoryId,
      name: product.name,
      sku: product.sku,
      unit: product.unit,
      price: String(product.costPrice || product.price),
      minStock: String(product.minStock),
      initialStock: String(product.stock),
      emoji: product.emoji,
      description: product.description,
      imageUrl: product.imageUrl ?? "",
      isActive: product.isActive,
    });
    setFormErrors({});
    setFormError(null);
    setImageError(null);
    setFormOpen(true);
  }

  function handleFormOpenChange(open: boolean) {
    if (saving) return;
    setFormOpen(open);
    if (!open) {
      setEditingProduct(null);
      setFormErrors({});
      setFormError(null);
      setImageError(null);
    }
  }

  async function handlePhotoSelected(file: File | undefined) {
    if (!file) return;
    setImageError(null);
    const allowed = ["image/jpeg", "image/png", "image/webp"];
    if (!allowed.includes(file.type)) {
      setImageError("Format foto harus JPG, PNG, atau WebP.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setImageError("Ukuran file maksimal 5 MB sebelum dikompresi.");
      return;
    }
    try {
      const dataUrl = await compressImageFile(file);
      updateForm({ imageUrl: dataUrl });
      toast.success("Foto siap disimpan", {
        description: "Foto sudah dikompres otomatis agar ringan dimuat.",
      });
    } catch (error) {
      console.error("[products] photo compress error:", error);
      setImageError(
        error instanceof Error && error.message.startsWith("Foto")
          ? error.message
          : "Gagal memproses foto. Coba file lain.",
      );
    }
  }

  async function handleProductSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;

    setSaving(true);
    setFormErrors({});
    setFormError(null);

    try {
      const acquisitionPrice = toWholeNumber(form.price);
      const common = {
        categoryId: form.categoryId,
        name: form.name,
        sku: form.sku,
        unit: form.unit,
        price: acquisitionPrice,
        costPrice: acquisitionPrice,
        minStock: toWholeNumber(form.minStock),
        emoji: form.emoji,
        description: form.description,
        imageUrl: form.imageUrl,
      };

      const result = editingProduct
        ? await updateProductAction({
            productId: editingProduct.id,
            ...common,
            isActive: form.isActive,
          })
        : await createProductAction({
            propertyId: form.propertyId,
            ...common,
            initialStock: toWholeNumber(form.initialStock),
          });

      if (!result.ok) {
        setFormErrors(result.fieldErrors ?? {});
        setFormError(result.error);
        toast.error("Gagal menyimpan produk", { description: result.error });
        return;
      }

      setFormOpen(false);
      setEditingProduct(null);
      setForm(EMPTY_PRODUCT_FORM);
      toast.success(result.message);
      router.refresh();
    } catch (error) {
      console.error("[products] submit error:", error);
      setFormError("Terjadi kendala jaringan atau server. Coba lagi.");
      toast.error("Terjadi kendala", {
        description: "Permintaan gagal diproses. Coba lagi beberapa saat.",
      });
    } finally {
      setSaving(false);
    }
  }

  // -------------------------------------------------------------------------
  // Aktif / nonaktif produk
  // -------------------------------------------------------------------------

  async function handleToggleActive() {
    if (!toggleTarget || toggling) return;

    setToggling(true);
    try {
      const result = await setProductActiveAction({
        productId: toggleTarget.id,
        isActive: !toggleTarget.isActive,
      });

      if (!result.ok) {
        toast.error("Gagal mengubah status produk", {
          description: result.error,
        });
        return;
      }

      setToggleTarget(null);
      toast.success(result.message);
      router.refresh();
    } catch (error) {
      console.error("[products] toggle error:", error);
      toast.error("Terjadi kendala", {
        description: "Permintaan gagal diproses. Coba lagi beberapa saat.",
      });
    } finally {
      setToggling(false);
    }
  }

  // -------------------------------------------------------------------------
  // Kategori
  // -------------------------------------------------------------------------

  function resetCategoryForm() {
    setEditingCategory(null);
    setCategoryForm({ ...EMPTY_CATEGORY_FORM });
    setCategoryErrors({});
    setCategoryError(null);
  }

  function handleCategoryOpenChange(open: boolean) {
    if (categorySaving) return;
    setCategoryOpen(open);
    if (!open) resetCategoryForm();
  }

  function startEditCategory(category: ManagedCategory) {
    setEditingCategory(category);
    setCategoryForm({
      name: category.name,
      emoji: category.emoji,
      gradient: category.gradient,
    });
    setCategoryErrors({});
    setCategoryError(null);
  }

  function updateCategoryForm(patch: Partial<CategoryFormState>) {
    setCategoryForm((previous) => ({ ...previous, ...patch }));
    setCategoryErrors((previous) => {
      const next = { ...previous };
      for (const key of Object.keys(patch)) delete next[key];
      return next;
    });
    if (categoryError) setCategoryError(null);
  }

  async function handleCategorySubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (categorySaving) return;

    setCategorySaving(true);
    setCategoryErrors({});
    setCategoryError(null);

    try {
      const result = editingCategory
        ? await updateCategoryAction({
            categoryId: editingCategory.id,
            name: categoryForm.name,
            emoji: categoryForm.emoji,
            gradient: categoryForm.gradient,
          })
        : await createCategoryAction({
            name: categoryForm.name,
            emoji: categoryForm.emoji,
            gradient: categoryForm.gradient,
          });

      if (!result.ok) {
        setCategoryErrors(result.fieldErrors ?? {});
        setCategoryError(result.error);
        toast.error("Gagal menyimpan kategori", {
          description: result.error,
        });
        return;
      }

      toast.success(result.message);
      resetCategoryForm();
      router.refresh();
    } catch (error) {
      console.error("[products] category submit error:", error);
      setCategoryError("Terjadi kendala jaringan atau server. Coba lagi.");
      toast.error("Terjadi kendala", {
        description: "Permintaan gagal diproses. Coba lagi beberapa saat.",
      });
    } finally {
      setCategorySaving(false);
    }
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">
          Filter tampilan produk berdasarkan property:
        </p>
        <Select value={propertyFilter} onValueChange={setPropertyFilter}>
          <SelectTrigger
            className="h-9 w-full text-xs sm:w-[220px]"
            aria-label="Filter property"
          >
            <SelectValue placeholder="Semua property" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Semua Property</SelectItem>
            {properties.map((property) => (
              <SelectItem key={property.id} value={property.id}>
                {property.name} ({property.code})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Card className="gap-0 py-4">
          <CardContent className="flex items-start justify-between gap-2 px-4">
            <div>
              <p className="text-xs text-muted-foreground">Total produk</p>
              <p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums">
                {summary.total}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                {summary.active} aktif · {summary.inactive} nonaktif
              </p>
            </div>
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-sky-100 text-sky-600 dark:bg-sky-950 dark:text-sky-400">
              <Package className="size-4" />
            </span>
          </CardContent>
        </Card>
        <Card className="gap-0 py-4">
          <CardContent className="flex items-start justify-between gap-2 px-4">
            <div>
              <p className="text-xs text-muted-foreground">Stok menipis</p>
              <p className="mt-1 text-2xl font-semibold tracking-tight text-amber-600 tabular-nums dark:text-amber-400">
                {summary.low}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                {summary.out} produk stok habis
              </p>
            </div>
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-600 dark:bg-amber-950 dark:text-amber-400">
              <TriangleAlert className="size-4" />
            </span>
          </CardContent>
        </Card>
        <Card className="gap-0 py-4">
          <CardContent className="flex items-start justify-between gap-2 px-4">
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">
                Nilai persediaan (AVG)
              </p>
              <p className="mt-1 truncate text-2xl font-semibold tracking-tight tabular-nums">
                {formatCompactIDR(summary.value)}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                Stok produk aktif × harga perolehan (AVG)
              </p>
            </div>
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400">
              <Wallet className="size-4" />
            </span>
          </CardContent>
        </Card>
        <Card className="gap-0 py-4">
          <CardContent className="flex items-start justify-between gap-2 px-4">
            <div>
              <p className="text-xs text-muted-foreground">Kategori produk</p>
              <p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums">
                {summary.categoryCount}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                {selectedProperty
                  ? selectedProperty.name
                  : `${properties.length} property dikelola`}
              </p>
            </div>
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-violet-100 text-violet-600 dark:bg-violet-950 dark:text-violet-400">
              <Layers className="size-4" />
            </span>
          </CardContent>
        </Card>
      </div>

      <Card className="gap-0 overflow-hidden py-0">
        <CardHeader className="gap-4 border-b px-4 py-5 sm:px-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="space-y-1">
              <CardTitle className="flex items-center gap-2 text-base">
                <Tag className="size-4" />
                Daftar Produk
              </CardTitle>
              <CardDescription>
                Kelola katalog per property: harga perolehan (AVG), minimum
                stok, foto, dan status aktif. Perubahan stok lewat halaman
                Pembelian atau Persediaan.
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-9 shrink-0"
                onClick={() => setCategoryOpen(true)}
              >
                <FolderCog />
                Kelola Kategori
              </Button>
              <Button
                type="button"
                size="sm"
                className="h-9 shrink-0"
                onClick={openCreate}
              >
                <Plus />
                Tambah Produk
              </Button>
            </div>
          </div>

          <div className="flex flex-col gap-2 lg:flex-row">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Cari nama produk, SKU, kategori, property…"
                className="h-9 pl-9"
                aria-label="Cari produk"
              />
            </div>
            <Select value={categoryFilter} onValueChange={setCategoryFilter}>
              <SelectTrigger
                className="h-9 w-full text-xs lg:w-[170px]"
                aria-label="Filter kategori"
              >
                <SelectValue placeholder="Semua kategori" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua kategori</SelectItem>
                {categories.map((category) => (
                  <SelectItem key={category.id} value={category.id}>
                    {category.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select
              value={statusFilter}
              onValueChange={(value) =>
                setStatusFilter(value as ProductStatusFilter)
              }
            >
              <SelectTrigger
                className="h-9 w-full text-xs lg:w-[170px]"
                aria-label="Filter status produk"
              >
                <SelectValue placeholder="Semua status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua status</SelectItem>
                <SelectItem value="active">Aktif</SelectItem>
                <SelectItem value="inactive">Nonaktif</SelectItem>
                <SelectItem value="low">Stok menipis</SelectItem>
                <SelectItem value="out">Stok habis</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table className="min-w-[1040px]">
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="pl-4 sm:pl-6">Produk</TableHead>
                  <TableHead>Property</TableHead>
                  <TableHead>Kategori</TableHead>
                  <TableHead className="text-right">Harga</TableHead>
                  <TableHead>Stok</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="pr-4 text-right sm:pr-6">
                    Aksi
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredProducts.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={7}
                      className="h-32 text-center text-sm text-muted-foreground"
                    >
                      {products.length === 0
                        ? "Belum ada produk. Tambahkan produk pertama untuk property-mu."
                        : "Tidak ada produk yang cocok dengan pencarian atau filter."}
                      {products.length > 0 && hasActiveFilters && (
                        <div className="mt-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={resetFilters}
                          >
                            Reset filter
                          </Button>
                        </div>
                      )}
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredProducts.map((product) => {
                    const low =
                      product.isActive &&
                      product.stock > 0 &&
                      product.stock <= product.minStock;
                    const out = product.isActive && product.stock <= 0;
                    return (
                      <TableRow key={product.id}>
                        <TableCell className="pl-4 sm:pl-6">
                          <div className="flex items-center gap-3">
                            <ProductThumb
                              imageUrl={product.imageUrl}
                              emoji={product.emoji}
                              gradient={product.categoryGradient}
                              alt={product.name}
                              className="size-10"
                              emojiClassName="text-lg"
                            />
                            <div className="min-w-0">
                              <p className="max-w-[220px] truncate text-sm font-medium">
                                {product.name}
                              </p>
                              <p className="font-mono text-[11px] text-muted-foreground">
                                {product.sku} · {product.unit}
                              </p>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <p className="text-xs font-medium">
                            {product.propertyName}
                          </p>
                          <p className="font-mono text-[11px] text-muted-foreground">
                            {product.propertyCode}
                          </p>
                        </TableCell>
                        <TableCell>
                          <span className="inline-flex items-center gap-1.5 text-xs">
                            <span aria-hidden>{product.categoryEmoji}</span>
                            {product.categoryName}
                          </span>
                        </TableCell>
                        <TableCell className="text-right">
                          <p className="text-sm font-medium tabular-nums">
                            {formatIDR(product.costPrice || product.price)}
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            AVG / {product.unit}
                          </p>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-col items-start gap-1">
                            <p
                              className={cn(
                                "text-sm font-medium tabular-nums",
                                out && "text-destructive",
                              )}
                            >
                              {formatNumber(product.stock)} {product.unit}
                            </p>
                            <p className="text-[11px] text-muted-foreground tabular-nums">
                              Min. {formatNumber(product.minStock)}
                            </p>
                            {out && (
                              <Badge
                                variant="outline"
                                className={cn(
                                  "h-5 px-1.5 text-[10px]",
                                  OUT_OF_STOCK_BADGE_CLASS,
                                )}
                              >
                                Stok habis
                              </Badge>
                            )}
                            {low && (
                              <Badge
                                variant="outline"
                                className={cn(
                                  "h-5 px-1.5 text-[10px]",
                                  LOW_STOCK_BADGE_CLASS,
                                )}
                              >
                                Stok menipis
                              </Badge>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          {product.isActive ? (
                            <Badge
                              variant="outline"
                              className={cn("font-normal", ACTIVE_BADGE_CLASS)}
                            >
                              <span className="size-1.5 rounded-full bg-emerald-500" />
                              Aktif
                            </Badge>
                          ) : (
                            <Badge
                              variant="outline"
                              className={cn(
                                "font-normal",
                                INACTIVE_BADGE_CLASS,
                              )}
                            >
                              <span className="size-1.5 rounded-full bg-zinc-400" />
                              Nonaktif
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell className="pr-4 text-right sm:pr-6">
                          <div className="inline-flex items-center justify-end gap-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="size-8"
                              onClick={() => setHistoryTarget(product)}
                              title="Histori pembelian & harga supplier"
                              aria-label={`Histori pembelian ${product.name}`}
                            >
                              <History className="size-4" />
                            </Button>
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  className="size-8"
                                  aria-label={`Aksi untuk ${product.name}`}
                                >
                                  <MoreHorizontal className="size-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end" className="w-52">
                                <DropdownMenuItem
                                  onSelect={() => setHistoryTarget(product)}
                                >
                                  <History />
                                  Histori pembelian
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onSelect={() => openEdit(product)}
                                >
                                  <Pencil />
                                  Edit produk
                                </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              {product.isActive ? (
                                <DropdownMenuItem
                                  variant="destructive"
                                  onSelect={() => setToggleTarget(product)}
                                >
                                  <PackageX />
                                  Nonaktifkan produk
                                </DropdownMenuItem>
                              ) : (
                                <DropdownMenuItem
                                  onSelect={() => setToggleTarget(product)}
                                >
                                  <PackageCheck />
                                  Aktifkan produk
                                </DropdownMenuItem>
                              )}
                            </DropdownMenuContent>
                          </DropdownMenu>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
          {filteredProducts.length > 0 &&
            filteredProducts.length !== products.length && (
              <div className="border-t px-4 py-2.5 text-xs text-muted-foreground sm:px-6">
                Menampilkan {filteredProducts.length} dari {products.length}{" "}
                produk.
              </div>
            )}
        </CardContent>
      </Card>

      {/* Dialog tambah / edit produk */}
      <Dialog open={formOpen} onOpenChange={handleFormOpenChange}>
        <DialogContent className="max-h-[92svh] gap-0 overflow-y-auto p-0 sm:max-w-2xl">
          <form onSubmit={handleProductSubmit} noValidate>
            <DialogHeader className="border-b px-5 py-4">
              <DialogTitle className="flex items-center gap-2">
                {editingProduct ? (
                  <Pencil className="size-4" />
                ) : (
                  <PackagePlus className="size-4" />
                )}
                {editingProduct ? "Edit Produk" : "Tambah Produk"}
              </DialogTitle>
              <DialogDescription>
                {editingProduct
                  ? "Perbarui detail produk, harga, minimum stok, foto, dan status aktif. Stok tidak diubah dari form ini."
                  : "Lengkapi data produk untuk property tertentu. Stok awal (bila diisi) otomatis tercatat sebagai transaksi Stock In."}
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
                  <Label htmlFor="product-property">Property</Label>
                  <Select
                    value={form.propertyId || undefined}
                    onValueChange={(value) =>
                      updateForm({ propertyId: value })
                    }
                    disabled={saving || Boolean(editingProduct)}
                  >
                    <SelectTrigger
                      id="product-property"
                      className="h-10 w-full"
                      aria-invalid={Boolean(formErrors.propertyId)}
                    >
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
                  <p className="text-[11px] text-muted-foreground">
                    {editingProduct
                      ? "Property tidak dapat diubah setelah produk dibuat."
                      : "Produk hanya tampil di katalog staff property ini."}
                  </p>
                  <FieldError message={formErrors.propertyId} />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="product-category">Kategori</Label>
                  <Select
                    value={form.categoryId || undefined}
                    onValueChange={(value) =>
                      updateForm({ categoryId: value })
                    }
                    disabled={saving}
                  >
                    <SelectTrigger
                      id="product-category"
                      className="h-10 w-full"
                      aria-invalid={Boolean(formErrors.categoryId)}
                    >
                      <SelectValue placeholder="Pilih kategori" />
                    </SelectTrigger>
                    <SelectContent>
                      {categories.map((category) => (
                        <SelectItem key={category.id} value={category.id}>
                          <span aria-hidden>{category.emoji}</span>
                          {category.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FieldError message={formErrors.categoryId} />
                </div>

                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="product-name">Nama produk</Label>
                  <Input
                    id="product-name"
                    value={form.name}
                    onChange={(event) =>
                      updateForm({ name: event.target.value })
                    }
                    placeholder="cth. Hand Soap Refill"
                    autoComplete="off"
                    className="h-10"
                    aria-invalid={Boolean(formErrors.name)}
                    disabled={saving}
                  />
                  <FieldError message={formErrors.name} />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="product-sku">SKU</Label>
                  <Input
                    id="product-sku"
                    value={form.sku}
                    onChange={(event) =>
                      updateForm({ sku: event.target.value.toUpperCase() })
                    }
                    placeholder="cth. CLN-001"
                    autoComplete="off"
                    maxLength={24}
                    className="h-10 font-mono text-sm uppercase"
                    aria-invalid={Boolean(formErrors.sku)}
                    disabled={saving}
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Unik per property. Huruf/angka, garis hubung, garis bawah.
                  </p>
                  <FieldError message={formErrors.sku} />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="product-unit">Satuan</Label>
                  <Select
                    value={form.unit}
                    onValueChange={(value) => updateForm({ unit: value })}
                    disabled={saving}
                  >
                    <SelectTrigger
                      id="product-unit"
                      className="h-10 w-full"
                      aria-invalid={Boolean(formErrors.unit)}
                    >
                      <SelectValue placeholder="Pilih satuan" />
                    </SelectTrigger>
                    <SelectContent>
                      {PRODUCT_UNITS.map((unit) => (
                        <SelectItem key={unit} value={unit}>
                          {unit}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-[11px] text-muted-foreground">
                    Satu satuan tetap per produk.
                  </p>
                  <FieldError message={formErrors.unit} />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="product-price">
                    Harga perolehan / AVG (Rp)
                  </Label>
                  <Input
                    id="product-price"
                    type="number"
                    min={0}
                    step={1}
                    inputMode="numeric"
                    value={form.price}
                    onChange={(event) =>
                      updateForm({ price: event.target.value })
                    }
                    placeholder="cth. 35000"
                    className="h-10 tabular-nums"
                    aria-invalid={Boolean(formErrors.price)}
                    disabled={saving}
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Diperbarui otomatis saat ada Pembelian (Moving Average).
                  </p>
                  <FieldError message={formErrors.price} />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="product-min-stock">Minimum stok</Label>
                  <Input
                    id="product-min-stock"
                    type="number"
                    min={0}
                    step={1}
                    inputMode="numeric"
                    value={form.minStock}
                    onChange={(event) =>
                      updateForm({ minStock: event.target.value })
                    }
                    placeholder="cth. 10"
                    className="h-10 tabular-nums"
                    aria-invalid={Boolean(formErrors.minStock)}
                    disabled={saving}
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Alert muncul saat stok mencapai atau di bawah angka ini.
                  </p>
                  <FieldError message={formErrors.minStock} />
                </div>

                {editingProduct ? (
                  <div className="space-y-1.5">
                    <Label>Stok saat ini</Label>
                    <div className="flex h-10 items-center justify-between rounded-md border bg-muted/40 px-3 text-sm">
                      <span className="font-semibold tabular-nums">
                        {formatNumber(editingProduct.stock)}{" "}
                        {editingProduct.unit}
                      </span>
                      <span className="text-[11px] text-muted-foreground">
                        Lewat menu Persediaan
                      </span>
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      Gunakan Stock In, Stock Out, atau Adjustment di halaman
                      Persediaan agar setiap perubahan tercatat.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <Label htmlFor="product-initial-stock">Stok awal</Label>
                    <Input
                      id="product-initial-stock"
                      type="number"
                      min={0}
                      step={1}
                      inputMode="numeric"
                      value={form.initialStock}
                      onChange={(event) =>
                        updateForm({ initialStock: event.target.value })
                      }
                      placeholder="0"
                      className="h-10 tabular-nums"
                      aria-invalid={Boolean(formErrors.initialStock)}
                      disabled={saving}
                    />
                    <p className="text-[11px] text-muted-foreground">
                      Bila &gt; 0, tercatat otomatis sebagai Stock In “Stok
                      awal saat produk dibuat”.
                    </p>
                    <FieldError message={formErrors.initialStock} />
                  </div>
                )}

                <div className="space-y-1.5">
                  <Label htmlFor="product-emoji">Emoji produk</Label>
                  <Input
                    id="product-emoji"
                    value={form.emoji}
                    onChange={(event) =>
                      updateForm({ emoji: event.target.value })
                    }
                    placeholder="📦"
                    maxLength={12}
                    autoComplete="off"
                    className="h-10"
                    aria-invalid={Boolean(formErrors.emoji)}
                    disabled={saving}
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Tampil di katalog bila produk belum punya foto.
                  </p>
                  <FieldError message={formErrors.emoji} />
                </div>

                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="product-description">Deskripsi</Label>
                  <Textarea
                    id="product-description"
                    value={form.description}
                    onChange={(event) =>
                      updateForm({ description: event.target.value })
                    }
                    placeholder="Kegunaan singkat produk untuk staff (opsional)."
                    rows={3}
                    maxLength={400}
                    aria-invalid={Boolean(formErrors.description)}
                    disabled={saving}
                  />
                  <FieldError message={formErrors.description} />
                </div>
              </div>

              {/* Foto produk */}
              <div className="space-y-2.5 rounded-xl border bg-muted/20 p-3.5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                  <ProductThumb
                    imageUrl={form.imageUrl || null}
                    emoji={form.emoji || "📦"}
                    gradient={previewGradient}
                    alt={form.name ? `Pratinjau ${form.name}` : "Pratinjau foto produk"}
                    className="size-20 rounded-xl border"
                    emojiClassName="text-3xl"
                  />
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <Label htmlFor="product-photo">Foto produk (opsional)</Label>
                    <div className="flex flex-wrap gap-2">
                      <input
                        ref={fileInputRef}
                        id="product-photo"
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="hidden"
                        onChange={(event) => {
                          const file = event.target.files?.[0];
                          event.target.value = "";
                          void handlePhotoSelected(file);
                        }}
                        disabled={saving}
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={saving}
                      >
                        <Upload />
                        {form.imageUrl ? "Ganti Foto" : "Unggah Foto"}
                      </Button>
                      {form.imageUrl && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="text-destructive hover:text-destructive"
                          onClick={() => {
                            updateForm({ imageUrl: "" });
                            setImageError(null);
                          }}
                          disabled={saving}
                        >
                          <Trash2 />
                          Hapus Foto
                        </Button>
                      )}
                    </div>
                    <p className="text-[11px] leading-relaxed text-muted-foreground">
                      JPG, PNG, atau WebP (maks. 5 MB). Foto dikompres otomatis
                      hingga 640 px lalu disimpan bersama produk. Tanpa foto,
                      katalog memakai emoji dan warna kategori.
                    </p>
                    {imageError && (
                      <p className="text-xs text-destructive">{imageError}</p>
                    )}
                  </div>
                </div>
              </div>

              {editingProduct && (
                <div className="flex items-center justify-between gap-3 rounded-lg border px-3.5 py-3">
                  <div className="space-y-0.5">
                    <Label
                      htmlFor="product-active"
                      className="text-sm font-medium"
                    >
                      Produk aktif
                    </Label>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      Produk nonaktif tidak tampil di katalog staff dan tidak
                      menerima mutasi stok baru. Riwayat &amp; stok tetap
                      tersimpan.
                    </p>
                  </div>
                  <Switch
                    id="product-active"
                    checked={form.isActive}
                    onCheckedChange={(checked) =>
                      updateForm({ isActive: checked })
                    }
                    disabled={saving}
                  />
                </div>
              )}
            </div>

            <DialogFooter className="border-t px-5 py-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => handleFormOpenChange(false)}
                disabled={saving}
              >
                Batal
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? (
                  <>
                    <Loader2 className="animate-spin" />
                    Menyimpan…
                  </>
                ) : editingProduct ? (
                  "Simpan Perubahan"
                ) : (
                  "Buat Produk"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Dialog konfirmasi nonaktif / aktif produk */}
      <Dialog
        open={toggleTarget !== null}
        onOpenChange={(open) => {
          if (!open && !toggling) setToggleTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {toggleTarget?.isActive ? (
                <PackageX className="size-4 text-destructive" />
              ) : (
                <PackageCheck className="size-4 text-emerald-600 dark:text-emerald-400" />
              )}
              {toggleTarget?.isActive
                ? "Nonaktifkan produk?"
                : "Aktifkan produk?"}
            </DialogTitle>
            <DialogDescription className="leading-relaxed">
              {toggleTarget?.isActive ? (
                <>
                  <span className="font-medium text-foreground">
                    {toggleTarget.name}
                  </span>{" "}
                  ({toggleTarget.sku}) akan disembunyikan dari katalog staff
                  dan tidak bisa dipilih untuk Stock In, Stock Out, maupun
                  Adjustment. Stok saat ini{" "}
                  {formatNumber(toggleTarget.stock)} {toggleTarget.unit} dan
                  seluruh riwayat mutasinya tetap tersimpan; produk bisa
                  diaktifkan kembali kapan saja.
                </>
              ) : (
                <>
                  <span className="font-medium text-foreground">
                    {toggleTarget?.name}
                  </span>{" "}
                  ({toggleTarget?.sku}) akan tampil lagi di katalog staff
                  property-nya dan bisa menerima mutasi stok. Stok saat ini{" "}
                  {toggleTarget ? formatNumber(toggleTarget.stock) : 0}{" "}
                  {toggleTarget?.unit}.
                </>
              )}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setToggleTarget(null)}
              disabled={toggling}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant={toggleTarget?.isActive ? "destructive" : "default"}
              onClick={handleToggleActive}
              disabled={toggling}
            >
              {toggling ? (
                <>
                  <Loader2 className="animate-spin" />
                  Memproses…
                </>
              ) : toggleTarget?.isActive ? (
                "Nonaktifkan Produk"
              ) : (
                "Aktifkan Produk"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog kelola kategori */}
      <Dialog open={categoryOpen} onOpenChange={handleCategoryOpenChange}>
        <DialogContent className="max-h-[92svh] gap-0 overflow-y-auto p-0 sm:max-w-lg">
          <DialogHeader className="border-b px-5 py-4">
            <DialogTitle className="flex items-center gap-2">
              <FolderCog className="size-4" />
              Kelola Kategori
            </DialogTitle>
            <DialogDescription>
              Kategori mengelompokkan produk di katalog staff. Kategori yang
              sudah dipakai produk tidak dapat dihapus agar riwayat tetap
              utuh.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-5 px-5 py-5">
            <form
              onSubmit={handleCategorySubmit}
              noValidate
              className="space-y-3 rounded-xl border bg-muted/20 p-3.5"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-medium">
                  {editingCategory
                    ? `Edit kategori: ${editingCategory.name}`
                    : "Tambah kategori baru"}
                </p>
                {editingCategory && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    onClick={resetCategoryForm}
                    disabled={categorySaving}
                  >
                    Batal edit
                  </Button>
                )}
              </div>

              {categoryError && (
                <div
                  role="alert"
                  className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs leading-relaxed text-destructive"
                >
                  {categoryError}
                </div>
              )}

              <div className="flex items-end gap-3">
                <div className="flex size-11 shrink-0 items-center justify-center rounded-xl border">
                  <span
                    className={cn(
                      "flex size-full items-center justify-center rounded-xl bg-linear-to-br text-xl",
                      categoryForm.gradient,
                    )}
                    aria-hidden
                  >
                    {categoryForm.emoji || "📦"}
                  </span>
                </div>
                <div className="min-w-0 flex-1 space-y-1.5">
                  <Label htmlFor="category-name">Nama kategori</Label>
                  <Input
                    id="category-name"
                    value={categoryForm.name}
                    onChange={(event) =>
                      updateCategoryForm({ name: event.target.value })
                    }
                    placeholder="cth. Cleaning Supplies"
                    autoComplete="off"
                    className="h-10"
                    aria-invalid={Boolean(categoryErrors.name)}
                    disabled={categorySaving}
                  />
                  <FieldError message={categoryErrors.name} />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-[110px_1fr]">
                <div className="space-y-1.5">
                  <Label htmlFor="category-emoji">Emoji</Label>
                  <Input
                    id="category-emoji"
                    value={categoryForm.emoji}
                    onChange={(event) =>
                      updateCategoryForm({ emoji: event.target.value })
                    }
                    placeholder="📦"
                    maxLength={12}
                    autoComplete="off"
                    className="h-10"
                    aria-invalid={Boolean(categoryErrors.emoji)}
                    disabled={categorySaving}
                  />
                  <FieldError message={categoryErrors.emoji} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="category-gradient">Warna kategori</Label>
                  <Select
                    value={categoryForm.gradient}
                    onValueChange={(value) =>
                      updateCategoryForm({ gradient: value })
                    }
                    disabled={categorySaving}
                  >
                    <SelectTrigger
                      id="category-gradient"
                      className="h-10 w-full"
                      aria-invalid={Boolean(categoryErrors.gradient)}
                    >
                      <SelectValue placeholder="Pilih warna" />
                    </SelectTrigger>
                    <SelectContent>
                      {CATEGORY_GRADIENTS.map((preset) => (
                        <SelectItem key={preset.id} value={preset.value}>
                          <Palette className="size-3.5 text-muted-foreground" />
                          {preset.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FieldError message={categoryErrors.gradient} />
                </div>
              </div>

              <Button
                type="submit"
                size="sm"
                className="w-full"
                disabled={categorySaving}
              >
                {categorySaving ? (
                  <>
                    <Loader2 className="animate-spin" />
                    Menyimpan…
                  </>
                ) : editingCategory ? (
                  <>
                    <Pencil />
                    Simpan Kategori
                  </>
                ) : (
                  <>
                    <Plus />
                    Tambah Kategori
                  </>
                )}
              </Button>
            </form>

            <div className="space-y-2">
              <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                Kategori terdaftar ({categories.length})
              </p>
              <div className="divide-y rounded-xl border">
                {categories.map((category) => (
                  <div
                    key={category.id}
                    className="flex items-center gap-3 px-3 py-2.5"
                  >
                    <span
                      aria-hidden
                      className={cn(
                        "flex size-9 shrink-0 items-center justify-center rounded-lg bg-linear-to-br text-lg",
                        category.gradient,
                      )}
                    >
                      {category.emoji}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">
                        {category.name}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {category.productCount} produk
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => startEditCategory(category)}
                      disabled={categorySaving}
                      aria-label={`Edit kategori ${category.name}`}
                    >
                      <Pencil className="size-3.5" />
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <DialogFooter className="border-t px-5 py-4">
            <Button
              type="button"
              variant="outline"
              onClick={() => handleCategoryOpenChange(false)}
              disabled={categorySaving}
            >
              Tutup
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog Histori Pembelian & Perbandingan Supplier */}
      <Dialog
        open={Boolean(historyTarget)}
        onOpenChange={(open) => {
          if (!open) setHistoryTarget(null);
        }}
      >
        <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-2xl">
          {historyTarget && (() => {
            const rawHistory =
              purchaseHistoryByProduct[historyTarget.id] ?? [];
            const minPrice =
              rawHistory.length > 0
                ? Math.min(...rawHistory.map((item) => item.unitPrice))
                : null;
            const cheapestItem =
              minPrice !== null
                ? rawHistory.find((item) => item.unitPrice === minPrice) ?? null
                : null;
            const sortedHistory = [...rawHistory].sort((a, b) =>
              historySort === "cheapest"
                ? a.unitPrice - b.unitPrice ||
                  b.purchasedAt.localeCompare(a.purchasedAt)
                : b.purchasedAt.localeCompare(a.purchasedAt),
            );

            return (
              <>
                <DialogHeader>
                  <DialogTitle className="flex items-center gap-2">
                    <span>{historyTarget.emoji}</span>
                    <span>Histori Pembelian · {historyTarget.name}</span>
                  </DialogTitle>
                  <DialogDescription>
                    {historyTarget.sku} · {historyTarget.propertyName} (
                    {historyTarget.propertyCode})
                  </DialogDescription>
                </DialogHeader>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 dark:border-emerald-900 dark:bg-emerald-950/30">
                    <p className="text-xs text-muted-foreground">
                      Supplier Termurah
                    </p>
                    {cheapestItem ? (
                      <>
                        <p className="mt-1 text-base font-semibold text-emerald-700 dark:text-emerald-300">
                          {cheapestItem.supplier}
                        </p>
                        <p className="text-xs text-muted-foreground tabular-nums">
                          {formatIDR(cheapestItem.unitPrice)} /{" "}
                          {historyTarget.unit} ·{" "}
                          {formatDateTimeShort(
                            new Date(cheapestItem.purchasedAt),
                          )}
                        </p>
                      </>
                    ) : (
                      <p className="mt-1 text-sm text-muted-foreground">
                        Belum ada data pembelian
                      </p>
                    )}
                  </div>

                  <div className="rounded-xl border bg-muted/30 p-3">
                    <p className="text-xs text-muted-foreground">
                      Harga Perolehan Saat Ini (AVG)
                    </p>
                    <p className="mt-1 text-base font-semibold tabular-nums">
                      {formatIDR(
                        historyTarget.costPrice || historyTarget.price,
                      )}{" "}
                      <span className="text-xs font-normal text-muted-foreground">
                        / {historyTarget.unit}
                      </span>
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Stok tersedia: {formatNumber(historyTarget.stock)}{" "}
                      {historyTarget.unit}
                    </p>
                  </div>
                </div>

                {rawHistory.length === 0 ? (
                  <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed px-6 py-10 text-center">
                    <p className="text-sm font-medium">
                      Belum ada histori pembelian untuk produk ini
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Catat pembelian di halaman Pembelian untuk membandingkan
                      harga antar-supplier.
                    </p>
                    <Button size="sm" variant="outline" asChild>
                      <Link href="/admin/purchases">Buka Halaman Pembelian</Link>
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs text-muted-foreground">
                        {rawHistory.length} transaksi pembelian tercatat
                      </p>
                      <div className="flex gap-1">
                        <Button
                          type="button"
                          size="xs"
                          variant={
                            historySort === "cheapest" ? "default" : "outline"
                          }
                          onClick={() => setHistorySort("cheapest")}
                        >
                          Termurah dulu
                        </Button>
                        <Button
                          type="button"
                          size="xs"
                          variant={
                            historySort === "latest" ? "default" : "outline"
                          }
                          onClick={() => setHistorySort("latest")}
                        >
                          Terbaru dulu
                        </Button>
                      </div>
                    </div>

                    <div className="overflow-x-auto rounded-xl border">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Supplier</TableHead>
                            <TableHead>No. Pembelian</TableHead>
                            <TableHead className="text-right">Qty</TableHead>
                            <TableHead className="text-right">
                              Harga Beli
                            </TableHead>
                            <TableHead className="text-right">Tanggal</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {sortedHistory.map((item) => {
                            const isCheapest = item.unitPrice === minPrice;
                            return (
                              <TableRow key={item.id}>
                                <TableCell>
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="font-medium">
                                      {item.supplier}
                                    </span>
                                    {isCheapest && (
                                      <Badge className="h-5 bg-emerald-600 px-1.5 text-[10px] text-white hover:bg-emerald-600">
                                        Termurah
                                      </Badge>
                                    )}
                                  </div>
                                  {item.invoiceNumber && (
                                    <p className="font-mono text-[11px] text-muted-foreground">
                                      Nota: {item.invoiceNumber}
                                    </p>
                                  )}
                                </TableCell>
                                <TableCell className="font-mono text-xs">
                                  {item.purchaseNumber}
                                </TableCell>
                                <TableCell className="text-right text-xs tabular-nums">
                                  {formatNumber(item.qty)} {item.unit}
                                </TableCell>
                                <TableCell className="text-right font-semibold tabular-nums">
                                  {formatIDR(item.unitPrice)}
                                </TableCell>
                                <TableCell className="text-right text-xs text-muted-foreground whitespace-nowrap">
                                  {formatDateTimeShort(
                                    new Date(item.purchasedAt),
                                  )}
                                </TableCell>
                              </TableRow>
                            );
                          })}
                        </TableBody>
                      </Table>
                    </div>
                  </div>
                )}

                <DialogFooter>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setHistoryTarget(null)}
                  >
                    Tutup
                  </Button>
                </DialogFooter>
              </>
            );
          })()}
        </DialogContent>
      </Dialog>
    </>
  );
}
