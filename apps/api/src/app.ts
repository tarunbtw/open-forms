import { Hono } from "hono";
import { cors } from "hono/cors";
import { secureHeaders } from "hono/secure-headers";
import { ERROR_CODES } from "@formsy/shared";
import { createAuth } from "./auth/better-auth";
import type { AppVariables } from "./auth/middleware";
import { createDb } from "./db/client";
import { parseTrustedOrigins, validateWorkerEnv, type WorkerBindings } from "./env";
import { createRateLimitService } from "./ratelimit";
import { analyticsRoutes } from "./routes/analytics";
import { apiKeyRoutes } from "./routes/api-keys";
import { billingRoutes, dodoWebhookRoutes } from "./routes/billing";
import { formRoutes } from "./routes/forms";
import { ingestRoutes } from "./routes/ingest";
import { fileDownloadRoutes, submissionRoutes } from "./routes/submissions";
import { webhookRoutes } from "./routes/webhooks";

export function createApp() {
  const app = new Hono<{
    Bindings: WorkerBindings;
    Variables: AppVariables;
  }>();

  app.use("*", secureHeaders());

  app.use(
    "/api/*",
    cors({
      origin: (origin, c) => {
        if (!origin) return "";
        const trusted = parseTrustedOrigins(c.env);
        return trusted.includes(origin) ? origin : "";
      },
      credentials: true,
      allowHeaders: ["Content-Type", "Authorization", "X-Formsy-Key", "Idempotency-Key"],
      allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      maxAge: 86400,
    })
  );

  app.use("*", async (c, next) => {
    if (c.req.path === "/health") {
      await next();
      return;
    }
    const dbConn = createDb(c.env.DATABASE_URL);
    const auth = createAuth(dbConn.db, c.env);
    c.set("db", dbConn.db);
    c.set("auth", auth);
    c.set("user", null);
    try {
      await next();
    } finally {
      try {
        c.executionCtx.waitUntil(dbConn.close());
      } catch {
        void dbConn.close();
      }
    }
  });

  app.get("/health", (c) => {
    const check = validateWorkerEnv(c.env);
    return c.json({
      status: "ok",
      service: "formsy-api",
      envConfigured: check.valid,
    });
  });

  app.all("/api/auth/*", async (c) => {
    if (c.req.method === "POST") {
      const ip =
        c.req.header("cf-connecting-ip") ??
        c.req.header("x-forwarded-for")?.split(",")[0]?.trim() ??
        "unknown";
      try {
        const rl = createRateLimitService(c.env);
        const decision = await rl.checkAuthRoute(ip, c.req.path);
        if (!decision.success) {
          return c.json(
            {
              error: {
                code: ERROR_CODES.RATE_LIMIT_EXCEEDED,
                message: "Too many auth requests. Please retry shortly.",
              },
            },
            429
          );
        }
      } catch {
        return c.json(
          {
            error: {
              code: ERROR_CODES.INTERNAL_ERROR,
              message: "Rate limit service unavailable",
            },
          },
          503
        );
      }
    }
    return c.get("auth").handler(c.req.raw);
  });

  const routes = app
    .route("/v1/f", ingestRoutes)
    .route("/api/webhooks", dodoWebhookRoutes)
    .route("/api/forms", formRoutes)
    .route("/api/forms", submissionRoutes)
    .route("/api/forms", webhookRoutes)
    .route("/api/files", fileDownloadRoutes)
    .route("/api/keys", apiKeyRoutes)
    .route("/api/analytics", analyticsRoutes)
    .route("/api/billing", billingRoutes);

  app.notFound((c) =>
    c.json(
      {
        error: {
          code: ERROR_CODES.NOT_FOUND,
          message: `Route ${c.req.method} ${c.req.path} not found`,
        },
      },
      404
    )
  );

  app.onError((err, c) => {
    console.error("unhandled api error", err.message);
    return c.json(
      {
        error: {
          code: ERROR_CODES.INTERNAL_ERROR,
          message: "Internal server error",
        },
      },
      500
    );
  });

  return routes;
}

const appInstance = createApp();

export type AppType = typeof appInstance;
export default appInstance;
