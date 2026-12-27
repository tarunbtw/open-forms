import { NeonSocket } from "./neon-socket";
import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
export function connect() {
  const raw = process.env.DATABASE_URL;
  if (!raw || !URL.canParse(raw))
    throw Error("Set DATABASE_URL in apps/api/.env");
  const url = new URL(raw);
  if (url.hostname.endsWith(".neon.tech"))
    url.searchParams.set("sslmode", "verify-full");
  const fallback =
    url.hostname.endsWith(".neon.tech") &&
    process.env.NEON_DNS_FALLBACK === "google";
  const pool = new Pool({
    ...(fallback ? { stream: () => new NeonSocket() } : {}),
    connectionString: url.href,
    max: 5,
    connectionTimeoutMillis: 10000,
  });
  pool.on("error", () => console.error("Database connection lost"));
  return { db: drizzle(pool), pool };
}
export type Database = ReturnType<typeof connect>["db"];
