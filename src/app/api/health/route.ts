import { connection } from "next/server";
import { sql } from "drizzle-orm";

import { db } from "@/db";

/**
 * Health check untuk monitoring / uptime probe.
 * Tidak membocorkan detail error database ke publik.
 */
export async function GET() {
  await connection();

  const base = {
    service: "gudang-nimo-app",
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.round(process.uptime()),
  };

  try {
    await db.execute(sql`select 1`);
    return Response.json(
      { ...base, status: "ok", database: "connected" },
      {
        status: 200,
        headers: { "Cache-Control": "no-store" },
      },
    );
  } catch (error) {
    console.error("[health] Pemeriksaan database gagal:", error);
    return Response.json(
      { ...base, status: "error", database: "unreachable" },
      {
        status: 503,
        headers: { "Cache-Control": "no-store" },
      },
    );
  }
}
