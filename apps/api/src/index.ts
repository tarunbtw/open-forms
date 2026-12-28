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
const app = createApp(db, origin, port, baseURL);
try {
  await ready();
  const server = serve(
    {
      hostname,
      port,
      async fetch(request, env) {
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
