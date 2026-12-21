import "server-only";

import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

import * as schema from "@/db/schema";

const globalForDb = globalThis as unknown as {
  __gudangNimoPool?: Pool;
};

function getConnectionString(): string {
  const url = (process.env.DATABASE_URL ?? "").trim();
  if (!url) {
    throw new Error(
      "DATABASE_URL belum diatur. Isi connection string Neon di .env.local.",
    );
  }
  return url;
}

function createPool(): Pool {
  return new Pool({
    connectionString: getConnectionString(),
    max: 5,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 15_000,
  });
}

// Reuse pool across hot reloads di development agar koneksi tidak bocor.
export const pool = globalForDb.__gudangNimoPool ?? createPool();

if (process.env.NODE_ENV !== "production") {
  globalForDb.__gudangNimoPool = pool;
}

export const db = drizzle(pool, { schema });
