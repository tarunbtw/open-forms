import { getCookie, setCookie, deleteCookie } from "hono/cookie";
import {
  beginGoogleCheck,
  finishGoogleCheck,
  grantDeletion,
  removeAccount,
  removeForm,
  deletionSummary,
} from "./modules/deletion";
import { eq, and } from "drizzle-orm";
import { account, deletionChecks } from "./db/schema";
import { googleOptions } from "./google";
import { isIP } from "node:net";
import { HTTPException } from "hono/http-exception";
import { detail, overview, inboxPage, formPage } from "./modules/pages";
import { exportEntries } from "./modules/exports";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import type { Database } from "./db/client";
import {
  createForm,
  changeLifecycle,
  actionSchema,
  definition,
  markRead,
  reviseForm,
} from "./modules/forms";
import { submissionLimiter } from "./ingestion/limits";
import { ingestion } from "./modules/ingestion";

import { smtp } from "./mail";
import { createAuth } from "./auth";
import type { HttpBindings } from "@hono/node-server";
const uuid = z.string().uuid();
const change = definition.extend({ version: z.number().int().positive() });
export function createApp(
  db: Database,
  origin: string,
  port: number,
  baseURL = "http://127.0.0.1:" + port,
  limit = submissionLimiter(),
  mail = smtp(),
  google = googleOptions(),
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
  const auth = createAuth(db, dashboardOrigins, baseURL, mail, google);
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
  const cooldowns = new Map<string, number>();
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
    const retryAfter = limit(c.get("address"), valid ? id : "invalid");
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
  const checks = submissionLimiter({
    perAddress: 20,
    perForm: 10,
    perAddressAndForm: 5,
  });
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
    const link = c.req.path === "/api/auth/link-social";
    const social = link || c.req.path === "/api/auth/sign-in/social";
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
      if (link) {
        const session = await auth.api.getSession({ headers: req.headers });
        if (!session?.user.emailVerified)
          return c.json({ error: "Verify your email before linking" }, 403);
        const [existing] = await db
          .select({ id: account.id })
          .from(account)
          .where(
            and(
              eq(account.userId, session.user.id),
              eq(account.providerId, "google"),
            ),
          )
          .limit(1);
        if (existing) return c.json({ error: "Google already connected" }, 409);
      }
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
            callbackURL:
              origin + (link ? "/dashboard?google=linked" : "/dashboard"),
            errorCallbackURL:
              origin + (link ? "/dashboard?google=failed" : "/login"),
          }),
        }),
      );
    }
    const allowed =
      c.req.method === "GET"
        ? [
            "/api/auth/get-session",
            "/api/auth/verify-email",
            ...(google
              ? ["/api/auth/callback/google", "/api/auth/list-accounts"]
              : []),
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
        const now = Date.now();
        for (const [key, until] of cooldowns) {
          if (until > now) break;
          cooldowns.delete(key);
        }
        const key =
          (recovery ? "reset:" : "verify:") + body.email.trim().toLowerCase();
        const until = cooldowns.get(key);
        if (!signup && until) {
          c.header("Retry-After", String(Math.ceil((until - now) / 1000)));
          return c.json(
            {
              code: "EMAIL_COOLDOWN",
              message: "Please wait before requesting another email.",
            },
            429,
          );
        }
        if (!until && cooldowns.size < 10000) cooldowns.set(key, now + 60000);
      }
    }
    req.headers.set("x-open-forms-ip", c.get("address"));
    return auth.handler(req);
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
  app.delete("/api/forms/:id", async (c) => {
    const id = c.req.param("id");
    const body = z
      .object({ name: z.string(), archivedAt: z.string().datetime() })
      .strict()
      .safeParse(await c.req.json().catch(() => null));
    if (!uuid.safeParse(id).success || !body.success)
      return c.json({ error: "Confirm the archived form name." }, 400);
    const result = await removeForm(
      db,
      c.get("userId"),
      id,
      body.data.name,
      body.data.archivedAt,
    );
    if (result === "missing") return c.json({ error: "Form not found." }, 404);
    if (result === "changed")
      return c.json(
        { error: "Check the name and archive status, then reload." },
        409,
      );
    return c.body(null, 204);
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

    const retry = checks(c.get("address"), c.get("userId"));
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
      : c.json({ error: "No linked Google account." }, 403);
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
  app.route("/v1/f", ingestion(db));
  app.get("/api/dashboard", async (c) =>
    c.json(await overview(db, c.get("userId"), c.req.query("zone") ?? "UTC")),
  );
  app.get("/api/forms", async (c) =>
    c.json(await formPage(db, c.get("userId"), c.req.query())),
  );
  app.get("/api/forms/:id", async (c) =>
    c.json(await detail(db, c.get("userId"), c.req.param("id"))),
  );
  app.get("/api/submissions", async (c) =>
    c.json(await inboxPage(db, c.get("userId"), null, c.req.query())),
  );
  app.get("/api/forms/:id/submissions", async (c) =>
    c.json(
      await inboxPage(db, c.get("userId"), c.req.param("id"), c.req.query()),
    ),
  );
  app.get("/api/submissions/export", (c) =>
    exportEntries(db, c.get("userId"), null, c.req.query(), c.req.raw.signal),
  );
  app.get("/api/forms/:id/submissions/export", (c) =>
    exportEntries(
      db,
      c.get("userId"),
      c.req.param("id"),
      c.req.query(),
      c.req.raw.signal,
    ),
  );
  app.post("/api/forms", async (c) => {
    const input = definition.safeParse(await c.req.json().catch(() => null));
    if (!input.success)
      return c.json(
        { error: input.error.issues[0]?.message ?? "Invalid schema" },
        422,
      );
    return c.json(await createForm(db, c.get("userId"), input.data), 201);
  });
  app.post("/api/forms/:id/:action", async (c) => {
    const { id, action } = c.req.param();
    if (!uuid.safeParse(id).success)
      return c.json({ error: "Invalid ID" }, 400);
    const parsed = actionSchema.safeParse(action);
    if (!parsed.success) return c.notFound();
    let expected: string | undefined;
    if (parsed.data === "regenerate") {
      const body = z
        .object({ expectedPublicId: z.string().min(1).max(128) })
        .strict()
        .safeParse(await c.req.json().catch(() => null));
      if (!body.success)
        return c.json({ error: "Supply the current endpoint ID" }, 400);
      expected = body.data.expectedPublicId;
    }
    const result = await changeLifecycle(
      db,
      c.get("userId"),
      id,
      parsed.data,
      expected,
    );
    if (result === "missing") return c.json({ error: "Form not found" }, 404);
    if (result === "conflict")
      return c.json(
        { error: "Action unavailable for the current form status." },
        409,
      );
    if (result === "stale")
      return c.json({ error: "The endpoint has already changed." }, 409);
    return c.json(result);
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
      c.get("userId"),
      id,
      input.data,
      input.data.version,
    );
    if (result === "missing") return c.json({ error: "Form not found" }, 404);
    if (result === "archived")
      return c.json({ error: "Restore the form before editing." }, 409);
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
    const row = await markRead(db, c.get("userId"), formId, id);
    return row ? c.json(row) : c.json({ error: "Submission not found" }, 404);
  });
  return app;
}
export type AppType = ReturnType<typeof createApp>;
