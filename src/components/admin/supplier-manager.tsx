"use client";

import { useMemo, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Loader2,
  Pencil,
  Phone,
  Plus,
  Search,
  Trash2,
  Truck,
  XCircle,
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
import { formatNumber } from "@/lib/format";
import {
  createSupplierAction,
  deleteSupplierAction,
  updateSupplierAction,
} from "@/lib/suppliers/actions";
import type { ManagedSupplier } from "@/lib/suppliers/types";

export function SupplierManager({
  suppliers,
}: {
  suppliers: ManagedSupplier[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ManagedSupplier | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ManagedSupplier | null>(
    null,
  );

  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [contactPerson, setContactPerson] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");
  const [note, setNote] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const activeCount = suppliers.filter((s) => s.isActive).length;

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return suppliers.filter((s) => {
      if (statusFilter === "active" && !s.isActive) return false;
      if (statusFilter === "inactive" && s.isActive) return false;
      if (!query) return true;
      return (
        s.name.toLowerCase().includes(query) ||
        s.code.toLowerCase().includes(query) ||
        s.contactPerson.toLowerCase().includes(query) ||
        s.phone.toLowerCase().includes(query)
      );
    });
  }, [suppliers, search, statusFilter]);

  function openCreate() {
    setEditing(null);
    setName("");
    setCode("");
    setContactPerson("");
    setPhone("");
    setEmail("");
    setAddress("");
    setNote("");
    setIsActive(true);
    setError(null);
    setFormOpen(true);
  }

  function openEdit(supplier: ManagedSupplier) {
    setEditing(supplier);
    setName(supplier.name);
    setCode(supplier.code);
    setContactPerson(supplier.contactPerson);
    setPhone(supplier.phone);
    setEmail(supplier.email);
    setAddress(supplier.address);
    setNote(supplier.note);
    setIsActive(supplier.isActive);
    setError(null);
    setFormOpen(true);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    startTransition(async () => {
      const result = editing
        ? await updateSupplierAction({
            supplierId: editing.id,
            name,
            code,
            contactPerson,
            phone,
            email,
            address,
            note,
            isActive,
          })
        : await createSupplierAction({
            name,
            code,
            contactPerson,
            phone,
            email,
            address,
            note,
          });

      if (!result.ok) {
        setError(result.error);
        toast.error("Gagal menyimpan supplier", { description: result.error });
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
      const result = await deleteSupplierAction({
        supplierId: deleteTarget.id,
      });
      if (!result.ok) {
        toast.error("Gagal menghapus supplier", { description: result.error });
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
            Master Data · Pemasok
          </p>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            Daftar Supplier
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
            Kelola data supplier dan kontak PIC untuk pencatatan transaksi
            Pembelian (Stock In).
          </p>
        </div>

        <Button type="button" onClick={openCreate}>
          <Plus />
          Tambah Supplier
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Card className="gap-0 py-4">
          <CardContent className="flex items-start justify-between gap-2 px-4">
            <div>
              <p className="text-xs text-muted-foreground">Total supplier</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">
                {formatNumber(suppliers.length)}
              </p>
            </div>
            <span className="flex size-9 items-center justify-center rounded-xl bg-sky-100 text-sky-600 dark:bg-sky-950 dark:text-sky-400">
              <Truck className="size-4" />
            </span>
          </CardContent>
        </Card>
        <Card className="gap-0 py-4">
          <CardContent className="flex items-start justify-between gap-2 px-4">
            <div>
              <p className="text-xs text-muted-foreground">Supplier aktif</p>
              <p className="mt-1 text-2xl font-semibold text-emerald-600 tabular-nums dark:text-emerald-400">
                {formatNumber(activeCount)}
              </p>
            </div>
            <span className="flex size-9 items-center justify-center rounded-xl bg-emerald-100 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400">
              <CheckCircle2 className="size-4" />
            </span>
          </CardContent>
        </Card>
        <Card className="gap-0 py-4">
          <CardContent className="flex items-start justify-between gap-2 px-4">
            <div>
              <p className="text-xs text-muted-foreground">Nonaktif</p>
              <p className="mt-1 text-2xl font-semibold text-muted-foreground tabular-nums">
                {formatNumber(suppliers.length - activeCount)}
              </p>
            </div>
            <span className="flex size-9 items-center justify-center rounded-xl bg-muted text-muted-foreground">
              <XCircle className="size-4" />
            </span>
          </CardContent>
        </Card>
      </div>

      <Card className="gap-0 overflow-hidden py-0">
        <CardHeader className="gap-4 border-b px-4 py-5 sm:px-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <CardTitle className="flex items-center gap-2 text-base">
                <Truck className="size-4" />
                Supplier Terdaftar
              </CardTitle>
              <CardDescription>
                Supplier aktif muncul sebagai pilihan cepat di halaman Pembelian.
              </CardDescription>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Cari nama, kode, PIC, telp…"
                  className="h-9 pl-9"
                />
              </div>
              <Select
                value={statusFilter}
                onValueChange={(value) =>
                  setStatusFilter(value as "all" | "active" | "inactive")
                }
              >
                <SelectTrigger className="h-9 w-full sm:w-36">
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Semua status</SelectItem>
                  <SelectItem value="active">Aktif</SelectItem>
                  <SelectItem value="inactive">Nonaktif</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {filtered.length === 0 ? (
            <div className="px-6 py-12 text-center text-sm text-muted-foreground">
              Belum ada data supplier pada filter ini.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table className="min-w-[760px]">
                <TableHeader>
                  <TableRow>
                    <TableHead>Nama Supplier</TableHead>
                    <TableHead>Kode</TableHead>
                    <TableHead>Kontak / PIC</TableHead>
                    <TableHead>Alamat</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Aksi</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((supplier) => (
                    <TableRow key={supplier.id}>
                      <TableCell className="font-medium">
                        {supplier.name}
                      </TableCell>
                      <TableCell>
                        <Badge variant="secondary" className="font-mono text-xs">
                          {supplier.code}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs">
                        <p className="font-medium">
                          {supplier.contactPerson || "—"}
                        </p>
                        {supplier.phone && (
                          <p className="inline-flex items-center gap-1 text-muted-foreground">
                            <Phone className="size-3" />
                            {supplier.phone}
                          </p>
                        )}
                      </TableCell>
                      <TableCell className="max-w-xs truncate text-xs text-muted-foreground">
                        {supplier.address || "—"}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={
                            supplier.isActive
                              ? "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                              : "text-muted-foreground"
                          }
                        >
                          {supplier.isActive ? "Aktif" : "Nonaktif"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="inline-flex items-center justify-end gap-1">
                          <Button
                            type="button"
                            variant="outline"
                            size="xs"
                            onClick={() => openEdit(supplier)}
                          >
                            <Pencil />
                            Edit
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            className="text-muted-foreground hover:text-destructive"
                            onClick={() => setDeleteTarget(supplier)}
                            aria-label={`Hapus ${supplier.name}`}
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
        <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editing ? "Edit Supplier" : "Tambah Supplier Baru"}
            </DialogTitle>
            <DialogDescription>
              Lengkapi identitas supplier agar mudah dipilih saat mencatat
              pembelian barang.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="sup-name">
                  Nama supplier <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="sup-name"
                  value={name}
                  onChange={(event) => {
                    setName(event.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="Contoh: PT Bali Bersih"
                  disabled={isPending}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="sup-code">
                  Kode supplier <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="sup-code"
                  value={code}
                  onChange={(event) => {
                    setCode(event.target.value.toUpperCase());
                    if (error) setError(null);
                  }}
                  placeholder="Contoh: SUP-BB"
                  className="font-mono uppercase"
                  disabled={isPending}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="sup-pic">Kontak PIC</Label>
                <Input
                  id="sup-pic"
                  value={contactPerson}
                  onChange={(event) => setContactPerson(event.target.value)}
                  placeholder="Nama sales / kontak"
                  disabled={isPending}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="sup-phone">No. Telepon / WA</Label>
                <Input
                  id="sup-phone"
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                  placeholder="0812..."
                  disabled={isPending}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="sup-email">Email</Label>
              <Input
                id="sup-email"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="sales@supplier.co.id"
                disabled={isPending}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="sup-address">Alamat</Label>
              <Textarea
                id="sup-address"
                rows={2}
                value={address}
                onChange={(event) => setAddress(event.target.value)}
                placeholder="Alamat gudang / kantor supplier"
                disabled={isPending}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="sup-note">Catatan</Label>
              <Textarea
                id="sup-note"
                rows={2}
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder="Termin pembayaran, jadwal kirim, dll."
                disabled={isPending}
              />
            </div>

            {editing && (
              <div className="flex items-center justify-between rounded-xl border px-3 py-2.5">
                <div>
                  <p className="text-sm font-medium">Status Supplier Aktif</p>
                  <p className="text-xs text-muted-foreground">
                    Supplier nonaktif tidak muncul di pilihan Pembelian.
                  </p>
                </div>
                <Switch checked={isActive} onCheckedChange={setIsActive} />
              </div>
            )}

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
                {editing ? "Simpan Perubahan" : "Tambah Supplier"}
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
                <DialogTitle>Hapus Supplier {deleteTarget.name}?</DialogTitle>
                <DialogDescription>
                  Data supplier ini akan dihapus permanen dari Daftar Supplier.
                  Histori pembelian lama yang sudah tercatat tetap aman.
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
                  Ya, Hapus Supplier
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
