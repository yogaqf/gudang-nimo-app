"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { RefreshCw } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  getOnlineSnapshot,
  getServerOnlineSnapshot,
  subscribeToConnectivity,
} from "@/lib/pwa/connectivity";

export function OfflineRetry() {
  const isOnline = useSyncExternalStore(
    subscribeToConnectivity,
    getOnlineSnapshot,
    getServerOnlineSnapshot,
  );
  const [isRetrying, setIsRetrying] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  function handleRetry() {
    if (isOnline) {
      setIsRetrying(true);
      window.location.reload();
      return;
    }
    setIsRetrying(true);
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      setIsRetrying(false);
      timerRef.current = null;
    }, 900);
  }

  const waitingOffline = isRetrying && !isOnline;

  return (
    <div className="flex flex-col items-center gap-2">
      <Button type="button" onClick={handleRetry} disabled={waitingOffline} size="lg">
        <RefreshCw className={waitingOffline ? "animate-spin" : undefined} />
        {waitingOffline ? "Masih offline…" : "Coba lagi"}
      </Button>
      {!isOnline && (
        <p className="text-xs text-muted-foreground" role="status">
          Perangkat masih terdeteksi offline.
        </p>
      )}
    </div>
  );
}
