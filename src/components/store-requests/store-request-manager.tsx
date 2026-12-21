"use client";

import { useDeferredValue, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Ban,
  Building2,
  CalendarDays,
  Check,
  CheckCircle2,
  CircleAlert,
  ClipboardList,
  Clock,
  Eye,
  Loader2,
  Package,
  PackageCheck,
  Search,
  Trash2,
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
import { Textarea } from "@/components/ui/textarea";
import { formatDateTimeShort, formatIDR } from "@/lib/format";
import { SR_STATUS_CLASS } from "@/lib/status";
import {
  approveStoreRequestAction,
  cancelStoreRequestAction,
  completeStoreRequestAction,
  deleteStoreRequestAction,
  processStoreRequestAction,
  rejectStoreRequestAction,
} from "@/lib/store-requests/actions";
import {
  SR_STOCK_DEDUCTED_STATUSES,
  SR_TERMINAL_STATUSES,
  type SrStatus,
  type StoreRequestView,
} from "@/lib/store-requests/types";
import { cn } from "@/lib/utils";

type FilterKey = "all" | "waiting" | "approved" | "processing" | "completed" | "rejected";

const FILTERS: Array<{
  key: FilterKey;
  label: string;
  statuses: SrStatus[] | null;
}> = [
  { key: "all", label: "Semua", statuses: null },
  { key: "waiting", label: "Menunggu Approval", statuses: ["Waiting Approval"] },
  { key: "approved", label: "Disetujui", statuses: ["Approved"] },
  { key: "processing", label: "Diproses", statuses: ["Processing"] },
  { key: "completed", label: "Selesai", statuses: ["Completed"] },
  { key: "rejected", label: "Ditolak / Batal", statuses: ["Rejected", "Cancelled"] },
];

type ReasonDialogMode = "reject" | "cancel";

export function StoreRequestManager({
  requests,
  mode,
}: {
  requests: StoreRequestView[];
  mode: "finance" | "admin";
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [filter, setFilter] = useState<FilterKey>("all");
  const [propertyFilter, setPropertyFilter] = useState<string>("all");
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [reasonDialog, setReasonDialog] = useState<{
    sr: StoreRequestView;
    mode: ReasonDialogMode;
  } | null>(null);
  const [reasonText, setReasonText] = useState("");
  const [reasonError, setReasonError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<StoreRequestView | null>(
    null,
  );

  const selected = useMemo(
    () => requests.find((item) => item.id === selectedId) ?? null,
    [requests, selectedId],
  );

  const properties = useMemo(() => {
    const map = new Map<string, string>();
    for (const req of requests) {
      map.set(req.propertyId, `${req.propertyCode} — ${req.propertyName}`);
    }
    return Array.from(map.entries()).map(([id, label]) => ({ id, label }));
  }, [requests]);

  const scopedRequests = useMemo(
    () =>
      propertyFilter === "all"
        ? requests
        : requests.filter((req) => req.propertyId === propertyFilter),
    [requests, propertyFilter],
  );

  const counts = useMemo(() => {
    let waiting = 0;
    let readyOrProcessing = 0;
    let completed = 0;
    for (const req of scopedRequests) {
      if (req.status === "Waiting Approval") waiting += 1;
      else if (req.status === "Approved" || req.status === "Processing") {
        readyOrProcessing += 1;
      } else if (req.status === "Completed") completed += 1;
    }
    return {
      total: scopedRequests.length,
      waiting,
      readyOrProcessing,
      completed,
    };
  }, [scopedRequests]);

  const filteredRequests = useMemo(() => {
    const activeFilter = FILTERS.find((item) => item.key === filter);
    const normalizedQuery = deferredQuery.trim().toLowerCase();

    return scopedRequests.filter((req) => {
      if (activeFilter?.statuses && !activeFilter.statuses.includes(req.status)) {
        return false;
      }
      if (!normalizedQuery) return true;
      return (
        req.requestNumber.toLowerCase().includes(normalizedQuery) ||
        req.requesterName.toLowerCase().includes(normalizedQuery) ||
        req.department.toLowerCase().includes(normalizedQuery) ||
        req.propertyName.toLowerCase().includes(normalizedQuery) ||
        req.propertyCode.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [scopedRequests, filter, deferredQuery]);

  function openReasonModal(sr: StoreRequestView, dialogMode: ReasonDialogMode) {
    setReasonDialog({ sr, mode: dialogMode });
    setReasonText("");
    setReasonError(null);
  }

  function handleApprove(sr: StoreRequestView) {
    startTransition(async () => {
      const result = await approveStoreRequestAction({ requestId: sr.id });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(result.message);
      router.refresh();
    });
  }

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

  function handleSubmitReason() {
    if (!reasonDialog) return;
    const trimmed = reasonText.trim();
    if (reasonDialog.mode === "reject" && !trimmed) {
      setReasonError("Alasan penolakan wajib diisi.");
      return;
    }

    const { sr, mode: dialogMode } = reasonDialog;
    startTransition(async () => {
      const result =
        dialogMode === "reject"
          ? await rejectStoreRequestAction({ requestId: sr.id, reason: trimmed })
          : await cancelStoreRequestAction({ requestId: sr.id, reason: trimmed });

      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(result.message);
      setReasonDialog(null);
      setReasonText("");
      setReasonError(null);
      router.refresh();
    });
  }

  function handleDeleteSr() {
    if (!deleteTarget) return;
    startTransition(async () => {
      const result = await deleteStoreRequestAction({
        requestId: deleteTarget.id,
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(result.message);
      setDeleteTarget(null);
      setSelectedId(null);
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1.5">
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            {mode === "finance" ? "Finance" : "Admin / Storekeeper"}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            {mode === "finance"
              ? "Persetujuan Store Request"
              : "Pemrosesan Store Request"}
          </h1>
          <p className="text-sm text-muted-foreground">
            {mode === "finance"
              ? "Tinjau pengajuan barang antar-property, setujui (stok otomatis berkurang), tolak, atau batalkan SR."
              : "Siapkan dan serahkan barang untuk Store Request yang sudah disetujui Finance."}
          </p>
        </div>
        <Select value={propertyFilter} onValueChange={setPropertyFilter}>
          <SelectTrigger className="w-full sm:w-56" aria-label="Filter property">
            <SelectValue placeholder="Semua property" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Semua Property</SelectItem>
            {properties.map((prop) => (
              <SelectItem key={prop.id} value={prop.id}>
                {prop.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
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
            </div>
          </CardContent>
        </Card>
        <Card className="gap-0 py-4">
          <CardContent className="flex items-center gap-3 px-4">
            <div className="flex size-10 items-center justify-center rounded-xl bg-sky-100 text-sky-600 dark:bg-sky-950 dark:text-sky-400">
              <Package className="size-5" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">
                Siap / sedang diproses
              </p>
              <p className="text-xl font-semibold tabular-nums">
                {counts.readyOrProcessing}
              </p>
            </div>
          </CardContent>
        </Card>
        <Card className="gap-0 py-4">
          <CardContent className="flex items-center gap-3 px-4">
            <div className="flex size-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400">
              <ClipboardList className="size-5" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Selesai</p>
              <p className="text-xl font-semibold tabular-nums">
                {counts.completed}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Cari nomor SR, requester, departemen..."
            className="pl-9"
          />
        </div>
      </div>

      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        {FILTERS.map((item) => {
          const count = item.statuses
            ? scopedRequests.filter((req) => item.statuses?.includes(req.status))
                .length
            : scopedRequests.length;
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

      {filteredRequests.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed px-6 py-14 text-center">
          <ClipboardList className="size-8 text-muted-foreground" />
          <p className="font-medium">Tidak ada Store Request</p>
          <p className="text-sm text-muted-foreground">
            Coba ubah filter status, property, atau kata kunci pencarian.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {filteredRequests.map((sr) => (
            <Card key={sr.id} className="gap-4">
              <CardHeader className="gap-2.5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-medium">
                        {sr.requestNumber}
                      </span>
                      <Badge variant="secondary" className="text-[11px]">
                        <Building2 className="mr-1 size-3" />
                        {sr.propertyCode}
                      </Badge>
                    </div>
                    <CardTitle className="text-base">
                      {sr.department || "—"}
                      <span className="font-normal text-muted-foreground">
                        {" "}
                        · {sr.requesterName}
                      </span>
                    </CardTitle>
                  </div>
                  <Badge
                    variant="outline"
                    className={SR_STATUS_CLASS[sr.status]}
                  >
                    {sr.status}
                  </Badge>
                </div>
                <CardDescription className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                  <span className="inline-flex items-center gap-1">
                    <CalendarDays className="size-3.5" />
                    {formatDateTimeShort(new Date(sr.createdAt))}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Package className="size-3.5" />
                    {sr.itemCount} produk · {sr.unitCount} unit
                  </span>
                </CardDescription>
              </CardHeader>

              <CardContent className="space-y-3">
                <div className="space-y-2">
                  {sr.items.slice(0, 2).map((item) => (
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
                        {item.name}
                      </span>
                      <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                        {item.qty} {item.unit} × {formatIDR(item.price)}
                      </span>
                    </div>
                  ))}
                  {sr.items.length > 2 && (
                    <p className="pl-10.5 text-xs text-muted-foreground">
                      +{sr.items.length - 2} produk lainnya
                    </p>
                  )}
                </div>

                {sr.status === "Rejected" && sr.rejectionReason && (
                  <div className="flex gap-2 rounded-lg border border-red-200 bg-red-50 p-2.5 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300">
                    <CircleAlert className="mt-0.5 size-3.5 shrink-0" />
                    <span>
                      <span className="font-medium">Alasan ditolak: </span>
                      {sr.rejectionReason}
                    </span>
                  </div>
                )}

                {sr.status === "Cancelled" && sr.cancellationReason && (
                  <div className="flex gap-2 rounded-lg border border-orange-200 bg-orange-50 p-2.5 text-xs text-orange-700 dark:border-orange-900 dark:bg-orange-950/50 dark:text-orange-300">
                    <CircleAlert className="mt-0.5 size-3.5 shrink-0" />
                    <span>
                      <span className="font-medium">Alasan dibatalkan: </span>
                      {sr.cancellationReason}
                    </span>
                  </div>
                )}

                <Separator />

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] text-muted-foreground">
                      Total nilai
                    </p>
                    <p className="font-semibold tabular-nums">
                      {formatIDR(sr.total)}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {mode === "finance" && sr.status === "Waiting Approval" && (
                      <>
                        <Button
                          size="sm"
                          disabled={isPending}
                          onClick={() => handleApprove(sr)}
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
                          onClick={() => openReasonModal(sr, "reject")}
                        >
                          <X />
                          Tolak
                        </Button>
                      </>
                    )}

                    {mode === "admin" && sr.status === "Approved" && (
                      <Button
                        size="sm"
                        disabled={isPending}
                        onClick={() => handleProcess(sr)}
                      >
                        {isPending ? (
                          <Loader2 className="animate-spin" />
                        ) : (
                          <PackageCheck />
                        )}
                        Mulai Proses
                      </Button>
                    )}

                    {mode === "admin" && sr.status === "Processing" && (
                      <Button
                        size="sm"
                        disabled={isPending}
                        onClick={() => handleComplete(sr)}
                      >
                        {isPending ? (
                          <Loader2 className="animate-spin" />
                        ) : (
                          <CheckCircle2 />
                        )}
                        Selesai
                      </Button>
                    )}

                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setSelectedId(sr.id)}
                    >
                      <Eye />
                      Detail
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      className="text-muted-foreground hover:text-destructive"
                      disabled={isPending}
                      onClick={() => setDeleteTarget(sr)}
                      aria-label={`Hapus ${sr.requestNumber}`}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Detail Dialog */}
      <Dialog
        open={Boolean(selected)}
        onOpenChange={(open) => {
          if (!open) setSelectedId(null);
        }}
      >
        <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-lg">
          {selected && (
            <>
              <DialogHeader>
                <div className="flex flex-wrap items-center gap-2">
                  <DialogTitle className="font-mono text-base">
                    {selected.requestNumber}
                  </DialogTitle>
                  <Badge
                    variant="outline"
                    className={SR_STATUS_CLASS[selected.status]}
                  >
                    {selected.status}
                  </Badge>
                </div>
                <DialogDescription>
                  {selected.propertyName} ({selected.propertyCode})
                </DialogDescription>
              </DialogHeader>

              <div className="grid grid-cols-2 gap-3 rounded-xl border bg-muted/30 p-3 text-xs">
                <div>
                  <p className="text-muted-foreground">Departemen</p>
                  <p className="mt-0.5 font-medium">
                    {selected.department || "—"}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground">Requester</p>
                  <p className="mt-0.5 font-medium">{selected.requesterName}</p>
                </div>
                <div>
                  <p className="text-muted-foreground">Diajukan</p>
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
                {selected.preparedByName && selected.preparedAt && (
                  <div>
                    <p className="text-muted-foreground">Disiapkan Gudang</p>
                    <p className="mt-0.5 font-medium">
                      {selected.preparedByName} (
                      {formatDateTimeShort(new Date(selected.preparedAt))})
                    </p>
                  </div>
                )}
                {selected.completedByName && selected.completedAt && (
                  <div>
                    <p className="text-muted-foreground">Diselesaikan</p>
                    <p className="mt-0.5 font-medium">
                      {selected.completedByName} (
                      {formatDateTimeShort(new Date(selected.completedAt))})
                    </p>
                  </div>
                )}
                {selected.cancelledByName && selected.cancelledAt && (
                  <div>
                    <p className="text-muted-foreground">Dibatalkan oleh</p>
                    <p className="mt-0.5 font-medium">
                      {selected.cancelledByName} (
                      {formatDateTimeShort(new Date(selected.cancelledAt))})
                    </p>
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <p className="text-sm font-medium">Daftar produk</p>
                <div className="divide-y rounded-xl border">
                  {selected.items.map((item) => {
                    const insufficient =
                      selected.status === "Waiting Approval" &&
                      item.currentStock !== null &&
                      item.currentStock < item.qty;

                    return (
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
                          <p className="truncate font-medium">{item.name}</p>
                          <p className="text-xs text-muted-foreground">
                            {item.sku} · {item.categoryName}
                            {item.currentStock !== null && (
                              <span
                                className={cn(
                                  "ml-1.5",
                                  insufficient
                                    ? "font-medium text-destructive"
                                    : "",
                                )}
                              >
                                (Stok: {item.currentStock})
                              </span>
                            )}
                          </p>
                        </div>
                        <div className="shrink-0 text-right text-xs">
                          <p className="font-medium tabular-nums">
                            {formatIDR(item.lineTotal)}
                          </p>
                          <p className="text-muted-foreground tabular-nums">
                            {item.qty} {item.unit} × {formatIDR(item.price)}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="flex items-center justify-between rounded-xl bg-muted/60 px-3 py-2.5 text-sm">
                  <span className="font-medium">Total nilai SR</span>
                  <span className="text-base font-semibold tabular-nums">
                    {formatIDR(selected.total)}
                  </span>
                </div>
              </div>

              <div className="space-y-1.5 text-sm">
                <p className="font-medium">Catatan permintaan</p>
                <p className="rounded-xl border bg-muted/30 p-3 text-xs leading-relaxed text-muted-foreground">
                  {selected.note || "—"}
                </p>
              </div>

              {selected.status === "Rejected" && selected.rejectionReason && (
                <div className="flex gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300">
                  <CircleAlert className="mt-0.5 size-4 shrink-0" />
                  <div>
                    <p className="font-medium">Alasan penolakan</p>
                    <p className="mt-1">{selected.rejectionReason}</p>
                  </div>
                </div>
              )}

              {selected.status === "Cancelled" &&
                selected.cancellationReason && (
                  <div className="flex gap-2 rounded-lg border border-orange-200 bg-orange-50 p-3 text-xs text-orange-700 dark:border-orange-900 dark:bg-orange-950/50 dark:text-orange-300">
                    <CircleAlert className="mt-0.5 size-4 shrink-0" />
                    <div>
                      <p className="font-medium">Alasan pembatalan</p>
                      <p className="mt-1">{selected.cancellationReason}</p>
                    </div>
                  </div>
                )}

              <DialogFooter className="flex-wrap gap-2">
                <Button
                  variant="destructive"
                  disabled={isPending}
                  onClick={() => setDeleteTarget(selected)}
                >
                  <Trash2 />
                  Hapus SR
                </Button>
                {!SR_TERMINAL_STATUSES.includes(selected.status) && (
                  <Button
                    variant="outline"
                    className="text-destructive hover:text-destructive"
                    disabled={isPending}
                    onClick={() => openReasonModal(selected, "cancel")}
                  >
                    <Ban />
                    Batalkan SR
                  </Button>
                )}

                {mode === "finance" &&
                  selected.status === "Waiting Approval" && (
                    <>
                      <Button
                        variant="destructive"
                        disabled={isPending}
                        onClick={() => openReasonModal(selected, "reject")}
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
                  <>
                    <Button
                      variant="outline"
                      disabled={isPending}
                      onClick={() => handleComplete(selected)}
                    >
                      <CheckCircle2 />
                      Tandai Selesai
                    </Button>
                    <Button
                      disabled={isPending}
                      onClick={() => handleProcess(selected)}
                    >
                      {isPending ? (
                        <Loader2 className="animate-spin" />
                      ) : (
                        <PackageCheck />
                      )}
                      Mulai Proses
                    </Button>
                  </>
                )}

                {mode === "admin" && selected.status === "Processing" && (
                  <Button
                    disabled={isPending}
                    onClick={() => handleComplete(selected)}
                  >
                    {isPending ? (
                      <Loader2 className="animate-spin" />
                    ) : (
                      <CheckCircle2 />
                    )}
                    Tandai Selesai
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

      {/* Reject / Cancel Reason Dialog */}
      <Dialog
        open={Boolean(reasonDialog)}
        onOpenChange={(open) => {
          if (!open) setReasonDialog(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          {reasonDialog && (
            <>
              <DialogHeader>
                <DialogTitle>
                  {reasonDialog.mode === "reject"
                    ? `Tolak ${reasonDialog.sr.requestNumber}`
                    : `Batalkan ${reasonDialog.sr.requestNumber}`}
                </DialogTitle>
                <DialogDescription>
                  {reasonDialog.mode === "reject"
                    ? "Tuliskan alasan penolakan agar Staff Departemen mengetahui tindak lanjutnya."
                    : SR_STOCK_DEDUCTED_STATUSES.includes(reasonDialog.sr.status)
                      ? "SR ini sudah mengurangi stok. Pembatalan akan otomatis mengembalikan stok produk ke gudang."
                      : "Batalkan Store Request yang sedang menunggu persetujuan."}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-2">
                <Label htmlFor="sr-reason-input">
                  {reasonDialog.mode === "reject"
                    ? "Alasan penolakan"
                    : "Alasan pembatalan (opsional)"}
                  {reasonDialog.mode === "reject" && (
                    <span className="ml-1 text-destructive">*</span>
                  )}
                </Label>
                <Textarea
                  id="sr-reason-input"
                  rows={3}
                  value={reasonText}
                  onChange={(event) => {
                    setReasonText(event.target.value);
                    if (reasonError) setReasonError(null);
                  }}
                  placeholder={
                    reasonDialog.mode === "reject"
                      ? "Contoh: Anggaran departemen minggu ini sudah melebihi batas."
                      : "Contoh: Permintaan diganti ke SR baru."
                  }
                />
                {reasonError && (
                  <p className="text-xs text-destructive">{reasonError}</p>
                )}
              </div>

              <DialogFooter>
                <Button
                  variant="outline"
                  disabled={isPending}
                  onClick={() => setReasonDialog(null)}
                >
                  Batal
                </Button>
                <Button
                  variant="destructive"
                  disabled={isPending}
                  onClick={handleSubmitReason}
                >
                  {isPending && <Loader2 className="animate-spin" />}
                  {reasonDialog.mode === "reject"
                    ? "Konfirmasi Tolak"
                    : "Konfirmasi Batalkan"}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Delete SR Confirmation Dialog */}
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
                  Hapus Store Request {deleteTarget.requestNumber}?
                </DialogTitle>
                <DialogDescription>
                  {SR_STOCK_DEDUCTED_STATUSES.includes(deleteTarget.status)
                    ? "SR ini sudah mengurangi stok. Menghapus transaksi akan otomatis mengembalikan stok produk ke gudang."
                    : "Transaksi Store Request ini akan dihapus permanen dari database."}
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <Button
                  variant="outline"
                  disabled={isPending}
                  onClick={() => setDeleteTarget(null)}
                >
                  Batal
                </Button>
                <Button
                  variant="destructive"
                  disabled={isPending}
                  onClick={handleDeleteSr}
                >
                  {isPending && <Loader2 className="animate-spin" />}
                  Ya, Hapus SR
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
