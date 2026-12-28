import { getCookie, setCookie, deleteCookie } from "hono/cookie";
import {
  beginGoogleCheck,
  finishGoogleCheck,
  grantDeletion,
  removeAccount,
  deletionSummary,
} from "./modules/deletion";
import { eq } from "drizzle-orm";
import { deletionChecks } from "./db/schema";
import { googleOptions } from "./google";
import { isIP } from "node:net";
import { HTTPException } from "hono/http-exception";
import { exportEntries } from "./modules/exports";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import type { Database } from "./db/client";
import { workspaceRoutes } from "./workspace";
import { counters, quotas, submissionLimiter } from "./ingestion/limits";
import { ingestion } from "./modules/ingestion";

import { createMail } from "./mail";
import { createAuth } from "./auth";
import type { HttpBindings } from "@hono/node-server";
export function createApp(
  db: Database,
  origin: string,
  port: number,
  baseURL = "http://127.0.0.1:" + port,
  limit = submissionLimiter(db),
  mail = createMail(),
  google = googleOptions(),
  caps = quotas(),
  admit = counters(db),
) {
  const app = new Hono<{
    Bindings: HttpBindings;
    Variables: { userId: string; address: string; sid: string };
  }>();
  const dashboardOrigins = [origin];
  const dashboard = new URL(origin);
  if (["127.0.0.1", "localhost"].includes(dashboard.hostname)) {
    dashboard.hostname =
      dashboard.hostname === "localhost" ? "127.0.0.1" : "localhost";
    dashboardOrigins.push(dashboard.origin);
  }
  const emailBudget = (peek: boolean) =>
    caps.mail ? admit({ "outgoing-mail": caps.mail }, 86400, peek) : 0;
  const auth = createAuth(
    db,
    dashboardOrigins,
    baseURL,
    {
      required: mail.required,
      async send(message) {
        if (await emailBudget(false)) throw Error("Email budget exhausted");
        await mail.send(message);
      },
    },
    google,
    admit,
  );
  const publicHost = new URL(baseURL);
  const hosted = publicHost.protocol === "https:";
  const hosts = hosted
    ? [publicHost.host]
    : ["127.0.0.1:" + port, "localhost:" + port];
  app.use("*", async (c, next) => {
    const address = hosted
      ? c.req.header("x-real-ip")
      : c.env.incoming.socket.remoteAddress;
    if (!address || !isIP(address))
      return c.json({ error: "Missing proxy client address" }, 400);
    c.set("address", address);
    await next();
  });

  app.onError((error, c) => {
    if (error instanceof HTTPException)
      return c.json({ error: error.message }, error.status);
    console.error("Request failed", error.name);
    return c.json(
      { error: "Request failed. Check the API and database." },
      500,
    );
  });
  app.use(
    "/v1/f/*",
    cors({
      origin: "*",
      allowMethods: ["POST"],
      allowHeaders: ["Content-Type", "Idempotency-Key"],
      exposeHeaders: ["Retry-After", "Idempotency-Replayed"],
    }),
  );
  app.post("/v1/f/:publicId", async (c, next) => {
    const id = c.req.param("publicId");
    const valid = /^frm_[A-Za-z0-9_-]{20}$/.test(id);
    const retryAfter = await limit(c.get("address"), valid ? id : "invalid");
    if (retryAfter) {
      c.header("Retry-After", String(retryAfter));
      return c.json({ error: "Too many submissions", retryAfter }, 429);
    }
    if (!valid) return c.json({ error: "Unknown form" }, 404);
    await next();
  });
  app.use(
    "*",
    bodyLimit({
      maxSize: 256 * 1024,
      onError: (c) =>
        c.json({ error: "Maximum body size is 256 KiB" }, 413, {
          Connection: "close",
        }),
    }),
  );
  app.use(
    "/api/*",
    cors({
      origin: dashboardOrigins,
      allowHeaders: ["Content-Type", "X-Workspace-User"],
      credentials: true,
      allowMethods: ["GET", "POST", "PATCH", "DELETE"],
    }),
  );
  app.use("/api/*", async (c, next) => {
    const host = c.req.header("host");
    const source = c.req.header("origin");
    if (
      !hosts.includes(host ?? "") ||
      (source && !dashboardOrigins.includes(source)) ||
      (c.req.method !== "GET" && !source)
    )
      return c.json({ error: "Untrusted request origin" }, 403);
    c.header("Cache-Control", "no-store");
    await next();
  });
  app.get("/api/auth/config", (c) =>
    c.json({
      requireEmailVerification: mail.required,
      googleEnabled: !!google,
      appOrigin: origin,
    }),
  );
  const receipt = "open-forms.delete";
  const cookieOptions = {
    httpOnly: true,
    secure: hosted,
    path: "/api/account",
    sameSite: "Strict" as const,
  };
  const redirectURI = baseURL + "/api/auth/callback/google";
  app.get("/api/auth/callback/google", async (c, next) => {
    const state = c.req.query("state");
    if (!google || !state?.startsWith("delete.")) return next();
    const failure = origin + "/dashboard?deletion=failed";
    const current = await auth.api.getSession({ headers: c.req.raw.headers });
    if (!current) return c.redirect(origin + "/login");
    const token = await finishGoogleCheck(
      db,
      google,
      redirectURI,
      current.user.id,
      current.session.id,
      state,
      c.req.query("error") ? undefined : c.req.query("code"),
    ).catch(() => null);
    if (!token) return c.redirect(failure);
    setCookie(c, receipt, token, { ...cookieOptions, maxAge: 300 });
    return c.redirect(origin + "/dashboard?deletion=confirm");
  });
  app.on(["GET", "POST"], "/api/auth/*", async (c) => {
    const social = c.req.path === "/api/auth/sign-in/social";
    if (google && social && c.req.method === "POST") {
      if (c.req.header("origin") !== origin)
        return c.json({ error: "Use the configured app URL" }, 403);
      const req = c.req.raw;
      if (
        !/^application\/json(?:;|$)/i.test(
          req.headers.get("content-type") ?? "",
        )
      )
        return c.json({ error: "Expected JSON" }, 415);
      const body = await req.json().catch(() => null);
      if (
        !z
          .object({ provider: z.literal("google") })
          .strict()
          .safeParse(body).success
      )
        return c.json({ error: "Invalid Google request" }, 400);
      const headers = new Headers(req.headers);
      headers.delete("content-length");
      headers.set("x-open-forms-ip", c.get("address"));
      return auth.handler(
        new Request(req.url, {
          method: "POST",
          headers,
          body: JSON.stringify({
            provider: "google",
            disableRedirect: true,
            callbackURL: origin + "/dashboard",
            errorCallbackURL: origin + "/login",
          }),
        }),
      );
    }
    const allowed =
      c.req.method === "GET"
        ? [
            "/api/auth/get-session",
            "/api/auth/verify-email",
            ...(google ? ["/api/auth/callback/google"] : []),
          ]
        : [
            "/api/auth/sign-up/email",
            "/api/auth/sign-in/email",
            "/api/auth/sign-out",
            "/api/auth/send-verification-email",
            "/api/auth/request-password-reset",
            "/api/auth/reset-password",
          ];
    if (!allowed.includes(c.req.path)) return c.notFound();
    const req = c.req.raw;
    const signup = c.req.path === "/api/auth/sign-up/email";
    const recovery = c.req.path === "/api/auth/request-password-reset";
    let signupKey: string | undefined;
    if (
      signup ||
      recovery ||
      c.req.path === "/api/auth/send-verification-email"
    ) {
      if (
        !/^application\/json(?:;|$)/i.test(
          req.headers.get("content-type") ?? "",
        )
      )
        return c.json({ error: "Expected JSON" }, 415);
      const body = await req
        .clone()
        .json()
        .catch(() => null);
      if (typeof body?.email === "string" && body.email.length <= 320) {
        const throttle = await admit({ ["mail-ip:" + c.get("address")]: 20 });
        if (throttle) {
          c.header("Retry-After", String(throttle));
          return c.json(
            {
              code: "TOO_MANY_REQUESTS",
              message: "Too many requests. Please try again later.",
            },
            429,
          );
        }
        const key =
          (recovery ? "reset:" : "verify:") + body.email.trim().toLowerCase();
        const exhausted = await emailBudget(true);
        if (exhausted) {
          c.header("Retry-After", String(exhausted));
          return c.json(
            {
              code: "EMAIL_LIMIT",
              message:
                "Email delivery is temporarily unavailable. Please try later.",
            },
            429,
          );
        }
        const retry = signup ? 0 : await admit({ [key]: 1 });
        if (retry) {
          c.header("Retry-After", String(retry));
          return c.json(
            {
              code: "EMAIL_COOLDOWN",
              message: "Please wait before requesting another email.",
            },
            429,
          );
        }
        if (signup) signupKey = key;
      }
    }
    req.headers.set("x-open-forms-ip", c.get("address"));
    const response = await auth.handler(req);
    if (response.ok && signupKey) await admit({ [signupKey]: 1 });
    return response;
  });
  app.use("/api/*", async (c, next) => {
    const { response: session, headers } = await auth.api.getSession({
      headers: c.req.raw.headers,
      returnHeaders: true,
    });
    for (const cookie of headers.getSetCookie())
      c.header("Set-Cookie", cookie, { append: true });
    if (!session) return c.json({ error: "Sign in required" }, 401);
    if (mail.required && !session.user.emailVerified)
      return c.json(
        { error: "Verify your email", code: "EMAIL_NOT_VERIFIED" },
        403,
      );
    const expected = c.req.header("x-workspace-user");
    if (expected && expected !== session.user.id)
      return c.json({ error: "Account changed" }, 401);
    c.set("userId", session.user.id);
    c.set("sid", session.session.id);
    await next();
  });
  app.get("/api/account/deletion-summary", async (c) =>
    c.json(
      await deletionSummary(
        db,
        c.get("userId"),
        c.get("sid"),
        getCookie(c, receipt) ?? "",
        !!google,
      ),
    ),
  );
  app.get("/api/account/export", (c) =>
    exportEntries(
      db,
      c.get("userId"),
      null,
      { format: "json" },
      c.req.raw.signal,
      true,
    ),
  );
  app.delete("/api/account/reauthenticate", async (c) => {
    await db
      .delete(deletionChecks)
      .where(eq(deletionChecks.sessionId, c.get("sid")));
    deleteCookie(c, receipt, cookieOptions);
    return c.body(null, 204);
  });
  app.use("/api/account/*", async (c, next) => {
    if (c.req.method !== "POST") return next();

    const retry = await admit({
      ["check-ip:" + c.get("address")]: 20,
      ["check-user:" + c.get("userId")]: 10,
      ["check-pair:" + c.get("address") + "/" + c.get("userId")]: 5,
    });
    if (retry) {
      c.header("Retry-After", String(retry));
      return c.json(
        { error: "Too many attempts. Try again in a minute." },
        429,
      );
    }
    await next();
  });
  app.post("/api/account/reauthenticate", async (c) => {
    const password = (await c.req.json().catch(() => null))?.password;
    if (typeof password !== "string" || !password || password.length > 128)
      return c.json({ error: "Enter your password." }, 400);
    const valid = await auth.api
      .verifyPassword({ headers: c.req.raw.headers, body: { password } })
      .catch(() => null);
    if (!valid?.status) return c.json({ error: "Incorrect password." }, 403);
    const token = await grantDeletion(db, c.get("sid"));
    setCookie(c, receipt, token, { ...cookieOptions, maxAge: 300 });
    return c.body(null, 204);
  });
  app.post("/api/account/reauthenticate/google", async (c) => {
    if (!google || c.req.header("origin") !== origin)
      return c.json({ error: "Google is unavailable at this address." }, 403);
    const url = await beginGoogleCheck(
      db,
      google,
      redirectURI,
      c.get("userId"),
      c.get("sid"),
    );
    return url
      ? c.json({ url })
      : c.json({ error: "This account uses a password." }, 403);
  });
  app.delete("/api/account", async (c) => {
    const confirmation = (await c.req.json().catch(() => null))?.confirmation;
    if (confirmation !== "DELETE")
      return c.json({ error: "Type DELETE to confirm." }, 400);
    const token = getCookie(c, receipt);
    if (
      !token ||
      !(await removeAccount(db, c.get("userId"), c.get("sid"), token))
    )
      return c.json({ error: "Verify your identity again." }, 403);
    const out = await auth.api.signOut({
      headers: c.req.raw.headers,
      returnHeaders: true,
    });
    for (const cookie of out.headers.getSetCookie())
      c.header("Set-Cookie", cookie, { append: true });
    deleteCookie(c, receipt, cookieOptions);
    return c.body(null, 204);
  });
  app.route("/v1/f", ingestion(db, caps.submissions));
  app.route("/api", workspaceRoutes(db, caps));
  return app;
}
export type AppType = ReturnType<typeof createApp>;
