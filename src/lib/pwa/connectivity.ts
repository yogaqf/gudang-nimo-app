/**
 * Helper koneksi untuk dipakai dengan React `useSyncExternalStore`.
 * Dipisah agar dapat dipakai ulang oleh banner offline dan tombol retry.
 */
export function subscribeToConnectivity(onChange: () => void): () => void {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

export function getOnlineSnapshot(): boolean {
  return typeof navigator === "undefined" ? true : navigator.onLine;
}

export function getServerOnlineSnapshot(): boolean {
  return true;
}
