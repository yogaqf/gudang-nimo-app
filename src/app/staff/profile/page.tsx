import type { Metadata } from "next";
import {
  BadgeCheck,
  Building2,
  CircleCheck,
  CircleX,
  LogOut,
  Mail,
  MapPin,
  ShieldCheck,
  UserRound,
} from "lucide-react";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { logoutAction } from "@/lib/auth/actions";
import { requireRole } from "@/lib/auth/dal";
import { getInitials, ROLE_LABEL } from "@/lib/auth/roles";

export const instant = false;

export const metadata: Metadata = {
  title: "Profil Saya — Gudang Nimo",
};

const permissions = [
  "Melihat katalog produk property sendiri",
  "Mencari produk berdasarkan nama dan SKU",
  "Menambahkan produk ke keranjang",
  "Membuat dan mengirim Store Request",
  "Melihat riwayat SR miliknya dan status pengajuan",
  "Melihat alasan penolakan dari Finance",
  "Menerima notifikasi dalam aplikasi",
  "Mengonfirmasi penerimaan barang",
];

const restrictions = [
  "Tidak dapat mengubah stok",
  "Tidak dapat menyetujui SR",
  "Tidak dapat membatalkan SR",
  "Tidak dapat mengelola produk",
];

export default async function StaffProfilePage() {
  const user = await requireRole("staff");
  const propertyName = user.propertyName ?? "Property belum diatur";
  const department = user.department ?? "Departemen belum diatur";
  const departmentLabel = user.departmentCode
    ? `${department} (${user.departmentCode})`
    : department;

  return (
    <div className="flex flex-col gap-4 sm:gap-6">
      <div className="space-y-1 sm:space-y-1.5">
        <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
          Akun Staff Departemen
        </p>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
          Profil Saya
        </h1>
        <p className="text-sm text-muted-foreground">
          Informasi akun, property, dan hak aksesmu di Gudang Nimo.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-3">
        <Card className="gap-0 overflow-hidden py-0 lg:col-span-1">
          <div className="h-16 bg-linear-to-r from-primary/80 via-primary/60 to-emerald-500/60 sm:h-24" />
          <CardHeader className="-mt-8 gap-0 px-5 sm:-mt-10 sm:px-6">
            <Avatar className="size-16 border-4 border-background shadow-sm sm:size-20">
              <AvatarFallback className="text-lg font-semibold sm:text-xl">
                {getInitials(user.name)}
              </AvatarFallback>
            </Avatar>
            <div className="mt-3 space-y-1">
              <CardTitle className="text-lg sm:text-xl">
                {user.name}
              </CardTitle>
              <CardDescription>
                {department} · {propertyName}
              </CardDescription>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <Badge>
                <UserRound className="size-3" />
                {ROLE_LABEL[user.role]}
              </Badge>
              <Badge variant="outline" className="gap-1">
                <span className="size-1.5 rounded-full bg-emerald-500" />
                Akun aktif
              </Badge>
            </div>
          </CardHeader>

          <CardContent className="mt-5 space-y-4 px-6">
            <Separator />
            <dl className="space-y-3 text-sm">
              <div className="flex items-start gap-3">
                <Mail className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                <div className="min-w-0">
                  <dt className="text-xs text-muted-foreground">Email</dt>
                  <dd className="truncate">{user.email}</dd>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Building2 className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                <div>
                  <dt className="text-xs text-muted-foreground">Departemen</dt>
                  <dd>{departmentLabel}</dd>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <MapPin className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                <div>
                  <dt className="text-xs text-muted-foreground">
                    Property (akses tunggal)
                  </dt>
                  <dd>
                    {propertyName}
                    {user.propertyCode ? ` (${user.propertyCode})` : ""}
                  </dd>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <BadgeCheck className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                <div>
                  <dt className="text-xs text-muted-foreground">Username</dt>
                  <dd className="font-mono text-xs">@{user.username}</dd>
                </div>
              </div>
            </dl>
            <Separator />
            <form action={logoutAction}>
              <Button type="submit" variant="outline" className="w-full">
                <LogOut />
                Keluar dari akun
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="gap-5 lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck className="size-4 text-emerald-600 dark:text-emerald-400" />
              Hak Akses Saya
            </CardTitle>
            <CardDescription>
              Yang dapat kamu lakukan sebagai Staff Departemen.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <ul className="grid gap-x-6 gap-y-2.5 sm:grid-cols-2">
              {permissions.map((permission) => (
                <li
                  key={permission}
                  className="flex items-start gap-2.5 text-sm"
                >
                  <CircleCheck className="mt-0.5 size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <span>{permission}</span>
                </li>
              ))}
            </ul>

            <Separator />

            <div className="space-y-3">
              <div className="space-y-1">
                <p className="text-sm font-semibold">Batasan</p>
                <p className="text-xs text-muted-foreground">
                  Tindakan berikut hanya dapat dilakukan Finance atau
                  Admin/Storekeeper.
                </p>
              </div>
              <ul className="grid gap-x-6 gap-y-2.5 sm:grid-cols-2">
                {restrictions.map((restriction) => (
                  <li
                    key={restriction}
                    className="flex items-start gap-2.5 text-sm text-muted-foreground"
                  >
                    <CircleX className="mt-0.5 size-4 shrink-0" />
                    <span>{restriction}</span>
                  </li>
                ))}
              </ul>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
