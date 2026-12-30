"use client";

import { useDeferredValue, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeftRight,
  Building2,
  CalendarDays,
  Check,
  CheckCircle2,
  CircleAlert,
  CircleCheck,
  Clock,
  Eye,
  HandCoins,
  Loader2,
  Package,
  PackageCheck,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Undo2,
  X,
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
  approveBorrowingAction,
  createBorrowingAction,
  dispatchBorrowingAction,
  recordBorrowingReturnAction,
  rejectBorrowingAction,
  verifyBorrowingReturnAction,
} from "@/lib/borrowing/actions";
import {
  BORROWING_ACTIVE_STATUSES,
  BORROWING_RETURNABLE_STATUSES,
  BORROWING_VERIFIABLE_STATUSES,
  isBorrowingDebtStatus,
  type BorrowingProductOption,
  type BorrowingPropertyOption,
  type BorrowingStatus,
  type BorrowingView,
} from "@/lib/borrowing/types";
import { formatDateTimeShort, formatIDR, formatNumber } from "@/lib/format";
import { BORROWING_STATUS_CLASS } from "@/lib/status";
import { cn } from "@/lib/utils";

type FilterKey =
  | "all"
  | "waiting"
  | "approved"
  | "active"
  | "settled"
  | "rejected";

const FILTERS: Array<{
  key: FilterKey;
  label: string;
  statuses: BorrowingStatus[] | null;
}> = [
  { key: "all", label: "Semua", statuses: null },
  { key: "waiting", label: "Menunggu Approval", statuses: ["Waiting Approval"] },
  { key: "approved", label: "Disetujui", statuses: ["Approved"] },
  { key: "active", label: "Sedang Dipinjam", statuses: BORROWING_ACTIVE_STATUSES },
  { key: "settled", label: "Lunas", statuses: ["Settled"] },
  { key: "rejected", label: "Ditolak", statuses: ["Rejected"] },
];

interface CreateRow {
  key: string;
  productId: string;
  qty: string;
}

