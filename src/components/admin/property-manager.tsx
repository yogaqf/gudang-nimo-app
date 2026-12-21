"use client";

import { useMemo, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  Building2,
  Loader2,
  MapPin,
  Package,
  Pencil,
  Plus,
  Search,
  Trash2,
  Users,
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDateShort, formatNumber } from "@/lib/format";
import {
  createPropertyAction,
  deletePropertyAction,
  updatePropertyAction,
} from "@/lib/properties/actions";
import type { ManagedProperty } from "@/lib/properties/types";

export function PropertyManager({
  properties,
}: {
  properties: ManagedProperty[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [search, setSearch] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ManagedProperty | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ManagedProperty | null>(
    null,
  );
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [city, setCity] = useState("");
  const [error, setError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return properties;
    return properties.filter(
      (item) =>
        item.name.toLowerCase().includes(query) ||
        item.code.toLowerCase().includes(query) ||
        item.city.toLowerCase().includes(query),
    );
  }, [properties, search]);

  const totalProducts = properties.reduce((sum, p) => sum + p.productCount, 0);
  const totalUsers = properties.reduce((sum, p) => sum + p.userCount, 0);

  function openCreate() {
    setEditing(null);
    setName("");
    setCode("");
    setCity("");
    setError(null);
    setFormOpen(true);
  }

  function openEdit(property: ManagedProperty) {
    setEditing(property);
    setName(property.name);
    setCode(property.code);
    setCity(property.city);
    setError(null);
    setFormOpen(true);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    startTransition(async () => {
      const result = editing
        ? await updatePropertyAction({
            propertyId: editing.id,
            name,
            code,
            city,
          })
        : await createPropertyAction({ name, code, city });

      if (!result.ok) {
        setError(result.error);
        toast.error("Gagal menyimpan property", { description: result.error });
        return;
      }

      toast.success(result.message);
      setFormOpen(false);
      router.refresh();
    });
  }

  function handleDelete() {
    if (!deleteTarget) return;
    startTransition(async () => {
      const result = await deletePropertyAction({
        propertyId: deleteTarget.id,
      });
      if (!result.ok) {
        toast.error("Gagal menghapus property", { description: result.error });
        return;
      }
      toast.success(result.message);
      setDeleteTarget(null);
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1.5">
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            Master Data · Multi-Property
          </p>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            Daftar Property
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
            Kelola cabang atau unit property yang terhubung dengan gudang,
            katalog produk, dan akun staff.
          </p>
        </div>

        <Button type="button" onClick={openCreate}>
          <Plus />
          Tambah Property
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Card className="gap-0 py-4">
          <CardContent className="flex items-start justify-between gap-2 px-4">
            <div>
              <p className="text-xs text-muted-foreground">Total property</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">
                {formatNumber(properties.length)}
              </p>
            </div>
            <span className="flex size-9 items-center justify-center rounded-xl bg-sky-100 text-sky-600 dark:bg-sky-950 dark:text-sky-400">
              <Building2 className="size-4" />
            </span>
          </CardContent>
        </Card>
        <Card className="gap-0 py-4">
          <CardContent className="flex items-start justify-between gap-2 px-4">
            <div>
              <p className="text-xs text-muted-foreground">Total produk</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">
                {formatNumber(totalProducts)}
              </p>
            </div>
            <span className="flex size-9 items-center justify-center rounded-xl bg-emerald-100 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400">
              <Package className="size-4" />
            </span>
          </CardContent>
        </Card>
        <Card className="gap-0 py-4">
          <CardContent className="flex items-start justify-between gap-2 px-4">
            <div>
              <p className="text-xs text-muted-foreground">Pengguna terikat</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">
                {formatNumber(totalUsers)}
              </p>
            </div>
            <span className="flex size-9 items-center justify-center rounded-xl bg-violet-100 text-violet-600 dark:bg-violet-950 dark:text-violet-400">
              <Users className="size-4" />
            </span>
          </CardContent>
        </Card>
      </div>

      <Card className="gap-0 overflow-hidden py-0">
        <CardHeader className="gap-4 border-b px-4 py-5 sm:px-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <CardTitle className="flex items-center gap-2 text-base">
                <Building2 className="size-4" />
                Property Terdaftar
              </CardTitle>
              <CardDescription>
                Setiap property memiliki katalog produk dan stok gudang sendiri.
              </CardDescription>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Cari nama, kode, kota…"
                className="h-9 pl-9"
              />
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {filtered.length === 0 ? (
            <div className="px-6 py-12 text-center text-sm text-muted-foreground">
              Tidak ada property yang cocok dengan pencarian.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table className="min-w-[680px]">
                <TableHeader>
                  <TableRow>
                    <TableHead>Nama Property</TableHead>
                    <TableHead>Kode</TableHead>
                    <TableHead>Kota</TableHead>
                    <TableHead className="text-right">Produk</TableHead>
                    <TableHead className="text-right">Staff</TableHead>
                    <TableHead className="text-right">Dibuat</TableHead>
                    <TableHead className="text-right">Aksi</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((property) => (
                    <TableRow key={property.id}>
                      <TableCell className="font-medium">
                        {property.name}
                      </TableCell>
                      <TableCell>
                        <Badge variant="secondary" className="font-mono text-xs">
                          {property.code}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        <span className="inline-flex items-center gap-1 text-xs">
                          <MapPin className="size-3.5" />
                          {property.city || "—"}
                        </span>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatNumber(property.productCount)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatNumber(property.userCount)}
                      </TableCell>
                      <TableCell className="text-right text-xs text-muted-foreground whitespace-nowrap">
                        {formatDateShort(new Date(property.createdAt))}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="inline-flex items-center justify-end gap-1">
                          <Button
                            type="button"
                            variant="outline"
                            size="xs"
                            onClick={() => openEdit(property)}
                          >
                            <Pencil />
                            Edit
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            className="text-muted-foreground hover:text-destructive"
                            onClick={() => setDeleteTarget(property)}
                            aria-label={`Hapus ${property.name}`}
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

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {editing ? "Edit Property" : "Tambah Property Baru"}
            </DialogTitle>
            <DialogDescription>
              {editing
                ? "Perbarui nama, kode unik, atau kota property."
                : "Property baru akan langsung tersedia di pilihan Katalog Produk, Pembelian, dan Pengguna."}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="prop-name">
                Nama property <span className="text-destructive">*</span>
              </Label>
              <Input
                id="prop-name"
                value={name}
                onChange={(event) => {
                  setName(event.target.value);
                  if (error) setError(null);
                }}
                placeholder="Contoh: Nimo Villa Canggu"
                disabled={isPending}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="prop-code">
                Kode property <span className="text-destructive">*</span>
              </Label>
              <Input
                id="prop-code"
                value={code}
                onChange={(event) => {
                  setCode(event.target.value.toUpperCase());
                  if (error) setError(null);
                }}
                placeholder="Contoh: NVC"
                className="font-mono uppercase"
                disabled={isPending}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="prop-city">Kota / Lokasi</Label>
              <Input
                id="prop-city"
                value={city}
                onChange={(event) => setCity(event.target.value)}
                placeholder="Contoh: Badung, Bali"
                disabled={isPending}
              />
            </div>

            {error && (
              <p className="text-xs font-medium text-destructive">{error}</p>
            )}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={isPending}
                onClick={() => setFormOpen(false)}
              >
                Batal
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending && <Loader2 className="animate-spin" />}
                {editing ? "Simpan Perubahan" : "Tambah Property"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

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
                <DialogTitle>Hapus Property {deleteTarget.name}?</DialogTitle>
                <DialogDescription>
                  Property hanya dapat dihapus jika tidak memiliki produk,
                  pengguna, atau riwayat transaksi terkait.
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
                  onClick={handleDelete}
                >
                  {isPending && <Loader2 className="animate-spin" />}
                  Ya, Hapus Property
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
