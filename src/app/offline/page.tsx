import type { Metadata } from "next";
import { WifiOff } from "lucide-react";

import { OfflineRetry } from "@/components/pwa/offline-retry";

export const metadata: Metadata = {
  title: "Offline — Gudang Nimo",
  description: "Halaman cadangan saat perangkat tidak terhubung ke internet.",
};

export default function OfflinePage() {
  return (
    <main className="flex min-h-dvh flex-1 items-center justify-center bg-muted/30 px-4 py-12">
      <div className="flex w-full max-w-md flex-col items-center gap-5 rounded-2xl border bg-background p-8 text-center shadow-sm">
        <div className="flex size-14 items-center justify-center rounded-full bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300">
          <WifiOff className="size-6" aria-hidden />
        </div>
        <div className="space-y-2">
          <h1 className="text-xl font-semibold tracking-tight">
            Tidak ada koneksi internet
          </h1>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Gudang Nimo membutuhkan koneksi untuk memuat data terbaru dan
            menyimpan perubahan. Periksa Wi-Fi atau data seluler Anda, lalu coba
            lagi.
          </p>
        </div>
        <OfflineRetry />
        <p className="text-xs leading-relaxed text-muted-foreground">
          Halaman yang sedang Anda buka tidak disimpan di perangkat, sehingga
          Anda perlu terhubung kembali untuk melanjutkan.
        </p>
      </div>
    </main>
  );
}
