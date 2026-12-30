"use client";

import { useEffect } from "react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[app] Kesalahan global:", error);
  }, [error]);

  return (
    <html lang="id">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: 24,
          background: "#fafafa",
          color: "#18181b",
          fontFamily:
            "system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
          textAlign: "center",
        }}
      >
        <div style={{ maxWidth: 420 }}>
          <div
            style={{
              width: 56,
              height: 56,
              margin: "0 auto 16px",
              borderRadius: "9999px",
              background: "#fee2e2",
              color: "#dc2626",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 26,
              fontWeight: 700,
            }}
            aria-hidden
          >
            !
          </div>
          <h1 style={{ margin: "0 0 8px", fontSize: 22 }}>
            Gudang Nimo mengalami kendala
          </h1>
          <p
            style={{
              margin: "0 0 20px",
              fontSize: 14,
              lineHeight: 1.6,
              color: "#52525b",
            }}
          >
            Terjadi kesalahan tak terduga saat memuat aplikasi. Coba muat ulang
            halaman. Bila masalah berlanjut, hubungi Admin/Storekeeper.
          </p>
          {error.digest && (
            <p
              style={{
                margin: "0 0 16px",
                fontFamily: "monospace",
                fontSize: 12,
                color: "#71717a",
              }}
            >
              Kode referensi: {error.digest}
            </p>
          )}
          <button
            type="button"
            onClick={reset}
            style={{
              border: 0,
              borderRadius: 8,
              background: "#18181b",
              color: "#ffffff",
              padding: "10px 18px",
              fontSize: 14,
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Coba Lagi
          </button>
        </div>
      </body>
    </html>
  );
}
