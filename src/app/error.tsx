"use client";

import Link from "next/link";
import { useEffect } from "react";
import { AlertTriangle, Home, RefreshCw } from "lucide-react";

import { Button } from "@/components/ui/button";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[app] Terjadi kesalahan halaman:", error);
  }, [error]);

  return (
    <main className="flex min-h-dvh flex-1 items-center justify-center bg-muted/30 px-4 py-12">
      <div className="flex w-full max-w-lg flex-col items-center gap-5 rounded-2xl border bg-background p-8 text-center shadow-sm">
        <div className="flex size-14 items-center justify-center rounded-full bg-red-100 text-red-600 dark:bg-red-950 dark:text-red-400">
          <AlertTriangle className="size-6" aria-hidden />
        </div>
        <div className="space-y-2">
          <h1 className="text-2xl font-semibold tracking-tight">
            Terjadi kesalahan
          </h1>
          <p className="mx-auto max-w-sm text-sm leading-relaxed text-muted-foreground">
            Kami tidak dapat menampilkan halaman ini. Data Anda tetap aman —
            coba muat ulang halaman atau kembali ke dashboard.
          </p>
          {error.digest && (
            <p className="font-mono text-[11px] text-muted-foreground">
              Kode referensi: {error.digest}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <Button type="button" onClick={reset}>
            <RefreshCw />
            Coba Lagi
          </Button>
          <Button variant="outline" asChild>
            <Link href="/">
              <Home />
              Kembali ke Beranda
            </Link>
          </Button>
        </div>
      </div>
    </main>
  );
}
