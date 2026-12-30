import Link from "next/link";
import { Compass, Home, SearchX } from "lucide-react";

import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-1 items-center justify-center bg-muted/30 px-4 py-12">
      <div className="flex w-full max-w-lg flex-col items-center gap-5 rounded-2xl border bg-background p-8 text-center shadow-sm">
        <div className="flex size-14 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <SearchX className="size-6" aria-hidden />
        </div>
        <div className="space-y-2">
          <p className="text-xs font-semibold tracking-widest text-emerald-700 uppercase dark:text-emerald-400">
            Error 404
          </p>
          <h1 className="text-2xl font-semibold tracking-tight">
            Halaman tidak ditemukan
          </h1>
          <p className="mx-auto max-w-sm text-sm leading-relaxed text-muted-foreground">
            Halaman yang Anda cari tidak tersedia, sudah dipindahkan, atau Anda
            tidak memiliki akses ke alamat tersebut.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <Button asChild>
            <Link href="/login">
              <Home />
              Ke Beranda
            </Link>
          </Button>
          <Button variant="outline" asChild>
            <Link href="/admin">
              <Compass />
              Dashboard Admin
            </Link>
          </Button>
          <Button variant="outline" asChild>
            <Link href="/finance">
              Dashboard Finance
            </Link>
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
          Jika Anda sudah login, tombol dashboard akan mengarahkan ke halaman
          sesuai peran Anda.
        </p>
      </div>
    </main>
  );
}
