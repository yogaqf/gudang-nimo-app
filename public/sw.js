/*
 * Service Worker Gudang Nimo.
 *
 * Prinsip keamanan:
 * - HTML, RSC payload, Server Action, dan respons API TIDAK PERNAH di-cache,
 *   sehingga data per pengguna / per role tidak pernah bocor lewat cache.
 * - Navigasi memakai strategi network-first; bila offline tampilkan halaman
 *   statis /offline yang sudah di-precache.
 * - Hanya aset publik yang aman di-cache (chunk statis ber-hash, ikon, manifest).
 */

const VERSION = "gudang-nimo-v3";
const STATIC_CACHE = `${VERSION}-static`;
const OFFLINE_URL = "/offline";

const PRECACHE_PATHS = [
  OFFLINE_URL,
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-maskable-512.png",
  "/icons/apple-touch-icon.png",
];

const OFFLINE_FALLBACK_HTML = `<!doctype html>
<html lang="id">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Offline — Gudang Nimo</title>
  </head>
  <body style="margin:0;font-family:system-ui,-apple-system,Segoe UI,sans-serif;background:#fafafa;color:#18181b;display:flex;min-height:100vh;align-items:center;justify-content:center;padding:24px;text-align:center;">
    <div>
      <h1 style="margin:0 0 8px;font-size:20px;">Tidak ada koneksi internet</h1>
      <p style="margin:0 0 16px;color:#71717a;font-size:14px;line-height:1.6;">
        Halaman offline belum tersimpan di perangkat ini. Periksa koneksi Anda lalu muat ulang.
      </p>
      <button onclick="location.reload()" style="border:0;border-radius:8px;background:#047857;color:#fff;font-size:14px;font-weight:600;padding:10px 16px;cursor:pointer;">
        Coba lagi
      </button>
    </div>
  </body>
</html>`;

function isCacheableStaticAsset(url) {
  return (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname === "/manifest.webmanifest" ||
    url.pathname === "/favicon.ico"
  );
}

async function precachePath(cache, path) {
  try {
    const request = new Request(path, { cache: "reload" });
    const response = await fetch(request);
    if (!response || !response.ok) return null;
    await cache.put(path, response.clone());
    return response;
  } catch {
    // Satu aset gagal di-precache tidak boleh menggagalkan instalasi SW.
    return null;
  }
}

/** Ekstrak URL aset statis (/_next/static/...) dari HTML halaman offline. */
function extractStaticAssetPaths(html) {
  const paths = new Set();
  const matches = html.match(/\/_next\/static\/[A-Za-z0-9_\-./]+/g) ?? [];
  for (const match of matches) {
    paths.add(match);
  }
  return Array.from(paths);
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(STATIC_CACHE);

      // Precache halaman /offline beserta seluruh chunk JS/CSS yang dirujuknya,
      // agar halaman offline tetap interaktif (tombol "Coba lagi" berfungsi)
      // meskipun pengguna belum pernah membuka halaman tersebut saat online.
      const offlineResponse = await precachePath(cache, OFFLINE_URL);
      let offlineAssets = [];
      if (offlineResponse) {
        try {
          offlineAssets = extractStaticAssetPaths(await offlineResponse.text());
        } catch {
          offlineAssets = [];
        }
      }

      const otherPaths = PRECACHE_PATHS.filter((path) => path !== OFFLINE_URL);
      await Promise.allSettled([
        ...otherPaths.map((path) => precachePath(cache, path)),
        ...offlineAssets.map((path) => precachePath(cache, path)),
      ]);

      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter(
            (key) =>
              key.startsWith("gudang-nimo-") &&
              key !== STATIC_CACHE,
          )
          .map((key) => caches.delete(key)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

self.addEventListener("fetch", (event) => {
  const { request } = event;

  if (request.method !== "GET") return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  if (url.origin !== self.location.origin) return;

  // 1. Navigasi halaman: network-first, fallback ke /offline. HTML tidak di-cache.
  if (request.mode === "navigate") {
    event.respondWith(
      (async () => {
        try {
          return await fetch(request);
        } catch {
          const cache = await caches.open(STATIC_CACHE);
          const offline = await cache.match(OFFLINE_URL);
          if (offline) return offline;
          return new Response(OFFLINE_FALLBACK_HTML, {
            status: 503,
            headers: {
              "Content-Type": "text/html; charset=utf-8",
              "Cache-Control": "no-store",
            },
          });
        }
      })(),
    );
    return;
  }

  // 2. RSC payload & request Next.js lainnya: langsung ke jaringan, tanpa cache.
  if (
    url.searchParams.has("_rsc") ||
    request.headers.get("RSC") === "1" ||
    request.headers.get("Next-Router-Prefetch") === "1" ||
    url.pathname.startsWith("/api/")
  ) {
    return;
  }

  // 3. Aset publik statis: cache-first.
  if (isCacheableStaticAsset(url)) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(STATIC_CACHE);
        // ignoreSearch: favicon & aset statis bisa memiliki query string versi.
        const cached = await cache.match(request, { ignoreSearch: true });
        if (cached) return cached;
        const response = await fetch(request);
        if (response && response.ok && response.type === "basic") {
          await cache.put(request, response.clone());
        }
        return response;
      })(),
    );
  }
});
