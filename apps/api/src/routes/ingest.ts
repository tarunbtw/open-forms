import { eq } from "drizzle-orm";
import { Hono } from "hono";
import type { AppVariables } from "../auth/middleware";
import { schema } from "../db/client";
import type { WorkerBindings } from "../env";
import { buildCorsHeaders, runIngestionPipeline } from "../ingestion/pipeline";
import { createRateLimitService } from "../ratelimit";
import { validateAllowedOrigin } from "../security";

export const ingestRoutes = new Hono<{
  Bindings: WorkerBindings;
  Variables: AppVariables;
}>()
  .options("/:publicId", async (c) => {
    const publicId = c.req.param("publicId");
    const db = c.get("db");
    const originHeader = c.req.header("origin");
    const [form] = await db
      .select({ allowedOrigins: schema.forms.allowedOrigins })
      .from(schema.forms)
      .where(eq(schema.forms.publicId, publicId))
      .limit(1);

    if (!form) {
      return c.body(null, 404);
    }
    const check = validateAllowedOrigin(originHeader, null, form.allowedOrigins);
    const corsHeaders = buildCorsHeaders(check.origin, check.allowed);
    return new Response(null, { status: check.allowed ? 204 : 403, headers: corsHeaders });
  })
  .post("/:publicId", async (c) => {
    const publicId = c.req.param("publicId");
    const db = c.get("db");
    const rateLimiter = createRateLimitService(c.env);

    const result = await runIngestionPipeline({
      req: c.req.raw,
      publicId,
      db,
      env: c.env,
      rateLimiter,
      scheduleBackground: (promise) => {
        try {
          c.executionCtx.waitUntil(promise);
        } catch {
          void promise;
        }
      },
    });

    if (result.redirectUrl) {
      result.headers.set("Location", result.redirectUrl);
      return new Response(null, { status: 303, headers: result.headers });
    }
    result.headers.set("Content-Type", "application/json");
    return new Response(JSON.stringify(result.json ?? {}), {
      status: result.status,
      headers: result.headers,
    });
  });
