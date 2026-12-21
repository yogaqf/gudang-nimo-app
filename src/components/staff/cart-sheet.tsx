"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import {
  ArrowRight,
  ClipboardCheck,
  MessageCircle,
  Minus,
  Plus,
  Send,
  ShoppingBag,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";

import { ProductThumb } from "@/components/product-thumb";
import { useCart } from "@/components/staff/cart-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { buildSrWhatsAppUrl, formatIDR } from "@/lib/format";
import type { DemoRequest } from "@/lib/types";

export function CartSheet() {
  const {
    staff,
    lines,
    totalItems,
    subtotal,
    isOpen,
    setOpen,
    closeCart,
    setQty,
    removeItem,
    submitRequest,
  } = useCart();
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [successRequest, setSuccessRequest] = useState<DemoRequest | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!note.trim()) {
      setError("Catatan atau alasan permintaan wajib diisi.");
      toast.error("Catatan wajib diisi", {
        description: "Jelaskan kebutuhan barang untuk departemenmu.",
      });
      return;
    }
    const request = await submitRequest(note);
    if (!request) {
      return;
    }
    setNote("");
    setError(null);
    setSuccessRequest(request);
    closeCart();
    toast.success("Store Request berhasil diajukan", {
      description: `${request.number} menunggu persetujuan Finance.`,
    });
  }

  return (
    <>
      <Sheet open={isOpen} onOpenChange={setOpen}>
        <SheetContent
          side="right"
          className="flex w-full flex-col gap-0 p-0 sm:max-w-md"
        >
          <SheetHeader className="border-b p-4 pr-12">
            <SheetTitle className="flex items-center gap-2">
              <ShoppingBag className="size-4" />
              Keranjang Store Request
            </SheetTitle>
            <SheetDescription>
              {staff.department} · {staff.propertyName}
            </SheetDescription>
          </SheetHeader>

          {lines.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 py-12 text-center">
              <div className="flex size-14 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
                <ShoppingBag className="size-6" />
              </div>
              <div className="space-y-1">
                <p className="font-medium">Keranjang masih kosong</p>
                <p className="text-sm text-muted-foreground">
                  Klik produk di katalog untuk menambahkannya ke keranjang.
                </p>
              </div>
              <Button variant="outline" size="sm" onClick={closeCart}>
                Kembali ke Katalog
              </Button>
            </div>
          ) : (
            <>
              <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
                {lines.map(({ product, qty }) => {
                  const lineTotal = product.price * qty;
                  return (
                    <div
                      key={product.id}
                      className="flex gap-3 rounded-xl border p-3"
                    >
                      <ProductThumb
                        imageUrl={product.imageUrl}
                        emoji={product.emoji}
                        gradient={product.categoryGradient}
                        alt={product.name}
                        className="size-16 rounded-lg"
                        emojiClassName="text-3xl"
                      />
                      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-sm leading-tight font-medium">
                              {product.name}
                            </p>
                            <p className="mt-0.5 text-xs text-muted-foreground">
                              {product.sku} · {formatIDR(product.price)} / {product.unit}
                            </p>
                          </div>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            className="text-muted-foreground hover:text-destructive"
                            onClick={() => removeItem(product.id)}
                            aria-label={`Hapus ${product.name}`}
                          >
                            <Trash2 />
                          </Button>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1">
                            <Button
                              type="button"
                              variant="outline"
                              size="icon-xs"
                              onClick={() => setQty(product.id, qty - 1)}
                              disabled={qty <= 1}
                              aria-label={`Kurangi ${product.name}`}
                            >
                              <Minus />
                            </Button>
                            <span className="w-8 text-center text-sm tabular-nums">
                              {qty}
                            </span>
                            <Button
                              type="button"
                              variant="outline"
                              size="icon-xs"
                              onClick={() => setQty(product.id, qty + 1)}
                              disabled={qty >= product.stock}
                              aria-label={`Tambah ${product.name}`}
                            >
                              <Plus />
                            </Button>
                          </div>
                          <span className="text-sm font-semibold tabular-nums">
                            {formatIDR(lineTotal)}
                          </span>
                        </div>
                        {qty >= product.stock && (
                          <p className="text-[11px] text-amber-600 dark:text-amber-400">
                            Mencapai batas stok tersedia ({product.stock} {product.unit})
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <form
                onSubmit={handleSubmit}
                className="space-y-4 border-t p-4"
              >
                <div className="space-y-2">
                  <Label htmlFor="sr-note">
                    Catatan / alasan permintaan{" "}
                    <span className="text-destructive">*</span>
                  </Label>
                  <Textarea
                    id="sr-note"
                    value={note}
                    onChange={(event) => {
                      setNote(event.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="Contoh: Kebutuhan operasional housekeeping minggu ini."
                    rows={3}
                    aria-invalid={Boolean(error)}
                  />
                  {error && (
                    <p className="text-xs text-destructive">{error}</p>
                  )}
                </div>

                <div className="space-y-1.5 text-sm">
                  <div className="flex items-center justify-between text-muted-foreground">
                    <span>Jumlah item</span>
                    <span className="tabular-nums">{totalItems} unit</span>
                  </div>
                  <div className="flex items-center justify-between font-semibold">
                    <span>Subtotal</span>
                    <span className="text-base tabular-nums">
                      {formatIDR(subtotal)}
                    </span>
                  </div>
                </div>

                <Button type="submit" className="w-full" size="lg">
                  <Send />
                  Ajukan Store Request
                </Button>
                <p className="text-center text-[11px] text-muted-foreground">
                  SR akan masuk ke antrean persetujuan Finance.
                </p>
              </form>
            </>
          )}
        </SheetContent>
      </Sheet>

      <Dialog
        open={Boolean(successRequest)}
        onOpenChange={(open) => {
          if (!open) setSuccessRequest(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <div className="mb-1 flex size-11 items-center justify-center rounded-full bg-emerald-100 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400">
              <ClipboardCheck className="size-5" />
            </div>
            <DialogTitle>Store Request terkirim</DialogTitle>
            <DialogDescription>
              Pengajuanmu sudah masuk ke antrean persetujuan Finance.
            </DialogDescription>
          </DialogHeader>

          {successRequest && (
            <div className="space-y-3 rounded-xl border bg-muted/40 p-4 text-sm">
              <div className="flex items-center justify-between gap-3">
                <span className="text-muted-foreground">Nomor SR</span>
                <span className="font-mono text-xs font-medium">
                  {successRequest.number}
                </span>
              </div>
              <Separator />
              <div className="flex items-center justify-between gap-3">
                <span className="text-muted-foreground">Jumlah item</span>
                <span>
                  {successRequest.items.reduce((sum, item) => sum + item.qty, 0)}{" "}
                  unit
                </span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-muted-foreground">Total nilai</span>
                <span className="font-semibold">
                  {formatIDR(successRequest.total)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-muted-foreground">Status</span>
                <Badge variant="outline">Waiting Approval</Badge>
              </div>
            </div>
          )}

          <DialogFooter className="flex-wrap gap-2">
            {successRequest && (
              <Button
                variant="outline"
                className="border-emerald-300 text-emerald-700 hover:bg-emerald-50 dark:border-emerald-800 dark:text-emerald-300 dark:hover:bg-emerald-950/50"
                asChild
              >
                <a
                  href={buildSrWhatsAppUrl({
                    requestNumber: successRequest.number,
                    propertyName: successRequest.property,
                    department: successRequest.department,
                    requesterName: successRequest.requester,
                    status: successRequest.status,
                    note: successRequest.note,
                    total: successRequest.total,
                    items: successRequest.items,
                  })}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <MessageCircle />
                  Share WA
                </a>
              </Button>
            )}
            <Button
              variant="outline"
              onClick={() => setSuccessRequest(null)}
            >
              Tutup
            </Button>
            <Button asChild>
              <Link
                href="/staff/requests"
                onClick={() => setSuccessRequest(null)}
              >
                Lihat Riwayat SR
                <ArrowRight />
              </Link>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
