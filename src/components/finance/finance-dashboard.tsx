"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeftRight,
  ArrowUpRight,
  Check,
  CircleCheck,
  Clock,
  FileBarChart,
  HandCoins,
  Loader2,
  Undo2,
  Wallet,
  X,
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import {
  formatCompactIDR,
  formatDateShort,
  formatIDR,
  formatNumber,
} from "@/lib/format";
import type { PropertyStockSummary } from "@/lib/inventory/types";
import { FINANCE_PROPERTY_SUMMARY, MOCK_BORROWINGS } from "@/lib/mock-data";
import {
  BORROWING_STATUS_CLASS,
  SR_STATUS_CLASS,
} from "@/lib/status";
import {
  approveStoreRequestAction,
  rejectStoreRequestAction,
} from "@/lib/store-requests/actions";
import type { StoreRequestView } from "@/lib/store-requests/types";
import { cn } from "@/lib/utils";
import type { DemoBorrowing } from "@/lib/types";

type QueueAction = "approve" | "reject";

export function FinanceDashboard({
  requests,
  propertySummaries,
}: {
  requests: StoreRequestView[];
  propertySummaries: PropertyStockSummary[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [propertyScope, setPropertyScope] = useState("all");

  const [borrowings, setBorrowings] = useState<DemoBorrowing[]>(MOCK_BORROWINGS);
  const [verifiedReturns, setVerifiedReturns] = useState<Set<string>>(
    () => new Set(),
  );
  const [dialogRequest, setDialogRequest] = useState<{
    action: QueueAction;
    request: StoreRequestView;
  } | null>(null);
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState<string | null>(null);

  const scopedRequests = useMemo(
    () =>
      propertyScope === "all"
        ? requests
        : requests.filter((req) => req.propertyId === propertyScope),
    [requests, propertyScope],
  );

  const scopedPropertySummaries = useMemo(
    () =>
      propertyScope === "all"
        ? propertySummaries
        : propertySummaries.filter(
            (summary) => summary.propertyId === propertyScope,
          ),
    [propertySummaries, propertyScope],
  );

  const queue = useMemo(
    () => scopedRequests.filter((req) => req.status === "Waiting Approval"),
    [scopedRequests],
  );

  const pendingTotal = useMemo(
    () => queue.reduce((total, request) => total + request.total, 0),
    [queue],
  );

  const selectedProperty = useMemo(
    () =>
      propertyScope === "all"
        ? null
        : propertySummaries.find(
            (prop) => prop.propertyId === propertyScope,
          ) ?? null,
    [propertySummaries, propertyScope],
  );

  const scopeLabel = selectedProperty?.propertyName ?? "Semua Property";

  const scopedBorrowings = useMemo(
    () =>
      selectedProperty
        ? borrowings.filter(
            (borrowing) =>
              borrowing.fromProperty === selectedProperty.propertyName ||
              borrowing.toProperty === selectedProperty.propertyName,
          )
        : borrowings,
    [borrowings, selectedProperty],
  );

  const pendingReturns = scopedBorrowings.filter(
    (borrowing) =>
      borrowing.status === "Pending Return Verification" &&
      !verifiedReturns.has(borrowing.id),
  ).length;
  const waitingBorrowings = scopedBorrowings.filter(
    (borrowing) => borrowing.status === "Waiting Approval",
  ).length;

  const propertyCards = useMemo(() => {
    const debtByCode = new Map(
      FINANCE_PROPERTY_SUMMARY.map((item) => [item.code, item.outstandingDebt]),
    );
    return scopedPropertySummaries.map((prop) => {
      const waitingForProp = queue.filter(
        (req) => req.propertyId === prop.propertyId,
      );
      return {
        propertyId: prop.propertyId,
        code: prop.propertyCode,
        property: prop.propertyName,
        inventoryValue: prop.inventoryValue,
        waitingSr: waitingForProp.length,
        waitingValue: waitingForProp.reduce((sum, req) => sum + req.total, 0),
        outstandingDebt: debtByCode.get(prop.propertyCode) ?? 0,
      };
    });
  }, [scopedPropertySummaries, queue]);

  const totalOutstandingDebt = useMemo(
    () =>
      propertyCards.reduce(
        (total, summary) => total + summary.outstandingDebt,
        0,
      ),
    [propertyCards],
  );

  function openDialog(action: QueueAction, request: StoreRequestView) {
    setDialogRequest({ action, request });
    setReason("");
    setReasonError(null);
  }

  function closeDialog() {
    setDialogRequest(null);
    setReason("");
    setReasonError(null);
  }

  function handleApprove() {
    if (!dialogRequest) return;
    const { request } = dialogRequest;
    startTransition(async () => {
      const result = await approveStoreRequestAction({ requestId: request.id });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(result.message);
      closeDialog();
      router.refresh();
    });
  }

  function handleReject() {
    if (!dialogRequest) return;
    const trimmed = reason.trim();
    if (!trimmed) {
      setReasonError("Alasan penolakan wajib diisi.");
      return;
    }
    const { request } = dialogRequest;
    startTransition(async () => {
      const result = await rejectStoreRequestAction({
        requestId: request.id,
        reason: trimmed,
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(result.message);
      closeDialog();
      router.refresh();
    });
  }

  function decideBorrowing(id: string, decision: "approve" | "reject") {
    const target = borrowings.find((item) => item.id === id);
    if (!target) return;
    setBorrowings((prev) =>
      prev.map((item) =>
        item.id === id
          ? { ...item, status: decision === "approve" ? "Approved" : "Rejected" }
          : item,
      ),
    );
    if (decision === "approve") {
      toast.success("Peminjaman disetujui (pratinjau)", {
        description: `${target.number} — Admin/Storekeeper akan memproses pengeluaran barang.`,
      });
    } else {
      toast.error("Peminjaman ditolak (pratinjau)", {
        description: target.number,
      });
    }
  }

  function verifyReturn(borrowing: DemoBorrowing) {
    setVerifiedReturns((prev) => new Set(prev).add(borrowing.id));
    toast.success("Pengembalian terverifikasi (pratinjau)", {
      description: `${borrowing.number} — kewajiban property peminjam berkurang.`,
    });
  }

  const stats = [
    {
      label: "SR menunggu persetujuan",
      value: queue.length,
      hint: selectedProperty
        ? selectedProperty.propertyName
        : `Dari ${scopedPropertySummaries.length} property`,
      icon: Clock,
      className:
        "bg-amber-100 text-amber-600 dark:bg-amber-950 dark:text-amber-400",
    },
    {
      label: "Total nilai SR",
      value: formatCompactIDR(pendingTotal),
      hint: `Menunggu persetujuan · ${scopeLabel}`,
      icon: Wallet,
      className: "bg-sky-100 text-sky-600 dark:bg-sky-950 dark:text-sky-400",
    },
    {
      label: "Total utang antar-property",
      value: formatCompactIDR(totalOutstandingDebt),
      hint: `Pratinjau Fase 4 · ${scopeLabel}`,
      icon: HandCoins,
      className:
        "bg-orange-100 text-orange-600 dark:bg-orange-950 dark:text-orange-400",
    },
    {
      label: "Pengembalian belum diverifikasi",
      value: pendingReturns,
      hint: `Pratinjau Fase 4 · ${scopeLabel}`,
      icon: Undo2,
      className:
        "bg-violet-100 text-violet-600 dark:bg-violet-950 dark:text-violet-400",
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1.5">
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            Finance · {scopeLabel}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            Dashboard Finance
          </h1>
          <p className="text-sm text-muted-foreground">
            Tinjau Store Request, setujui peminjaman, verifikasi pengembalian,
            dan pantau nilai persediaan seluruh property.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select value={propertyScope} onValueChange={setPropertyScope}>
            <SelectTrigger className="w-48" aria-label="Filter property">
              <SelectValue placeholder="Semua property" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Semua Property</SelectItem>
              {propertySummaries.map((prop) => (
                <SelectItem key={prop.propertyId} value={prop.propertyId}>
                  {prop.propertyName}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button variant="outline" asChild>
            <Link href="/finance/store-requests">
              Semua SR
              <ArrowUpRight />
            </Link>
          </Button>
          <Button variant="outline" asChild>
            <Link href="/finance/reports">
              <FileBarChart />
              Lihat Laporan
            </Link>
          </Button>
        </div>
      </div>

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((stat) => (
          <Card key={stat.label} className="gap-4">
            <CardHeader>
              <CardDescription>{stat.label}</CardDescription>
              <CardTitle className="text-2xl tabular-nums sm:text-3xl">
                {stat.value}
              </CardTitle>
              <CardAction>
                <div
                  className={cn(
                    "flex size-9 items-center justify-center rounded-xl",
                    stat.className,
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
            <CardTitle>Antrean Persetujuan SR</CardTitle>
            <CardDescription>
              Periksa kebutuhan departemen lalu setujui atau tolak dengan alasan.
            </CardDescription>
            <CardAction>
              <Badge variant="secondary" className="h-6 px-2.5">
                {queue.length} menunggu
              </Badge>
            </CardAction>
          </CardHeader>
          <CardContent className="space-y-3">
            {queue.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed px-6 py-12 text-center">
                <div className="flex size-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400">
                  <CircleCheck className="size-5" />
                </div>
                <p className="font-medium">Semua SR sudah ditinjau</p>
                <p className="text-sm text-muted-foreground">
                  Antrean persetujuan sedang kosong.
                </p>
              </div>
            ) : (
              queue.map((request) => (
                <div
                  key={request.id}
                  className="rounded-xl border p-4 transition-colors hover:border-primary/25"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 space-y-0.5">
                      <p className="font-mono text-xs font-medium">
                        {request.requestNumber}
                      </p>
                      <p className="text-sm font-medium">
                        {request.department || "—"}
                        <span className="font-normal text-muted-foreground">
                          {" "}
                          · {request.requesterName}
                        </span>
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {request.propertyName} ·{" "}
                        {formatDateShort(new Date(request.createdAt))}
                      </p>
                    </div>
                    <Badge
                      variant="outline"
                      className={SR_STATUS_CLASS[request.status]}
                    >
                      {request.status}
                    </Badge>
                  </div>

                  <div className="mt-3 space-y-1.5">
                    {request.items.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-3 text-xs"
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <span
                            aria-hidden
                            className="flex size-6 shrink-0 items-center justify-center rounded-md bg-muted text-sm"
                          >
                            {item.emoji}
                          </span>
                          <span className="truncate">
                            {item.name}{" "}
                            <span className="text-muted-foreground">
                              × {item.qty} {item.unit}
                            </span>
                          </span>
                        </span>
                        <span className="shrink-0 text-muted-foreground tabular-nums">
                          {formatIDR(item.lineTotal)}
                        </span>
                      </div>
                    ))}
                  </div>

                  <p className="mt-3 rounded-lg bg-muted/50 px-2.5 py-2 text-xs leading-relaxed text-muted-foreground">
                    “{request.note}”
                  </p>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-[11px] text-muted-foreground">
                        Total nilai SR
                      </p>
                      <p className="text-base font-semibold tabular-nums">
                        {formatIDR(request.total)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={isPending}
                        onClick={() => openDialog("reject", request)}
                      >
                        <X />
                        Tolak
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        disabled={isPending}
                        onClick={() => openDialog("approve", request)}
                      >
                        <Check />
                        Setujui
                      </Button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card className="gap-4">
          <CardHeader>
            <CardTitle>Ringkasan per Property</CardTitle>
            <CardDescription>
              Nilai persediaan, SR menunggu, dan utang antar-property.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {propertyCards.map((summary) => (
              <div key={summary.propertyId} className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">
                      {summary.property}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {summary.code} · Persediaan{" "}
                      {formatCompactIDR(summary.inventoryValue)}
                    </p>
                  </div>
                  <Badge
                    variant="outline"
                    className={cn(
                      "shrink-0",
                      summary.waitingSr > 0
                        ? "border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                        : "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300",
                    )}
                  >
                    {summary.waitingSr} SR menunggu
                  </Badge>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-lg bg-muted/60 px-2.5 py-1.5">
                    <p className="text-muted-foreground">Nilai SR menunggu</p>
                    <p className="mt-0.5 font-medium tabular-nums">
                      {formatIDR(summary.waitingValue)}
                    </p>
                  </div>
                  <div
                    className={cn(
                      "rounded-lg px-2.5 py-1.5",
                      summary.outstandingDebt > 0
                        ? "bg-orange-50 dark:bg-orange-950/40"
                        : "bg-muted/60",
                    )}
                  >
                    <p className="text-muted-foreground">Utang antar-property</p>
                    <p
                      className={cn(
                        "mt-0.5 font-medium tabular-nums",
                        summary.outstandingDebt > 0 &&
                          "text-orange-700 dark:text-orange-300",
                      )}
                    >
                      {formatIDR(summary.outstandingDebt)}
                    </p>
                  </div>
                </div>
              </div>
            ))}
            <Separator />
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">Total utang berjalan</span>
              <span className="font-semibold tabular-nums">
                {formatIDR(totalOutstandingDebt)}
              </span>
            </div>
          </CardContent>
        </Card>
      </section>

      <section className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Card className="gap-4">
          <CardHeader>
            <CardTitle>Peminjaman Antar-Property</CardTitle>
            <CardDescription>
              Pratinjau Fase 4 · menunggu persetujuan Finance
              {waitingBorrowings > 0 ? ` · ${waitingBorrowings} menunggu` : ""}.
            </CardDescription>
            <CardAction>
              <Button variant="ghost" size="sm" asChild>
                <Link href="/finance/borrowing">
                  Detail
                  <ArrowUpRight />
                </Link>
              </Button>
            </CardAction>
          </CardHeader>
          <CardContent className="space-y-3">
            {borrowings.map((borrowing) => {
              const remaining = borrowing.qty - borrowing.returnedQty;
              const waiting = borrowing.status === "Waiting Approval";
              return (
                <div
                  key={borrowing.id}
                  className="flex flex-col gap-3 rounded-xl border p-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-mono text-xs font-medium">
                        {borrowing.number}
                      </p>
                      <p className="mt-0.5 flex flex-wrap items-center gap-1 text-sm font-medium">
                        <span>{borrowing.fromProperty}</span>
                        <ArrowLeftRight className="size-3.5 text-muted-foreground" />
                        <span>{borrowing.toProperty}</span>
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {borrowing.productName} · {borrowing.qty} {borrowing.unit}{" "}
                        · {formatIDR(borrowing.total)}
                      </p>
                    </div>
                    <Badge
                      variant="outline"
                      className={BORROWING_STATUS_CLASS[borrowing.status]}
                    >
                      {borrowing.status}
                    </Badge>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={cn(
                        "text-xs",
                        remaining > 0
                          ? "text-orange-600 dark:text-orange-400"
                          : "text-emerald-600 dark:text-emerald-400",
                      )}
                    >
                      Sisa kewajiban:{" "}
                      <span className="font-medium tabular-nums">
                        {remaining > 0
                          ? `${formatNumber(remaining)} ${borrowing.unit}`
                          : "Lunas"}
                      </span>
                    </span>
                    {waiting ? (
                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="xs"
                          onClick={() => decideBorrowing(borrowing.id, "reject")}
                        >
                          <X />
                          Tolak
                        </Button>
                        <Button
                          type="button"
                          size="xs"
                          onClick={() => decideBorrowing(borrowing.id, "approve")}
                        >
                          <Check />
                          Setujui
                        </Button>
                      </div>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>

        <Card className="gap-4">
          <CardHeader>
            <CardTitle>Pengembalian Barang</CardTitle>
            <CardDescription>
              Pratinjau Fase 4 · verifikasi pengembalian dari property peminjam.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {MOCK_BORROWINGS.filter(
              (borrowing) =>
                borrowing.status === "Pending Return Verification" ||
                borrowing.status === "Partially Returned",
            ).map((borrowing) => {
              const verified = verifiedReturns.has(borrowing.id);
              const remaining = borrowing.qty - borrowing.returnedQty;
              const pendingVerification =
                borrowing.status === "Pending Return Verification";
              return (
                <div
                  key={borrowing.id}
                  className={cn(
                    "flex flex-col gap-3 rounded-xl border p-3",
                    verified && "border-emerald-200 dark:border-emerald-900",
                  )}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-mono text-xs font-medium">
                        {borrowing.number}
                      </p>
                      <p className="mt-0.5 text-sm font-medium">
                        {borrowing.productName}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {borrowing.toProperty} → {borrowing.fromProperty} ·{" "}
                        {borrowing.returnedQty} dari {borrowing.qty}{" "}
                        {borrowing.unit} dikembalikan
                      </p>
                    </div>
                    <Badge
                      variant="outline"
                      className={
                        verified
                          ? BORROWING_STATUS_CLASS.Settled
                          : BORROWING_STATUS_CLASS[borrowing.status]
                      }
                    >
                      {verified ? "Terverifikasi" : borrowing.status}
                    </Badge>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs text-muted-foreground">
                      {verified
                        ? "Pengembalian sudah diverifikasi Finance. Kewajiban property peminjam lunas."
                        : pendingVerification
                          ? "Seluruh barang sudah dikembalikan dan menunggu verifikasi."
                          : `Sisa kewajiban ${formatNumber(remaining)} ${borrowing.unit} belum dikembalikan.`}
                    </span>
                    {pendingVerification && !verified ? (
                      <Button
                        type="button"
                        size="xs"
                        onClick={() => verifyReturn(borrowing)}
                      >
                        <CircleCheck />
                        Verifikasi
                      </Button>
                    ) : verified ? (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                        <CircleCheck className="size-3.5" />
                        Lunas
                      </span>
                    ) : null}
                  </div>
                </div>
              );
            })}
            {pendingReturns === 0 && (
              <div className="flex items-center justify-center gap-2 rounded-xl border border-dashed px-4 py-3 text-center text-xs text-muted-foreground">
                <CircleCheck className="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                Tidak ada pengembalian yang menunggu verifikasi saat ini.
              </div>
            )}
          </CardContent>
        </Card>
      </section>

      <Dialog
        open={Boolean(dialogRequest)}
        onOpenChange={(open) => {
          if (!open) closeDialog();
        }}
      >
        <DialogContent className="sm:max-w-md">
          {dialogRequest && (
            <>
              <DialogHeader>
                <DialogTitle>
                  {dialogRequest.action === "approve"
                    ? "Setujui Store Request?"
                    : "Tolak Store Request"}
                </DialogTitle>
                <DialogDescription>
                  {dialogRequest.action === "approve"
                    ? "Setelah disetujui, stok berkurang otomatis dan Admin/Storekeeper mendapat notifikasi untuk menyiapkan barang."
                    : "Alasan penolakan wajib diisi dan akan ditampilkan kepada staff yang mengajukan."}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-2 rounded-xl border bg-muted/30 p-3 text-sm">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-muted-foreground">Nomor SR</span>
                  <span className="font-mono text-xs font-medium">
                    {dialogRequest.request.requestNumber}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-muted-foreground">Pengaju</span>
                  <span className="text-right text-xs font-medium">
                    {dialogRequest.request.department || "—"} ·{" "}
                    {dialogRequest.request.requesterName}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-muted-foreground">Property</span>
                  <span className="text-right text-xs font-medium">
                    {dialogRequest.request.propertyName}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-muted-foreground">Total nilai</span>
                  <span className="font-semibold tabular-nums">
                    {formatIDR(dialogRequest.request.total)}
                  </span>
                </div>
              </div>

              {dialogRequest.action === "reject" && (
                <div className="space-y-2">
                  <Label htmlFor="reject-reason">
                    Alasan penolakan <span className="text-destructive">*</span>
                  </Label>
                  <Textarea
                    id="reject-reason"
                    rows={3}
                    value={reason}
                    onChange={(event) => {
                      setReason(event.target.value);
                      if (reasonError) setReasonError(null);
                    }}
                    placeholder="Contoh: Stok handuk baru diterima, pengajuan dapat diajukan kembali bulan depan."
                    aria-invalid={Boolean(reasonError)}
                  />
                  {reasonError && (
                    <p className="text-xs text-destructive">{reasonError}</p>
                  )}
                </div>
              )}

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  disabled={isPending}
                  onClick={closeDialog}
                >
                  Batal
                </Button>
                {dialogRequest.action === "approve" ? (
                  <Button
                    type="button"
                    disabled={isPending}
                    onClick={handleApprove}
                  >
                    {isPending ? (
                      <Loader2 className="animate-spin" />
                    ) : (
                      <Check />
                    )}
                    Setujui SR
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="destructive"
                    disabled={isPending}
                    onClick={handleReject}
                  >
                    {isPending ? (
                      <Loader2 className="animate-spin" />
                    ) : (
                      <X />
                    )}
                    Tolak SR
                  </Button>
                )}
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
