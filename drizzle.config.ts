import { loadEnvConfig } from "@next/env";
import { defineConfig } from "drizzle-kit";

// Muat .env.local dengan aturan yang sama seperti Next.js (termasuk trim spasi).
loadEnvConfig(process.cwd(), true, { info: () => {}, error: () => {} });

const databaseUrl = (process.env.DATABASE_URL ?? "").trim();

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    url: databaseUrl,
  },
  verbose: true,
  strict: true,
});
