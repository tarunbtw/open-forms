import { deployment, gateway } from "./deployment";
import { serve } from "@hono/node-server";
import { createApp } from "./app";
import { connect } from "./db/client";
import { user } from "./db/schema";
const config = deployment(process.env);
const { hostname, port, origin, baseURL } = config;
const { db, pool } = connect();
const ready = async () => db.select({ id: user.id }).from(user).limit(1);
const route = gateway(config, ready);
const revision = process.env.RENDER_GIT_COMMIT?.match(/^[a-f0-9]{40}$/)?.[0];
const app = createApp(db, origin, port, baseURL);
try {
  await ready();
  const server = serve(
    {
      hostname,
      port,
      async fetch(request, env) {
        if (process.env.NODE_ENV === "production") {
          const start = performance.now();
          const requestId = crypto.randomUUID();
          const path = new URL(request.url).pathname;
          const category = path.startsWith("/v1/f/")
            ? "submission"
            : path.startsWith("/api/auth/")
              ? "auth"
              : path.endsWith("/export")
                ? "export"
                : path.startsWith("/api/")
                  ? "dashboard"
                  : "other";
          const { outgoing } = env;
          outgoing.setHeader("X-Open-Forms-Request-Id", requestId);
          if (revision && path === "/health")
            outgoing.setHeader("X-Open-Forms-Revision", revision);
          outgoing.once("close", () => {
            if (path === "/health" && outgoing.statusCode === 200) return;
            console.log(JSON.stringify({
              requestId,
              category,
              method: request.method,
              status: outgoing.statusCode,
              completed: outgoing.writableFinished,
              durationMs: Math.round(performance.now() - start),
            }));
          });
        }
        const result = await route(request);
        return result instanceof Response ? result : app.fetch(result, env);
      },
    },
    () => console.log("open-forms API http://" + hostname + ":" + port),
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