function nextRowKey(): string {
  return `row-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function parseQty(raw: string | undefined, fallback = 0): number {
  if (raw === undefined) return fallback;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(0, Math.floor(parsed));
}

function filterByProperty(
  borrowings: BorrowingView[],
  propertyFilter: string,
): BorrowingView[] {
  if (propertyFilter === "all") return borrowings;
  return borrowings.filter(
    (b) =>
      b.fromPropertyId === propertyFilter || b.toPropertyId === propertyFilter,
  );
}

export function BorrowingManager({
  borrowings,
  mode,
  properties = [],
  products = [],
}: {
  borrowings: BorrowingView[];
  mode: "admin" | "finance";
  properties?: BorrowingPropertyOption[];
  products?: BorrowingProductOption[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [filter, setFilter] = useState<FilterKey>("all");
  const [propertyFilter, setPropertyFilter] = useState<string>("all");
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Dialog states
  const [rejectTarget, setRejectTarget] = useState<BorrowingView | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [rejectError, setRejectError] = useState<string | null>(null);

  const [dispatchTarget, setDispatchTarget] = useState<BorrowingView | null>(
    null,
  );

  const [returnTarget, setReturnTarget] = useState<BorrowingView | null>(null);
  const [returnQty, setReturnQty] = useState<Record<string, string>>({});
  const [returnError, setReturnError] = useState<string | null>(null);

  const [verifyTarget, setVerifyTarget] = useState<BorrowingView | null>(null);
  const [verifyQty, setVerifyQty] = useState<Record<string, string>>({});
  const [verifyError, setVerifyError] = useState<string | null>(null);

  // Create form states
  const [createOpen, setCreateOpen] = useState(false);
  const [fromPropertyId, setFromPropertyId] = useState("");
  const [toPropertyId, setToPropertyId] = useState("");
  const [createNote, setCreateNote] = useState("");
  const [createRows, setCreateRows] = useState<CreateRow[]>([
    { key: "initial", productId: "", qty: "1" },
  ]);
  const [createError, setCreateError] = useState<string | null>(null);

  const selected = useMemo(
    () => borrowings.find((item) => item.id === selectedId) ?? null,
    [borrowings, selectedId],
  );

  const propertyOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const b of borrowings) {
      map.set(b.fromPropertyId, `${b.fromPropertyCode} — ${b.fromPropertyName}`);
      map.set(b.toPropertyId, `${b.toPropertyCode} — ${b.toPropertyName}`);
    }
    return Array.from(map.entries()).map(([id, label]) => ({ id, label }));
  }, [borrowings]);

  const scopedBorrowings = useMemo(
    () => filterByProperty(borrowings, propertyFilter),
    [borrowings, propertyFilter],
  );

  const counts = useMemo(() => {
    let waiting = 0;
    let approved = 0;
    let active = 0;
    let pendingVerify = 0;
    let settled = 0;
    for (const b of scopedBorrowings) {
      if (b.status === "Waiting Approval") waiting += 1;
      else if (b.status === "Approved") approved += 1;
      else if (BORROWING_ACTIVE_STATUSES.includes(b.status)) active += 1;
      if (b.pendingVerifyUnitCount > 0) pendingVerify += 1;
      if (b.status === "Settled") settled += 1;
    }
    return { waiting, approved, active, pendingVerify, settled };
  }, [scopedBorrowings]);

  const debtRows = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        fromName: string;
        fromCode: string;
        toName: string;
        toCode: string;
        count: number;
        outstandingUnits: number;
        outstandingValue: number;
      }
    >();
    for (const b of scopedBorrowings) {
      if (!isBorrowingDebtStatus(b.status)) continue;
      if (b.outstandingValue <= 0) continue;
      const key = `${b.fromPropertyId}:${b.toPropertyId}`;
      const existing = map.get(key);
      const units = Math.max(0, b.unitCount - b.verifiedUnitCount);
      if (existing) {
        existing.count += 1;
        existing.outstandingUnits += units;
        existing.outstandingValue += b.outstandingValue;
      } else {
        map.set(key, {
          key,
          fromName: b.fromPropertyName,
          fromCode: b.fromPropertyCode,
          toName: b.toPropertyName,
          toCode: b.toPropertyCode,
          count: 1,
          outstandingUnits: units,
          outstandingValue: b.outstandingValue,
        });
      }
    }
    return Array.from(map.values()).sort(
      (a, b) => b.outstandingValue - a.outstandingValue,
    );
  }, [scopedBorrowings]);

  const totalOutstandingValue = useMemo(
    () => debtRows.reduce((total, row) => total + row.outstandingValue, 0),
    [debtRows],
  );

  const filteredBorrowings = useMemo(() => {
    const activeFilter = FILTERS.find((item) => item.key === filter);
    const normalizedQuery = deferredQuery.trim().toLowerCase();

    return scopedBorrowings.filter((b) => {
      if (activeFilter?.statuses && !activeFilter.statuses.includes(b.status)) {
        return false;
      }
      if (!normalizedQuery) return true;
      return (
        b.borrowingNumber.toLowerCase().includes(normalizedQuery) ||
        b.fromPropertyName.toLowerCase().includes(normalizedQuery) ||
        b.fromPropertyCode.toLowerCase().includes(normalizedQuery) ||
        b.toPropertyName.toLowerCase().includes(normalizedQuery) ||
        b.toPropertyCode.toLowerCase().includes(normalizedQuery) ||
        b.requestedByName.toLowerCase().includes(normalizedQuery) ||
        b.items.some(
          (item) =>
            item.productName.toLowerCase().includes(normalizedQuery) ||
            item.sku.toLowerCase().includes(normalizedQuery),
        )
      );
    });
  }, [scopedBorrowings, filter, deferredQuery]);

  // -------------------------------------------------------------------------
  // Action handlers
  // -------------------------------------------------------------------------

  function handleApprove(b: BorrowingView) {
    startTransition(async () => {
      const result = await approveBorrowingAction({ borrowingId: b.id });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(result.message);
      router.refresh();
    });
  }

  function openRejectDialog(b: BorrowingView) {
    setRejectTarget(b);
    setRejectReason("");
    setRejectError(null);
  }

  function handleRejectSubmit() {
    if (!rejectTarget) return;
    const trimmed = rejectReason.trim();
    if (!trimmed) {
      setRejectError("Alasan penolakan wajib diisi.");
      return;
    }
    const target = rejectTarget;
    startTransition(async () => {
      const result = await rejectBorrowingAction({
        borrowingId: target.id,
        reason: trimmed,
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(result.message);
      setRejectTarget(null);
      setRejectReason("");
      setRejectError(null);
      router.refresh();
    });
  }

  function handleDispatch() {
    if (!dispatchTarget) return;
    const target = dispatchTarget;
    startTransition(async () => {
      const result = await dispatchBorrowingAction({ borrowingId: target.id });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(result.message);
      setDispatchTarget(null);
      router.refresh();
    });
  }

  function openReturnDialog(b: BorrowingView) {
    const initial: Record<string, string> = {};
    for (const item of b.items) {
      initial[item.id] = item.remainingQty > 0 ? "" : "0";
    }
    setReturnTarget(b);
    setReturnQty(initial);
    setReturnError(null);
  }

  function handleReturnSubmit() {
    if (!returnTarget) return;
    const target = returnTarget;
    const items: Array<{ itemId: string; qty: number }> = [];

    for (const item of target.items) {
      const qty = parseQty(returnQty[item.id]);
      if (qty > item.remainingQty) {
        setReturnError(
          `${item.productName}: maksimal ${item.remainingQty} ${item.unit} (sisa kewajiban).`,
        );
        return;
      }
      if (qty > 0) {
        items.push({ itemId: item.id, qty });
      }
    }

    if (items.length === 0) {
      setReturnError("Isi minimal satu jumlah barang yang dikembalikan.");
      return;
    }

    startTransition(async () => {
      const result = await recordBorrowingReturnAction({
        borrowingId: target.id,
        items,
      });
      if (!result.ok) {
        setReturnError(result.error);
        toast.error(result.error);
        return;
      }
      toast.success(result.message);
      setReturnTarget(null);
      setReturnQty({});
      setReturnError(null);
      router.refresh();
    });
  }

  function openVerifyDialog(b: BorrowingView) {
    const initial: Record<string, string> = {};
    for (const item of b.items) {
      initial[item.id] = String(item.pendingVerifyQty);
    }
    setVerifyTarget(b);
    setVerifyQty(initial);
    setVerifyError(null);
  }

  function handleVerifySubmit() {
    if (!verifyTarget) return;
    const target = verifyTarget;
    const items: Array<{ itemId: string; qty: number }> = [];

    for (const item of target.items) {
      if (item.pendingVerifyQty <= 0) continue;
      const qty = parseQty(verifyQty[item.id]);
      if (qty > item.pendingVerifyQty) {
        setVerifyError(
          `${item.productName}: maksimal ${item.pendingVerifyQty} ${item.unit} menunggu verifikasi.`,
        );
        return;
      }
      if (qty > 0) {
        items.push({ itemId: item.id, qty });
      }
    }

    if (items.length === 0) {
      setVerifyError("Isi minimal satu jumlah barang yang diverifikasi.");
      return;
    }

    startTransition(async () => {
      const result = await verifyBorrowingReturnAction({
        borrowingId: target.id,
        items,
      });
      if (!result.ok) {
        setVerifyError(result.error);
        toast.error(result.error);
        return;
      }
      toast.success(result.message);
      setVerifyTarget(null);
      setVerifyQty({});
      setVerifyError(null);
      router.refresh();
    });
  }

  function resetCreateForm() {
    setFromPropertyId("");
    setToPropertyId("");
    setCreateNote("");
    setCreateRows([{ key: "initial", productId: "", qty: "1" }]);
    setCreateError(null);
  }

  function handleFromPropertyChange(value: string) {
    setFromPropertyId(value);
    setCreateError(null);
    if (toPropertyId === value) setToPropertyId("");
    setCreateRows((prev) =>
      prev.map((row) => ({ ...row, productId: "" })),
    );
  }

  function updateCreateRow(key: string, patch: Partial<CreateRow>) {
    setCreateRows((prev) =>
      prev.map((row) => (row.key === key ? { ...row, ...patch } : row)),
    );
  }

  function addCreateRow() {
    setCreateRows((prev) => [
      ...prev,
      { key: nextRowKey(), productId: "", qty: "1" },
    ]);
  }

  function removeCreateRow(key: string) {
    setCreateRows((prev) =>
      prev.length <= 1 ? prev : prev.filter((row) => row.key !== key),
    );
  }

  function handleCreateSubmit() {
    setCreateError(null);
    if (!fromPropertyId) {
      setCreateError("Pilih property pemberi terlebih dahulu.");
      return;
    }
    if (!toPropertyId) {
      setCreateError("Pilih property peminjam terlebih dahulu.");
      return;
    }
    if (fromPropertyId === toPropertyId) {
      setCreateError("Property pemberi dan peminjam harus berbeda.");
      return;
    }

    const items: Array<{ productId: string; qty: number }> = [];
    for (const row of createRows) {
      if (!row.productId) {
        setCreateError("Pilih produk untuk setiap baris barang.");
        return;
      }
      const qty = parseQty(row.qty);
      if (qty < 1) {
        setCreateError("Jumlah setiap barang minimal 1.");
        return;
      }
      items.push({ productId: row.productId, qty });
    }
    if (items.length === 0) {
      setCreateError("Tambahkan minimal satu barang yang akan dipinjam.");
      return;
    }

    startTransition(async () => {
      const result = await createBorrowingAction({
        fromPropertyId,
        toPropertyId,
        note: createNote.trim(),
        items,
      });
      if (!result.ok) {
        setCreateError(result.error);
        toast.error(result.error);
        return;
      }
      toast.success(result.message);
      setCreateOpen(false);
      resetCreateForm();
      router.refresh();
    });
  }

  const fromProducts = useMemo(
    () => products.filter((product) => product.propertyId === fromPropertyId),
    [products, fromPropertyId],
  );

  const createEstimatedTotal = useMemo(() => {
    let total = 0;
    for (const row of createRows) {
      const product = products.find((item) => item.id === row.productId);
      if (!product) continue;
      total += product.price * parseQty(row.qty);
    }
    return total;
  }, [createRows, products]);

  const returnTotalQty = useMemo(() => {
    if (!returnTarget) return 0;
    return returnTarget.items.reduce(
      (total, item) => total + parseQty(returnQty[item.id]),
      0,
    );
  }, [returnTarget, returnQty]);

  const verifyTotalQty = useMemo(() => {
    if (!verifyTarget) return 0;
    return verifyTarget.items.reduce(
      (total, item) =>
        total + (item.pendingVerifyQty > 0 ? parseQty(verifyQty[item.id]) : 0),
      0,
    );
  }, [verifyTarget, verifyQty]);

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1.5">
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            {mode === "finance" ? "Finance" : "Admin / Storekeeper"}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            {mode === "finance"
              ? "Peminjaman & Pengembalian"
              : "Peminjaman Antar-Property"}
          </h1>
          <p className="text-sm text-muted-foreground">
            {mode === "finance"
              ? "Setujui peminjaman antar-property, verifikasi pengembalian barang, dan pantau sisa kewajiban tiap property."
              : "Catat peminjaman barang antar-property, keluarkan barang setelah disetujui Finance, dan catat pengembalian dari property peminjam."}
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <Select value={propertyFilter} onValueChange={setPropertyFilter}>
            <SelectTrigger className="w-full sm:w-56" aria-label="Filter property">
              <SelectValue placeholder="Semua property" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Semua Property</SelectItem>
              {propertyOptions.map((prop) => (
                <SelectItem key={prop.id} value={prop.id}>
                  {prop.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {mode === "admin" && (
            <Button
              type="button"
              onClick={() => {
                resetCreateForm();
                setCreateOpen(true);
              }}
            >
              <Plus />
              Buat Peminjaman
            </Button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="gap-0 py-4">
          <CardContent className="flex items-center gap-3 px-4">
            <div className="flex size-10 items-center justify-center rounded-xl bg-amber-100 text-amber-600 dark:bg-amber-950 dark:text-amber-400">
              <Clock className="size-5" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Menunggu approval</p>
              <p className="text-xl font-semibold tabular-nums">
                {counts.waiting}
              </p>
              <p className="text-[11px] text-muted-foreground">
                {counts.approved} siap dikeluarkan
              </p>
            </div>
          </CardContent>
        </Card>
        <Card className="gap-0 py-4">
          <CardContent className="flex items-center gap-3 px-4">
            <div className="flex size-10 items-center justify-center rounded-xl bg-orange-100 text-orange-600 dark:bg-orange-950 dark:text-orange-400">
              <ArrowLeftRight className="size-5" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Sedang dipinjam</p>
              <p className="text-xl font-semibold tabular-nums">
                {counts.active}
              </p>
              <p className="text-[11px] text-muted-foreground">
                Belum kembali / belum lunas
              </p>
            </div>
          </CardContent>
        </Card>
        <Card className="gap-0 py-4">
          <CardContent className="flex items-center gap-3 px-4">
            <div className="flex size-10 items-center justify-center rounded-xl bg-violet-100 text-violet-600 dark:bg-violet-950 dark:text-violet-400">
              <Undo2 className="size-5" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">
                Menunggu verifikasi
              </p>
              <p className="text-xl font-semibold tabular-nums">
                {counts.pendingVerify}
              </p>
              <p className="text-[11px] text-muted-foreground">
                Pengembalian dari peminjam
              </p>
            </div>
          </CardContent>
        </Card>
        <Card className="gap-0 py-4">
          <CardContent className="flex items-center gap-3 px-4">
            <div className="flex size-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400">
              <CheckCircle2 className="size-5" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Lunas</p>
              <p className="text-xl font-semibold tabular-nums">
                {counts.settled}
              </p>
              <p className="text-[11px] text-muted-foreground">
                Terverifikasi Finance
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="gap-4">
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="space-y-1">
              <CardTitle className="flex items-center gap-2 text-base">
                <HandCoins className="size-4 text-orange-600 dark:text-orange-400" />
                Sisa Kewajiban Antar-Property
              </CardTitle>
              <CardDescription className="text-xs">
                Nilai barang yang sudah dikeluarkan dan belum lunas
                terverifikasi. Total:{" "}
                <span className="font-medium text-foreground tabular-nums">
                  {formatIDR(totalOutstandingValue)}
                </span>
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {debtRows.length === 0 ? (
            <div className="flex items-center justify-center gap-2 rounded-xl border border-dashed px-4 py-4 text-center text-xs text-muted-foreground">
              <CircleCheck className="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              Tidak ada kewajiban peminjaman yang belum lunas.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Property Pemberi</TableHead>
                    <TableHead>Property Peminjam</TableHead>
                    <TableHead className="text-right">Transaksi Aktif</TableHead>
                    <TableHead className="text-right">Sisa Unit</TableHead>
                    <TableHead className="text-right">Nilai Kewajiban</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {debtRows.map((row) => (
                    <TableRow key={row.key}>
                      <TableCell className="text-sm">
                        <span className="font-medium">{row.fromName}</span>
                        <span className="ml-1.5 font-mono text-[11px] text-muted-foreground">
                          {row.fromCode}
                        </span>
                      </TableCell>
                      <TableCell className="text-sm">
                        <span className="font-medium">{row.toName}</span>
                        <span className="ml-1.5 font-mono text-[11px] text-muted-foreground">
                          {row.toCode}
                        </span>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {row.count}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatNumber(row.outstandingUnits)}
                      </TableCell>
                      <TableCell className="text-right font-medium tabular-nums text-orange-700 dark:text-orange-300">
                        {formatIDR(row.outstandingValue)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Cari nomor BRW, property, produk, pemohon..."
            className="pl-9"
          />
        </div>
      </div>

      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        {FILTERS.map((item) => {
          const count = item.statuses
            ? scopedBorrowings.filter((b) => item.statuses?.includes(b.status))
                .length
            : scopedBorrowings.length;
          const active = filter === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setFilter(item.key)}
              className={cn(
                "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium transition-colors",
                active
                  ? "border-primary bg-primary text-primary-foreground"
                  : "bg-background hover:bg-muted",
              )}
            >
              {item.label}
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

      {filteredBorrowings.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed px-6 py-14 text-center">
          <ArrowLeftRight className="size-8 text-muted-foreground" />
          <p className="font-medium">Tidak ada transaksi peminjaman</p>
          <p className="text-sm text-muted-foreground">
            Coba ubah filter status, property, atau kata kunci pencarian.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {filteredBorrowings.map((b) => {
            const isDispatched =
              BORROWING_ACTIVE_STATUSES.includes(b.status) ||
              b.status === "Settled";
            const canReturn =
              mode === "admin" &&
              BORROWING_RETURNABLE_STATUSES.includes(b.status) &&
              b.remainingUnitCount > 0;
            const canVerify =
              mode === "finance" &&
              BORROWING_VERIFIABLE_STATUSES.includes(b.status) &&
              b.pendingVerifyUnitCount > 0;

            return (
              <Card key={b.id} className="gap-4">
                <CardHeader className="gap-2.5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-medium">
                          {b.borrowingNumber}
                        </span>
                        <Badge variant="secondary" className="text-[11px]">
                          <CalendarDays className="mr-1 size-3" />
                          {formatDateTimeShort(new Date(b.createdAt))}
                        </Badge>
                      </div>
                      <CardTitle className="flex flex-wrap items-center gap-1.5 text-base">
                        <span>{b.fromPropertyName}</span>
                        <span className="font-mono text-xs font-normal text-muted-foreground">
                          ({b.fromPropertyCode})
                        </span>
                        <ArrowLeftRight className="size-4 text-muted-foreground" />
                        <span>{b.toPropertyName}</span>
                        <span className="font-mono text-xs font-normal text-muted-foreground">
                          ({b.toPropertyCode})
                        </span>
                      </CardTitle>
                    </div>
                    <Badge
                      variant="outline"
                      className={BORROWING_STATUS_CLASS[b.status]}
                    >
                      {b.status}
                    </Badge>
                  </div>
                  <CardDescription className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                    <span className="inline-flex items-center gap-1">
                      <Package className="size-3.5" />
                      {b.itemCount} produk · {b.unitCount} unit
                    </span>
                    <span>Diajukan oleh {b.requestedByName}</span>
                  </CardDescription>
                </CardHeader>

                <CardContent className="space-y-3">
                  <div className="space-y-2">
                    {b.items.slice(0, 2).map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center gap-2.5 text-sm"
                      >
                        <span
                          aria-hidden
                          className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-base"
                        >
                          {item.emoji}
                        </span>
                        <span className="min-w-0 flex-1 truncate">
                          {item.productName}
                        </span>
                        <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                          {item.qty} {item.unit} × {formatIDR(item.price)}
                        </span>
                      </div>
                    ))}
                    {b.items.length > 2 && (
                      <p className="pl-10.5 text-xs text-muted-foreground">
                        +{b.items.length - 2} produk lainnya
                      </p>
                    )}
                  </div>

                  {b.note && (
                    <p className="rounded-lg border bg-muted/30 px-2.5 py-2 text-xs text-muted-foreground">
                      {b.note}
                    </p>
                  )}

                  {b.status === "Rejected" && b.rejectionReason && (
                    <div className="flex gap-2 rounded-lg border border-red-200 bg-red-50 p-2.5 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300">
                      <CircleAlert className="mt-0.5 size-3.5 shrink-0" />
                      <span>
                        <span className="font-medium">Alasan ditolak: </span>
                        {b.rejectionReason}
                      </span>
                    </div>
                  )}

                  {isDispatched && (
                    <div className="space-y-1.5 rounded-xl border bg-muted/30 px-3 py-2.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-muted-foreground">
                          Dikembalikan
                        </span>
                        <span className="font-medium tabular-nums">
                          {formatNumber(b.returnedUnitCount)} /{" "}
                          {formatNumber(b.unitCount)} unit
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-muted-foreground">
                          Terverifikasi Finance
                        </span>
                        <span className="font-medium tabular-nums">
                          {formatNumber(b.verifiedUnitCount)} /{" "}
                          {formatNumber(b.unitCount)} unit
                        </span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                        <div
                          className={cn(
                            "h-full rounded-full transition-all",
                            b.status === "Settled"
                              ? "bg-emerald-500"
                              : "bg-violet-500",
                          )}
                          style={{
                            width: `${b.unitCount > 0 ? Math.min(100, Math.round((b.verifiedUnitCount / b.unitCount) * 100)) : 0}%`,
                          }}
                        />
                      </div>
                    </div>
                  )}

                  <Separator />

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-[11px] text-muted-foreground">
                        {isDispatched
                          ? "Sisa kewajiban"
                          : "Total nilai pinjaman"}
                      </p>
                      <p
                        className={cn(
                          "font-semibold tabular-nums",
                          isDispatched &&
                            b.remainingUnitCount > 0 &&
                            "text-orange-700 dark:text-orange-300",
                          isDispatched &&
                            b.remainingUnitCount === 0 &&
                            "text-emerald-700 dark:text-emerald-300",
                        )}
                      >
                        {isDispatched
                          ? b.remainingUnitCount > 0
                            ? `${formatNumber(b.remainingUnitCount)} unit`
                            : b.pendingVerifyUnitCount > 0
                              ? `${formatNumber(b.pendingVerifyUnitCount)} unit menunggu verifikasi`
                              : "Lunas"
                          : formatIDR(b.total)}
                      </p>
                      {isDispatched && (
                        <p className="text-[11px] text-muted-foreground">
                          Nilai belum lunas: {formatIDR(b.outstandingValue)}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {mode === "finance" && b.status === "Waiting Approval" && (
                        <>
                          <Button
                            size="sm"
                            disabled={isPending}
                            onClick={() => handleApprove(b)}
                          >
                            {isPending ? (
                              <Loader2 className="animate-spin" />
                            ) : (
                              <Check />
                            )}
                            Setujui
                          </Button>
                          <Button
                            size="sm"
                            variant="destructive"
                            disabled={isPending}
                            onClick={() => openRejectDialog(b)}
                          >
                            <X />
                            Tolak
                          </Button>
                        </>
                      )}

                      {mode === "admin" && b.status === "Approved" && (
                        <Button
                          size="sm"
                          disabled={isPending}
                          onClick={() => setDispatchTarget(b)}
                        >
                          <PackageCheck />
                          Keluarkan Barang
                        </Button>
                      )}

                      {canReturn && (
                        <Button
                          size="sm"
                          disabled={isPending}
                          onClick={() => openReturnDialog(b)}
                        >
                          <RotateCcw />
                          Catat Pengembalian
                        </Button>
                      )}

                      {canVerify && (
                        <Button
                          size="sm"
                          disabled={isPending}
                          onClick={() => openVerifyDialog(b)}
                        >
                          <CircleCheck />
                          Verifikasi Pengembalian
                        </Button>
                      )}

                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setSelectedId(b.id)}
                      >
                        <Eye />
                        Detail
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Detail Dialog */}
      <Dialog
        open={Boolean(selected)}
        onOpenChange={(open) => {
          if (!open) setSelectedId(null);
        }}
      >
        <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-xl">
          {selected && (
            <>
              <DialogHeader>
                <div className="flex flex-wrap items-center gap-2">
                  <DialogTitle className="font-mono text-base">
                    {selected.borrowingNumber}
                  </DialogTitle>
                  <Badge
                    variant="outline"
                    className={BORROWING_STATUS_CLASS[selected.status]}
                  >
                    {selected.status}
                  </Badge>
                </div>
                <DialogDescription>
                  {selected.fromPropertyName} ({selected.fromPropertyCode}) →{" "}
                  {selected.toPropertyName} ({selected.toPropertyCode})
                </DialogDescription>
              </DialogHeader>

              <div className="grid grid-cols-2 gap-3 rounded-xl border bg-muted/30 p-3 text-xs">
                <div>
                  <p className="text-muted-foreground">Property pemberi</p>
                  <p className="mt-0.5 font-medium">
                    {selected.fromPropertyName}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground">Property peminjam</p>
                  <p className="mt-0.5 font-medium">
                    {selected.toPropertyName}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground">Diajukan oleh</p>
                  <p className="mt-0.5 font-medium">
                    {selected.requestedByName}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground">Tanggal pengajuan</p>
                  <p className="mt-0.5 font-medium">
                    {formatDateTimeShort(new Date(selected.createdAt))}
                  </p>
                </div>
                {selected.approvedByName && selected.approvedAt && (
                  <div>
                    <p className="text-muted-foreground">Disetujui Finance</p>
                    <p className="mt-0.5 font-medium">
                      {selected.approvedByName} (
                      {formatDateTimeShort(new Date(selected.approvedAt))})
                    </p>
                  </div>
                )}
                {selected.dispatchedByName && selected.dispatchedAt && (
                  <div>
                    <p className="text-muted-foreground">Dikeluarkan gudang</p>
                    <p className="mt-0.5 font-medium">
                      {selected.dispatchedByName} (
                      {formatDateTimeShort(new Date(selected.dispatchedAt))})
                    </p>
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <p className="text-sm font-medium">Daftar barang</p>
                <div className="divide-y rounded-xl border">
                  {selected.items.map((item) => (
                    <div key={item.id} className="space-y-2 p-3 text-sm">
                      <div className="flex items-center gap-3">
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
                            {item.sku} · {item.qty} {item.unit} ×{" "}
                            {formatIDR(item.price)}
                            {item.currentStock !== null && (
                              <span className="ml-1.5">
                                (Stok pemberi: {item.currentStock})
                              </span>
                            )}
                          </p>
                        </div>
                        <div className="shrink-0 text-right text-xs">
                          <p className="font-medium tabular-nums">
                            {formatIDR(item.lineTotal)}
                          </p>
                        </div>
                      </div>
                      {(BORROWING_ACTIVE_STATUSES.includes(selected.status) ||
                        selected.status === "Settled") && (
                        <div className="grid grid-cols-3 gap-2 rounded-lg bg-muted/40 px-2.5 py-2 text-[11px]">
                          <div>
                            <p className="text-muted-foreground">
                              Dikembalikan
                            </p>
                            <p className="mt-0.5 font-medium tabular-nums">
                              {formatNumber(item.returnedQty)} /{" "}
                              {formatNumber(item.qty)} {item.unit}
                            </p>
                          </div>
                          <div>
                            <p className="text-muted-foreground">
                              Terverifikasi
                            </p>
                            <p className="mt-0.5 font-medium tabular-nums">
                              {formatNumber(item.verifiedQty)} /{" "}
                              {formatNumber(item.qty)} {item.unit}
                            </p>
                          </div>
                          <div>
                            <p className="text-muted-foreground">
                              Sisa kewajiban
                            </p>
                            <p
                              className={cn(
                                "mt-0.5 font-medium tabular-nums",
                                item.remainingQty > 0
                                  ? "text-orange-700 dark:text-orange-300"
                                  : "text-emerald-700 dark:text-emerald-300",
                              )}
                            >
                              {formatNumber(item.remainingQty)} {item.unit}
                            </p>
                          </div>
                          {item.pendingVerifyQty > 0 && (
                            <p className="col-span-3 text-violet-700 dark:text-violet-300">
                              {formatNumber(item.pendingVerifyQty)} {item.unit}{" "}
                              menunggu verifikasi Finance.
                            </p>
                          )}
                          {item.verifiedByName && item.verifiedAt && (
                            <p className="col-span-3 text-muted-foreground">
                              Diverifikasi {item.verifiedByName} ·{" "}
                              {formatDateTimeShort(new Date(item.verifiedAt))}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
                <div className="flex items-center justify-between rounded-xl bg-muted/60 px-3 py-2.5 text-sm">
                  <span className="font-medium">Total nilai pinjaman</span>
                  <span className="text-base font-semibold tabular-nums">
                    {formatIDR(selected.total)}
                  </span>
                </div>
                {isBorrowingDebtStatus(selected.status) && (
                  <div className="flex items-center justify-between rounded-xl border border-orange-200 bg-orange-50 px-3 py-2.5 text-sm dark:border-orange-900 dark:bg-orange-950/40">
                    <span className="font-medium">Nilai kewajiban belum lunas</span>
                    <span className="font-semibold tabular-nums">
                      {formatIDR(selected.outstandingValue)}
                    </span>
                  </div>
                )}
              </div>

              {selected.note && (
                <div className="space-y-1.5 text-sm">
                  <p className="font-medium">Catatan</p>
                  <p className="rounded-xl border bg-muted/30 p-3 text-xs leading-relaxed text-muted-foreground">
                    {selected.note}
                  </p>
                </div>
              )}

              {selected.status === "Rejected" &&
                selected.rejectionReason && (
                  <div className="flex gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300">
                    <CircleAlert className="mt-0.5 size-4 shrink-0" />
                    <div>
                      <p className="font-medium">Alasan penolakan</p>
                      <p className="mt-1">{selected.rejectionReason}</p>
                    </div>
                  </div>
                )}

              <DialogFooter className="flex-wrap gap-2">
                {mode === "finance" &&
                  selected.status === "Waiting Approval" && (
                    <>
                      <Button
                        variant="destructive"
                        disabled={isPending}
                        onClick={() => openRejectDialog(selected)}
                      >
                        <X />
                        Tolak
                      </Button>
                      <Button
                        disabled={isPending}
                        onClick={() => handleApprove(selected)}
                      >
                        {isPending ? (
                          <Loader2 className="animate-spin" />
                        ) : (
                          <Check />
                        )}
                        Setujui
                      </Button>
                    </>
                  )}

                {mode === "admin" && selected.status === "Approved" && (
                  <Button
                    disabled={isPending}
                    onClick={() => setDispatchTarget(selected)}
                  >
                    <PackageCheck />
                    Keluarkan Barang
                  </Button>
                )}

                {mode === "admin" &&
                  BORROWING_RETURNABLE_STATUSES.includes(selected.status) &&
                  selected.remainingUnitCount > 0 && (
                    <Button
                      disabled={isPending}
                      onClick={() => openReturnDialog(selected)}
                    >
                      <RotateCcw />
                      Catat Pengembalian
                    </Button>
                  )}

                {mode === "finance" &&
                  BORROWING_VERIFIABLE_STATUSES.includes(selected.status) &&
                  selected.pendingVerifyUnitCount > 0 && (
                    <Button
                      disabled={isPending}
                      onClick={() => openVerifyDialog(selected)}
                    >
                      <CircleCheck />
                      Verifikasi Pengembalian
                    </Button>
                  )}

                <Button variant="outline" onClick={() => setSelectedId(null)}>
                  Tutup
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Dispatch Confirmation Dialog */}
      <Dialog
        open={Boolean(dispatchTarget)}
        onOpenChange={(open) => {
          if (!open) setDispatchTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          {dispatchTarget && (
            <>
              <DialogHeader>
                <DialogTitle>
                  Keluarkan Barang {dispatchTarget.borrowingNumber}?
                </DialogTitle>
                <DialogDescription>
                  Stok property pemberi ({dispatchTarget.fromPropertyName})
                  akan berkurang dan mutasi Transfer tercatat. Status berubah
                  menjadi Outstanding sampai barang dikembalikan.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-2 rounded-xl border bg-muted/30 p-3 text-xs">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-muted-foreground">Pemberi → Peminjam</span>
                  <span className="text-right font-medium">
                    {dispatchTarget.fromPropertyCode} →{" "}
                    {dispatchTarget.toPropertyCode}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-muted-foreground">Jumlah barang</span>
                  <span className="font-medium tabular-nums">
                    {dispatchTarget.itemCount} produk ·{" "}
                    {dispatchTarget.unitCount} unit
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-muted-foreground">Total nilai</span>
                  <span className="font-semibold tabular-nums">
                    {formatIDR(dispatchTarget.total)}
                  </span>
                </div>
              </div>
              <DialogFooter>
                <Button
                  variant="outline"
                  disabled={isPending}
                  onClick={() => setDispatchTarget(null)}
                >
                  Batal
                </Button>
                <Button disabled={isPending} onClick={handleDispatch}>
                  {isPending ? (
                    <Loader2 className="animate-spin" />
                  ) : (
                    <PackageCheck />
                  )}
                  Ya, Keluarkan Barang
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Reject Dialog */}
      <Dialog
        open={Boolean(rejectTarget)}
        onOpenChange={(open) => {
          if (!open) setRejectTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          {rejectTarget && (
            <>
              <DialogHeader>
                <DialogTitle>
                  Tolak {rejectTarget.borrowingNumber}
                </DialogTitle>
                <DialogDescription>
                  Tuliskan alasan penolakan agar Admin/Storekeeper mengetahui
                  tindak lanjutnya.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-2">
                <Label htmlFor="borrow-reject-reason">
                  Alasan penolakan
                  <span className="ml-1 text-destructive">*</span>
                </Label>
                <Textarea
                  id="borrow-reject-reason"
                  rows={3}
                  value={rejectReason}
                  onChange={(event) => {
                    setRejectReason(event.target.value);
                    if (rejectError) setRejectError(null);
                  }}
                  placeholder="Contoh: Stok property pemberi sedang dibutuhkan untuk operasional sendiri."
                />
                {rejectError && (
                  <p className="text-xs text-destructive">{rejectError}</p>
                )}
              </div>
              <DialogFooter>
                <Button
                  variant="outline"
                  disabled={isPending}
                  onClick={() => setRejectTarget(null)}
                >
                  Batal
                </Button>
                <Button
                  variant="destructive"
                  disabled={isPending}
                  onClick={handleRejectSubmit}
                >
                  {isPending && <Loader2 className="animate-spin" />}
                  Konfirmasi Tolak
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Record Return Dialog */}
      <Dialog
        open={Boolean(returnTarget)}
        onOpenChange={(open) => {
          if (!open) setReturnTarget(null);
        }}
      >
        <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-lg">
          {returnTarget && (
            <>
              <DialogHeader>
                <DialogTitle>
                  Catat Pengembalian {returnTarget.borrowingNumber}
                </DialogTitle>
                <DialogDescription>
                  Masukkan jumlah barang yang sudah diterima kembali dari{" "}
                  {returnTarget.toPropertyName} di gudang{" "}
                  {returnTarget.fromPropertyName}. Stok pemberi bertambah dan
                  pengembalian menunggu verifikasi Finance.
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-2">
                {returnTarget.items
                  .filter((item) => item.remainingQty > 0)
                  .map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center gap-3 rounded-xl border p-3"
                    >
                      <span
                        aria-hidden
                        className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-lg"
                      >
                        {item.emoji}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">
                          {item.productName}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Sisa kewajiban {formatNumber(item.remainingQty)}{" "}
                          {item.unit}
                        </p>
                      </div>
                      <Input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        max={item.remainingQty}
                        value={returnQty[item.id] ?? ""}
                        onChange={(event) =>
                          setReturnQty((prev) => ({
                            ...prev,
                            [item.id]: event.target.value,
                          }))
                        }
                        className="w-24 text-right tabular-nums"
                        aria-label={`Jumlah kembali ${item.productName}`}
                        placeholder="0"
                      />
                    </div>
                  ))}
                {returnError && (
                  <p className="text-xs text-destructive">{returnError}</p>
                )}
                <p className="text-xs text-muted-foreground">
                  Total dicatat:{" "}
                  <span className="font-medium text-foreground tabular-nums">
                    {formatNumber(returnTotalQty)} unit
                  </span>
                </p>
              </div>

              <DialogFooter>
                <Button
                  variant="outline"
                  disabled={isPending}
                  onClick={() => setReturnTarget(null)}
                >
                  Batal
                </Button>
                <Button disabled={isPending} onClick={handleReturnSubmit}>
                  {isPending ? (
                    <Loader2 className="animate-spin" />
                  ) : (
                    <RotateCcw />
                  )}
                  Catat Pengembalian
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Verify Return Dialog */}
      <Dialog
        open={Boolean(verifyTarget)}
        onOpenChange={(open) => {
          if (!open) setVerifyTarget(null);
        }}
      >
        <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-lg">
          {verifyTarget && (
            <>
              <DialogHeader>
                <DialogTitle>
                  Verifikasi Pengembalian {verifyTarget.borrowingNumber}
                </DialogTitle>
                <DialogDescription>
                  Konfirmasi jumlah barang yang sudah diterima Admin/Storekeeper
                  di {verifyTarget.fromPropertyName}. Status menjadi Lunas bila
                  seluruh kewajiban terverifikasi.
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-2">
                {verifyTarget.items
                  .filter((item) => item.pendingVerifyQty > 0)
                  .map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center gap-3 rounded-xl border p-3"
                    >
                      <span
                        aria-hidden
                        className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-lg"
                      >
                        {item.emoji}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">
                          {item.productName}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Dikembalikan {formatNumber(item.returnedQty)}, sudah
                          terverifikasi {formatNumber(item.verifiedQty)} ·{" "}
                          {formatNumber(item.pendingVerifyQty)} {item.unit}{" "}
                          menunggu verifikasi
                        </p>
                      </div>
                      <Input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        max={item.pendingVerifyQty}
                        value={verifyQty[item.id] ?? ""}
                        onChange={(event) =>
                          setVerifyQty((prev) => ({
                            ...prev,
                            [item.id]: event.target.value,
                          }))
                        }
                        className="w-24 text-right tabular-nums"
                        aria-label={`Jumlah verifikasi ${item.productName}`}
                        placeholder="0"
                      />
                    </div>
                  ))}
                {verifyError && (
                  <p className="text-xs text-destructive">{verifyError}</p>
                )}
                <p className="text-xs text-muted-foreground">
                  Total diverifikasi:{" "}
                  <span className="font-medium text-foreground tabular-nums">
                    {formatNumber(verifyTotalQty)} unit
                  </span>
                </p>
              </div>

              <DialogFooter>
                <Button
                  variant="outline"
                  disabled={isPending}
                  onClick={() => setVerifyTarget(null)}
                >
                  Batal
                </Button>
                <Button disabled={isPending} onClick={handleVerifySubmit}>
                  {isPending ? (
                    <Loader2 className="animate-spin" />
                  ) : (
                    <CircleCheck />
                  )}
                  Verifikasi Pengembalian
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Create Borrowing Dialog (Admin) */}
      <Dialog
        open={createOpen}
        onOpenChange={(open) => {
          setCreateOpen(open);
          if (!open) resetCreateForm();
        }}
      >
        <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Buat Peminjaman Antar-Property</DialogTitle>
            <DialogDescription>
              Pilih property pemberi barang dan property peminjam, lalu
              tambahkan barang yang dipinjam. Peminjaman perlu disetujui
              Finance sebelum barang dikeluarkan dari gudang.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="borrow-from-property">Property pemberi</Label>
                <Select
                  value={fromPropertyId}
                  onValueChange={handleFromPropertyChange}
                >
                  <SelectTrigger
                    id="borrow-from-property"
                    className="w-full"
                    aria-label="Property pemberi"
                  >
                    <SelectValue placeholder="Pilih property pemberi" />
                  </SelectTrigger>
                  <SelectContent>
                    {properties.map((prop) => (
                      <SelectItem key={prop.id} value={prop.id}>
                        {prop.code} — {prop.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="borrow-to-property">Property peminjam</Label>
                <Select value={toPropertyId} onValueChange={setToPropertyId}>
                  <SelectTrigger
                    id="borrow-to-property"
                    className="w-full"
                    aria-label="Property peminjam"
                  >
                    <SelectValue placeholder="Pilih property peminjam" />
                  </SelectTrigger>
                  <SelectContent>
                    {properties
                      .filter((prop) => prop.id !== fromPropertyId)
                      .map((prop) => (
                        <SelectItem key={prop.id} value={prop.id}>
                          {prop.code} — {prop.name}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <Label>Barang yang dipinjam</Label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!fromPropertyId}
                  onClick={addCreateRow}
                >
                  <Plus />
                  Tambah Barang
                </Button>
              </div>

              {!fromPropertyId ? (
                <p className="rounded-xl border border-dashed px-3 py-4 text-center text-xs text-muted-foreground">
                  Pilih property pemberi terlebih dahulu untuk melihat daftar
                  barang yang tersedia.
                </p>
              ) : (
                <div className="space-y-2">
                  {createRows.map((row, index) => {
                    const selectedProduct = fromProducts.find(
                      (product) => product.id === row.productId,
                    );
                    return (
                      <div
                        key={row.key}
                        className="flex flex-col gap-2 rounded-xl border p-2.5 sm:flex-row sm:items-center"
                      >
                        <Select
                          value={row.productId}
                          onValueChange={(value) =>
                            updateCreateRow(row.key, { productId: value })
                          }
                        >
                          <SelectTrigger
                            className="w-full flex-1"
                            aria-label={`Produk baris ${index + 1}`}
                          >
                            <SelectValue placeholder="Pilih produk..." />
                          </SelectTrigger>
                          <SelectContent>
                            {fromProducts.length === 0 ? (
                              <SelectItem value="__none" disabled>
                                Tidak ada produk aktif
                              </SelectItem>
                            ) : (
                              fromProducts.map((product) => (
                                <SelectItem key={product.id} value={product.id}>
                                  {product.emoji} {product.name} · stok{" "}
                                  {product.stock} {product.unit}
                                </SelectItem>
                              ))
                            )}
                          </SelectContent>
                        </Select>
                        <div className="flex items-center gap-2">
                          <Input
                            type="number"
                            inputMode="numeric"
                            min={1}
                            max={selectedProduct?.stock ?? undefined}
                            value={row.qty}
                            onChange={(event) =>
                              updateCreateRow(row.key, {
                                qty: event.target.value,
                              })
                            }
                            className="w-24 text-right tabular-nums"
                            aria-label={`Jumlah baris ${index + 1}`}
                            placeholder="Qty"
                          />
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            className="text-muted-foreground hover:text-destructive"
                            disabled={createRows.length <= 1}
                            onClick={() => removeCreateRow(row.key)}
                            aria-label={`Hapus baris ${index + 1}`}
                          >
                            <Trash2 className="size-4" />
                          </Button>
                        </div>
                        {selectedProduct && (
                          <p className="w-full text-[11px] text-muted-foreground sm:hidden">
                            Stok tersedia: {selectedProduct.stock}{" "}
                            {selectedProduct.unit} · Harga{" "}
                            {formatIDR(selectedProduct.price)}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="borrow-note">Catatan / keperluan</Label>
              <Textarea
                id="borrow-note"
                rows={2}
                maxLength={500}
                value={createNote}
                onChange={(event) => setCreateNote(event.target.value)}
                placeholder="Contoh: Kebutuhan operasional Housekeeping selama renovasi gudang."
              />
            </div>

            {createEstimatedTotal > 0 && (
              <div className="flex items-center justify-between rounded-xl bg-muted/60 px-3 py-2.5 text-sm">
                <span className="font-medium">Estimasi nilai pinjaman</span>
                <span className="font-semibold tabular-nums">
                  {formatIDR(createEstimatedTotal)}
                </span>
              </div>
            )}

            {createError && (
              <div className="flex gap-2 rounded-lg border border-red-200 bg-red-50 p-2.5 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300">
                <CircleAlert className="mt-0.5 size-3.5 shrink-0" />
                <span>{createError}</span>
              </div>
            )}
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              disabled={isPending}
              onClick={() => {
                setCreateOpen(false);
                resetCreateForm();
              }}
            >
              Batal
            </Button>
            <Button disabled={isPending} onClick={handleCreateSubmit}>
              {isPending ? (
                <Loader2 className="animate-spin" />
              ) : (
                <Building2 />
              )}
              Ajukan Peminjaman
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
