import { Hono } from "hono";
import { cors } from "hono/cors";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import type { Database } from "./db/client";
import {
  createForm,
  definition,
  listForms,
  markRead,
  reviseForm,
} from "./modules/forms";
import { ingestion } from "./modules/ingestion";

const uuid = z.string().uuid();
const change = definition.extend({ version: z.number().int().positive() });
export const localOwner = "local-development";
export function createApp(db: Database, origin: string, port: number) {
  const app = new Hono();
  const dashboardOrigins = [origin];
  const dashboard = new URL(origin);
  if (["127.0.0.1", "localhost"].includes(dashboard.hostname)) {
    dashboard.hostname =
      dashboard.hostname === "localhost" ? "127.0.0.1" : "localhost";
    dashboardOrigins.push(dashboard.origin);
  }
  app.onError((error, c) => {
    console.error("Request failed", error.name);
    return c.json(
      { error: "Request failed. Check the API and database." },
      500,
    );
  });
  app.use(
    "*",
    bodyLimit({
      maxSize: 256 * 1024,
      onError: (c) => c.json({ error: "Maximum body size is 256 KiB" }, 413),
    }),
  );
  app.use(
    "/api/*",
    cors({
      origin: dashboardOrigins,
      allowHeaders: ["Content-Type", "X-Open-Forms"],
      allowMethods: ["GET", "POST", "PATCH"],
    }),
  );
  app.use("/api/*", async (c, next) => {
    const host = c.req.header("host");
    const source = c.req.header("origin");
    if (
      !["127.0.0.1:" + port, "localhost:" + port].includes(host ?? "") ||
      (source && !dashboardOrigins.includes(source)) ||
      c.req.header("x-open-forms") !== "local"
    )
      return c.json({ error: "Local dashboard only" }, 403);
    c.header("Cache-Control", "no-store");
    await next();
  });
  app.use(
    "/v1/f/*",
    cors({
      origin: "*",
      allowMethods: ["POST"],
      allowHeaders: ["Content-Type"],
    }),
  );
  app.route("/v1/f", ingestion(db));
  app.get("/api/forms", async (c) => c.json(await listForms(db, localOwner)));
  app.post("/api/forms", async (c) => {
    const input = definition.safeParse(await c.req.json().catch(() => null));
    if (!input.success)
      return c.json(
        { error: input.error.issues[0]?.message ?? "Invalid schema" },
        422,
      );
    return c.json(await createForm(db, localOwner, input.data), 201);
  });
  app.patch("/api/forms/:id", async (c) => {
    const id = c.req.param("id");
    if (!uuid.safeParse(id).success)
      return c.json({ error: "Invalid ID" }, 400);
    const input = change.safeParse(await c.req.json().catch(() => null));
    if (!input.success)
      return c.json(
        { error: input.error.issues[0]?.message ?? "Invalid schema" },
        422,
      );
    const result = await reviseForm(
      db,
      localOwner,
      id,
      input.data,
      input.data.version,
    );
    if (result === "missing") return c.json({ error: "Form not found" }, 404);
    if (result === "conflict")
      return c.json(
        { error: "Schema changed. Reload before editing again." },
        409,
      );
    return c.json(result);
  });
  app.patch("/api/forms/:formId/submissions/:id/read", async (c) => {
    const { formId, id } = c.req.param();
    if (!uuid.safeParse(id).success || !uuid.safeParse(formId).success)
      return c.json({ error: "Invalid ID" }, 400);
    const row = await markRead(db, localOwner, formId, id);
    return row ? c.json(row) : c.json({ error: "Submission not found" }, 404);
  });
  return app;
}
export type AppType = ReturnType<typeof createApp>;
