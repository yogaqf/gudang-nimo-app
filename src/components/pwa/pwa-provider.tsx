"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { WifiOff } from "lucide-react";
import { toast } from "sonner";

import {
  getOnlineSnapshot,
  getServerOnlineSnapshot,
  subscribeToConnectivity,
} from "@/lib/pwa/connectivity";

/**
 * Mendaftarkan service worker (hanya production) dan menampilkan indikator
 * offline global ketika koneksi internet terputus.
 */
export function PwaProvider() {
  const isOnline = useSyncExternalStore(
    subscribeToConnectivity,
    getOnlineSnapshot,
    getServerOnlineSnapshot,
  );
  const wasOfflineRef = useRef(false);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;

    let cancelled = false;

    async function register() {
      try {
        const registration = await navigator.serviceWorker.register("/sw.js", {
          scope: "/",
          updateViaCache: "none",
        });
        if (cancelled) return;
        // Periksa pembaruan SW secara berkala tanpa reload paksa.
        window.setTimeout(() => {
          registration.update().catch(() => {});
        }, 30_000);
      } catch (error) {
        console.warn("[pwa] Registrasi service worker gagal:", error);
      }
    }

    void register();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!isOnline) {
      wasOfflineRef.current = true;
      return;
    }
    if (wasOfflineRef.current) {
      wasOfflineRef.current = false;
      toast.success("Koneksi internet kembali tersedia.");
    }
  }, [isOnline]);

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="sticky top-0 z-[100] flex items-center justify-center gap-2 border-b border-amber-300 bg-amber-50 px-4 py-2 text-center text-xs font-medium text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200"
    >
      <WifiOff className="size-3.5 shrink-0" aria-hidden />
      <span>
        Anda sedang offline. Data terbaru tidak dapat dimuat atau disimpan
        sampai koneksi internet kembali.
      </span>
    </div>
  );
}
