"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  CalendarDays,
  Check,
  CircleAlert,
  ClipboardList,
  Clock,
  Eye,
  MessageCircle,
  Package,
  Plus,
  ShoppingBag,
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
import { Separator } from "@/components/ui/separator";
import { buildSrWhatsAppUrl, formatIDR } from "@/lib/format";
import { SR_STATUS_CLASS } from "@/lib/status";
import type { StoreRequestView } from "@/lib/store-requests/types";
import type { SrStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

type FilterKey = "all" | "waiting" | "progress" | "completed" | "rejected";

const FILTERS: Array<{
  key: FilterKey;
  label: string;
  statuses: SrStatus[] | null;
}> = [
  { key: "all", label: "Semua", statuses: null },
  { key: "waiting", label: "Menunggu Approval", statuses: ["Waiting Approval"] },
  {
    key: "progress",
    label: "Diproses",
    statuses: ["Approved", "Processing"],
  },
  { key: "completed", label: "Selesai", statuses: ["Completed"] },
  { key: "rejected", label: "Ditolak", statuses: ["Rejected", "Cancelled"] },
];

const STATUS_DESCRIPTION: Record<SrStatus, string> = {
  Draft: "Pengajuan belum dikirim.",
  "Waiting Approval": "Sedang ditinjau oleh Finance.",
  Approved: "Disetujui Finance, menunggu disiapkan gudang.",
  Rejected: "Ditolak Finance. Lihat alasan penolakan.",
  Processing: "Sedang disiapkan oleh Admin/Storekeeper.",
  Completed: "Barang sudah diterima departemen.",
  Cancelled: "SR dibatalkan oleh pihak berwenang.",
};

interface RequestItem {
  id: string;
  requestNumber: string;
  propertyName: string;
  requesterName: string;
  department: string;
  status: SrStatus;
  note: string;
  createdAt: string;
  items: Array<{
    productId: string;
    name: string;
    sku: string;
    unit: string;
    categoryName: string;
    emoji: string;
    qty: number;
    price: number;
    lineTotal: number;
  }>;
  itemCount: number;
  unitCount: number;
  total: number;
  rejectionReason?: string;
  cancellationReason?: string;
}

export function RequestsList({
  requests,
  role,
}: {
  requests: RequestItem[];
  role: "staff" | "finance" | "admin";
}) {
  const [filter, setFilter] = useState<FilterKey>("all");
  const [selected, setSelected] = useState<RequestItem | null>(null);

  const waitingCount = requests.filter(
    (request) => request.status === "Waiting Approval",
  ).length;
  const completedCount = requests.filter(
    (request) => request.status === "Completed",
  ).length;

  const filteredRequests = useMemo(() => {
    const activeFilter = FILTERS.find((item) => item.key === filter);
    if (!activeFilter?.statuses) return requests;
    return requests.filter((request) =>
      activeFilter.statuses?.includes(request.status),
    );
  }, [requests, filter]);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1.5">
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            {role === "staff"
              ? "Staff Departemen"
              : role === "finance"
                ? "Finance"
                : "Admin / Storekeeper"}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            Riwayat Store Request
          </h1>
          <p className="text-sm text-muted-foreground">
            Pantau status pengajuanmu dan lihat alasan bila ditolak Finance.
          </p>
        </div>
        <Button asChild>
          <Link href="/staff">
            <Plus />
            Buat Store Request
          </Link>
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card className="gap-0 py-4">
          <CardContent className="flex items-center gap-3 px-4">
            <div className="flex size-10 items-center justify-center rounded-xl bg-muted text-muted-foreground">
              <ClipboardList className="size-5" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Total pengajuan</p>
              <p className="text-xl font-semibold tabular-nums">
                {requests.length}
              </p>
            </div>
          </CardContent>
        </Card>
        <Card className="gap-0 py-4">
          <CardContent className="flex items-center gap-3 px-4">
            <div className="flex size-10 items-center justify-center rounded-xl bg-amber-100 text-amber-600 dark:bg-amber-950 dark:text-amber-400">
              <Clock className="size-5" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Menunggu approval</p>
              <p className="text-xl font-semibold tabular-nums">{waitingCount}</p>
            </div>
          </CardContent>
        </Card>
        <Card className="gap-0 py-4">
          <CardContent className="flex items-center gap-3 px-4">
            <div className="flex size-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400">
              <Package className="size-5" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Selesai</p>
              <p className="text-xl font-semibold tabular-nums">
                {completedCount}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        {FILTERS.map((item) => {
          const count = item.statuses
            ? requests.filter((request) =>
                item.statuses?.includes(request.status),
              ).length
            : requests.length;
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
        <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed px-6 py-14 text-center">
          <div className="flex size-14 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
            <ShoppingBag className="size-6" />
          </div>
          <div className="space-y-1">
            <p className="font-medium">Belum ada pengajuan di filter ini</p>
            <p className="text-sm text-muted-foreground">
              Buat Store Request baru dari katalog produk.
            </p>
          </div>
          <Button asChild variant="outline" size="sm">
            <Link href="/staff">Buka Katalog</Link>
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {filteredRequests.map((request) => {
            return (
              <Card key={request.id} className="gap-4">
                <CardHeader className="gap-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1">
                      <p className="font-mono text-xs font-medium">
                        {request.requestNumber}
                      </p>
                      <CardTitle className="text-base">
                        {request.department || "—"}
                        <span className="font-normal text-muted-foreground">
                          {" "}
                          · {request.requesterName}
                        </span>
                      </CardTitle>
                    </div>
                    <Badge
                      variant="outline"
                      className={SR_STATUS_CLASS[request.status]}
                    >
                      {request.status}
                    </Badge>
                  </div>
                  <CardDescription className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                    <span className="inline-flex items-center gap-1">
                      <CalendarDays className="size-3.5" />
                      {request.createdAt}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Package className="size-3.5" />
                      {request.items.length} produk · {request.unitCount} unit
                    </span>
                  </CardDescription>
                </CardHeader>

                <CardContent className="space-y-3">
                  <div className="space-y-2">
                    {request.items.slice(0, 2).map((item, index) => (
                      <div
                        key={item.productId || `${item.sku}-${index}`}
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
                    {request.items.length > 2 && (
                      <p className="pl-10.5 text-xs text-muted-foreground">
                        +{request.items.length - 2} produk lainnya
                      </p>
                    )}
                  </div>

                  {request.status === "Rejected" && request.rejectionReason && (
                    <div className="flex gap-2 rounded-lg border border-red-200 bg-red-50 p-2.5 text-xs leading-relaxed text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300">
                      <CircleAlert className="mt-0.5 size-3.5 shrink-0" />
                      <span>
                        <span className="font-medium">Alasan penolakan: </span>
                        {request.rejectionReason}
                      </span>
                    </div>
                  )}

                  {request.status === "Cancelled" &&
                    request.cancellationReason && (
                      <div className="flex gap-2 rounded-lg border border-orange-200 bg-orange-50 p-2.5 text-xs leading-relaxed text-orange-700 dark:border-orange-900 dark:bg-orange-950/50 dark:text-orange-300">
                        <CircleAlert className="mt-0.5 size-3.5 shrink-0" />
                        <span>
                          <span className="font-medium">
                            Alasan pembatalan:{" "}
                          </span>
                          {request.cancellationReason}
                        </span>
                      </div>
                    )}

                  <Separator />

                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-[11px] text-muted-foreground">
                        Total nilai
                      </p>
                      <p className="font-semibold tabular-nums">
                        {formatIDR(request.total)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        className="border-emerald-300 text-emerald-700 hover:bg-emerald-50 dark:border-emerald-800 dark:text-emerald-300 dark:hover:bg-emerald-950/50"
                        asChild
                      >
                        <a
                          href={buildSrWhatsAppUrl({
                            requestNumber: request.requestNumber,
                            propertyName: request.propertyName,
                            department: request.department,
                            requesterName: request.requesterName,
                            status: request.status,
                            note: request.note,
                            total: request.total,
                            items: request.items,
                          })}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          <MessageCircle />
                          Share WA
                        </a>
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setSelected(request)}
                      >
                        <Eye />
                        Lihat detail
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog
        open={Boolean(selected)}
        onOpenChange={(open) => {
          if (!open) setSelected(null);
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
                  {STATUS_DESCRIPTION[selected.status]}
                </DialogDescription>
              </DialogHeader>

              <div className="grid grid-cols-2 gap-3 rounded-xl border bg-muted/30 p-3 text-xs">
                <div>
                  <p className="text-muted-foreground">Property</p>
                  <p className="mt-0.5 font-medium">{selected.propertyName}</p>
                </div>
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
                  <p className="text-muted-foreground">Tanggal pengajuan</p>
                  <p className="mt-0.5 font-medium">{selected.createdAt}</p>
                </div>
              </div>

              <div className="space-y-2">
                <p className="font-medium">Daftar produk</p>
                <div className="divide-y rounded-xl border">
                  {selected.items.map((item, index) => (
                    <div
                      key={item.productId || `${item.sku}-${index}`}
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
                  ))}
                </div>
                <div className="flex items-center justify-between rounded-xl bg-muted/60 px-3 py-2.5 text-sm">
                  <span className="font-medium">Total nilai SR</span>
                  <span className="text-base font-semibold tabular-nums">
                    {formatIDR(selected.total)}
                  </span>
                </div>
              </div>

              <div className="space-y-1.5 text-sm">
                <p className="font-medium">Catatan / alasan permintaan</p>
                <p className="rounded-xl border bg-muted/30 p-3 text-xs leading-relaxed text-muted-foreground">
                  {selected.note || "—"}
                </p>
              </div>

              {selected.status === "Rejected" && selected.rejectionReason && (
                <div className="flex gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs leading-relaxed text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300">
                  <CircleAlert className="mt-0.5 size-4 shrink-0" />
                  <div>
                    <p className="font-medium">Alasan penolakan Finance</p>
                    <p className="mt-1">{selected.rejectionReason}</p>
                  </div>
                </div>
              )}

              {selected.status === "Cancelled" &&
                selected.cancellationReason && (
                  <div className="flex gap-2 rounded-lg border border-orange-200 bg-orange-50 p-3 text-xs leading-relaxed text-orange-700 dark:border-orange-900 dark:bg-orange-950/50 dark:text-orange-300">
                    <CircleAlert className="mt-0.5 size-4 shrink-0" />
                    <div>
                      <p className="font-medium">Alasan pembatalan</p>
                      <p className="mt-1">{selected.cancellationReason}</p>
                    </div>
                  </div>
                )}

              {selected.status !== "Completed" &&
                selected.status !== "Cancelled" &&
                role === "finance" && (
                  <div className="space-y-1.5 border-t border-muted/20 pt-3">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-sm text-muted-foreground">
                        Aksi Finance
                      </span>
                      <div className="flex gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            toast.info(
                              "Aksi persetujuan tersedia di halaman Finance",
                            );
                          }}
                        >
                          <Check />
                          Setujui
                        </Button>
                        <Button
                          variant="destructive"
                          size="sm"
                          onClick={() => {
                            toast.info(
                              "Aksi penolakan tersedia di halaman Finance",
                            );
                          }}
                        >
                          <X />
                          Tolak
                        </Button>
                      </div>
                    </div>
                  </div>
                )}

              {selected.status !== "Completed" &&
                selected.status !== "Cancelled" &&
                role === "admin" && (
                  <div className="space-y-1.5 border-t border-muted/20 pt-3">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-sm text-muted-foreground">
                        Aksi Admin
                      </span>
                      <div className="flex gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            toast.info(
                              "Aksi administrasi tersedia di halaman Admin",
                            );
                          }}
                        >
                          <Check />
                          Proses
                        </Button>
                        <Button
                          variant="destructive"
                          size="sm"
                          onClick={() => {
                            toast.info(
                              "Aksi cancel tersedia di halaman Admin",
                            );
                          }}
                        >
                          <X />
                          Batal
                        </Button>
                      </div>
                    </div>
                  </div>
                )}

              <DialogFooter className="flex-wrap gap-2">
                <Button
                  variant="outline"
                  className="border-emerald-300 text-emerald-700 hover:bg-emerald-50 dark:border-emerald-800 dark:text-emerald-300 dark:hover:bg-emerald-950/50"
                  asChild
                >
                  <a
                    href={buildSrWhatsAppUrl({
                      requestNumber: selected.requestNumber,
                      propertyName: selected.propertyName,
                      department: selected.department,
                      requesterName: selected.requesterName,
                      status: selected.status,
                      note: selected.note,
                      total: selected.total,
                      items: selected.items,
                    })}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <MessageCircle />
                    Share WA
                  </a>
                </Button>
                <Button variant="outline" onClick={() => setSelected(null)}>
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

export function mapStoreRequestViewToItem(view: StoreRequestView): RequestItem {
  return {
    id: view.id,
    requestNumber: view.requestNumber,
    propertyName: view.propertyName,
    requesterName: view.requesterName,
    department: view.department,
    status: view.status,
    note: view.note,
    createdAt: view.createdAt,
    items: view.items.map((item) => ({
      productId: item.productId ?? "",
      name: item.name,
      sku: item.sku,
      unit: item.unit,
      categoryName: item.categoryName,
      emoji: item.emoji,
      qty: item.qty,
      price: item.price,
      lineTotal: item.lineTotal,
    })),
    itemCount: view.itemCount,
    unitCount: view.unitCount,
    total: view.total,
    ...(view.rejectionReason && { rejectionReason: view.rejectionReason }),
    ...(view.cancellationReason && {
      cancellationReason: view.cancellationReason,
    }),
  };
}

export type { RequestItem };
