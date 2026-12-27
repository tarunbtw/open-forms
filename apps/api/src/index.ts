import { serve } from "@hono/node-server";
import { createApp, localOwner } from "./app";
import { connect } from "./db/client";
import { owners } from "./db/schema";
const { db, pool } = connect();
const port = Number(process.env.PORT ?? 3000);
const origin = process.env.APP_URL ?? "http://127.0.0.1:5173";
if (
  process.env.NODE_ENV === "production" ||
  !/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(origin) ||
  (process.env.HOST ?? "127.0.0.1") !== "127.0.0.1"
)
  throw Error(
    "Development only. Use loopback until authentication is enabled.",
  );
try {
  await db.insert(owners).values({ id: localOwner }).onConflictDoNothing();
  const app = createApp(db, origin, port);
  const server = serve({ fetch: app.fetch, hostname: "127.0.0.1", port }, () =>
    console.log("open-forms API http://127.0.0.1:" + port),
  );
  function close() {
    server.close(() => {
      void pool.end();
    });
  }
  process.once("SIGTERM", close);
  process.once("SIGINT", close);
} catch (error) {
  const cause = error instanceof Error ? (error.cause ?? error) : error;
  console.error(
    "Database unavailable. Check DATABASE_URL and run npm run db:migrate.",
    (cause as { code?: string }).code ?? "",
  );
  await pool.end();
  process.exitCode = 1;
}
